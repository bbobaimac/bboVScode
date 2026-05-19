// ============================================================================
// Supabase 연결 설정 — 예시 파일
// ============================================================================
// 이 파일은 "어떤 키들이 필요한지"를 보여주는 견본입니다. 실제 값은 들어 있지
// 않으며, 그대로는 동작하지 않습니다.
//
// 사용 방법:
//   1) 이 파일을 같은 폴더에 `config.js` 라는 이름으로 복사하세요.
//        예: cp config.example.js config.js
//   2) Supabase 대시보드 → Settings → API 페이지에서
//        - Project URL (예: https://xxxxx.supabase.co)
//        - anon public key (긴 eyJ... 로 시작하는 문자열)
//      두 개를 복사해 아래 자리에 붙여 넣으세요.
//   3) 만들어진 `config.js`는 git에 올라가지 않습니다(.gitignore).
//
// ⚠️ 중요:
//   - 절대로 service_role 키를 여기에 넣지 마세요. 그 키는 서버 전용이며,
//     클라이언트(브라우저)에 노출되면 RLS 정책이 무력화됩니다.
//   - 여기 들어가는 것은 "anon" (공개) 키만입니다. 이 키는 RLS 정책이 켜진
//     상태에서만 안전합니다.
// ============================================================================

export const config = {
  // Supabase 프로젝트 URL (대시보드 Settings → API → "Project URL")
  BAAS_URL: 'https://your-project-id.supabase.co',

  // Supabase anon (public) 키 — 브라우저에 노출되어도 안전한 공개 키
  // 대시보드 Settings → API → "Project API keys" → "anon" "public"
  BAAS_ANON_KEY: 'your-anon-public-key-here'
};
