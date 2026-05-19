---
template: design
version: 1.3
feature: todo-app-v3
date: 2026-05-17
author: bbobaimac@gmail.com
project: bboVScode (todo-app-v3)
status: Draft
plan: ../01-plan/features/todo-app-v3.plan.md
selected-architecture: Option C — Pragmatic Realtime + Lightweight Cache
---

# todo-app-v3 Design Document

> **Summary**: Vanilla JS + Clean Architecture 기반 가족 공유 todo 앱. Supabase(Auth + Postgres + Realtime + RLS) + localStorage 읽기 캐시 + last-write-wins. 한국어 자연어 마감 입력, 마감 단계별 시각 강조, 반복 일정 지원.
>
> **Project**: bboVScode (todo-app-v3)
> **Author**: bbobaimac@gmail.com
> **Date**: 2026-05-17
> **Status**: Draft
> **Planning Doc**: [todo-app-v3.plan.md](../../01-plan/features/todo-app-v3.plan.md)

### Pipeline References

| Phase | Document | Status |
|-------|----------|--------|
| Phase 1 | Schema Definition | N/A (본 Design §3에 통합) |
| Phase 2 | Coding Conventions | N/A (본 Design §10에 통합) |
| Phase 3 | Mockup | N/A (간이 ASCII 레이아웃은 §5) |
| Phase 4 | API Spec | N/A (Supabase SDK 호출 패턴은 §4) |

---

## Context Anchor

> Plan 문서에서 그대로 복사. Design → Do 핸드오프 시 전략적 컨텍스트가 보존되도록 함.

| Key | Value |
|-----|-------|
| **WHY** | 비개발자가 일정·마감을 자주 잊고 우선순위를 놓치는 문제 해결 |
| **WHO** | 일반 개인 — 비개발자 가족/친구, 주 디바이스는 스마트폰 |
| **RISK** | BaaS 공유 복잡도 · 자연어 파싱 정확도 · 알림 권한 거부 시 가치 약화 |
| **SUCCESS** | 가족 2명 동시 사용 시 충돌 0 / 마감 단계 한눈 식별 / 한국어 표현 10개 중 9개+ 인식 |
| **SCOPE** | Phase 1 로컬 → Phase 2 BaaS 통합 → Phase 3(선택) PWA·알림 |

---

## 1. Overview

### 1.1 Design Goals

1. 가족 그룹 단위 **실시간** todo 공유 (지연 < 2초)
2. 오프라인 진입 시에도 **마지막 캐시된 리스트는 읽기 가능** (쓰기는 온라인 시)
3. **도메인 순수성** 유지: 자연어 파서·마감 단계 계산은 외부 의존 0
4. **빌드 없는 정적 배포** (v2 일관성) — Live Server·Vercel·Netlify·GitHub Pages 어디든 즉시 작동
5. **한국어 주석 필수** (skills/code.rules.md) — 비개발자가 코드를 열어봐도 흐름 파악 가능

### 1.2 Design Principles

- **Clean Architecture 4-layer 엄격 유지**: domain은 외부 모듈 import 0
- **외부 의존은 infrastructure에 격리**: Supabase SDK는 인프라 어댑터를 통해서만 호출
- **순수 함수 우선**: 자연어 파서·마감 단계 계산은 입력→출력만 (테스트 용이, side-effect 없음)
- **last-write-wins 단순 정책** (Phase 1 한정): 동시 편집 시 토스트로 사용자에게만 알림
- **점진적 향상(Progressive Enhancement)**: 알림 거부·오프라인·자연어 인식 실패에도 핵심 기능 유지

---

## 2. Architecture Options (Checkpoint 3 결과)

### 2.0 Architecture Comparison

| 기준 | Option A: Minimal | Option B: Clean | **Option C: Pragmatic** ⭐ |
|---|:---:|:---:|:---:|
| **동기화** | 60초 폴링 + 포커스 시 새로고침 | Realtime + IndexedDB 오프라인 큐 | Realtime + localStorage 읽기 캐시 |
| **오프라인 쓰기** | ❌ | ✅ 큐잉 후 재전송 | ⚠️ 비활성 (읽기만) |
| **신규 파일 수** | ~10 | ~22 | ~16 |
| **복잡도** | 낮음 | 높음 | 중간 |
| **유지보수성** | 중간 (실시간 부재로 사용자 혼란) | 높음 | 높음 |
| **구현 노력** | 1-2 세션 | 3-5 세션 | 2-3 세션 |
| **위험** | 가족 공유 UX 미흡 | 충돌 해결 로직 버그 가능성 | 균형 (낮음) |

