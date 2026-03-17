# 말투 변환기 · 프로젝트 전체 구조

지금까지 반영한 개선 사항을 기준으로, 입력부터 최종 결과까지의 **전체 구조**, **함수 책임**, **데이터 흐름**을 정리했다. 유지보수·확장 시 참고용이다.

---

## 1. 현재 파일 구조

```
c:\card 실습\
├── index.html               # 진입점 (tone-converter.html로 리다이렉트)
├── tone-converter.html      # 메인 앱: UI + 입력·분석·재작성·평가·검수·출력 전부
├── tone-mode-config.js      # 모드별 규칙 (MODES, MODE_CONFIG, LENGTH_MAP)
├── package.json             # npm scripts (npm run dev)
├── .env.example             # 선택적 환경 변수 (API 연동 시 참고)
├── README.md                # 프로젝트 설명·실행 방법·확장 방법
├── PROJECT-STRUCTURE.md     # 본 문서 (구조·데이터 흐름)
├── awkward-pattern-rules.md # 어색한 패턴 룰 정의 (후처리/검수 참고)
├── intent-classification-design.md  # 의도 분류 설계
├── tone-dataset-examples.json       # 학습/평가용 예시 (natural_outputs, bad_outputs)
├── tone-converter-test-sentences.json  # 품질 검증용 테스트 문장 세트
├── tone-converter-evaluation-rubric.md # 결과 품질 평가 기준표
├── tone-3candidates-logic.md        # 3후보 생성 로직 설명
└── tone-rewrite-prompts.md           # LLM용 프롬프트 (참고)
```

- **실행**: `npm run dev` 후 브라우저에서 http://localhost:3000 → index.html이 tone-converter.html로 이동.
- **실행 진입점**: `tone-converter.html` (스크립트는 동일 파일 내 인라인).
- **설정**: `tone-mode-config.js`가 `MODES`, `MODE_CONFIG`, `LENGTH_MAP`을 전역 노출.

---

## 2. 데이터 흐름 (전체)

```mermaid
flowchart LR
  subgraph input [입력 처리]
    A[원문 텍스트]
    B[normalizeWhitespace]
    C[parseMessage]
  end
  subgraph analysis [의도/감정 분석]
    D[classifyIntent]
    E[extractNuance]
    F[extractMeaning]
    G[extractSlots]
  end
  subgraph rules [모드별 규칙]
    H[getModeConfig]
    I[MODE_CONFIG]
  end
  subgraph candidates [후보 생성]
    J[rewriteByMode]
    K[rewriteForFriend/Child/Senior]
    L[ensureThreeCandidates]
  end
  subgraph eval [후보 평가]
    M[scoreCandidate]
    N[selectBest]
  end
  subgraph review [후처리 검수]
    O[runReview]
  end
  subgraph output [최종 결과]
    P[transformText]
    Q[results + bestEvaluation + review]
  end

  A --> B --> C
  C --> D
  C --> E
  D --> F
  D --> G
  H --> I
  C --> J
  J --> K
  K --> L
  L --> M
  M --> N
  N --> P
  P --> O
  O --> Q
```

- **입력**: 원문 → 정규화 → `parseMessage`(의도·뉘앙스·의미·슬롯).
- **분석**: `classifyIntent`(의도+확신), `extractNuance`(감정 태그), `extractMeaning`/`extractSlots`(의미·슬롯).
- **규칙**: `getModeConfig(mode)`로 `MODE_CONFIG` 참조.
- **후보**: `rewriteByMode` → 모드별 rewrite → `ensureThreeCandidates`로 최대 3개.
- **평가**: `scoreCandidate`(의미·대상적합·자연스러움) → `selectBest`로 추천 1개.
- **검수**: `runReview(bestText, mode)`로 자연스러움 이슈 탐지.
- **출력**: `transformText`가 `{ results, bestEvaluation, review }` 반환.

---

## 3. 레이어별 책임과 함수 매핑

### 3.1 입력 처리

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 원문 수집 | UI (sourceInput) | textarea 값 |
| 공백 정규화 | `normalizeWhitespace(text)` | 연속 공백·줄바꿈 정리 |
| 공격적 표현 완화 | `softenAggression(text)` | 욕·과격 표현 치환 (재작성 전) |
| 한 번에 파싱 | `parseMessage(text, scenarioHint)` | 의도·뉘앙스·의미·슬롯 통합 반환 |

**출력**: `{ meaning, intent, confidence, nuance, slots, raw }`

---

