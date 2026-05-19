// ============================================================================
// NaturalDate — 한국어 자연어를 마감 시각으로 바꾸는 파서
// ============================================================================
// 이 파일은 todo-app-v3의 핵심 기능입니다. 사용자가 "내일 오후 6시 회의"
// 같은 문장을 입력하면, 그중 시간 부분만 골라내 ISO 8601 시각으로 바꿔
// 줍니다.
//
// Plan FR-04의 "핵심 10개 패턴":
//   1) 오늘
//   2) 내일
//   3) 모레
//   4) 이번 주 X요일
//   5) 다음 주 X요일
//   6) N일 뒤 / N일 후
//   7) N시간 뒤 / N시간 후
//   8) 오후 N시 / 오전 N시
//   9) 오전/오후 N시 반
//  10) N월 N일
//
// 동작 방식:
//   1) 입력 문자열에서 "날짜 표현"과 "시각 표현"을 따로따로 찾습니다.
//   2) 날짜 표현이 없으면 "오늘"로 가정합니다.
//   3) 시각 표현이 없으면 "오전 9시"를 기본값으로 씁니다(아침 알람 느낌).
//   4) 두 결과를 합쳐 ISO 문자열을 만들어 돌려줍니다.
//   5) 아무것도 인식하지 못하면 null을 돌려줍니다(폴백 UI 유도).
//
// 모든 함수는 순수 함수입니다(외부 의존 0, side effect 0).
// ============================================================================


/**
 * 파싱 결과.
 * @typedef {Object} ParseResult
 * @property {string} iso - 결과 ISO 문자열 (UTC 기준)
 * @property {string} displayText - "내일 오후 6시" 같은 사람용 표기 (UI 미리보기)
 * @property {string} matched - 입력 중 실제로 매칭된 부분
 * @property {string} remaining - 시간 표현이 빠진 나머지 (할 일 본문이 됨)
 */


/**
 * 한국어 자연어 마감 표현을 파싱합니다.
 *
 * @param {string} input - 사용자 입력 (예: "내일 오후 6시 회의")
 * @param {Date}   [now=new Date()] - 기준 시각 (테스트 주입용)
 * @returns {ParseResult | null} 인식 실패 시 null
 *
 * 사용 예:
 *   parseNaturalDate("내일 오후 6시 회의")
 *     → { iso: '2026-05-18T09:00:00.000Z',  // (KST 18:00 → UTC 09:00)
 *         displayText: '내일 오후 6시',
 *         matched: '내일 오후 6시',
 *         remaining: '회의' }
 *
 *   parseNaturalDate("ㄱㄴㄷ")  → null
 */
export function parseNaturalDate(input, now = new Date()) {
  if (typeof input !== 'string' || input.trim() === '') {
    return null;
  }

  // 입력의 원본은 그대로 두고, 인식한 부분을 잘라 가면서 진행합니다.
  let remaining = input;

  // 1) 날짜 부분을 찾습니다.
  const dateMatch = findDatePart(remaining, now);
  if (dateMatch) {
    remaining = removeMatch(remaining, dateMatch.matched);
  }

  // 2) 시각 부분을 찾습니다.
  const timeMatch = findTimePart(remaining);
  if (timeMatch) {
    remaining = removeMatch(remaining, timeMatch.matched);
  }

  // 3) 둘 다 못 찾았으면 실패(폴백 UI를 띄울 신호)
  if (!dateMatch && !timeMatch) {
    return null;
  }

  // 4) 날짜와 시각을 합쳐 최종 Date 만들기
  //    - 날짜를 못 찾았으면 "오늘"로 가정 (now 기준)
  //    - 시각을 못 찾았으면 오전 9시(09:00)로 기본값
  //    - 예외: "N시간 뒤"는 이미 시각까지 들어 있으므로 덮어쓰지 않음
  //      (dateMatch.hasTime === true 로 표시)
  const dateBase = dateMatch ? dateMatch.date : startOfDay(now);

  const finalDate = new Date(dateBase);
  if (timeMatch) {
    // 사용자가 시각을 명시한 경우 → 그 값으로 덮어쓰기
    finalDate.setHours(timeMatch.hour);
    finalDate.setMinutes(timeMatch.minute);
  } else if (dateMatch && dateMatch.hasTime) {
    // "N시간 뒤" 같이 날짜 표현 자체에 시각이 녹아 있는 경우 → 유지
    // (아무것도 하지 않음)
  } else {
    // 날짜만 있고 시각이 없는 경우 → 오전 9시 기본값
    finalDate.setHours(9);
    finalDate.setMinutes(0);
  }
  finalDate.setSeconds(0);
  finalDate.setMilliseconds(0);

  // 5) 미리보기용 표시 문자열 만들기
  const displayParts = [];
  if (dateMatch)  displayParts.push(dateMatch.displayText);
  if (timeMatch)  displayParts.push(timeMatch.displayText);
  const displayText = displayParts.join(' ');

  // 6) "matched"는 원본 입력에서 인식한 전체 구간 (UI에서 strike-through 등에 사용)
  const matched = [
    dateMatch ? dateMatch.matched : '',
    timeMatch ? timeMatch.matched : ''
  ].filter(Boolean).join(' ');

  return {
    iso: finalDate.toISOString(),
    displayText,
    matched,
    remaining: remaining.trim()
  };
}


