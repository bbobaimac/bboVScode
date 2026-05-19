// ============================================================================
// 도메인 셀프 테스트
// ============================================================================
// 이 파일은 정식 테스트 프레임워크 없이 도메인 함수들이 잘 동작하는지 빠르게
// 확인하기 위한 "가벼운 점검" 스크립트입니다.
//
// 실행 방법:
//   1) 브라우저 콘솔에서:
//        import('./src/domain/_selftest.js').then(m => m.runAll())
//   2) Node에서:
//        node todo-app-v3/src/domain/_selftest.js
//
// 결과는 console.log로 출력됩니다. 실패 항목이 있으면 빨간 표시(❌)가 나오고,
// 모두 통과하면 ✅ 표시가 나옵니다.
// ============================================================================

import { createTodo, updateTodo, todoFromRow, todoToRow } from './Todo.js';
import { calculateDueStage, dueStageSortOrder, DUE_STAGE_DISPLAY } from './DueStage.js';
import { nextOccurrence, firstOccurrenceFrom, recurrenceLabel } from './Recurrence.js';
import { parseNaturalDate } from './NaturalDate.js';
import { AppError, ERROR_CODES, makeError } from './errors.js';


// 통과/실패 카운터
let passed = 0;
let failed = 0;
const failures = [];


/**
 * 작은 단언 함수.
 * cond가 false면 실패로 기록.
 */
function assert(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    failures.push({ name, detail });
    console.log(`  ❌ ${name}`, detail ?? '');
  }
}


/**
 * 두 값이 같은지 확인.
 */
function assertEq(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  assert(name, ok, ok ? null : { actual, expected });
}


// ============================================================================
// 1. errors.js
// ============================================================================
function testErrors() {
  console.log('\n[errors.js]');

  const err = makeError(ERROR_CODES.NL_PARSE_FAILED);
  assert('makeError가 AppError 인스턴스를 만듦',
         err instanceof AppError);
  assert('code 필드가 설정됨', err.code === 'nl/parse-failed');
  assert('한국어 메시지가 들어 있음',
         typeof err.message === 'string' && err.message.length > 0);
}


// ============================================================================
// 2. Todo.js
// ============================================================================
function testTodo() {
  console.log('\n[Todo.js]');

  // 정상 생성
  const t1 = createTodo({
    groupId: 'g1', text: '책 읽기', createdBy: 'u1'
  });
  assert('기본 필드들이 채워짐',
         t1.text === '책 읽기' && t1.priority === 'medium' && t1.done === false);
  assert('id가 자동 생성됨', typeof t1.id === 'string' && t1.id.length > 0);

  // 텍스트 trim
  const t2 = createTodo({ groupId: 'g1', text: '  공백제거  ', createdBy: 'u1' });
  assertEq('앞뒤 공백이 trim됨', t2.text, '공백제거');

  // 빈 텍스트는 에러
  let threw = false;
  try {
    createTodo({ groupId: 'g1', text: '   ', createdBy: 'u1' });
  } catch (e) {
    threw = e instanceof AppError && e.code === ERROR_CODES.VAL_TEXT_EMPTY;
  }
  assert('빈 텍스트는 VAL_TEXT_EMPTY 에러', threw);

  // 500자 초과는 에러
  threw = false;
  try {
    createTodo({ groupId: 'g1', text: 'a'.repeat(501), createdBy: 'u1' });
  } catch (e) {
    threw = e.code === ERROR_CODES.VAL_TEXT_TOO_LONG;
  }
  assert('501자는 VAL_TEXT_TOO_LONG 에러', threw);

  // updateTodo
  const t3 = updateTodo(t1, { done: true });
  assert('updateTodo가 done을 바꿈', t3.done === true);
  assert('원본은 바뀌지 않음 (불변)', t1.done === false);

  // todoFromRow / todoToRow 왕복
  const row = {
    id: 'x', group_id: 'g', text: 'r', due_at: null,
    priority: 'high', recurrence: null, done: false,
    created_by: 'u', created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z'
  };
  const obj = todoFromRow(row);
  assert('snake_case → camelCase 변환',
         obj.groupId === 'g' && obj.dueAt === null && obj.createdBy === 'u');

  const backToRow = todoToRow(obj);
  assert('camelCase → snake_case 변환',
         backToRow.group_id === 'g' && backToRow.created_by === 'u');

  // 잘못된 recurrence
  threw = false;
  try {
    createTodo({
      groupId: 'g', text: 'x', createdBy: 'u',
      recurrence: { rule: 'weekly', weekday: 99 }  // 잘못된 weekday
    });
  } catch (e) {
    threw = e.code === ERROR_CODES.PG_CHECK_VIOLATION;
  }
  assert('잘못된 recurrence는 에러', threw);
}