**Selected**: **Option C — Pragmatic Realtime + Lightweight Cache**
**Rationale**: Plan의 SUCCESS 기준(가족 2명 동시 사용 충돌 0, 마감 단계 한눈 식별)을 모두 충족하면서 코드 양과 구현 노력이 합리적. 오프라인 큐의 복잡한 충돌 로직을 빼서 버그 위험을 낮추되, 실시간 동기화는 잡아서 가족 공유 UX 핵심 가치를 지킴.

### 2.1 Component Diagram

```
┌────────────────────────────────────┐
│  Browser (정적 파일, 빌드 없음)     │
│                                    │
│  ┌──────────────────────────────┐  │
│  │ Presentation                 │  │
│  │  AuthView · GroupView ·      │  │
│  │  TodoView · FilterView       │  │
│  └────────────┬─────────────────┘  │
│               │                    │
│  ┌────────────▼─────────────────┐  │
│  │ Application (Use Cases)      │  │
│  │  TodoService · AuthService · │  │
│  │  SyncService                 │  │
│  └────┬──────────────┬──────────┘  │
│       │              │             │
│  ┌────▼──────────┐ ┌─▼──────────┐  │
│  │ Domain (순수)  │ │ Infra      │  │
│  │  Todo ·       │ │ Supabase   │  │
│  │  NaturalDate ·│ │ Repository │  │
│  │  Recurrence · │ │ LocalCache │  │
│  │  DueStage     │ │ Repository │  │
│  └───────────────┘ └─────┬──────┘  │
└──────────────────────────┼─────────┘
                           │
                           ▼
              ┌───────────────────────┐
              │ Supabase (BaaS)       │
              │  Auth (Magic Link)    │
              │  Postgres (+ RLS)     │
              │  Realtime (구독)       │
              └───────────────────────┘
```

### 2.2 Data Flow

```
[추가 흐름]
  사용자 입력 ("내일 오후 6시 회의")
    → NaturalDate.parse (도메인) → ISO 8601
    → TodoService.add (애플리케이션)
    → SupabaseTodoRepository.insert (인프라)
    → Postgres + Realtime 브로드캐스트
    → 가족 멤버 브라우저에서 Realtime 수신
    → LocalCache 갱신 + UI 리렌더

[로드 흐름]
  앱 진입
    → LocalCache.load (즉시, 캐시된 리스트 표시)
    → SupabaseTodoRepository.fetch (동시, 최신 데이터)
    → 도착 시 UI 갱신
    → Realtime 구독 시작
```

### 2.3 Dependencies

| Component | Depends On | Purpose |
|-----------|-----------|---------|
| Presentation | Application | UI ↔ 유스케이스 호출 |
| Application | Domain, Infrastructure | 비즈니스 규칙 + 저장소 조율 |
| Infrastructure (SupabaseRepo) | Supabase JS SDK | BaaS 호출 |
| Infrastructure (LocalCache) | localStorage Web API | 오프라인 읽기 캐시 |
| Domain | — (없음, 순수) | 외부 의존 0 |

---

## 3. Data Model

### 3.1 Entity Definition

```typescript
// 도메인 엔티티 (TypeScript 표기는 설명용. 실제 코드는 JS + JSDoc)

interface Todo {
  id: string;              // uuid
  groupId: string;         // 가족 그룹 ID (RLS 기준 키)
  text: string;            // 할 일 내용
  dueAt: string | null;    // ISO 8601 UTC, 없으면 null
  priority: 'high' | 'medium' | 'low';
  recurrence: Recurrence | null;
  done: boolean;
  createdAt: string;       // ISO 8601 UTC
  updatedAt: string;       // ISO 8601 UTC
  createdBy: string;       // auth.users.id
}

interface Recurrence {
  rule: 'daily' | 'weekly' | 'monthly';
  weekday?: number;        // weekly: 0(일)-6(토)
  monthDay?: number;       // monthly: 1-31
}

interface FamilyGroup {
  id: string;
  name: string;
  inviteCode: string;      // 대소문자+숫자 6자리
  createdBy: string;
  createdAt: string;
}

interface Membership {
  userId: string;
  groupId: string;
  role: 'owner' | 'member';
  joinedAt: string;
}

// 도메인 파생값 (순수 함수가 반환)
type DueStage =
  | 'none'        // dueAt 없음
  | 'far'         // D-7 초과
  | 'soon'        // D-3 이내 (노랑)
  | 'today'       // 오늘 (주황)
  | 'overdue';    // 지남 (빨강)
```

### 3.2 Entity Relationships

