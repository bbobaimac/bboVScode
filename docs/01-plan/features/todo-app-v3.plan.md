---
template: plan
version: 1.3
feature: todo-app-v3
date: 2026-05-17
author: bbobaimac@gmail.com
project: bboVScode (todo-app-v3)
status: Draft
---

# todo-app-v3 Planning Document

> **Summary**: 비개발자 가족·친구를 위한 모바일 우선, 자연어 날짜 입력 기반의 마감 중심 todo 앱. Vanilla JS + Clean Architecture로 가볍게, BaaS로 가족과 공유.
>
> **Project**: bboVScode (todo-app-v3)
> **Author**: bbobaimac@gmail.com
> **Date**: 2026-05-17
> **Status**: Draft

---

## Executive Summary

| Perspective | Content |
|-------------|---------|
| **Problem** | 비개발자 가족·친구가 일정·마감을 자주 잊고 우선순위를 놓침. 기존 todo 앱들은 회원가입·복잡한 UI로 진입 장벽이 높음. |
| **Solution** | 회원가입 부담 없는(매직 링크 또는 익명 인증) 모바일 우선 todo-app-v3. Vanilla JS + Clean Architecture로 가볍게, BaaS로 가족 그룹 공유, 한국어 자연어 마감 입력으로 사용 편의성 극대화. |
| **Function/UX Effect** | 자연어 마감 입력("내일 오후 6시", "다음 주 월요일"), 마감 단계별(D-3/오늘/지남) 시각 강조, 반복 일정(매일/매주/매월), 가족 공유. |
| **Core Value** | "할 일을 적는 즉시 마감 임박이 한눈에 보이고, 가족과 함께 챙기는 일정." |

---

## Context Anchor

> 이 표는 Design / Do / Analysis 문서에 그대로 전파되어 세션 간 컨텍스트를 잇는 닻 역할을 합니다.

| Key | Value |
|-----|-------|
| **WHY** | 비개발자가 일정·마감을 자주 잊고 우선순위를 놓치는 문제를 해결한다. |
| **WHO** | 일반 개인 사용자 — 비개발자 가족/친구. 주 사용 디바이스는 스마트폰. |
| **RISK** | (1) BaaS 인증·가족 공유 복잡도가 비개발자 UX를 해칠 위험. (2) 자연어 날짜 파싱 정확도 부족 위험. (3) 알림 권한 거부 시 핵심 가치 약화 위험. |
| **SUCCESS** | (1) 가족 그룹 2명 이상이 동시에 사용해도 데이터 충돌 없음. (2) 마감 임박 항목이 한눈에 구별됨(색맹 대응 포함). (3) 핵심 한국어 자연어 표현 10개 중 9개 이상 인식. |
| **SCOPE** | Phase 1 — 로컬 동작(CRUD + 마감 단계 강조 + 반복 + 자연어 입력). Phase 2 — BaaS 통합(인증·가족 공유·동기화). Phase 3(선택) — PWA + 브라우저 알림. |

---

## 1. Overview

### 1.1 Purpose

비개발자 가족·친구가 마감과 일정을 한눈에 파악하고 함께 챙길 수 있도록 돕는, 가벼우면서도 실용적인 todo 앱을 만든다. 회원가입·복잡한 설정 없이 즉시 사용 가능하며, 마감 임박 항목은 굳이 찾지 않아도 시각적으로 드러난다.

### 1.2 Background

이전 버전(todo-app-v2)에서 Vanilla JS + Clean Architecture로 단일 사용자용 todo 앱을 구현하였다. 거기에 마감일 필드와 지난 항목 빨간 테두리 기능이 추가되며 "마감 중심" 사용 패턴의 가능성이 드러났다. v3는 v2의 학습 성과를 기반으로 **실제 가족 단위 사용자**를 대상으로 확장한다. 구체적으로는 (a) 마감 기능을 핵심 가치로 격상, (b) BaaS로 가족 공유 도입, (c) 모바일·자연어 UX로 진입 장벽 제거를 목표로 한다.

### 1.3 Related Documents

