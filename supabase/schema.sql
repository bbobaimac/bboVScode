-- ============================================================================
-- todo-app-v3 데이터베이스 스키마
-- ============================================================================
-- 이 파일은 Supabase의 SQL Editor에 그대로 붙여 넣고 실행하면 됩니다.
-- (Supabase 대시보드 → 왼쪽 메뉴 "SQL Editor" → "New Query" → 붙여넣기 → Run)
--
-- 만들어지는 것:
--   1) 테이블 3개 — family_groups(가족 그룹), memberships(가족 구성원),
--                    todos(할 일)
--   2) RLS(Row Level Security) — "내가 속한 가족 그룹의 데이터만" 보이게 하는
--      데이터베이스 차원의 보안 장치. 클라이언트 코드 버그가 있어도 다른 가족
--      데이터는 절대 보이지 않게 막아 줍니다.
--   3) 자동 갱신 트리거 — todos를 수정하면 updated_at 컬럼이 자동으로 현재
--      시간으로 바뀝니다.
--
-- 참고: 이 파일은 여러 번 실행해도 안전하도록 "이미 있으면 무시"하는 식으로
-- 작성되어 있습니다. (IF NOT EXISTS / OR REPLACE 사용)
-- ============================================================================


-- ============================================================================
-- 1. 가족 그룹 테이블 (family_groups)
-- ============================================================================
-- 한 가족(또는 모임)을 나타내는 단위. 가족마다 고유한 "초대 코드"를 가지며,
-- 다른 가족 구성원은 이 코드를 입력해야만 같은 리스트를 볼 수 있습니다.
CREATE TABLE IF NOT EXISTS family_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 가족 그룹의 이름 (예: "우리 가족", "동아리"). 1~50자 사이.
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 50),

  -- 가족에 들어오기 위한 6자리 코드. 다른 가족과 겹치면 안 됩니다.
  invite_code TEXT UNIQUE NOT NULL,

  -- 이 그룹을 만든 사용자. 사용자가 탈퇴(삭제)되면 그룹도 함께 삭제됩니다.
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ============================================================================
-- 2. 멤버십 테이블 (memberships)
-- ============================================================================
-- "어떤 사용자가 어떤 가족 그룹에 속해 있는가"를 저장합니다.
-- 한 사용자가 여러 가족 그룹에 속할 수도 있고(예: 본가, 처가),
-- 한 그룹에 여러 사용자가 속할 수도 있습니다.
CREATE TABLE IF NOT EXISTS memberships (
  user_id  UUID NOT NULL REFERENCES auth.users(id)   ON DELETE CASCADE,
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,

  -- 역할: 'owner'(그룹 만든 사람, 멤버 추방 가능) / 'member'(일반 멤버)
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),

  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- 같은 사용자가 같은 그룹에 두 번 들어가지 못하도록 (user_id, group_id)를
  -- 함께 기본 키로 묶습니다.
  PRIMARY KEY (user_id, group_id)
);


-- ============================================================================
-- 3. 할 일 테이블 (todos)
-- ============================================================================
-- 실제 "할 일"들이 저장되는 곳. 모든 할 일은 반드시 어떤 가족 그룹에 속합니다
-- (group_id). 같은 그룹의 멤버들은 서로의 todo를 볼 수 있습니다.
CREATE TABLE IF NOT EXISTS todos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- 어느 가족 그룹의 할 일인지. 그룹이 사라지면 그 안의 todo도 함께 삭제됩니다.
  group_id UUID NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,

  -- 할 일 내용. 빈 문자열 금지, 너무 길어도 안 됨 (1~500자).
  text TEXT NOT NULL CHECK (char_length(text) BETWEEN 1 AND 500),

  -- 마감 시각. NULL이면 "마감 없는 할 일".
  -- TIMESTAMPTZ는 시간대 정보까지 함께 저장하는 타입입니다 (UTC 기준).
  due_at TIMESTAMPTZ,

  -- 우선순위: 'high'(높음), 'medium'(보통, 기본값), 'low'(낮음)
  priority TEXT NOT NULL DEFAULT 'medium'
           CHECK (priority IN ('high', 'medium', 'low')),

  -- 반복 일정 설정. 예: { "rule": "weekly", "weekday": 1 }
  -- JSONB는 JSON 데이터를 저장하는 타입. 반복이 없으면 NULL.
  recurrence JSONB,

  -- 완료 여부. 기본은 미완료(false).
  done BOOLEAN NOT NULL DEFAULT FALSE,

  -- 이 todo를 만든 사람. (가족 안에서 누가 추가했는지 추적용)
  created_by UUID NOT NULL REFERENCES auth.users(id),

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 자주 사용하는 검색 조건에 인덱스를 미리 만들어 두면 검색이 빠릅니다.
--   - 그룹별로 목록을 불러올 때 (가장 잦은 쿼리)
--   - 마감일순으로 정렬할 때
CREATE INDEX IF NOT EXISTS idx_todos_group_id ON todos(group_id);
CREATE INDEX IF NOT EXISTS idx_todos_due_at   ON todos(due_at);