// ============================================================================
// 3. DueStage.js
// ============================================================================
function testDueStage() {
  console.log('\n[DueStage.js]');

  const now = new Date('2026-05-17T10:00:00');  // 기준 시각

  assertEq('null이면 none', calculateDueStage(null, now), 'none');

  // 어제 18:00
  const yesterday = new Date('2026-05-16T18:00:00').toISOString();
  assertEq('어제 마감이면 overdue', calculateDueStage(yesterday, now), 'overdue');

  // 오늘 18:00
  const today = new Date('2026-05-17T18:00:00').toISOString();
  assertEq('오늘 마감이면 today', calculateDueStage(today, now), 'today');

  // 2일 뒤
  const twoDays = new Date('2026-05-19T18:00:00').toISOString();
  assertEq('2일 뒤면 soon', calculateDueStage(twoDays, now), 'soon');

  // 10일 뒤
  const tenDays = new Date('2026-05-27T18:00:00').toISOString();
  assertEq('10일 뒤면 far', calculateDueStage(tenDays, now), 'far');

  // 정렬 우선순위
  assert('overdue가 today보다 위',
         dueStageSortOrder('overdue') < dueStageSortOrder('today'));

  // 화면 매핑이 모두 존재
  assert('모든 단계에 표시 정보가 있음',
         ['none', 'far', 'soon', 'today', 'overdue']
           .every(s => DUE_STAGE_DISPLAY[s] && typeof DUE_STAGE_DISPLAY[s].label === 'string'));
}


// ============================================================================
// 4. Recurrence.js
// ============================================================================
function testRecurrence() {
  console.log('\n[Recurrence.js]');

  // daily: +1일
  const daily = nextOccurrence('2026-05-17T09:00:00.000Z', { rule: 'daily' });
  assertEq('daily는 +1일',
           new Date(daily).getUTCDate(), 18);

  // weekly: +7일
  const weekly = nextOccurrence('2026-05-17T09:00:00.000Z',
                                { rule: 'weekly', weekday: 0 });
  assertEq('weekly는 +7일',
           new Date(weekly).getUTCDate(), 24);

  // monthly: 같은 일자, 다음 달
  const monthly = nextOccurrence('2026-05-15T09:00:00.000Z',
                                 { rule: 'monthly', monthDay: 15 });
  assertEq('monthly는 다음 달 같은 일자',
           new Date(monthly).getUTCMonth(), 5);   // 6월 = index 5

  // monthly + 일자 31의 가장자리 사례: 1월 31일 → 2월 28일 (또는 29일)
  const edge = nextOccurrence('2026-01-31T09:00:00.000Z',
                              { rule: 'monthly', monthDay: 31 });
  const edgeDate = new Date(edge);
  assert('1월 31일 + 한 달 = 2월 말일',
         edgeDate.getUTCMonth() === 1 &&
         (edgeDate.getUTCDate() === 28 || edgeDate.getUTCDate() === 29));

  // 라벨
  assertEq('매일 라벨', recurrenceLabel({ rule: 'daily' }), '🔁 매일');
  assertEq('매주 월요일 라벨',
           recurrenceLabel({ rule: 'weekly', weekday: 1 }), '🔁 매주 월요일');
  assertEq('매월 15일 라벨',
           recurrenceLabel({ rule: 'monthly', monthDay: 15 }), '🔁 매월 15일');

  // firstOccurrenceFrom: 오늘이 일요일(2026-05-17), "다음 월요일" 찾기
  const sunday = new Date('2026-05-17T10:00:00');
  const next = firstOccurrenceFrom(sunday, { rule: 'weekly', weekday: 1 });
  assertEq('일요일 → 다음 월요일 = 1일 뒤',
           new Date(next).getDate(), 18);
}