- 참고 구현: [todo-app-v2](../../../todo-app-v2/) (Clean Architecture 4-layer, localStorage)
- 다음 단계: `docs/02-design/features/todo-app-v3.design.md` (예정)
- 프로젝트 규칙: [.claude/skills/code.rules.md](../../../.claude/skills/code.rules.md) — 비전공자 친화 한국어 주석 필수

---

## 2. Scope

### 2.1 In Scope

- [ ] 할 일 CRUD: 제목, 마감 일시(분 단위), 우선순위, 반복 설정, 완료 토글, 삭제
- [ ] 마감 단계별 시각 강조: D-3(노랑) / 오늘(주황) / 지남(빨강), 색맹 대응 아이콘 병행
- [ ] 반복 일정: 매일 / 매주(요일 지정) / 매월(일자 지정)
- [ ] 한국어 자연어 마감 입력: "오늘", "내일", "모레", "다음 주 월요일", "이번 주 금요일", "N일 뒤", "N시간 뒤", "오후 6시", "오전 9시 반"
- [ ] BaaS 인증: 매직 링크(이메일) 또는 익명 인증 (가족 그룹 입장은 초대 코드 단일 흐름)
- [ ] 가족 그룹 공유: 한 가족(최대 5명)이 같은 todo 리스트를 함께 보고 편집
- [ ] 클라우드 동기화: Optimistic UI + 단순 last-write-wins 정책
- [ ] 모바일 우선 반응형 UI: 세로 레이아웃, 터치 영역 ≥ 44×44 px
- [ ] 자연어 입력 실패 시 datetime-local 폴백
- [ ] 데이터 프라이버시 명시: 가족 그룹 외부에는 노출 없음, 외부 분석 전송 없음

### 2.2 Out of Scope

- 푸시 알림(Notification API) — Phase 3 옵션으로 후순위
- 협업 채팅·댓글
- 외부 캘린더 연동(Google Calendar 등)
- 파일/이미지 첨부
- 다국어(영문 등) — 한국어 단일 언어로 시작
- 데스크톱 전용 단축키 시스템

---

## 3. Requirements

### 3.1 Functional Requirements

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| FR-01 | 할 일 CRUD (text, dueAt, priority, recurrence, done) | High | Pending |
| FR-02 | 마감 단계 계산 및 단계별 시각 강조 (D-3/오늘/지남) | High | Pending |
| FR-03 | 반복 일정 인스턴스 생성(완료 시 다음 회차 자동 생성, 매일/매주/매월) | High | Pending |
| FR-04 | 한국어 자연어 마감 입력 파서 (핵심 10개 패턴) | High | Pending |
| FR-05 | BaaS 인증 (매직 링크 또는 익명) + 가족 그룹 초대 코드 | High | Pending |
| FR-06 | 클라우드 동기화 (Optimistic UI + last-write-wins) | High | Pending |
| FR-07 | 자연어 입력 실패 시 datetime-local 폴백 | Medium | Pending |
| FR-08 | 색맹 대응 아이콘 병행 표기 (색만으로 단계 식별 금지) | Medium | Pending |
| FR-09 | JSON Export/Import (선택적 백업) | Low | Pending |

### 3.2 Non-Functional Requirements

| Category | Criteria | Measurement Method |
|----------|----------|--------------------|
| 성능 | 첫 화면 LCP < 2.5s (모바일 4G 기준) | Lighthouse 모바일 모드 |
| 접근성 | WCAG 2.1 AA 준수, 색맹 대응 | Lighthouse Accessibility ≥ 95, 수동 색상-아이콘 병행 검증 |
| 호환성 | iOS Safari 15+, Chrome Android 100+, 최신 데스크톱 브라우저 | 실제 디바이스 수동 테스트 |
| 프라이버시 | 가족 그룹 외부에 데이터 노출 없음, 외부 분석 전송 없음 | BaaS RLS 정책 + 코드 리뷰로 외부 호출 부재 확인 |
| 모바일 UX | 터치 영역 ≥ 44×44 px, 세로 우선 레이아웃 | 수동 측정 |
| 보안 | BaaS 키는 환경변수 / 공개 anon 키만 사용, 서비스 키 미노출 | 코드 검색으로 service key 부재 확인 |