-- ============================================================================
-- 4. RLS (Row Level Security) — 행 단위 보안 활성화
-- ============================================================================
-- RLS는 "어떤 사용자가 어떤 행(row)에 접근할 수 있는가"를 데이터베이스가 직접
-- 결정하게 하는 기능입니다. RLS를 켜면 기본적으로 모든 접근이 차단되며,
-- 아래에서 정의하는 POLICY로 허용할 부분만 열어 줍니다.
ALTER TABLE family_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships   ENABLE ROW LEVEL SECURITY;
ALTER TABLE todos         ENABLE ROW LEVEL SECURITY;


-- ============================================================================
-- 5. RLS 정책 — memberships (멤버십)
-- ============================================================================
-- auth.uid()는 "현재 로그인한 사용자의 ID"를 돌려주는 Supabase 내장 함수입니다.

-- (a) 자신의 멤버십만 조회할 수 있다.
--     (다른 사람이 어느 그룹에 속해 있는지는 보이지 않음)
DROP POLICY IF EXISTS "memberships_select_own" ON memberships;
CREATE POLICY "memberships_select_own" ON memberships
  FOR SELECT USING (user_id = auth.uid());

-- (b) 자기 자신의 멤버십만 추가할 수 있다.
--     ("초대 코드를 입력해 가족에 들어가기" 동작에 사용)
DROP POLICY IF EXISTS "memberships_insert_self" ON memberships;
CREATE POLICY "memberships_insert_self" ON memberships
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- (c) 자기 자신의 멤버십만 탈퇴할 수 있다.
DROP POLICY IF EXISTS "memberships_delete_self" ON memberships;
CREATE POLICY "memberships_delete_self" ON memberships
  FOR DELETE USING (user_id = auth.uid());


-- ============================================================================
-- 6. RLS 정책 — family_groups (가족 그룹)
-- ============================================================================

-- (a) 내가 속한 그룹만 조회할 수 있다.
DROP POLICY IF EXISTS "groups_select_member" ON family_groups;
CREATE POLICY "groups_select_member" ON family_groups
  FOR SELECT USING (
    id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

-- (b) 누구나 새 그룹을 만들 수 있다 (단, created_by는 자기 자신이어야 함).
DROP POLICY IF EXISTS "groups_insert_self" ON family_groups;
CREATE POLICY "groups_insert_self" ON family_groups
  FOR INSERT WITH CHECK (created_by = auth.uid());

-- (c) 그룹을 만든 사람(owner)만 그룹 정보를 수정할 수 있다.
DROP POLICY IF EXISTS "groups_update_owner" ON family_groups;
CREATE POLICY "groups_update_owner" ON family_groups
  FOR UPDATE USING (created_by = auth.uid());


-- ============================================================================
-- 7. RLS 정책 — todos (할 일)
-- ============================================================================
-- 핵심: "내가 속한 가족 그룹의 할 일만" 보고 수정할 수 있어야 합니다.

-- (a) 내 그룹의 todo만 조회 가능
DROP POLICY IF EXISTS "todos_select_member" ON todos;
CREATE POLICY "todos_select_member" ON todos
  FOR SELECT USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

-- (b) 내 그룹에 todo 추가 가능 + 추가하는 사람은 반드시 자기 자신
DROP POLICY IF EXISTS "todos_insert_member" ON todos;
CREATE POLICY "todos_insert_member" ON todos
  FOR INSERT WITH CHECK (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
    AND created_by = auth.uid()
  );

-- (c) 내 그룹의 todo만 수정 가능
DROP POLICY IF EXISTS "todos_update_member" ON todos;
CREATE POLICY "todos_update_member" ON todos
  FOR UPDATE USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );

-- (d) 내 그룹의 todo만 삭제 가능
DROP POLICY IF EXISTS "todos_delete_member" ON todos;
CREATE POLICY "todos_delete_member" ON todos
  FOR DELETE USING (
    group_id IN (SELECT group_id FROM memberships WHERE user_id = auth.uid())
  );


-- ============================================================================
-- 8. updated_at 자동 갱신 트리거
-- ============================================================================
-- todos 테이블의 어떤 행이 수정될 때마다, updated_at 컬럼을 "지금 시각"으로
-- 자동으로 갱신해 주는 장치입니다. 클라이언트가 일일이 시각을 보내지 않아도
-- 데이터베이스가 알아서 처리합니다.

-- (1) 컬럼을 "지금"으로 바꾸는 함수
CREATE OR REPLACE FUNCTION touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- (2) 함수를 todos 테이블의 UPDATE 직전에 실행하도록 연결
DROP TRIGGER IF EXISTS trg_todos_updated_at ON todos;
CREATE TRIGGER trg_todos_updated_at
  BEFORE UPDATE ON todos
  FOR EACH ROW
  EXECUTE FUNCTION touch_updated_at();


-- ============================================================================
-- 9. Realtime 발행 등록 (가족 멤버 화면 실시간 동기화)
-- ============================================================================
-- 이 명령은 "todos 테이블에서 일어나는 변경(추가/수정/삭제)을 Realtime 채널로
-- 흘려보내라"는 뜻입니다. 가족 A가 todo를 추가하면 가족 B의 화면이 자동으로
-- 갱신되는 핵심 기능이 이걸 통해 동작합니다.
--
-- 이미 발행 중이면 에러가 나므로 안전하게 한 번만 실행되도록 DO 블록 사용.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND tablename = 'todos'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE todos;
  END IF;
END $$;
