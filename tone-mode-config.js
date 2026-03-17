/**
 * 말투 변환기 - 모드별 말투 규칙 설정
 *
 * [구조 설계]
 * - MODES: 모드 ID → 표시 이름 (UI·결과 표시용)
 * - MODE_CONFIG[mode]: 각 모드별 말투 규칙
 *   - formality: 'none' | 'low' | 'medium' | 'high'  (높임 정도)
 *   - lengthTendency: 'short' | 'medium' | 'long' | 'flexible'  (문장 길이 성향)
 *   - vocabLevel: 'casual' | 'everyday' | 'formal' | 'simple'  (어휘 난이도)
 *   - emotionStyle: 'open' | 'reserved' | 'gentle' | 'neutral'  (감정 표현 방식)
 *   - detailLevel: 'minimal' | 'moderate' | 'detailed' | 'flexible'  (설명 자세함)
 *   - avoid: string[]  (피해야 할 표현)
 *   - prefer: string[]  (추천 표현 패턴)
 *   - endings: { request?, late?, thanks?, apology?, ... }  (의도별 종결 표현)
 *   - templates: { intent키: string[] }  (의도별 추천 문장 목록)
 *   - easyWord?: { 단어: 쉬운대체 }  (어린이 등 어휘 치환)
 *   - vocabMap?: {}  (추가 어휘 치환)
 *
 * 새 모드 추가: 1) MODES에 이름 추가  2) MODE_CONFIG에 동일 키로 설정 추가  3) rewriteByMode에 분기 추가
 */
const MODES = {
  friend: '친한 친구',
  child: '어린 아이',
  senior: '교수님·상사'
};

const MODE_CONFIG = {
  friend: {
    formality: 'none',
    lengthTendency: 'short',
    vocabLevel: 'casual',
    emotionStyle: 'open',
    detailLevel: 'minimal',
    avoid: ['습니다', '해주세요', '감사합니다', '부탁드립니다', '주시면', '해 주세요'],
    prefer: ['해', '해줘', '~거든', '~잖아', '~ㄴ데', '~할 거 같아', '~할 듯', '~어', '~야'],
    endings: {
      request: '해줘',
      requestSoft: '해줄 수 있어?',
      late: '늦을 듯',
      lateWithReason: '때문에 좀 늦을 거 같아',
      thanks: '고마워',
      apology: '미안해'
    },
    templates: {
      lateness_notice: ['나 오늘 좀 늦을 듯', '오늘 좀 늦을 거 같아', '나 오늘 조금 늦을 것 같아', '오늘 일정이 밀려서 좀 늦어', '조금 늦을 것 같아'],
      lateness_meeting: ['오늘 회의 있어서 좀 늦을 듯', '오늘 회의 때문에 좀 늦을 거 같아', '회의 때문에 10분쯤 늦을 듯'],
      request: ['그거 한 번만 해줄 수 있어?', '그거 부탁해', '그거 해줘', '시간 되면 해줘', '가능하면 한 번만 해줘'],
      thanks: ['고마워', '고마움', '덕분이야', '진짜 도움 됐어', '너 덕분이야'],
      apology: ['미안해', '미안', '내가 잘못했어', '그거 내 실수야', '미안. 다음엔 조심할게'],
      complaint: ['과제가 진짜 많다', '수업이 많아서 힘들어', '좀 힘들다', '과제 진짜 많아']
    },
    vocabMap: {}
  },

  child: {
    formality: 'none',
    lengthTendency: 'short',
    vocabLevel: 'simple',
    emotionStyle: 'gentle',
    detailLevel: 'moderate',
    avoid: ['위험', '손상', '제출', '검토', '주의', '감염', '사고', '진행', '협조', '확인'],
    prefer: ['다칠 수 있어', '조심', '여기 있자', '아프니까', '한번 보다', '같이 보다'],
    easyWord: {
      위험: '다칠 수 있어',
      손상: '다치다',
      제출: '내다',
      검토: '한번 보다',
      주의: '조심',
      감염: '병 옮다',
      사고: '다치는 일',
      확인: '같이 보다',
      진행: '해 나가다',
      협조: '도와주다'
    },
    templates: {
      warning: ['거기는 다칠 수 있어. 여기 있어야 해.', '조심해야 해. 안 그러면 아파.', '그쪽은 아프니까 가지 마. 여기 있자.'],
      lateness_notice: ['나 좀 늦을 것 같아.', '조금 늦을 거야.'],
      request: ['그거 해 주면 좋겠어.', '그거 해 줘.', '가능하면 해 줘.'],
      thanks: ['고마워.', '고마워! 다음에 또 도와줘.'],
      apology: ['미안해.', '미안해. 다음엔 조심할게.']
    },
    endings: {
      warning: '조심해야 해.',
      warningDetail: '여기 있자.'
    }
  },

  senior: {
    formality: 'high',
    lengthTendency: 'medium',
    vocabLevel: 'formal',
    emotionStyle: 'reserved',
    detailLevel: 'moderate',
    avoid: ['해', '야', '거든', '해줘', '반말', '니', '너'],
    prefer: ['해 주시면 감사드리겠습니다', '부탁드립니다', '말씀드립니다', '감사드립니다', '죄송합니다'],
    endings: {
      request: ' 주시면 감사드리겠습니다.',
      requestWithDeadline: ' 주시면 감사드리겠습니다.',
      requestOptional: '가능하시다면',
      late: '도착이 조금 늦을 것 같습니다.',
      lateWithReason: '수업이 늦게 끝나 도착이 늦어질 것 같습니다.',
      lateApology: ' 늦게 되어 죄송합니다.',
      apology: '죄송합니다.',
      thanks: '감사드립니다.',
      report: '말씀드립니다.'
    },
    templates: {
      lateness_short: ['일정이 늦어져서 연락드립니다.', '도착이 다소 늦어질 것 같습니다.', '조금 늦을 것 같습니다.'],
      lateness_with_reason: ['수업이 늦게 끝나 도착이 늦어질 것 같습니다.', '수업이 늦게 끝나 늦을 것 같습니다.', '일정이 밀려 도착이 늦어질 것 같습니다.'],
      report: ['진행한 내용 말씀드립니다.', '상황 정리해서 말씀드립니다.', '보고드립니다.'],
      apology: ['죄송합니다.', '늦어서 죄송합니다.', '불편을 드려 죄송합니다. 앞으로 주의하겠습니다.'],
      thanks: ['도움 주셔서 감사드립니다.', '감사드립니다.', '도와 주셔서 감사합니다.'],
      warning: ['해당 부분 유의 부탁드립니다.', '그 부분만 주의해 주시면 됩니다.'],
      refusal: ['현재 상황상 어려울 것 같습니다. 양해 부탁드립니다.', '지금은 어렵습니다. 양해 부탁드립니다.']
    },
    vocabMap: {}
  }
};

// 옵션(length)에 따른 기본값 매핑
const LENGTH_MAP = { short: 0, normal: 1, detailed: 2 };

if (typeof window !== 'undefined') {
  window.MODES = MODES;
  window.MODE_CONFIG = MODE_CONFIG;
  window.LENGTH_MAP = LENGTH_MAP;
}