### 3.2 의도·감정 분석

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 의도 분류 | `classifyIntent(text, scenarioHint)` | 규칙 기반 점수 → intent, confidence. 확신 낮으면 scenarioHint 사용 |
| 의도 하위 호환 | `intentFromScenarioAndText(scenario, text)` | classifyIntent의 intent만 반환 |
| 감정·뉘앙스 | `extractNuance(text)` | urgent, friendly, sorry, frustrated, cautionary, polite, neutral |
| 뉘앙스 보조 | `hasNuance(parsed, tag)` | parsed.nuance에 tag 포함 여부 |
| 의미 추출 | `extractMeaning(text, intent)` | topic, action, time, reason 등 |
| 슬롯 추출 | `extractSlots(text, intent)` | deadline, action, target, reason 등 |

**상수**: `INTENT_LABELS`, `NUANCE_LABELS`, `CONFIDENCE_THRESHOLD`

---

### 3.3 모드별 규칙 관리

| 책임 | 위치 | 설명 |
|------|------|------|
| 모드 목록·라벨 | `tone-mode-config.js` → MODES | friend, child, senior |
| 모드별 설정 | `tone-mode-config.js` → MODE_CONFIG | formality, avoid, prefer, endings, templates, easyWord 등 |
| 길이 매핑 | `tone-mode-config.js` → LENGTH_MAP | short/normal/detailed → 0/1/2 |
| 설정 조회 | `getModeConfig(mode)` (HTML 내) | MODE_CONFIG[mode] 또는 폴백 객체 반환 |

**확장**: 새 모드 추가 시 MODES·MODE_CONFIG에 항목 추가 후 `rewriteByMode`에 분기 추가.

---

### 3.4 후보 생성

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 모드 분기 | `rewriteByMode(parsed, mode, options)` | friend / child / senior에 따라 해당 rewrite 호출 |
| 친구 모드 | `rewriteForFriend(parsed, options)` | 의도별 템플릿·엔딩, 뉘앙스 반영. 실패 시 friendToneTransform |
| 아이 모드 | `rewriteForChild(parsed, options)` | easyWord 치환, 의도별 템플릿. 실패 시 childToneTransform |
| 상사 모드 | `rewriteForSenior(parsed, options)` | 의도별 템플릿·엔딩. complaint는 politeRephraseForSenior |
| 폴백 변환 | `friendToneTransform`, `childToneTransform`, `seniorToneTransform` | 템플릿 매칭 실패 시 문장 단위 변환 |
| 3개 확보 | `ensureThreeCandidates(parsed, mode, options)` | rewrite 결과 + length 변형으로 최대 3개, 중복 제거 |

**보조**: `hasRequestVerbInText`, `hasHarshOrAngryTone`, `toSeniorPolite`, `politeRephraseForSenior`, `splitSentences`, `joinSentences`

---

### 3.5 후보 평가

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 단일 후보 점수 | `scoreCandidate(text, parsed, mode, options)` | 의미 유지·대상 적합·자연스러움 점수 + reasons 반환 |
| 추천 선택 | `selectBest(candidates, parsed, mode, options)` | evaluations 배열과 bestIndex 반환 |

**출력**: `scoreCandidate` → `{ total, criteria: { meaningPreservation, targetMatch, naturalness }, reasons }`  
**출력**: `selectBest` → `{ bestIndex, evaluations }`

---

### 3.6 후처리 검수

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 자연스러움 점검 | `runReview(text, mode)` | 감사+부탁 반복, 문어체, 번역투, 모드별 존댓말/반말·어휘 잔재 탐지 |

**출력**: `{ issues: [{ type, message }], passed: boolean }`  
**확장**: [awkward-pattern-rules.md](awkward-pattern-rules.md)의 룰을 REVIEW_RULES 배열로 옮겨 순회하면 됨.

---

### 3.7 최종 결과 반환

| 책임 | 함수/위치 | 설명 |
|------|-----------|------|
| 파이프라인 진입 | `transformText(text, options)` | parseMessage → ensureThreeCandidates → selectBest → runReview(best) |
| 재실행(옵션 변경) | `runTransformWithOptions(text, opts)` | length/strength 등만 바꿔 다시 transformText 호출 |
| UI 렌더링 | `renderResults(source, data)` | results 카드, 선택 이유, 자연스러움 점검, 비교 영역, 재생성 버튼 |

**반환**: `{ results: [{ id, text, isBest }], bestEvaluation, review }`

---

## 4. 데이터 구조 요약