```
[auth.users] 1 ──── N [FamilyGroup]    (createdBy)
     │                    │
     │                    │ 1
     │                    │
     │ N             N    │
     └─── Membership ─────┘
                          │
                          │ 1
                          │
                          ▼ N
                       [Todo]
```

### 3.3 Database Schema (Supabase Postgres)

```sql
-- 가족 그룹
CREATE TABLE family_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),
  invite_code TEXT UNIQUE NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 멤버십 (가족 그룹 ↔ 사용자)
CREATE TABLE memberships (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, group_id)
);

-- 할 일
CREATE TABLE todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),
  due_at TIMESTAMPTZ,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
  recurrence JSONB,
  done BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_todos_group_id ON todos(group_id);
CREATE INDEX idx_todos_due_at ON todos(due_at);

-- RLS 활성화
ALTER TABLE family_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos ENABLE ROW LEVEL SECURITY;

-- 정책: 자신이 멤버인 그룹의 todo만 SELECT
CREATE POLICY "members_select_todos" ON todos
  FOR SELECT USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

-- 정책: 자신이 멤버인 그룹의 todo만 INSERT
CREATE POLICY "members_insert_todos" ON todos
  FOR INSERT WITH CHECK (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
    AND created_by = auth.uid()
  );

-- 정책: 자신이 멤버인 그룹의 todo만 UPDATE/DELETE
CREATE POLICY "members_modify_todos" ON todos
  FOR UPDATE USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

CREATE POLICY "members_delete_todos" ON todos
  FOR DELETE USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

-- updated_at 자동 갱신 트리거
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_todos_updated_at BEFORE UPDATE ON todos
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
```

---

## 4. API Specification

### 4.1 호출 방식

별도 REST 구현 없음. Supabase JS SDK가 PostgREST 인터페이스로 자동 노출하는 메서드를 그대로 사용.

### 4.2 핵심 SDK 호출 패턴

| # | 동작 | SDK 호출 |
|---|---|---|
| 1 | 매직 링크 로그인 | `supabase.auth.signInWithOtp({ email })` |
| 2 | 익명 시작 | `supabase.auth.signInAnonymously()` |
| 3 | 가족 그룹 생성 | `supabase.from('family_groups').insert({ name, invite_code }).select().single()` |
| 4 | 초대 코드로 입장 | `supabase.from('memberships').insert({ user_id, group_id, role: 'member' })` |
| 5 | todo 목록 조회 | `supabase.from('todos').select('*').eq('group_id', groupId).order('due_at')` |
| 6 | todo 추가 | `supabase.from('todos').insert({ ... })` |
| 7 | todo 수정 | `supabase.from('todos').update({ done: true }).eq('id', id)` |
| 8 | todo 삭제 | `supabase.from('todos').delete().eq('id', id)` |
| 9 | Realtime 구독 | `supabase.channel('todos:groupId').on('postgres_changes', { event: '*', schema: 'public', table: 'todos', filter: \`group_id=eq.${groupId}\` }, cb).subscribe()` |

### 4.3 에러 응답 패턴

Supabase는 `{ data, error }` 형태 반환. `error.code` (Postgres SQLSTATE) 또는 `error.message`로 분기.

| 상태 | error.code | 처리 |
|---|---|---|
| 인증 실패 | (auth 모듈 error) | 로그인 화면 리다이렉트 |
| RLS 위반 | `42501` | "권한이 없습니다" 토스트 |
| 유니크 위반 (초대 코드 충돌) | `23505` | 초대 코드 재생성 (서비스 레이어 자동 재시도) |
| 체크 제약 위반 (텍스트 길이 등) | `23514` | 사용자에게 "입력값을 확인해주세요" |

---

## 5. UI/UX Design

### 5.1 Screen Layout (모바일 우선, 세로)

```
┌─────────────────────────────────────┐
│ 우리 가족 (3명)        🔄 동기화중   │  ← 헤더
├─────────────────────────────────────┤
│ ┌─────────────────────────────────┐ │
│ │ 내일 오후 6시 회의             │ │  ← 자연어 입력
│ │                       [추가]   │ │
│ └─────────────────────────────────┘ │
│   📌 미리보기: 내일 오후 6시         │  ← 파싱 결과 칩
├─────────────────────────────────────┤
│ [전체] [오늘] [이번주] [지남]        │  ← 필터 칩
├─────────────────────────────────────┤
│ ⚠️ 지난                              │
│ ┃ 약 복용 (어제 오후 8시)            │  ← overdue 빨강
│ ┃                          ⭕ 🗑    │
├─────────────────────────────────────┤
│ 🟠 오늘                              │
│ ┃ 회의 (오후 6시)                    │  ← today 주황
│ ┃                          ⭕ 🗑    │
├─────────────────────────────────────┤
│ 🟡 D-2                               │
│ ┃ 장보기 (모레)                      │  ← soon 노랑
│ ┃                          ⭕ 🗑    │
├─────────────────────────────────────┤
│ ⚪ 일반                              │
│ ┃ 책 읽기 (마감 없음)                │
│ ┃                          ⭕ 🗑    │
└─────────────────────────────────────┘
                              [⚙️ 설정]
```

