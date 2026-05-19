// ============================================================================
// Supabase 클라이언트 — 앱 전체가 공유하는 단일 연결
// ============================================================================
// "Supabase 클라이언트"란 우리 앱이 Supabase 서버와 대화할 때 쓰는 "전화기"
// 같은 존재입니다. 앱 안에서 이 전화기를 여러 개 만들지 않고 딱 하나만 만든
// 다음, 모든 인프라 모듈이 이 하나의 전화기를 빌려 씁니다(싱글톤 패턴).
//
// 왜 하나만?
//   - 인증 토큰, 실시간 채널 등 "현재 상태"를 하나로 통일해야 일관됩니다.
//   - 여러 개 만들면 토큰 갱신이 어긋나거나 같은 데이터를 두 번 받는 문제가
//     생길 수 있습니다.
//
// 외부 의존:
//   - @supabase/supabase-js (CDN ESM 로드 — 빌드 없는 정적 파일 정책 유지)
//
// ⚠️ 이 모듈은 "infrastructure" 레이어에 속합니다. 도메인 코드는 절대 이
// 파일을 import 하지 않습니다(Clean Architecture 규칙).
// ============================================================================

// Supabase 자바스크립트 SDK를 ESM CDN에서 직접 가져옵니다.
// (빌드 도구 없이도 import가 동작하도록 한 방식 — esm.sh가 ESM 포맷으로
//  변환해 줍니다)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

// 사용자가 직접 채워 넣은 키들 (config.js — gitignore 됨)
import { config } from '../../config.js';


// 내부 캐시 — 같은 클라이언트를 반복해서 만들지 않도록 보관해 둡니다.
let _client = null;


/**
 * 앱 전체가 공유하는 Supabase 클라이언트를 돌려줍니다.
 *
 * 처음 호출될 때 만들어지고, 그 다음부터는 같은 인스턴스를 그대로 돌려줍니다.
 *
 * @returns {import('https://esm.sh/@supabase/supabase-js@2').SupabaseClient}
 */
export function getSupabaseClient() {
  if (_client) return _client;

  // 설정값 안전성 검사 — 사용자가 config.js를 채우지 않았으면 미리 안내
  if (!config?.BAAS_URL || !config?.BAAS_ANON_KEY) {
    throw new Error(
      '[Supabase] config.js에 BAAS_URL / BAAS_ANON_KEY가 비어 있습니다. ' +
      'config.example.js를 참고해서 채워주세요.'
    );
  }
  if (config.BAAS_URL.includes('your-project-id') ||
      config.BAAS_ANON_KEY.includes('your-anon-public-key')) {
    throw new Error(
      '[Supabase] config.js가 아직 예시값 그대로입니다. ' +
      'Supabase 대시보드의 실제 키로 바꿔주세요.'
    );
  }

  _client = createClient(config.BAAS_URL, config.BAAS_ANON_KEY, {
    auth: {
      // 로그인 정보를 브라우저에 저장 → 새로고침해도 로그인 유지
      persistSession: true,
      // 토큰이 만료되기 전에 자동으로 갱신 → 사용자가 다시 로그인할 필요 없음
      autoRefreshToken: true,
      // 매직 링크 URL의 쿼리스트링을 자동으로 처리 (URL 정리)
      detectSessionInUrl: true
    }
  });

  return _client;
}