| 단계 | 입력 | 출력 |
|------|------|------|
| parseMessage | (text, scenarioHint) | { meaning, intent, confidence, nuance, slots, raw } |
| classifyIntent | (text, scenarioHint) | { intent, confidence } |
| extractNuance | (text) | string[] (태그) |
| rewriteByMode | (parsed, mode, options) | string[] (후보 문장들) |
| ensureThreeCandidates | (parsed, mode, options) | string[] (최대 3개) |
| scoreCandidate | (text, parsed, mode, options) | { total, criteria, reasons } |
| selectBest | (candidates, parsed, mode, options) | { bestIndex, evaluations } |
| runReview | (text, mode) | { issues, passed } |
| transformText | (text, options) | { results, bestEvaluation, review } |

---

## 5. 확장 포인트

- **새 모드 추가**: [tone-mode-config.js](tone-mode-config.js)에 MODES·MODE_CONFIG 항목 추가 → [tone-converter.html](tone-converter.html)의 `rewriteByMode`·`getModeConfig` 폴백·UI 모드 탭에 반영.
- **새 의도 추가**: `classifyIntent`에 점수 규칙 추가 → `extractMeaning`/`extractSlots`/`rewriteFor*`에 해당 intent 분기 추가. 필요 시 [intent-classification-design.md](intent-classification-design.md) 업데이트.
- **새 뉘앙스 추가**: `extractNuance`에 패턴 추가, `NUANCE_LABELS` 갱신 → `rewriteFor*`에서 `hasNuance(parsed, tag)`로 분기.
- **후처리 검수 룰 추가**: [awkward-pattern-rules.md](awkward-pattern-rules.md) 형식으로 룰 추가 → `runReview` 내부에 규칙 추가하거나 REVIEW_RULES 배열로 분리해 순회.

---

## 6. 권장 폴더/모듈 구조 (리팩터 시)

유지보수·테스트를 위해 JS를 역할별로 나누는 경우 아래처럼 분리할 수 있다.

```
c:\card 실습\
├── index.html                 # 최소 마크업, 스크립트 로드만
├── css/
│   └── app.css                # 스타일 분리 (선택)
├── js/
│   ├── main.js                # 진입점: transform 버튼 → transformText → renderResults
│   ├── input.js               # normalizeWhitespace, softenAggression, parseMessage
│   ├── analysis.js            # classifyIntent, extractNuance, extractMeaning, extractSlots, hasNuance
│   ├── config.js              # getModeConfig (또는 tone-mode-config.js 유지)
│   ├── rewrite.js             # rewriteByMode, rewriteForFriend/Child/Senior, *ToneTransform, ensureThreeCandidates
│   ├── evaluation.js          # scoreCandidate, selectBest
│   ├── review.js              # runReview (추후 REVIEW_RULES 로드)
│   └── ui.js                  # renderResults, 카운터·모드·칩·재생성 버튼 이벤트
├── tone-mode-config.js        # 그대로 유지 (MODES, MODE_CONFIG, LENGTH_MAP)
├── data/
│   ├── tone-dataset-examples.json
│   └── tone-converter-test-sentences.json
└── docs/
    ├── awkward-pattern-rules.md
    ├── intent-classification-design.md
    ├── tone-converter-evaluation-rubric.md
    └── PROJECT-STRUCTURE.md (본 문서)
```

- **의존성**: main → input, analysis, config, rewrite, evaluation, review, ui. rewrite → config, analysis. evaluation → config, analysis. review → (규칙만 참조).
- **테스트**: analysis.js, evaluation.js, review.js는 입력/출력이 명확해 단위 테스트하기 좋음.

현재는 단일 HTML로 동작하므로, 위 구조는 **추후 모듈 분리 시** 적용하면 된다.

---

## 7. 요약

- **입력**: 원문 → 정규화·완화 → **parseMessage**로 한 번에 의도·뉘앙스·의미·슬롯 생성.
- **의도/감정**: **classifyIntent**(규칙+확신), **extractNuance**·**extractMeaning**·**extractSlots**로 분석.
- **모드 규칙**: **tone-mode-config.js**에서 **getModeConfig**로 조회.
- **후보 생성**: **rewriteByMode** → 모드별 rewrite → **ensureThreeCandidates**로 최대 3개.
- **후보 평가**: **scoreCandidate** → **selectBest**로 추천 1개 + 선택 이유.
- **후처리 검수**: **runReview**로 자연스러움 이슈 탐지.
- **최종 결과**: **transformText**가 results·bestEvaluation·review를 묶어 반환하고, **renderResults**가 UI에 반영.

이 순서와 책임 분리를 기준으로 수정·확장하면 유지보수와 확장성이 유지된다.
