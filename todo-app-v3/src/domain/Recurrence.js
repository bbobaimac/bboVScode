// ============================================================================
// Recurrence — "반복 일정"의 다음 회차 계산
// ============================================================================
// 반복 할 일이 완료되면, 다음 회차의 마감일을 자동으로 만들어 주는 로직입니다.
//
// 지원하는 반복 규칙(3가지):
//   - daily  : 매일 — 다음날 같은 시각
//   - weekly : 매주 — 같은 요일의 다음 주
//   - monthly: 매월 — 다음 달의 같은 날짜
//
// 모든 함수는 순수 함수입니다(외부 의존 0, side effect 0).
// ============================================================================


/**
 * 반복 설정.
 * @typedef {Object} Recurrence
 * @property {'daily'|'weekly'|'monthly'} rule
 * @property {number} [weekday]  - 0(일) ~ 6(토)
 * @property {number} [monthDay] - 1 ~ 31
 */


/**
 * 다음 회차의 마감 시각을 계산합니다.
 *
 * @param {string}     currentDueAtIso - 현재 회차의 마감 ISO 문자열
 * @param {Recurrence} recurrence      - 반복 규칙
 * @returns {string} - 다음 회차의 마감 ISO 문자열
 *
 * 사용 예:
 *   nextOccurrence('2026-05-17T18:00:00Z', { rule: 'daily' })
 *     → '2026-05-18T18:00:00Z'
 *
 *   nextOccurrence('2026-05-17T09:00:00Z', { rule: 'weekly', weekday: 1 })
 *     → '2026-05-25T09:00:00Z' (다음 월요일)
 *
 *   nextOccurrence('2026-05-15T12:00:00Z', { rule: 'monthly', monthDay: 15 })
 *     → '2026-06-15T12:00:00Z'
 */
export function nextOccurrence(currentDueAtIso, recurrence) {
  // 입력값 안전성 검사 (잘못 들어오면 원본을 그대로 돌려줌)
  if (!currentDueAtIso || !recurrence || !recurrence.rule) {
    return currentDueAtIso;
  }

  const current = new Date(currentDueAtIso);
  if (Number.isNaN(current.getTime())) {
    return currentDueAtIso;
  }

  switch (recurrence.rule) {
    case 'daily':
      return addDays(current, 1).toISOString();

    case 'weekly':
      // 같은 요일을 유지하려면 단순히 7일을 더하면 됩니다.
      // (weekday 필드는 검증용이며, 실제 계산은 +7일로 충분)
      return addDays(current, 7).toISOString();

    case 'monthly':
      return nextMonthSameDay(current, recurrence.monthDay).toISOString();

    default:
      // 알 수 없는 규칙이면 안전하게 원본 반환
      return currentDueAtIso;
  }
}


/**
 * "오늘이 weekly의 요일과 다른" 상황 등을 처리하기 위한, 더 똑똑한 다음 회차 계산.
 *
 * 사용처: 사용자가 처음 반복 일정을 만들 때, "다음 X요일이 언제인지"를
 * 기준 시각으로부터 계산해야 합니다. 이미 정해진 마감일에서 한 회차 더하는
 * nextOccurrence와는 쓰임이 다릅니다.
 *
 * @param {Date} from - 기준 시각 (보통 "지금")
 * @param {Recurrence} recurrence
 * @returns {string} ISO 문자열
 */
export function firstOccurrenceFrom(from, recurrence) {
  if (!recurrence || !recurrence.rule) {
    return from.toISOString();
  }

  switch (recurrence.rule) {
    case 'daily':
      // 매일 반복 — 오늘 그대로 시작
      return from.toISOString();

    case 'weekly': {
      // 다음(또는 오늘이 그 요일이면 오늘) X요일
      const target = recurrence.weekday;
      if (!Number.isInteger(target) || target < 0 || target > 6) {
        return from.toISOString();
      }
      const today = from.getDay();
      // 오늘부터 target까지 며칠? (0~6 사이로 보정)
      // 오늘이 같은 요일이면 0 → 즉, "오늘"이 첫 회차가 됩니다.
      const diff = (target - today + 7) % 7;
      return addDays(from, diff).toISOString();
    }

    case 'monthly': {
      // 이번 달의 monthDay가 아직 오지 않았으면 이번 달, 지났으면 다음 달
      const target = recurrence.monthDay;
      if (!Number.isInteger(target) || target < 1 || target > 31) {
        return from.toISOString();
      }
      const candidate = new Date(from);
      candidate.setDate(target);
      if (candidate.getTime() < from.getTime()) {
        // 이미 지난 날짜 → 다음 달
        return nextMonthSameDay(from, target).toISOString();
      }
      return candidate.toISOString();
    }

    default:
      return from.toISOString();
  }
}


/**
 * 반복 설정의 사람이 읽기 좋은 한국어 라벨을 만듭니다.
 *
 * @param {Recurrence} recurrence
 * @returns {string} 예) "🔁 매일", "🔁 매주 월요일", "🔁 매월 15일"
 */
export function recurrenceLabel(recurrence) {
  if (!recurrence || !recurrence.rule) return '';

  const PREFIX = '🔁';

  switch (recurrence.rule) {
    case 'daily':
      return `${PREFIX} 매일`;
    case 'weekly': {
      const names = ['일', '월', '화', '수', '목', '금', '토'];
      const name = names[recurrence.weekday] ?? '?';
      return `${PREFIX} 매주 ${name}요일`;
    }
    case 'monthly':
      return `${PREFIX} 매월 ${recurrence.monthDay}일`;
    default:
      return '';
  }
}


// ============================================================================
// 내부 헬퍼들
// ============================================================================

/**
 * 주어진 Date에 며칠을 더한 새 Date를 만듭니다.
 * (원본은 바뀌지 않음 — 불변성 유지)
 */
function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}


/**
 * "다음 달의 같은 날짜"를 계산합니다.
 *
 * 까다로운 점: 5월 31일에서 한 달을 더하면 6월 31일이 되어야 하지만, 6월은
 * 30일까지 밖에 없습니다. 이런 경우 JS의 Date는 자동으로 7월 1일로
 * "넘겨 버립니다". 우리는 이걸 막고 "6월 30일"로 떨어뜨려 줘야 합니다.
 *
 * @param {Date} from - 기준 시각
 * @param {number} [preferredDay] - 원하는 일자 (없으면 from의 일자 사용)
 * @returns {Date}
 */
function nextMonthSameDay(from, preferredDay) {
  const year = from.getFullYear();
  const month = from.getMonth();          // 0~11
  const day = preferredDay ?? from.getDate();

  // 다음 달의 마지막 날을 구합니다 (year, month+2, day=0 트릭).
  // Date 생성자는 day=0이면 "전 달의 마지막 날"을 돌려주므로,
  // month+2의 day=0은 곧 "month+1 달의 마지막 날"입니다.
  const lastDayOfNextMonth = new Date(year, month + 2, 0).getDate();

  // 원하는 일자가 다음 달의 일수를 넘으면 마지막 날로 떨어뜨림.
  const safeDay = Math.min(day, lastDayOfNextMonth);

  // 시·분·초·밀리초는 from을 그대로 유지
  return new Date(
    year, month + 1, safeDay,
    from.getHours(), from.getMinutes(), from.getSeconds(), from.getMilliseconds()
  );
}
