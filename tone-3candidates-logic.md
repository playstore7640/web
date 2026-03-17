# 3후보 생성·평가·선택 로직 설계

## 1. 흐름 개요

```
[원문 + 모드 + 옵션]
        │
        ▼
  parseMessage(text, scenarioHint)  →  parsed
        │
        ▼
  ensureThreeCandidates(parsed, mode, options)  →  string[3]
  (같은 의미, 서로 다른 표현의 후보 최대 3개)
        │
        ▼
  각 후보에 대해 scoreCandidate(text, parsed, mode, options)  →  점수
        │
        ▼
  selectBest(candidates, parsed, mode, options)  →  bestIndex (0~2)
        │
        ▼
  showAllCandidates ? [후보1, 후보2, 후보3] + best 표시  :  [후보[bestIndex]] 만 반환
```

## 2. 3개 후보 확보 (ensureThreeCandidates)

- **입력**: parsed, mode, options  
- **출력**: 길이 3인 문자열 배열 (같은 의미, 서로 다른 표현)

**절차**

1. `rewriteByMode(parsed, mode, options)` 호출 → 현재처럼 1~3개 배열 획득.
2. 중복 제거 후 순서 유지.
3. 개수가 3개 미만이면 부족한 만큼 **추가 변형** 생성:
   - 같은 parsed·mode로 **다른 length 옵션**(short / normal / detailed)으로 재작성해 다른 문장 생성.
   - 또는 fallback 변환(`friendToneTransform` 등)에 length를 바꿔 넣어 추가 후보 생성.
4. 최종적으로 **최대 3개**만 반환 (우선순위: 기존 배열 순서 → 추가 변형).

## 3. 후보별 점수 (scoreCandidate)

- **입력**: 후보 문장 text, parsed, mode, options  
- **출력**: 0~100 점수 (높을수록 좋음)

**평가 기준 (요구사항 3가지 반영)**

| 기준 | 가중치 | 계산 방식 (규칙 기반) |
|------|--------|------------------------|
| **의미 유지** | 40 | parsed.meaning / slots 에 있는 핵심어(이유, 행동, 대상, 기한 등)가 text에 포함된 비율. 빠진 핵심어가 많으면 감점. |
| **대상 적합성** | 35 | MODE_CONFIG[mode].avoid 가 포함되면 감점, .prefer / .endings 가 적절히 쓰이면 가산. (반말/존댓말 일치 여부 포함) |
| **자연스러움** | 25 | 문장 길이 적정(너무 짧지/길지 않음), 같은 정중어/어미 반복("감사드립니다. 부탁드립니다") 감점, 번역투 패턴 감점 |

**합산**: `score = meaningScore * 0.4 + targetScore * 0.35 + naturalScore * 0.25` (각 0~100 정규화).

## 4. 최종 선택 (selectBest)

- **입력**: candidates (길이 3), parsed, mode, options  
- **출력**: 최고 점수 후보의 인덱스 (0, 1, 2)

동점이면 앞쪽 인덱스 우선 (이미 의도 순으로 정렬된 배열을 유지).

## 5. 사용자 옵션 (후보 3개 모두 보기)

- **옵션명**: `showAllCandidates` (예: 체크박스 "후보 3개 모두 보기")
- **true**: 변환 결과로 3개 모두 반환하고, 그중 `bestIndex`에 해당하는 항목에 `isBest: true` 또는 라벨 "추천" 표시.
- **false**: 최고 점수 1개만 반환 (기존과 동일한 단일 결과).

## 6. 데이터 구조

**transformText 반환**

- `showAllCandidates === false`:  
  `[{ id: 'v1', text: '...' }]` (최적 1개)
- `showAllCandidates === true`:  
  `[{ id: 'v1', text: '...', isBest: true }, { id: 'v2', text: '...', isBest: false }, { id: 'v3', text: '...', isBest: false }]`

UI에서는 `isBest`인 항목에 "추천" 뱃지, 나머지는 "대안 2", "대안 3" 등으로 표시.