### 5.2 User Flow

```
[최초 진입]
  Splash → 로그인(매직 링크 또는 익명)
    → 그룹 선택 (가입된 그룹 / 새로 만들기 / 초대 코드 입력)
    → 메인 todo 페이지

[일상 사용]
  메인 페이지 → 자연어 입력 → 추가
                ↓ (실패 시)
              datetime-local 폴백

[가족 초대]
  메인 → 설정 → 초대 코드 복사 → 가족에게 공유
                ↓
  가족: 로그인 → "초대 코드로 들어가기" → 메인 (공유 리스트)
```

### 5.3 Component List

| Component | Location | Responsibility |
|-----------|----------|----------------|
| AuthView | src/presentation/AuthView.js | 매직 링크/익명 로그인 UI |
| GroupView | src/presentation/GroupView.js | 그룹 선택/생성/초대 코드 입장 |
| TodoView | src/presentation/TodoView.js | 메인 리스트 + 입력 박스 |
| FilterView | src/presentation/FilterView.js | 필터 칩 (전체/오늘/이번주/지남) |
| SettingsView | src/presentation/SettingsView.js | 그룹 이름·초대 코드·Export/Import·로그아웃 |

### 5.4 Page UI Checklist

#### Login Page (`AuthView`)
- [ ] 이메일 입력 필드 (`type=email`, 키보드 이메일 모드)
- [ ] "매직 링크 받기" 버튼 (44×44 px 이상)
- [ ] 매직 링크 전송 후 안내 메시지 ("이메일을 확인하세요")
- [ ] "익명으로 시작" 부가 버튼 (혼자 쓰기, 가족 공유 없이)
- [ ] 잘못된 이메일 형식 인라인 에러

#### Group Selection (`GroupView`)
- [ ] 가입된 가족 그룹 카드 목록 (이름 + 멤버 수 표시)
- [ ] "새 가족 그룹 만들기" 버튼 → 이름 입력 → 초대 코드 자동 생성
- [ ] "초대 코드로 들어가기" 입력 필드 (6자리) + 입장 버튼
- [ ] 잘못된 코드 시 인라인 에러

#### Main Todo Page (`TodoView` + `FilterView`)
- [ ] 헤더: 가족 그룹 이름 + 멤버 수
- [ ] 동기화 상태 아이콘: ✅ 연결됨 / 🔄 동기화중 / ⚠️ 오프라인
- [ ] 자연어 입력 박스 (큰 글자, 한국어 IME 친화)
- [ ] 자연어 파싱 결과 미리보기 칩 (성공 시 "📌 내일 오후 6시")
- [ ] datetime-local 폴백 입력 (인식 실패 시 자동 노출)
- [ ] 우선순위 토글 (높음/중간/낮음, 기본 중간)
- [ ] 반복 일정 설정 토글 → 매일/매주(요일)/매월(일자)
- [ ] 추가 버튼 (44×44 px 이상)
- [ ] 필터 칩 4개: 전체 / 오늘 / 이번주 / 지남
- [ ] todo 카드 (각 항목):
  - [ ] 단계별 좌측 색상 띠 (D-3 노랑/오늘 주황/지남 빨강) + 단계 아이콘 (색맹 대응)
  - [ ] 본문 텍스트
  - [ ] 마감 표시 (자연어 "내일 오후 6시", 한국어)
  - [ ] 완료 체크박스 (큰 터치 영역)
  - [ ] 우선순위 뱃지 (높음만 노출, 그 외 숨김)
  - [ ] 반복 뱃지 (🔁 매주 월요일 등)
  - [ ] 삭제 버튼
- [ ] 빈 상태: 일러스트 + "할 일이 없어요. 첫 항목을 추가해보세요." 안내

#### Settings Page (`SettingsView`)
- [ ] 가족 그룹 이름 (owner는 편집, member는 읽기)
- [ ] 초대 코드 표시 + 복사 버튼 + "새 코드 발급" 버튼 (owner만)
- [ ] 멤버 목록 (이메일 또는 익명 표시명, owner는 제거 가능)
- [ ] JSON Export 버튼 (다운로드)
- [ ] JSON Import 버튼 (가족 그룹 외부에 백업 복원)
- [ ] 로그아웃 버튼
- [ ] 앱 정보 (버전, 프라이버시 안내 "데이터는 가족 그룹 외부에 노출되지 않습니다")

