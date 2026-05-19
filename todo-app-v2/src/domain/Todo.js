// ============================================================
// 도메인 레이어 - Todo (할 일)
// ------------------------------------------------------------
// 이 파일은 "할 일이란 무엇인가?"에 대한 규칙만 담습니다.
// 화면(UI)이나 저장 방식(localStorage 등)은 전혀 모릅니다.
// 외부 라이브러리 import도 없어요 — 순수한 비즈니스 로직만 있습니다.
// ============================================================

/**
 * 중요도 단계입니다.
 * Object.freeze로 잠가서 실수로 값이 바뀌지 않도록 했습니다.
 */
export const PRIORITY = Object.freeze({
  HIGH: "high",     // 높음
  MEDIUM: "medium", // 보통 (기본값)
  LOW: "low",       // 낮음
});

// 중요도가 순환하는 순서: 보통 → 높음 → 낮음 → 보통 → ...
// 사용자가 배지를 클릭할 때마다 이 순서대로 바뀝니다.
const PRIORITY_CYCLE = [PRIORITY.MEDIUM, PRIORITY.HIGH, PRIORITY.LOW];

/**
 * @typedef {"high" | "medium" | "low"} Priority
 *
 * @typedef {Object} Todo
 * @property {string} id              고유 번호
 * @property {string} text            할 일 내용
 * @property {boolean} done           완료 여부
 * @property {Priority} priority      중요도
 * @property {string | null} dueDate  마감일("YYYY-MM-DD" 형식 문자열) 또는 없으면 null
 * @property {number} createdAt       만들어진 시간(타임스탬프)
 */

/**
 * 새 할 일을 만듭니다.
 * priority를 안 넘기면 "보통(MEDIUM)"이 기본값입니다.
 * dueDate(마감일)는 선택사항입니다. 비어 있거나 형식이 잘못되었으면
 * 안전하게 null로 저장합니다(잘못된 값이 들어가 앱이 깨지지 않도록).
 *
 * @param {{ text: string, priority?: Priority, dueDate?: string | null }} input
 *   text     - 할 일 내용
 *   priority - 중요도(생략 시 "보통")
 *   dueDate  - 마감일 문자열("YYYY-MM-DD") 또는 null/생략
 * @returns {Todo} 새로 만들어진 할 일 객체
 */
export function createTodo({ text, priority = PRIORITY.MEDIUM, dueDate = null }) {
  // 마감일이 유효한 형식인지 검사한 뒤, 아니면 null로 통일합니다.
  // (사용자가 빈 칸으로 두거나, localStorage에 이상한 값이 있어도 안전)
  const safeDueDate = isValidDueDateString(dueDate) ? dueDate : null;

  return {
    id: crypto.randomUUID(),  // 모던 브라우저가 만들어주는 고유 ID
    text,
    done: false,
    priority,
    dueDate: safeDueDate,
    createdAt: Date.now(),
  };
}

/**
 * 완료 상태를 뒤집습니다(체크 ↔ 해제).
 * 원본을 바꾸지 않고 새 객체를 반환합니다(불변 원칙).
 *
 * @param {Todo} todo
 * @returns {Todo}
 */
export function toggleDone(todo) {
  return { ...todo, done: !todo.done };
}

/**
 * 중요도를 다음 단계로 바꿉니다.
 * 예: 보통 → 높음 → 낮음 → 보통 ... (계속 순환)
 *
 * @param {Todo} todo
 * @returns {Todo}
 */
export function cyclePriority(todo) {
  const currentIndex = PRIORITY_CYCLE.indexOf(todo.priority);
  // 현재 값을 못 찾으면(예: 깨진 데이터) 안전하게 "보통"부터 시작
  const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % PRIORITY_CYCLE.length;
  return { ...todo, priority: PRIORITY_CYCLE[nextIndex] };
}

/**
 * 입력 텍스트를 정리합니다.
 * 앞뒤 공백을 자르고, 빈 문자열이면 null을 돌려줍니다.
 *
 * @param {string} text
 * @returns {string | null} 정리된 문자열, 또는 비어 있으면 null
 */
