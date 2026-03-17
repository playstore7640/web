# 의도 분류 로직 구조 설계

## 1. 의도 후보 (Intent set)

| ID | 표시명 | 설명 | 기존 매핑 |
|----|--------|------|-----------|
| `general` | 일반 대화 | 일상 대화, 하소연, 중립 | general, complaint(선택) |
| `request` | 부탁 | 행동 요청(확인/제출/전달 등) | request |
| `question` | 질문 | 의견/정보 질문 | question |
| `apology` | 사과 | 사과·죄송 | apology |
| `report` | 보고 | 진행 보고·말씀드림 | report |
| `thanks` | 감사 | 감사·고마움 | thanks |
| `warning` | 경고 | 주의·위험 안내 | warning |
| `refusal` | 거절 | 어렵다·양해 부탁 | refusal |
| `confirmation_request` | 확인 요청 | 확인/검토 부탁(요청의 하위) | request 중 패턴 분리 |
| `reminder` | 재촉 | 마감·빨리·다시 한번 | 신규 |
| `lateness_notice` | (지각 알림) | 늦는다고 알림 | 기존 유지, 템플릿용 |

- **확인 요청**: "확인해 줘", "검토 부탁", "한번 봐 줘" 등 → request와 유사하지만 문장형을 "확인 부탁드립니다" 등으로 구분 가능.
- **재촉**: "빨리 해 줘", "마감 임박", "다시 한번 부탁" 등.

---

## 2. 분류 파이프라인

```
[입력 문장] + (선택) 상황 힌트(UI)
       ↓
[규칙 기반 분류]  ← 우선 적용
       ↓
  점수/확신 계산
       ↓
  확신 낮음? ──예──→ [힌트 반영 또는 general 폴백]
       ↓ 아니오
[의도 확정] → parseMessage.meaning/slots 추출 → rewriteByMode
```

- **1단계**: 규칙 기반으로 후보 의도와 점수(0~1) 계산.
- **2단계**: 최고 점수 ≥ `CONFIDENCE_THRESHOLD`(예: 0.5)이면 해당 의도 확정.
- **3단계**: 확신 낮으면 (1) UI에서 선택한 **상황(scenario)** 이 있으면 그걸 의도로 사용, (2) 없으면 `general` 폴백.
- **(선택)** LLM 기반: 규칙 점수가 전부 낮을 때만 LLM 호출해 의도 반환.

---

## 3. 규칙 기반 점수 설계

- **패턴 매칭**: 키워드/정규식에 매칭되면 해당 의도에 점수 부여 (예: +0.4).
- **우선순위**: 지각 알림(lateness) > 감사/사과 > 부탁/확인요청/재촉 > 질문 > 보고 > 경고 > 거절 > 일반.
- **중복 시**: 여러 의도에 점수가 오르면 우선순위가 높은 쪽 선택; 동점이면 **상황 힌트**로 결정.
- **확인 요청**: "확인|검토|봐 줘|봐줘|체크" + 요청 뉘앙스 → `confirmation_request` 또는 `request`.
- **재촉**: "빨리|급해|마감|다시 한번|재차|당장" + 요청 뉘앙스 → `reminder` 또는 `request`.

---

## 4. 확신이 낮을 때 처리

| 조건 | 동작 |
|------|------|
| 최고 점수 < 임계값(예: 0.5) | UI **상황** 값이 있으면 `scenario`를 의도로 사용 |
| UI 상황 = "일반 대화" 이고 점수도 낮음 | 의도 = `general` |
| (선택) LLM 사용 시 | LLM 결과를 의도로 사용, 확신 = 0.8 등 고정 |

반영 위치: `classifyIntent(text, scenarioHint)`가 `{ intent, confidence }`를 반환하고, `parseMessage`는 이걸 쓰며 `parsed.intent`를 재작성 단계에 그대로 전달.

---

## 5. 재작성 단계와의 연결

- `parseMessage()` 가 **의도 분류**를 호출해 `intent`(및 필요 시 `confidence`)를 받음.
- `parseMessage` 반환값에 `intent`, `confidence` 포함 (기존 `meaning`, `nuance`, `slots`, `raw` 유지).
- `rewriteByMode(parsed, mode, options)` 에서 `options.scenario`를 **항상 `parsed.intent`로 설정**해 사용 (이미 `transformText`에서 `scenario: parsed.intent` 로 전달 중).
- 모드별 분기: `lateness_notice`, `request`, `thanks`, `apology`, `report`, `warning`, `question`, `refusal` 외에 **`confirmation_request`**, **`reminder`** 분기 추가.  
  - `confirmation_request`: request와 동일 처리 또는 "확인 부탁드립니다" 강조.  
  - `reminder`: request와 동일하되 "가능하시다면 빠르게" 등 재촉 뉘앙스 추가.

---

## 6. 데이터 구조 (코드)

```js
// 의도 분류 결과
{
  intent: 'request' | 'question' | ... ,
  confidence: 0.85,
  alternatives: [ { intent: 'confirmation_request', score: 0.6 } ]  // 선택
}

// parseMessage 반환 (기존 + 의도/확신)
{
  meaning: { ... },
  intent: 'request',
  confidence: 0.85,
  nuance: [...],
  slots: { ... },
  raw: '...'
}
```

이 구조로 구현 시, 입력 문장 → **의도 분류(규칙/LLM)** → **확신 낮으면 힌트 또는 general** → **말투 재작성**까지 일관되게 연결된다.