---

## 6. Error Handling

### 6.1 Error Code Definition

| Code | Message (한국어) | Cause | Handling |
|------|------------------|-------|----------|
| `auth/invalid-email` | 이메일 형식이 올바르지 않습니다 | 입력 오류 | 인라인 에러 |
| `auth/otp-expired` | 매직 링크가 만료되었습니다 | 시간 초과 | 재전송 버튼 노출 |
| `network/offline` | 인터넷 연결을 확인해주세요 | 오프라인 | 캐시된 데이터로 읽기 모드, 쓰기 비활성 + 상단 배너 |
| `pg/23505` | 잠시 후 다시 시도해주세요 | 초대 코드 unique 충돌 | 서비스 레이어에서 자동 재생성 (사용자 안 보임) |
| `pg/42501` | 권한이 없습니다 | RLS 위반 | "가족 그룹에 다시 입장해주세요" 토스트 |
| `pg/23514` | 입력값을 확인해주세요 | check 제약 위반 | 인라인 에러 |
| `sync/conflict` | 다른 가족이 먼저 수정했어요. 최신 내용으로 갱신합니다. | last-write-wins 안내 | 토스트 알림, 최신 데이터 자동 반영 |
| `nl/parse-failed` | 마감일을 인식하지 못했어요. 직접 선택해주세요. | 자연어 파싱 실패 | datetime-local 폴백 자동 전환 |

### 6.2 Error Response Format (앱 내 표준)

도메인/서비스 레이어가 throw하는 에러는 다음 형태로 정규화:

```js
// AppError (도메인 errors 모듈)
{ code: string, message: string, details?: object }
```

Presentation 레이어는 `error.code`로 분기해 위 표의 메시지를 표시.

---

## 7. Security Considerations

- [x] **XSS 방지**: 모든 사용자 입력은 `textContent`로만 렌더. `innerHTML` 절대 사용 금지.
- [x] **service role key 노출 금지**: 클라이언트 코드(config.js)에는 `BAAS_ANON_KEY`만. service key는 어디에도 두지 않음.
- [x] **HTTPS**: Supabase는 기본 HTTPS. 정적 호스팅도 HTTPS 강제.
- [x] **RLS**: 모든 테이블 RLS 활성화 + 정책으로 가족 그룹 외부 접근 차단.
- [x] **CSRF**: Supabase JS SDK는 토큰 기반 (Authorization 헤더). 쿠키 기반 아님 → CSRF 무관.
- [x] **초대 코드 brute force 완화**: 62^6 ≈ 568억 조합. Phase 2에서 그룹당 시도 횟수 제한 추가 검토.
- [x] **CSP 헤더**: 정적 호스팅 설정에 `default-src 'self'; connect-src 'self' https://*.supabase.co;` (가능한 호스팅 기준)
- [ ] **Rate Limiting**: Supabase Free Tier는 기본 제한. 트래픽이 늘면 Pro 또는 Edge Function 도입 검토 (Phase 3).
- [x] **PII 최소화**: 사용자 데이터는 이메일·todo 텍스트뿐. 외부 분석/광고 SDK 없음.

---

## 8. Test Plan

> 본 프로젝트는 빌드 없는 정적 파일이므로 테스트 전략은 (a) 도메인 단위 점검 (브라우저 콘솔 또는 Vitest 옵션) + (b) 수동 시나리오로 구성. Playwright 도입은 Phase 3로 미룸.

### 8.1 Test Scope

| Type | Target | Tool | Phase |
|------|--------|------|-------|
| L1: SDK 호출 | Supabase Auth/CRUD/Realtime | 수동 또는 Vitest | Do |
| L2: UI 액션 | 폼·필터·카드 동작 | 수동 시나리오 | Do |
| L3: E2E 가족 공유 | 2개 브라우저 동시 사용 | 수동 (Chrome + Safari) | Do |

### 8.2 L1: Supabase SDK Test Scenarios

| # | 호출 | 입력 조건 | 기대 결과 |
|---|---|---|---|
| 1 | `from('todos').select()` | 내 그룹 멤버 상태 | 내 그룹 todo만 반환 |
| 2 | `from('todos').select()` | 비멤버 그룹 ID로 필터 | 빈 배열 (RLS) |
| 3 | `from('todos').insert()` | 유효 데이터 + 내 그룹 | id 포함 객체 반환 |
| 4 | `from('todos').insert()` | 다른 그룹 group_id 주입 | error.code = `42501` |
| 5 | `from('todos').insert()` | text 501자 | error.code = `23514` |
| 6 | `auth.signInWithOtp` | 유효 이메일 | 매직 링크 전송 성공 |
| 7 | `channel(...).on('postgres_changes')` | 같은 그룹 INSERT | 콜백 발화 (< 2초) |