---

## 4. Success Criteria

### 4.1 Definition of Done

- [ ] 모든 High 우선순위 FR 구현 (FR-01 ~ FR-06)
- [ ] Clean Architecture 4-layer 경계 위반 없음 (domain 외부 import 0, 의존 방향 안쪽으로 유지)
- [ ] 모든 신규/수정 코드에 비전공자 친화 한국어 주석 (skills/code.rules.md 준수)
- [ ] BaaS 키는 환경변수, 클라이언트에 service role key 노출 없음
- [ ] 가족 그룹 2명이 동시 사용해도 데이터 충돌 없음 (수동 시나리오)
- [ ] 핵심 한국어 자연어 표현 10개 중 9개 이상 인식

### 4.2 Quality Criteria

- [ ] 빌드 과정 없음 — 정적 파일 서빙으로 즉시 실행 (v2 일관성)
- [ ] 핵심 사용 시나리오 수동 테스트 7개 통과 (아래 8.5 참고)
- [ ] Lighthouse 모바일: Performance ≥ 85, Accessibility ≥ 95
- [ ] 색맹 시뮬레이션에서 D-3/오늘/지남 구분 가능 (아이콘 병행)

---

## 5. Risks and Mitigation

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| BaaS 인증·가족 공유 복잡도가 비개발자 UX를 해침 | High | High | 가족 입장은 "초대 코드" 단일 흐름으로 한정. 인증은 매직 링크 또는 익명 인증으로 진입 장벽 최소화. 최초 진입 시 "혼자 쓰기 / 가족과 쓰기" 선택을 단순 토글로 노출. |
| 자연어 날짜 파싱 정확도 부족 | Medium | Medium | 핵심 한국어 표현 10개로 시작, 단위 테스트로 회귀 방지. 인식 실패 시 datetime-local 입력으로 자동 폴백. |
| 알림 권한 거부 시 핵심 가치 약화 | Medium | Medium | 알림 거부에도 시각 강조(D-3/오늘/지남) + 진입 즉시 "오늘/지난" 카드 상단 고정으로 가치 유지. 알림은 부가 기능으로 위치 조정. |
| 오프라인 편집 충돌 (가족 공유) | Medium | Low | last-write-wins 단순 정책으로 시작. 충돌 시 사용자에게 작은 토스트로 "다른 가족이 이미 수정했습니다" 안내. |
| BaaS 비용 (가족 단위 확장) | Low | Medium | 무료 티어 범위 명시(요청 수/저장량). 가족 그룹 최대 5명, 그룹당 todo 최대 500개로 소프트 제한. |
| 데이터 프라이버시 우려 (가족 외부 노출) | High | Low | BaaS Row Level Security로 그룹 분리. 외부 분석 도구 미사용을 명시적으로 코드/문서에 기록. |

---

## 6. Impact Analysis

> 신규 앱이라 기존 consumer는 없으나, 동일 저장소 내 v2와의 경계를 명확히 한다.

### 6.1 Changed Resources

| Resource | Type | Change Description |
|----------|------|--------------------|
| 신규 디렉토리 `todo-app-v3/` | 새 폴더 | 완전히 별도 앱. v2 코드는 수정·삭제 없음. |
| 신규 디렉토리 `docs/01-plan/features/` | 새 폴더 | PDCA 산출물 저장 위치. |
| 환경변수 `BAAS_URL`, `BAAS_ANON_KEY` | 새 ENV | BaaS 연결용 공개 anon 키. service role 키는 클라이언트에 절대 두지 않음. |

### 6.2 Current Consumers

해당 없음. v3는 v2와 코드·데이터·라우팅을 공유하지 않는다.

### 6.3 Verification

- [x] v2 코드는 본 작업에서 수정/삭제하지 않음 (확인 완료)
- [ ] BaaS anon 키가 service role 키가 아닌지 발급 단계에서 검증
- [ ] 환경변수 누설 방지를 위해 `.gitignore`에 `.env*` 패턴 포함 확인

