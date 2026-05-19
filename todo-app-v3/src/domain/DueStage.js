// ============================================================================
// DueStage — "마감이 얼마나 임박했는가" 단계 계산
// ============================================================================
// 이 모듈의 역할은 단 하나입니다: 마감 시각(dueAt)과 "지금 시각"을 입력받아,
// 화면에서 보여 줄 단계 이름을 돌려주기.
//
// 단계 정의:
//   'none'    : 마감일 없음
//   'far'     : D-7 초과 (먼 미래)         — 강조 없음
//   'soon'    : D-3 이내 (3일 안에 마감)   — 노랑 강조 + ⏰ 아이콘
//   'today'   : 오늘 안에 마감             — 주황 강조 + 🔥 아이콘
//   'overdue' : 이미 지난 마감             — 빨강 강조 + ⚠️ 아이콘
//
// 색깔만으로 구분하면 색맹/색약 사용자가 헷갈리므로, 아이콘을 함께 제공합니다.
// (Plan FR-08: 색맹 대응 아이콘 병행 표기)
//
// 이 모듈은 순수 함수만 들어 있습니다 — 같은 입력이면 항상 같은 결과를 돌려주고,
// 외부에 어떤 영향도 주지 않습니다(side effect 없음).
// ============================================================================


/**
 * 마감 단계의 가능한 값들.
 * @typedef {'none' | 'far' | 'soon' | 'today' | 'overdue'} DueStage
 */


// 각 단계의 경계값 (단위: 밀리초)
// "오늘"은 "달력의 오늘 날짜"를 기준으로 계산하므로 따로 처리합니다.
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SOON_THRESHOLD_DAYS = 3;   // D-3 이내면 'soon'
const FAR_THRESHOLD_DAYS  = 7;   // D-7 초과면 'far'


/**
 * 마감 단계를 계산합니다.
 *
 * @param {string|null|undefined} dueAtIso - 마감 시각 (ISO 문자열) 또는 null
 * @param {Date} [now=new Date()] - 기준 시각 (테스트할 때 주입 가능)
 * @returns {DueStage}
 *
 * 사용 예:
 *   calculateDueStage('2026-05-17T18:00:00Z')  // → 'today' (오늘이 2026-05-17이면)
 *   calculateDueStage(null)                    // → 'none'
 *
 * 동작 규칙:
 *   1) dueAt이 없으면 'none'.
 *   2) dueAt이 "지금"보다 과거면 'overdue'.
 *   3) dueAt이 "오늘 날짜(자정~다음날 자정)" 안에 있으면 'today'.
 *   4) (dueAt - 지금)이 3일 이내면 'soon'.
 *   5) (dueAt - 지금)이 7일 초과면 'far'.
 *   6) 그 사이(3~7일)는 'soon'으로 묶지 않고 'far'로 처리합니다.
 *      (UI에서 굳이 노란 강조가 필요 없는 구간)
 */
export function calculateDueStage(dueAtIso, now = new Date()) {
  // 1) 마감일 없음
  if (dueAtIso === null || dueAtIso === undefined || dueAtIso === '') {
    return 'none';
  }

  const dueDate = new Date(dueAtIso);
  // 잘못된 문자열이 들어오면 안전하게 'none'으로 처리
  // (도메인 레이어는 절대 예외를 화면까지 던지지 않는 게 좋음)
  if (Number.isNaN(dueDate.getTime())) {
    return 'none';
  }

  // 2) 이미 지난 마감
  if (dueDate.getTime() < now.getTime()) {
    return 'overdue';
  }

  // 3) "오늘 안"의 마감인지 확인
  //    (now의 0시 0분 0초 ~ 다음날 0시 0분 0초 사이)
  if (isSameLocalDay(dueDate, now)) {
    return 'today';
  }

  // 4) (마감 - 지금) 차이를 일 단위로 계산
  const diffMs = dueDate.getTime() - now.getTime();
  const diffDays = diffMs / ONE_DAY_MS;

  if (diffDays <= SOON_THRESHOLD_DAYS) {
    return 'soon';
  }

  // 5) 7일 이상 멀리 있으면 'far' (강조 없음)
  if (diffDays > FAR_THRESHOLD_DAYS) {
    return 'far';
  }

  // 6) 4~7일 사이 — 디자인상 강조 안 함 ('far'와 동일 처리)
  return 'far';
}


/**
 * 두 Date가 "사람 기준 같은 날"인지 확인합니다.
 *
 * 단순히 시간 차이로 24시간 이내인지 보면 안 됩니다.
 * 예) 오늘 23:00에 보고 있을 때, 내일 00:30 마감은 "내일"이지 "오늘"이 아님.
 *
 * 이 함수는 로컬 시간 기준(브라우저가 보고 있는 사용자 시간대)으로
 * 연/월/일이 모두 같은지를 비교합니다.
 */
function isSameLocalDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth()    === b.getMonth() &&
    a.getDate()     === b.getDate()
  );
}


/**
 * 단계 → 화면에 보여 줄 한국어 라벨 + 아이콘 매핑.
 *
 * 화면 레이어(presentation)가 이 사전을 보고 카드에 라벨과 아이콘을 함께
 * 표시합니다. 색맹/색약 사용자도 아이콘으로 구분할 수 있도록 색과 아이콘을
 * 항상 짝지어 사용합니다.
 */
export const DUE_STAGE_DISPLAY = {
  none: {
    label: '마감 없음',
    icon: '',
    // CSS 클래스 (styles.css에 정의)
    className: 'stage-none'
  },
  far: {
    label: '여유 있음',
    icon: '',
    className: 'stage-far'
  },
  soon: {
    label: 'D-3',
    icon: '⏰',
    className: 'stage-soon'   // 노랑 강조
  },
  today: {
    label: '오늘',
    icon: '🔥',
    className: 'stage-today'  // 주황 강조
  },
  overdue: {
    label: '지남',
    icon: '⚠️',
    className: 'stage-overdue'// 빨강 강조
  }
};


/**
 * 단계 → 정렬 우선순위.
 *
 * 화면에 카드를 정렬할 때 "급한 것부터" 보여 주기 위해 사용합니다.
 *   1: overdue  (가장 위)
 *   2: today
 *   3: soon
 *   4: far
 *   5: none     (가장 아래)
 *
 * @param {DueStage} stage
 * @returns {number}
 */
export function dueStageSortOrder(stage) {
  const order = {
    overdue: 1,
    today:   2,
    soon:    3,
    far:     4,
    none:    5
  };
  return order[stage] ?? 99;
}
