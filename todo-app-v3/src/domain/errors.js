// ============================================================================
// 도메인 에러 — 앱 안에서 쓰는 표준 에러 형태
// ============================================================================
// "도메인 레이어"란 외부 세계(데이터베이스, 화면)와 무관한, 우리 앱의 핵심
// 규칙만 들어 있는 안쪽 영역입니다. 여기서는 외부 모듈을 절대 import 하지
// 않습니다(import 0).
//
// 이 파일은 앱 안에서 일어날 수 있는 에러들을 "코드 + 메시지" 형태로 통일해
// 줍니다. 화면(presentation)에서는 error.code 값만 보고 어떤 안내를 보여
// 줄지 결정하면 됩니다.
// ============================================================================


/**
 * 앱 내부에서 던지는 표준 에러 클래스.
 *
 * 일반 Error와 다른 점:
 *   - code: 에러를 구별하기 위한 짧은 식별자 (예: 'nl/parse-failed')
 *   - details: 디버깅에 쓸 부가 정보 (선택)
 *
 * 사용 예:
 *   throw new AppError('nl/parse-failed', '마감일을 인식하지 못했어요.');
 */
export class AppError extends Error {
  /**
   * @param {string} code - 에러 코드 (ERROR_CODES 중 하나)
   * @param {string} message - 사용자에게 보일 한국어 메시지
   * @param {object} [details] - 디버깅용 부가 정보 (선택)
   */
  constructor(code, message, details) {
    super(message);
    // Error 객체의 name은 기본 'Error'이므로 우리만의 이름으로 바꿉니다.
    this.name = 'AppError';
    this.code = code;
    this.details = details;
  }
}


/**
 * 앱에서 쓰는 모든 에러 코드의 사전(辭典).
 *
 * 코드 형식: 'category/specific-reason'
 *   - 카테고리: auth(인증), network(네트워크), pg(Postgres),
 *               sync(동기화), nl(자연어), val(입력 검증)
 *
 * 메시지는 모두 한국어이며, 비개발자에게 그대로 보여 줄 수 있을 만큼 부드러운
 * 톤으로 작성합니다.
 */
export const ERROR_CODES = {
  // ----- 인증(로그인) 관련 -----
  AUTH_INVALID_EMAIL: 'auth/invalid-email',   // 이메일 형식 오류
  AUTH_OTP_EXPIRED:   'auth/otp-expired',     // 매직 링크 만료

  // ----- 네트워크 -----
  NETWORK_OFFLINE: 'network/offline',         // 인터넷 끊김

  // ----- Postgres (DB) 제약 위반 -----
  PG_UNIQUE_VIOLATION: 'pg/23505',            // 유니크 제약 위반 (초대 코드 충돌 등)
  PG_RLS_DENIED:       'pg/42501',            // RLS 정책에 막힘
  PG_CHECK_VIOLATION:  'pg/23514',            // CHECK 제약 위반 (길이 등)

  // ----- 가족 공유 동기화 -----
  SYNC_CONFLICT: 'sync/conflict',             // last-write-wins 알림

  // ----- 자연어 파서 -----
  NL_PARSE_FAILED: 'nl/parse-failed',         // 인식 실패 → 폴백 유도

  // ----- 입력 검증 -----
  VAL_TEXT_EMPTY:   'val/text-empty',         // 할 일 내용이 비었음
  VAL_TEXT_TOO_LONG:'val/text-too-long',      // 500자 초과
  VAL_INVALID_DATE: 'val/invalid-date'        // 마감일 형식이 잘못됨
};


/**
 * 에러 코드 → 기본 한국어 메시지 매핑.
 *
 * 사용처: 굳이 일일이 메시지를 손으로 넣지 않고 코드만 던지고 싶을 때,
 * 화면 레이어에서 이 사전을 참조해 메시지를 가져옵니다.
 */
export const ERROR_MESSAGES = {
  [ERROR_CODES.AUTH_INVALID_EMAIL]: '이메일 형식이 올바르지 않습니다.',
  [ERROR_CODES.AUTH_OTP_EXPIRED]:   '매직 링크가 만료되었습니다. 다시 보내주세요.',
  [ERROR_CODES.NETWORK_OFFLINE]:    '인터넷 연결을 확인해주세요.',
  [ERROR_CODES.PG_UNIQUE_VIOLATION]:'잠시 후 다시 시도해주세요.',
  [ERROR_CODES.PG_RLS_DENIED]:      '권한이 없습니다. 가족 그룹에 다시 입장해주세요.',
  [ERROR_CODES.PG_CHECK_VIOLATION]: '입력값을 확인해주세요.',
  [ERROR_CODES.SYNC_CONFLICT]:      '다른 가족이 먼저 수정했어요. 최신 내용으로 갱신합니다.',
  [ERROR_CODES.NL_PARSE_FAILED]:    '마감일을 인식하지 못했어요. 직접 선택해주세요.',
  [ERROR_CODES.VAL_TEXT_EMPTY]:     '할 일 내용을 입력해주세요.',
  [ERROR_CODES.VAL_TEXT_TOO_LONG]:  '할 일은 500자 이내로 입력해주세요.',
  [ERROR_CODES.VAL_INVALID_DATE]:   '마감일 형식이 올바르지 않습니다.'
};


/**
 * 코드 하나로 AppError를 손쉽게 만드는 도우미 함수.
 * 메시지는 ERROR_MESSAGES에서 자동으로 꺼내 옵니다.
 *
 * @param {string} code - ERROR_CODES 중 하나
 * @param {object} [details] - 디버깅용 부가 정보
 * @returns {AppError}
 *
 * 사용 예:
 *   throw makeError(ERROR_CODES.NL_PARSE_FAILED);
 */
export function makeError(code, details) {
  const message = ERROR_MESSAGES[code] || '알 수 없는 오류가 발생했습니다.';
  return new AppError(code, message, details);
}