---

## 7. Architecture Considerations

### 7.1 Project Level Selection

| Level | Characteristics | Recommended For | Selected |
|-------|-----------------|-----------------|:--------:|
| **Starter** | 단순 구조 (`components/`, `lib/`, `types/`) | 정적 사이트, 포트폴리오 | ☐ |
| **Dynamic** | 기능 단위 모듈 + BaaS 통합 | BaaS 기반 웹앱, MVP, 풀스택 | ☑ |
| **Enterprise** | 엄격 레이어 분리, DI, 마이크로서비스 | 고트래픽 / 복잡 아키텍처 | ☐ |

**선택 근거**: BaaS(가족 공유)가 핵심 기능에 포함되어 Starter로는 부족하다. 한편 단일 가족 단위, 정적 호스팅 배포를 전제로 하므로 Enterprise의 DI/마이크로서비스 분리는 과도하다. Dynamic이 적정.

### 7.2 Key Architectural Decisions

| Decision | Options | Selected | Rationale |
|----------|---------|----------|-----------|
| Framework | Vanilla JS / React / Vue | **Vanilla JS** | v2 일관성, 빌드 없는 단순함, 비개발자가 코드를 열어봐도 진입 용이 |
| State Management | 도메인 모듈+옵저버 / Zustand / Redux | **도메인 모듈 + 옵저버 패턴** | v2와 동일, 외부 의존 없음 |
| API Client | fetch / BaaS SDK | **BaaS SDK** | RLS·인증·실시간 동기화를 SDK에 위임해 클라이언트 코드 단순화 |
| Form Handling | native input + 자연어 파서 | **native + 파서** | 의존성 최소, 모바일 키보드와 잘 어울림 |
| Styling | Vanilla CSS (CSS 변수 토큰) / Tailwind | **Vanilla CSS + CSS 변수** | 빌드 없음 유지, 디자인 토큰 관리는 변수로 충분 |
| Testing | 수동 / Vitest / Playwright | **수동 시나리오 + (필요시) Vitest** | 초기 범위에서 수동으로 충분. 자연어 파서는 Vitest 단위 테스트 권장 |
| Backend (BaaS) | Supabase / Firebase | **Supabase 권장 (Design에서 최종 확정)** | RLS로 가족 그룹 분리 단순, 무료 티어 충분, JS SDK 단순 |

> Backend 최종 선택은 `/pdca design todo-app-v3` 단계에서 3 옵션 비교 후 Checkpoint 3에서 확정한다.

### 7.3 Clean Architecture Approach

```
Selected Level: Dynamic

todo-app-v3/
├── index.html
├── styles.css
├── manifest.webmanifest    (Phase 3 PWA 대비 자리 마련)
├── .env.example            (BAAS_URL, BAAS_ANON_KEY 예시)
└── src/
    ├── main.js
    ├── domain/             # 순수 비즈니스 규칙
    │   ├── Todo.js         # 엔티티 + dueStage 계산(D-3/오늘/지남)
    │   ├── Recurrence.js   # 반복 일정 다음 회차 계산
    │   └── NaturalDate.js  # 한국어 자연어 → ISO 변환 (순수 함수)
    ├── application/        # 유스케이스
    │   ├── TodoService.js
    │   ├── AuthService.js
    │   └── SyncService.js
    ├── infrastructure/     # 외부 세계와의 경계
    │   ├── BaasTodoRepository.js   # BaaS 어댑터
    │   └── LocalTodoCache.js       # 오프라인 캐시 (localStorage)
    └── presentation/       # UI
        ├── TodoView.js
        ├── AuthView.js
        └── FilterView.js
```

레이어 규칙:
- `domain/`은 외부 모듈 import 금지(순수 함수·엔티티만).
- `application/`은 `domain/`만 import.
- `infrastructure/`는 BaaS SDK 등 외부 의존을 격리.
- `presentation/`은 `application/`을 통해서만 비즈니스 호출.

---

## 8. Convention Prerequisites

### 8.1 Existing Project Conventions