// ============================================================================
// 날짜 표현 찾기
// ============================================================================

/**
 * 입력 문자열에서 "날짜" 부분을 찾아냅니다.
 * 찾지 못하면 null.
 *
 * @returns {{ date: Date, matched: string, displayText: string } | null}
 */
function findDatePart(input, now) {
  // 패턴 1: 오늘
  if (/오늘/.test(input)) {
    return {
      date: startOfDay(now),
      matched: '오늘',
      displayText: '오늘'
    };
  }

  // 패턴 2: 내일
  if (/내일/.test(input)) {
    return {
      date: addDays(startOfDay(now), 1),
      matched: '내일',
      displayText: '내일'
    };
  }

  // 패턴 3: 모레
  if (/모레/.test(input)) {
    return {
      date: addDays(startOfDay(now), 2),
      matched: '모레',
      displayText: '모레'
    };
  }

  // 패턴 4·5: (이번 주 / 다음 주) X요일
  // 예) "이번 주 월요일", "다음 주 금요일"
  const weekdayMatch = input.match(/(이번\s*주|다음\s*주)\s*([월화수목금토일])요일/);
  if (weekdayMatch) {
    const isNextWeek = weekdayMatch[1].includes('다음');
    const targetWeekday = KOREAN_WEEKDAY_INDEX[weekdayMatch[2]];
    const date = weekdayOfWeek(now, targetWeekday, isNextWeek);
    return {
      date,
      matched: weekdayMatch[0],
      displayText: `${isNextWeek ? '다음 주' : '이번 주'} ${weekdayMatch[2]}요일`
    };
  }

  // 패턴 6: N일 뒤 / N일 후
  const daysAfter = input.match(/(\d+)\s*일\s*(뒤|후)/);
  if (daysAfter) {
    const n = parseInt(daysAfter[1], 10);
    return {
      date: addDays(startOfDay(now), n),
      matched: daysAfter[0],
      displayText: `${n}일 뒤`
    };
  }

  // 패턴 7: N시간 뒤 / N시간 후
  // (시각이 아니라 "지금부터 N시간 뒤"의 시각 자체)
  // 이 경우는 시각도 함께 정해지므로, 날짜+시각을 같이 반환합니다.
  // 메인 합치기 단계에서 시각을 9시로 덮어쓰지 않도록 hasTime 플래그를 켭니다.
  const hoursAfter = input.match(/(\d+)\s*시간\s*(뒤|후)/);
  if (hoursAfter) {
    const n = parseInt(hoursAfter[1], 10);
    const target = new Date(now);
    target.setHours(target.getHours() + n);
    // 분/초는 0으로 떨어뜨려 깔끔하게
    target.setMinutes(0);
    target.setSeconds(0);
    target.setMilliseconds(0);
    return {
      date: target,
      matched: hoursAfter[0],
      displayText: `${n}시간 뒤`,
      hasTime: true   // ← 시각이 이미 들어 있으니 기본값으로 덮지 말아라
    };
  }

  // 패턴 10: N월 N일
  const monthDay = input.match(/(\d{1,2})\s*월\s*(\d{1,2})\s*일/);
  if (monthDay) {
    const month = parseInt(monthDay[1], 10);   // 1~12
    const day   = parseInt(monthDay[2], 10);   // 1~31
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      // 올해의 그 날짜로 만들되, 이미 지난 날짜라면 내년으로 자동 보정
      let target = new Date(now.getFullYear(), month - 1, day);
      target = startOfDay(target);
      if (target.getTime() < startOfDay(now).getTime()) {
        target = new Date(now.getFullYear() + 1, month - 1, day);
        target = startOfDay(target);
      }
      return {
        date: target,
        matched: monthDay[0],
        displayText: `${month}월 ${day}일`
      };
    }
  }

  return null;
}


// ============================================================================
// 시각 표현 찾기
// ============================================================================

/**
 * 입력 문자열에서 "시각" 부분을 찾아냅니다.
 * 찾지 못하면 null.
 *
 * @returns {{ hour: number, minute: number, matched: string, displayText: string } | null}
 */