### 8.3 L2: UI Action Test Scenarios

| # | Page | Action | Expected | Data Check |
|---|---|---|---|---|
| 1 | Login | 빈 이메일 + 매직 링크 클릭 | 인라인 에러 노출 | API 호출 안 함 |
| 2 | Main | "내일 오후 6시 회의" 입력 | 칩에 미리보기 + 추가 시 dueAt = 내일 18:00 | DB 저장 |
| 3 | Main | "ㄱㄴㄷ" 입력 | datetime-local 폴백 자동 노출 | 폴백으로 입력 가능 |
| 4 | Main | 지난 todo 카드 | 좌측 빨강 띠 + ⚠️ 아이콘 | `dueStage='overdue'` 클래스 |
| 5 | Main | 오늘 마감 todo 카드 | 좌측 주황 띠 + 🟠 아이콘 | `dueStage='today'` 클래스 |
| 6 | Main | 반복 일정 todo 완료 체크 | 다음 회차 자동 생성 | 새 row insert |
| 7 | Main | 필터 "지남" 클릭 | overdue 항목만 표시 | 개수 일치 |
| 8 | Settings | 초대 코드 "복사" | 클립보드에 6자리 코드 | navigator.clipboard 검증 |
| 9 | Settings | JSON Export | 파일 다운로드 (browse/save) | 파일에 모든 todo 포함 |

### 8.4 L3: E2E Scenario Test Scenarios

| # | Scenario | Steps | Success Criteria |
|---|---|---|---|
| 1 | 첫 가입 | 익명 시작 → 그룹 생성 → todo 추가 | 모든 단계 에러 없음 |
| 2 | 가족 초대 흐름 | A: 그룹 생성/코드 복사 → B: 다른 브라우저 로그인/코드 입력 → 같은 리스트 확인 | B 화면에 A의 todo 보임 |
| 3 | 실시간 동시 편집 | A·B 동시 열람 → A가 추가 → B 화면 자동 갱신 | < 2초 |
| 4 | 동시 수정 충돌 | A·B가 같은 todo 동시 편집 → 후 저장이 이김 + 토스트 | 토스트 노출 + 최신 데이터 표시 |
| 5 | 오프라인 진입 | 비행기 모드 → 앱 진입 → 캐시 리스트 표시 + 상단 오프라인 배너 + 쓰기 버튼 비활성 | 빈 화면 아님 |
| 6 | 자연어 10개 패턴 | "오늘/내일/모레/이번 주 X/다음 주 X/N일 뒤/N시간 뒤/오후 N시/오전 N시 반/N월 N일" 입력 | 9개 이상 정확 인식 |
| 7 | 색맹 시뮬레이션 | Chrome DevTools 색맹 필터 → 단계별 카드 식별 | 아이콘으로 구별 가능 |

### 8.5 Seed Data Requirements

| Entity | 최소 개수 | 필수 필드 |
|---|:---:|---|
| auth.users | 2 | 서로 다른 이메일 |
| family_groups | 2 | 서로 다른 invite_code |
| memberships | 3 | (userA-group1 owner), (userB-group1 member), (userA-group2 owner) |
| todos | 6 | 각 그룹별 3개 (과거 1, 오늘 1, 미래 1), 반복 1개 포함 |

> Do 페이즈에서 `supabase/seed.sql` 작성. Check 페이즈에서 실행.

---

## 9. Clean Architecture

> 본 프로젝트의 한국어 주석 규칙: `.claude/skills/code.rules.md` — 비전공자 친화 한국어 주석 필수.

### 9.1 Layer Structure

| Layer | 책임 | 위치 |
|-------|------|------|
| **Presentation** | UI 컴포넌트, DOM 조작, 이벤트 핸들러 | `todo-app-v3/src/presentation/` |
| **Application** | 유스케이스 (TodoService, AuthService, SyncService) | `todo-app-v3/src/application/` |
| **Domain** | 엔티티, 순수 비즈니스 규칙 (자연어 파서, 마감 단계, 반복 계산) | `todo-app-v3/src/domain/` |
| **Infrastructure** | Supabase 어댑터, localStorage 캐시 | `todo-app-v3/src/infrastructure/` |

### 9.2 Dependency Rules

