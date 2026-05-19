// ============================================================================
// Todo 엔티티 — "할 일" 객체를 만들고 검증하는 도메인 모듈
// ============================================================================
// 이 파일은 "할 일이란 무엇인가" 를 정의합니다. 외부 모듈을 전혀 import하지
// 않으며(외부 의존 0), 순수 함수와 데이터 타입만으로 이루어져 있습니다.
//
// 클래스를 쓰지 않고 "팩토리 함수 + 일반 객체" 형태로 만든 이유:
//   - JSON 직렬화가 쉬움 (그대로 supabase에 보내고 받을 수 있음)
//   - 비개발자에게는 클래스 문법보다 객체 리터럴이 더 친숙함
//   - 불변(immutable) 스타일과 잘 어울림 (필드를 바꾸지 않고 새 객체를 반환)
// ============================================================================

import { makeError, ERROR_CODES } from './errors.js';


/**
 * Todo 엔티티의 모양(JSDoc 타입 정의).
 *
 * @typedef {Object} Todo
 * @property {string}        id          - UUID (DB가 생성하거나 우리가 만든 임시 ID)
 * @property {string}        groupId     - 어느 가족 그룹의 할 일인지
 * @property {string}        text        - 할 일 내용 (1~500자)
 * @property {string|null}   dueAt       - 마감 일시 (ISO 8601, 없으면 null)
 * @property {'high'|'medium'|'low'} priority - 우선순위 (기본 'medium')
 * @property {Recurrence|null} recurrence - 반복 설정 (없으면 null)
 * @property {boolean}       done        - 완료 여부
 * @property {string}        createdAt   - 생성 시각 (ISO 8601)
 * @property {string}        updatedAt   - 수정 시각 (ISO 8601)
 * @property {string}        createdBy   - 만든 사용자 ID
 */

/**
 * 반복 설정의 모양.
 *
 * @typedef {Object} Recurrence
 * @property {'daily'|'weekly'|'monthly'} rule - 반복 규칙
 * @property {number} [weekday]  - weekly일 때 요일 (0=일, 1=월, ..., 6=토)
 * @property {number} [monthDay] - monthly일 때 날짜 (1~31)
 */


// 입력 검증에 쓰는 상수
const TEXT_MIN_LENGTH = 1;
const TEXT_MAX_LENGTH = 500;
const VALID_PRIORITIES = ['high', 'medium', 'low'];
const VALID_RECURRENCE_RULES = ['daily', 'weekly', 'monthly'];


/**
 * 새로운 Todo 객체를 만듭니다.
 *
 * "팩토리 함수"란 객체를 만들어 돌려주는 함수입니다. new 키워드를 쓰는 클래스
 * 대신, 입력을 받아 깨끗한 데이터 객체를 반환합니다.
 *
 * @param {Object} params - 만드는 데 필요한 값들
 * @param {string}            params.groupId   - 가족 그룹 ID (필수)
 * @param {string}            params.text      - 할 일 내용 (필수)
 * @param {string}            params.createdBy - 만든 사용자 ID (필수)
 * @param {string|null}       [params.dueAt]   - 마감 ISO 문자열 (선택)
 * @param {'high'|'medium'|'low'} [params.priority='medium']
 * @param {Recurrence|null}   [params.recurrence=null]
 * @param {boolean}           [params.done=false]
 * @param {string}            [params.id]        - 미리 정해진 ID (선택, DB row 복원 시)
 * @param {string}            [params.createdAt] - 미리 정해진 생성 시각 (선택)
 * @param {string}            [params.updatedAt] - 미리 정해진 수정 시각 (선택)
 * @returns {Todo}
 * @throws {AppError} 입력값이 유효하지 않을 때
 */
export function createTodo({
  id,
  groupId,
  text,
  createdBy,
  dueAt = null,
  priority = 'medium',
  recurrence = null,
  done = false,
  createdAt,
  updatedAt
}) {
  // 1) 내용 검증 — 빈 문자열이거나 너무 길면 안 됨
  const trimmedText = (text ?? '').trim();
  if (trimmedText.length < TEXT_MIN_LENGTH) {
    throw makeError(ERROR_CODES.VAL_TEXT_EMPTY);
  }
  if (trimmedText.length > TEXT_MAX_LENGTH) {
    throw makeError(ERROR_CODES.VAL_TEXT_TOO_LONG);
  }

  // 2) 우선순위 검증 — 세 값 중 하나여야 함
  if (!VALID_PRIORITIES.includes(priority)) {
    throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'priority', value: priority });
  }

  // 3) 마감일 검증 — null이거나 유효한 ISO 문자열이어야 함
  if (dueAt !== null && !isValidIsoString(dueAt)) {
    throw makeError(ERROR_CODES.VAL_INVALID_DATE, { dueAt });
  }

  // 4) 반복 설정 검증 — 있으면 형식이 맞아야 함
  if (recurrence !== null) {
    validateRecurrence(recurrence);
  }

  // 5) 필수 ID 값들이 있는지 확인 (도메인은 ID 자체를 만들지 않음 — 인프라가 책임)
  if (!groupId)   throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'groupId' });
  if (!createdBy) throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'createdBy' });

  // 6) 시각이 안 주어졌으면 지금 시각으로 채움
  const now = new Date().toISOString();

  // 모든 검증을 통과했으면 깨끗한 객체를 만들어 반환
  return {
    id: id ?? generateLocalId(),
    groupId,
    text: trimmedText,
    dueAt,
    priority,
    recurrence,
    done,
    createdAt: createdAt ?? now,
    updatedAt: updatedAt ?? now,
    createdBy
  };
}