- [ ] `CLAUDE.md` — 현재 없음 (필요 시 v3 폴더 안에 추가)
- [x] `.claude/skills/code.rules.md` — **비전공자 친화 한국어 주석 필수** (load 완료)
- [ ] ESLint / Prettier — 없음. 빌드 없는 정적 파일 정책으로 우선 보류
- [ ] TypeScript — 사용 안 함 (v2 일관성)

### 8.2 Conventions to Define/Verify

| Category | Current State | To Define | Priority |
|----------|---------------|-----------|:--------:|
| **주석 언어** | 정의됨 (한국어 필수) | 신규 코드에 일관 적용 | High |
| **폴더 구조** | 정의 필요 | Clean Architecture 4-layer (위 7.3) | High |
| **네이밍** | 정의 필요 | 도메인=명사, 유스케이스=동사+명사, 뷰=명사+View | High |
| **Import 순서** | 정의 필요 | 표준 → 도메인 → 애플리케이션 → 인프라 → 프레젠테이션 | Medium |
| **환경변수 관리** | 정의 필요 | `.env.example` 제공, 실제 `.env`는 gitignore | Medium |
| **에러 처리** | 정의 필요 | 사용자 메시지는 한국어, 콘솔은 영문 (디버깅용) | Medium |
| **시간 표시** | 정의 필요 | UI는 자연어("내일 오후 6시"), 저장은 ISO 8601 | High |

### 8.3 Environment Variables Needed

| Variable | Purpose | Scope | To Be Created |
|----------|---------|-------|:-------------:|
| `BAAS_URL` | BaaS 엔드포인트 | Client (공개) | ☑ |
| `BAAS_ANON_KEY` | BaaS 익명 키 (RLS 전제) | Client (공개) | ☑ |

> 정적 호스팅이므로 빌드 시 주입 방식 또는 런타임 `config.js` 별도 로딩 중 택1을 Design 단계에서 결정.

### 8.4 Pipeline Integration

본 프로젝트는 9-phase Development Pipeline을 채택하지 않는다. PDCA(Plan → Design → Do → Check → Act → Report) 단일 사이클로 진행한다.

### 8.5 Validation Scenarios (수동 테스트)

1. **자연어 입력**: "내일 오후 6시" 입력 → 다음날 18:00로 저장 + UI에 "내일 오후 6시" 그대로 표기
2. **마감 단계**: 마감일이 3일 후 → D-3 노란 단계 / 오늘 → 주황 / 어제 → 빨간 단계 + 아이콘 병행
3. **반복 일정**: "매주 월요일 회의" → 완료 토글 시 다음 주 월요일 인스턴스 자동 생성
4. **자연어 실패 폴백**: 인식 불가 입력 → datetime-local 입력기로 자동 전환
5. **가족 공유**: 사용자 A가 todo 추가 → 사용자 B 화면에서 갱신 확인 (수동 새로고침 또는 실시간)
6. **오프라인 → 온라인**: 오프라인에서 추가한 todo가 재접속 시 동기화
7. **권한 거부 시 가치 유지**: 알림 권한 거부 → 페이지 진입 즉시 "오늘/지난" 카드가 상단 고정

---

## 9. Next Steps

1. [ ] `/pdca design todo-app-v3` — 3가지 아키텍처 옵션 제시 + Checkpoint 3(아키텍처 선택)
   - 옵션 A: Vanilla + Supabase (RLS 기반 가족 공유)
   - 옵션 B: Vanilla + Firebase (Auth + Firestore 룰)
   - 옵션 C: Vanilla + 단순 PaaS 없는 mock 동기화 (Phase 1 한정)
2. [ ] BaaS 최종 선택 후 무료 티어 사용량/한도 문서화
3. [ ] 자연어 날짜 핵심 10개 패턴 목록 확정 + 단위 테스트 케이스 초안
4. [ ] 디자인 토큰(색상/타이포/간격)을 CSS 변수로 정의

---

## Version History

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 0.1 | 2026-05-17 | Initial draft via `/pdca plan todo-app-v3` (Checkpoint 1·2 통과) | bbobaimac@gmail.com |