```
┌──────────────────────────────────────────────────────────┐
│              의존 방향 (안쪽으로만)                       │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  Presentation ─→ Application ─→ Domain ←── Infrastructure│
│                       │                                  │
│                       └────→ Infrastructure              │
│                                                          │
│  규칙: 내부 레이어는 외부 레이어에 절대 의존하지 않는다     │
│        Domain은 어떤 외부 모듈도 import하지 않는다         │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 9.3 File Import Rules

| From | Can Import | Cannot Import |
|------|-----------|---------------|
| Presentation | Application, Domain (타입/순수 함수) | Infrastructure 직접 사용 금지 |
| Application | Domain, Infrastructure | Presentation |
| Domain | (없음) | 모든 외부 |
| Infrastructure | Domain (엔티티 타입) | Application, Presentation |

### 9.4 This Feature's Layer Assignment

| Component | Layer | Location |
|-----------|-------|----------|
| Todo (엔티티 + dueStage 계산) | Domain | `src/domain/Todo.js` |
| NaturalDate (자연어 → ISO) | Domain | `src/domain/NaturalDate.js` |
| Recurrence (다음 회차 계산) | Domain | `src/domain/Recurrence.js` |
| DueStage (D-3/오늘/지남 판정) | Domain | `src/domain/DueStage.js` |
| AppError (에러 코드) | Domain | `src/domain/errors.js` |
| TodoService | Application | `src/application/TodoService.js` |
| AuthService | Application | `src/application/AuthService.js` |
| SyncService (Realtime + 캐시 조율) | Application | `src/application/SyncService.js` |
| SupabaseTodoRepository | Infrastructure | `src/infrastructure/SupabaseTodoRepository.js` |
| SupabaseAuthAdapter | Infrastructure | `src/infrastructure/SupabaseAuthAdapter.js` |
| LocalCacheRepository | Infrastructure | `src/infrastructure/LocalCacheRepository.js` |
| AuthView | Presentation | `src/presentation/AuthView.js` |
| GroupView | Presentation | `src/presentation/GroupView.js` |
| TodoView | Presentation | `src/presentation/TodoView.js` |
| FilterView | Presentation | `src/presentation/FilterView.js` |
| SettingsView | Presentation | `src/presentation/SettingsView.js` |

---

## 10. Coding Convention Reference

### 10.1 Naming Conventions

| Target | Rule | Example |
|--------|------|---------|
| 파일 (엔티티/뷰) | PascalCase | `Todo.js`, `TodoView.js` |
| 파일 (유틸/순수) | PascalCase 또는 camelCase | `NaturalDate.js`, `formatDate.js` |
| 함수 | camelCase, 동사+명사 | `parseNaturalDate()`, `calculateDueStage()` |
| 상수 | UPPER_SNAKE_CASE | `DUE_STAGE_THRESHOLDS`, `INVITE_CODE_LENGTH` |
| 도메인 엔티티 (typedef) | PascalCase | `Todo`, `Recurrence` |
| 폴더 | kebab-case (필요 시) | 본 프로젝트는 `domain/application/...` 단어형 |

### 10.2 Import Order

```js
// 1. 외부 의존 (Supabase SDK 등) — infrastructure 레이어에만 등장
import { createClient } from '@supabase/supabase-js';

// 2. 도메인 (가장 안쪽 레이어)
import { calculateDueStage } from '../domain/DueStage.js';
import { parseNaturalDate } from '../domain/NaturalDate.js';

// 3. 애플리케이션 (유스케이스)
import { TodoService } from '../application/TodoService.js';

// 4. 인프라 (외부 어댑터)
import { LocalCacheRepository } from '../infrastructure/LocalCacheRepository.js';