function findTimePart(input) {
  // 패턴 9: 오전/오후 N시 반 — "반"이 붙으면 :30
  const halfMatch = input.match(/(오전|오후)\s*(\d{1,2})\s*시\s*반/);
  if (halfMatch) {
    const meridiem = halfMatch[1];
    const rawHour  = parseInt(halfMatch[2], 10);
    const hour = toHour24(rawHour, meridiem);
    return {
      hour,
      minute: 30,
      matched: halfMatch[0],
      displayText: `${meridiem} ${rawHour}시 반`
    };
  }

  // 패턴 8: 오전/오후 N시
  const hourMatch = input.match(/(오전|오후)\s*(\d{1,2})\s*시/);
  if (hourMatch) {
    const meridiem = hourMatch[1];
    const rawHour  = parseInt(hourMatch[2], 10);
    const hour = toHour24(rawHour, meridiem);
    return {
      hour,
      minute: 0,
      matched: hourMatch[0],
      displayText: `${meridiem} ${rawHour}시`
    };
  }

  // (보너스) 그냥 "N시" 만 있는 경우 — 13시 이상이면 24시제로,
  // 12시 이하면 오전으로 가정. 이 패턴은 10개 핵심에는 없지만 흔한 입력이라
  // 친절히 받아 줍니다.
  const bareHour = input.match(/(\d{1,2})\s*시/);
  if (bareHour) {
    const h = parseInt(bareHour[1], 10);
    if (h >= 0 && h <= 23) {
      return {
        hour: h,
        minute: 0,
        matched: bareHour[0],
        displayText: h <= 12 ? `오전 ${h}시` : `오후 ${h - 12}시`
      };
    }
  }

  return null;
}


// ============================================================================
// 보조 함수들
// ============================================================================

const KOREAN_WEEKDAY_INDEX = {
  일: 0, 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6
};


/**
 * 12시간제 + 오전/오후 → 24시간제로 변환.
 *
 * 한국어 표현 규칙:
 *   - "오전 12시" = 자정(00:00)
 *   - "오후 12시" = 정오(12:00)
 *   - "오전 N시" (1~11) = N시
 *   - "오후 N시" (1~11) = N+12시
 *   - "오전/오후 N시" (13~23 같은 어색한 입력) = 그냥 N 그대로 사용 (자비)
 */
function toHour24(rawHour, meridiem) {
  // 입력이 13 이상이면 사용자가 이미 24시간제로 적은 것으로 보고 그대로
  if (rawHour >= 13 && rawHour <= 23) {
    return rawHour;
  }
  if (meridiem === '오전') {
    return rawHour === 12 ? 0 : rawHour;
  }
  if (meridiem === '오후') {
    return rawHour === 12 ? 12 : rawHour + 12;
  }
  return rawHour;
}


/**
 * 이번/다음 주의 특정 요일의 Date를 만듭니다.
 *
 * @param {Date} from - 기준 시각
 * @param {number} targetWeekday - 0(일) ~ 6(토)
 * @param {boolean} nextWeek - true면 다음 주, false면 이번 주
 *
 * "이번 주 X요일":
 *   오늘이 그 요일이면 "오늘"이 됩니다. 이미 그 요일이 지났으면(예: 오늘이
 *   수요일인데 "이번 주 월요일"을 적었다면) → 이번 주의 "지난" 그 요일을
 *   가리킬 수 없으므로, 사용자의 의도는 "다음 X요일"로 해석합니다.
 *
 * "다음 주 X요일":
 *   기준일의 일요일을 시작으로 보고, 그로부터 다음 주(7일 뒤) 블록의 그
 *   요일을 가리킵니다.
 */
function weekdayOfWeek(from, targetWeekday, nextWeek) {
  const base = startOfDay(from);
  const today = base.getDay();  // 0~6

  // "이번 주 X요일"의 의도 해석:
  //   diff = target - today
  //   diff >= 0 → 아직 안 지난 그 요일 → 그날 사용
  //   diff < 0  → 이미 지난 그 요일 → 다음 X요일로 보냄(=다음 주)
  let diff = (targetWeekday - today + 7) % 7;
  // 단, "다음 주"라고 명시했고 diff가 0이면(오늘이 그 요일) 7일 뒤로
  if (diff === 0 && nextWeek) diff = 7;
  if (nextWeek) diff += 7;

  return addDays(base, diff);
}


/**
 * Date의 시·분·초를 0으로 떨어뜨려 "그 날의 시작"을 반환합니다.
 * (원본은 바뀌지 않음)
 */
function startOfDay(date) {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}


/**
 * Date에 며칠을 더한 새 Date.
 */
function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}


/**
 * 입력 문자열에서 매칭된 부분을 안전하게 제거합니다.
 * (정규식 특수문자가 들어 있어도 문제없게 단순 replace 사용)
 */
function removeMatch(input, matched) {
  if (!matched) return input;
  return input.replace(matched, ' ').replace(/\s+/g, ' ').trim();
}