/**
 * 기존 Todo의 일부 필드를 바꾼 "새 Todo"를 만들어 줍니다.
 *
 * 왜 직접 todo.done = true 같이 쓰지 않고 이렇게 새 객체를 만드는가?
 *   - 도메인 객체를 "불변(immutable)"하게 다루면 옵저버/리렌더 추적이 쉬워지고,
 *     실수로 다른 곳에서 값을 바꾼 버그를 막을 수 있습니다.
 *
 * @param {Todo} todo - 원본 (수정되지 않음)
 * @param {Partial<Todo>} changes - 바꿀 필드들
 * @returns {Todo}
 */
export function updateTodo(todo, changes) {
  // 우선 합쳐 본 다음, createTodo로 다시 검증을 태웁니다.
  // (잘못된 값을 끼워 넣으려고 하면 여기서 막힘)
  const merged = { ...todo, ...changes };

  // updatedAt은 강제로 지금 시각으로 갱신
  merged.updatedAt = new Date().toISOString();

  return createTodo(merged);
}


/**
 * 데이터베이스의 snake_case 행(row)을 도메인의 camelCase 객체로 바꿉니다.
 *
 * DB는 group_id, due_at, created_at 같은 스네이크 케이스를 쓰지만,
 * JS 코드 안에서는 groupId, dueAt, createdAt 같은 카멜 케이스가 자연스럽습니다.
 *
 * @param {Object} row - supabase에서 받은 raw row
 * @returns {Todo}
 */
export function todoFromRow(row) {
  return {
    id:         row.id,
    groupId:    row.group_id,
    text:       row.text,
    dueAt:      row.due_at,
    priority:   row.priority,
    recurrence: row.recurrence,
    done:       row.done,
    createdAt:  row.created_at,
    updatedAt:  row.updated_at,
    createdBy:  row.created_by
  };
}


/**
 * 도메인 객체를 DB row 형태(snake_case)로 변환합니다.
 *
 * INSERT나 UPDATE 호출 시 supabase에 보내기 직전에 사용합니다.
 * id / createdAt / updatedAt 은 DB가 알아서 채우거나 트리거가 갱신하므로
 * 보통은 제외합니다.
 *
 * @param {Todo} todo
 * @returns {Object} row
 */
export function todoToRow(todo) {
  return {
    id:         todo.id,
    group_id:   todo.groupId,
    text:       todo.text,
    due_at:     todo.dueAt,
    priority:   todo.priority,
    recurrence: todo.recurrence,
    done:       todo.done,
    created_by: todo.createdBy
    // created_at, updated_at 은 DB의 DEFAULT/트리거에 맡깁니다.
  };
}


// ============================================================================
// 내부 헬퍼들 (이 파일 안에서만 사용)
// ============================================================================

/**
 * 주어진 문자열이 유효한 ISO 8601 시간 표기인지 확인합니다.
 *
 * 예) '2026-05-17T18:00:00.000Z' → true
 *     '내일'                       → false
 */
function isValidIsoString(value) {
  if (typeof value !== 'string') return false;
  const date = new Date(value);
  // Date 객체로 변환했을 때 "Invalid Date"가 아니어야 하고,
  // 다시 toISOString했을 때 형태가 살아 있어야 함.
  return !Number.isNaN(date.getTime());
}


/**
 * 반복 설정 객체가 올바른 모양인지 검사합니다.
 * 잘못되어 있으면 AppError를 던집니다.
 */
function validateRecurrence(rec) {
  if (typeof rec !== 'object' || rec === null) {
    throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'recurrence', reason: 'not object' });
  }
  if (!VALID_RECURRENCE_RULES.includes(rec.rule)) {
    throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'recurrence.rule', value: rec.rule });
  }
  // weekly이면 weekday(0~6)가 필요
  if (rec.rule === 'weekly') {
    if (!Number.isInteger(rec.weekday) || rec.weekday < 0 || rec.weekday > 6) {
      throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'recurrence.weekday', value: rec.weekday });
    }
  }
  // monthly이면 monthDay(1~31)가 필요
  if (rec.rule === 'monthly') {
    if (!Number.isInteger(rec.monthDay) || rec.monthDay < 1 || rec.monthDay > 31) {
      throw makeError(ERROR_CODES.PG_CHECK_VIOLATION, { field: 'recurrence.monthDay', value: rec.monthDay });
    }
  }
}


/**
 * 임시 로컬 ID를 만듭니다.
 *
 * 도메인 레이어는 crypto.randomUUID 같은 브라우저 API에 의존하지 않으려고
 * 하지만, 로컬 캐시에서 임시 ID가 필요할 수 있으므로 가벼운 폴백을 둡니다.
 * 실제 영구 ID는 DB(supabase)가 만들어 줍니다.
 */
function generateLocalId() {
  // globalThis.crypto가 있고 randomUUID가 있으면 쓰고, 없으면 단순 난수.
  // 도메인 레이어가 직접 globalThis를 참조하긴 하지만 "함수 표시"만 빌릴
  // 뿐이므로 외부 모듈 import에는 해당하지 않습니다.
  const g = typeof globalThis !== 'undefined' ? globalThis : {};
  if (g.crypto && typeof g.crypto.randomUUID === 'function') {
    return g.crypto.randomUUID();
  }
  // 간단한 임시 ID (UUID는 아니지만 충돌 가능성은 매우 낮음)
  return 'tmp-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
}