// 5. 같은 레이어 상대 import
import { renderTodoCard } from './TodoCard.js';
```

### 10.3 Environment Variables

| Variable | 용도 | Scope | 노출 가능 |
|----------|------|-------|:---:|
| `BAAS_URL` | Supabase 프로젝트 URL | Client | ✅ |
| `BAAS_ANON_KEY` | Supabase 익명 키 (RLS 전제) | Client | ✅ |

> service role key는 **절대** 클라이언트 코드에 두지 않는다.
> 정적 호스팅이므로 `config.js`(.gitignore)에 두고 `config.example.js`를 저장소에 커밋.

### 10.4 This Feature's Conventions

| Item | Convention |
|------|-----------|
| 주석 언어 | **한국어, 비전공자 친화** (skills/code.rules.md) |
| 시간 저장 | ISO 8601 UTC (`new Date().toISOString()`) |
| 시간 표시 | 한국어 자연어 ("내일 오후 6시", "다음 주 월요일") |
| 에러 메시지 (사용자) | 한국어 |
| 에러 로그 (console) | 영문 (디버깅 용이) |
| 모듈 시스템 | ES Modules (`<script type="module">`) |
| DOM 갱신 | 항상 `textContent` (XSS 차단) |
| State | 도메인 모듈 + 옵저버 (v2 패턴) |

---

## 11. Implementation Guide

### 11.1 File Structure

```
todo-app-v3/
├── index.html
├── styles.css
├── manifest.webmanifest          # Phase 3 PWA 대비
├── config.example.js             # 환경변수 예시 (커밋)
├── config.js                     # 실제 키 (gitignore)
└── src/
    ├── main.js                   # 부트스트랩
    ├── domain/
    │   ├── Todo.js
    │   ├── NaturalDate.js
    │   ├── Recurrence.js
    │   ├── DueStage.js
    │   └── errors.js
    ├── application/
    │   ├── TodoService.js
    │   ├── AuthService.js
    │   └── SyncService.js
    ├── infrastructure/
    │   ├── SupabaseTodoRepository.js
    │   ├── SupabaseAuthAdapter.js
    │   └── LocalCacheRepository.js
    └── presentation/
        ├── AuthView.js
        ├── GroupView.js
        ├── TodoView.js
        ├── FilterView.js
        └── SettingsView.js

supabase/
├── schema.sql                    # 테이블 + RLS
└── seed.sql                      # 테스트 시드
```

### 11.2 Implementation Order

1. [ ] Supabase 프로젝트 생성 + 무료 티어 한도 확인
2. [ ] `supabase/schema.sql` 적용 (테이블 + RLS 정책 + 트리거)
3. [ ] Domain 모듈 (Todo, DueStage, NaturalDate, Recurrence, errors) + 단위 점검 (콘솔 또는 Vitest)
4. [ ] Infrastructure (SupabaseAuthAdapter, SupabaseTodoRepository, LocalCacheRepository)
5. [ ] Application (AuthService, TodoService, SyncService)
6. [ ] Presentation 1 단계: AuthView + GroupView
7. [ ] Presentation 2 단계: TodoView (입력 + 카드 렌더) + FilterView
8. [ ] Presentation 3 단계: SettingsView (초대 코드, Export/Import, 로그아웃)
9. [ ] SyncService에 Realtime 구독 연결 + LocalCache hydration
10. [ ] 수동 시나리오 7개 (§5.4 + §8.3 + §8.4) 검증
11. [ ] Lighthouse 모바일 측정 (목표: Performance ≥85, Accessibility ≥95)

### 11.3 Session Guide

> Design 문서의 Implementation Guide에서 자동 도출. 멀티세션 구현에 사용 (`/pdca do todo-app-v3 --scope module-N`).

#### Module Map

| Module | Scope Key | 설명 | Turn 추정 |
|---|---|---|:---:|
| 인프라 셋업 | `module-1` | Supabase 프로젝트, schema.sql, RLS, config.example.js | 15-20 |
| 도메인 | `module-2` | Todo, NaturalDate(핵심 10패턴), Recurrence, DueStage, errors | 30-40 |
| 인프라 어댑터 | `module-3` | SupabaseAuthAdapter, SupabaseTodoRepository, LocalCacheRepository | 25-30 |
| 애플리케이션 | `module-4` | AuthService, TodoService, SyncService (Realtime+캐시) | 30-35 |
| 인증·그룹 UI | `module-5` | AuthView, GroupView | 25-30 |
| 메인 todo UI | `module-6` | TodoView (입력·카드·반복) + FilterView | 35-45 |
| 설정·통합 | `module-7` | SettingsView + 통합 + 수동 시나리오 검증 | 25-30 |

#### Recommended Session Plan

| Session | Phase | Scope | Turns |
|---------|-------|-------|:-----:|
| Session 1 (현재) | Plan + Design | 전체 | 25-30 |
| Session 2 | Do | `--scope module-1,module-2` | 45-55 |
| Session 3 | Do | `--scope module-3,module-4` | 50-60 |
| Session 4 | Do | `--scope module-5,module-6` | 55-65 |
| Session 5 | Do | `--scope module-7` | 25-30 |
| Session 6 | Check (Analyze) | 전체 — Gap analysis vs 본 Design | 30-40 |
| Session 7 | Act + Report | 전체 — iterate + 완료 보고서 | 30-40 |

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-05-17 | Initial draft via `/pdca design todo-app-v3`. Checkpoint 3에서 Option C(Pragmatic Realtime + Lightweight Cache) 선택. | bbobaimac@gmail.com |