// ============================================================================
// 5. NaturalDate.js — 핵심 10패턴 (Plan SUCCESS 기준)
// ============================================================================
function testNaturalDate() {
  console.log('\n[NaturalDate.js — 10 patterns]');

  // 일요일로 고정 (2026-05-17 일요일, 10:00)
  const now = new Date('2026-05-17T10:00:00');

  const cases = [
    { label: '1. 오늘',            input: '오늘 회의',              expectDate: 17 },
    { label: '2. 내일',            input: '내일 오후 6시 회의',     expectDate: 18, expectHour: 18 },
    { label: '3. 모레',            input: '모레 약속',              expectDate: 19 },
    { label: '4. 이번 주 월요일',  input: '이번 주 월요일 미팅',    expectDate: 18, expectDay: 1 },
    { label: '5. 다음 주 금요일',  input: '다음 주 금요일 발표',    expectDay: 5 },
    { label: '6. 3일 뒤',          input: '3일 뒤 점검',            expectDate: 20 },
    { label: '7. 2시간 뒤',        input: '2시간 뒤 알람',          expectHour: 12 },
    { label: '8. 오후 6시',        input: '오후 6시 저녁',          expectHour: 18 },
    { label: '9. 오전 9시 반',     input: '오전 9시 반 출근',       expectHour: 9, expectMinute: 30 },
    { label: '10. 5월 25일',       input: '5월 25일 생일',          expectDate: 25, expectMonth: 4 }
  ];

  let nlPassed = 0;
  for (const c of cases) {
    const result = parseNaturalDate(c.input, now);

    if (!result) {
      assert(`${c.label}: 인식 실패 ❌`, false, { input: c.input });
      continue;
    }

    const d = new Date(result.iso);
    let ok = true;
    const got = {
      date: d.getDate(), hour: d.getHours(),
      minute: d.getMinutes(), day: d.getDay(), month: d.getMonth()
    };

    if (c.expectDate   !== undefined && got.date   !== c.expectDate)   ok = false;
    if (c.expectHour   !== undefined && got.hour   !== c.expectHour)   ok = false;
    if (c.expectMinute !== undefined && got.minute !== c.expectMinute) ok = false;
    if (c.expectDay    !== undefined && got.day    !== c.expectDay)    ok = false;
    if (c.expectMonth  !== undefined && got.month  !== c.expectMonth)  ok = false;

    if (ok) nlPassed++;
    assert(c.label, ok, ok ? null : {
      input: c.input, expect: c, got, iso: result.iso, display: result.displayText
    });
  }

  // Plan SUCCESS 기준: 10개 중 9개 이상 인식
  assert(`SUCCESS 기준: 10패턴 중 ${nlPassed}/10 통과 (≥9 필요)`, nlPassed >= 9);

  // 인식 실패는 null 반환
  assertEq('완전 헛소리는 null', parseNaturalDate('ㄱㄴㄷ', now), null);
  assertEq('빈 문자열은 null', parseNaturalDate('', now), null);

  // "remaining"이 시간 표현을 뺀 나머지를 잘 돌려주는지
  const r = parseNaturalDate('내일 오후 6시 회의', now);
  assert('remaining에 "회의"가 들어 있음', r && r.remaining.includes('회의'));
}


// ============================================================================
// 실행
// ============================================================================
export function runAll() {
  console.log('========================================');
  console.log(' todo-app-v3 도메인 셀프 테스트 시작');
  console.log('========================================');

  testErrors();
  testTodo();
  testDueStage();
  testRecurrence();
  testNaturalDate();

  console.log('\n========================================');
  console.log(` 결과: ✅ ${passed} 통과,  ❌ ${failed} 실패`);
  console.log('========================================');

  if (failed > 0) {
    console.log('\n실패 항목 상세:');
    for (const f of failures) {
      console.log('  -', f.name, f.detail ?? '');
    }
  }

  return { passed, failed, failures };
}


// Node에서 직접 실행했을 때 자동 실행
// (브라우저에서는 import 후 runAll() 호출)
if (typeof process !== 'undefined' && process.argv && process.argv[1] && process.argv[1].endsWith('_selftest.js')) {
  const result = runAll();
  if (result.failed > 0) process.exit(1);
}