export function normalizeText(text) {
  const trimmed = text.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/**
 * 옛날에 저장된 데이터(중요도 필드가 없던 시절)를 최신 형태로 맞춰줍니다.
 * 기존 사용자가 새 버전을 열어도 앱이 깨지지 않도록 하기 위한 안전장치입니다.
 *
 * @param {Todo} todo
 * @returns {Todo}
 */
export function ensurePriority(todo) {
  // priority 필드가 없거나 알 수 없는 값이면 "보통"으로 채워줍니다.
  const valid = Object.values(PRIORITY).includes(todo.priority);
  return valid ? todo : { ...todo, priority: PRIORITY.MEDIUM };
}

/**
 * 마감일 문자열이 "YYYY-MM-DD" 형식이고 실제로 존재하는 날짜인지 검사합니다.
 * 예) "2025-13-40"처럼 모양은 맞아도 실제 달력에 없는 날짜는 false로 처리합니다.
 *
 * @param {unknown} value 검사할 값(아무 타입이나 들어올 수 있음)
 * @returns {boolean} 올바른 마감일 문자열이면 true, 아니면 false
 */
export function isValidDueDateString(value) {
  // 1) 문자열이 아니면 곧바로 거짓
  if (typeof value !== "string") return false;
  // 2) 정규식으로 "네자리-두자리-두자리" 모양인지 확인
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // 3) Date.parse가 NaN을 돌려주면(예: 2월 30일) 잘못된 날짜
  const parsed = Date.parse(value);
  return !Number.isNaN(parsed);
}

/**
 * "오늘"을 로컬 타임존(사용자가 보고 있는 시계) 기준으로
 * "YYYY-MM-DD" 형식 문자열로 돌려줍니다.
 * UTC를 그대로 쓰면 한국에서 자정 전후로 어제/오늘이 어긋날 수 있어
 * 직접 연/월/일을 꺼내 만들어 줍니다.
 *
 * @returns {string} 오늘 날짜 문자열(예: "2026-05-17")
 */
export function getTodayString() {
  const now = new Date();
  const year = now.getFullYear();
  // getMonth()는 0부터 시작하므로 +1, 한 자릿수면 앞에 0을 채워 두 자리로 맞춥니다.
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * 마감일이 지났는지(연체됐는지) 알려줍니다.
 *
 * 규칙:
 *  - 마감일이 없으면(null) → 연체 아님
 *  - 이미 완료된 항목이면 → 연체 아님(끝낸 일에는 빨간 표시 X)
 *  - 마감일이 "오늘"과 같으면 → 아직 연체 아님(오늘까지는 여유)
 *  - 그 외에 마감일 < 오늘이면 → 연체
 *
 * "오늘"을 인자로 받는 이유: 함수를 순수하게(같은 입력 → 같은 출력) 유지하면
 * 테스트하기 쉽고, 화면을 그릴 때 한 번만 계산해 재사용할 수 있어 효율적입니다.
 *
 * @param {Todo} todo        검사할 할 일
 * @param {string} todayString 오늘 날짜 문자열("YYYY-MM-DD")
 * @returns {boolean} 연체됐으면 true
 */
export function isOverdue(todo, todayString) {
  // 마감일 자체가 없으면 비교할 거리가 없음
  if (todo.dueDate == null) return false;
  // 완료된 일은 빨간 표시를 하지 않습니다
  if (todo.done === true) return false;
  // 저장된 마감일 값이 망가져 있으면(잘못 편집된 localStorage 등) 안전하게 false
  if (!isValidDueDateString(todo.dueDate)) return false;
  // ISO 형식("YYYY-MM-DD")은 문자열 사전순 비교가 곧 날짜 순서와 같습니다.
  // 예) "2026-05-16" < "2026-05-17" → 어제가 오늘보다 작음 → 연체 true
  return todo.dueDate < todayString;
}

/**
 * 옛날에 저장된 데이터(마감일 필드가 없던 시절)를 최신 형태로 맞춰줍니다.
 * ensurePriority와 같은 역할 — 데이터에 dueDate 키가 없으면 null로 채워줍니다.
 *
 * @param {Todo} todo
 * @returns {Todo}
 */
export function ensureDueDate(todo) {
  // 객체에 dueDate 키 자체가 없을 때만 null을 채워 넣습니다.
  // (이미 null이거나 정상 문자열이면 그대로 두기 → 불필요한 객체 생성을 피함)
  if (Object.prototype.hasOwnProperty.call(todo, "dueDate")) return todo;
  return { ...todo, dueDate: null };
}
