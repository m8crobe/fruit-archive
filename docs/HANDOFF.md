# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> AWS Amplify Gen 3 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (`eu-north-1`, Basic \$0 무료 플랜)

---

## 1. 현재 단계 및 완료된 산출물

**현재 상태:** **Phase 0 (조사·기술 검증·문서화) + Phase 1 (AWS Amplify Gen 3 인프라 구축 및 E2E 연동 검증) 완료!**  
*(아직 `production` 배포, 프론트엔드 상세 도감 UI 구현, 실제 Cloud Automation 스케줄 활성화는 진행하지 않았음)*

### Phase 1 완료 검증 결과 (2026-12-12 실측)
- **AWS Amplify Gen 3 (`eu-north-1`, Basic \$0 무료 플랜):**
  - `fruit-archive` 앱 생성 및 `preview` 환경 배포 완료 (`https://preview-qrnl--fruit-archive.amplify.app`)
  - 관리형 **PostgreSQL 17** 백엔드 생성 및 초기 마이그레이션(`migrations/20261212020000_init_fruit_archive.sql`) 적용 완료 (21개 테이블, 전 테이블 RLS 활성화, `anon` 읽기 전용 정책, 과일 분류 6종·브랜드 2종·판매처 12종 정적 마스터 시드 — 가상 가격/뉴스 0건)
  - 시크릿 환경변수 `INGEST_API_TOKEN` 등록 완료 (로컬 백업: `.secrets/preview_ingest_token.txt`, `.gitignore`로 커밋 원천 차단)
- **라이브 E2E 검증 (`scripts/verify/test_e2e_preview.py` — 5/5 통과):**
  1. `GET /api/health` → `200 OK` (`backend_connected: true`, `ingest_token_configured: true`, `fruit_categories_count: 6`)
  2. `POST /api/ingest` (무인증) → `401 UNAUTHORIZED` (비인증 쓰기 차단 확인)
  3. `POST /api/ingest` (유효 Bearer, 순수 연결 테스트 레코드 1건) → `200 OK` (`run_id: 1`, AWS IAM SigV4 `service_role` DB 쓰기 성공)
  4. `POST /api/ingest` (동일 `run_key` 재전송) → `200 OK`, `same_run_id: true` (멱등성 확인)
  5. `GET /api/public/summary` → `200 OK` (RLS `anon` 공개 읽기 및 방금 적재된 실행 기록 1건 조회 확인)

### 핵심 파일 구조
- **Next.js (React + TypeScript) 최소 앱 (`src/`):**
  - `src/lib/amplify-backend.ts` (공개 `anon` / 서버 SigV4 `service_role` 클라이언트 + 상수 시간 Bearer 검증)
  - `src/app/api/health/route.ts` (백엔드 헬스체크)
  - `src/app/api/public/summary/route.ts` (공개 읽기 전용 요약 API)
  - `src/app/api/ingest/route.ts` (권한 제한 쓰기 전용 API — DELETE/DDL 원천 불가, 가공품 2차 차단, 중량 미확인 시 100g 환산 `null` 강제, 신규 품종 후보 검토 대기열 강제)
  - `src/app/page.tsx` (Phase 1 최소 연동 상태 확인 화면)
- **DB 마이그레이션 (`migrations/`):** `migrations/20261212020000_init_fruit_archive.sql`
- **Amplify 설정:** `amplify.jsonc`
- **Antigravity 운영 지침 및 스키마 (`agents/`):** `DAILY_RESEARCH.md`, `PRICE_RESEARCH.md`, `DISCOVERY.md`, `VALIDATION.md`, `OUTPUT_SCHEMA.json`
- **Python 제출·검증 모듈 (`scripts/`):** `scripts/ingest/submit_output.py`, `scripts/verify/*`
- **설계·조사 문서 (`docs/` 10종):** `PROJECT.md`, `DATA_SOURCES.md`, `DATA_FEASIBILITY.md`, `AI_DESIGN.md`, `DATA_PIPELINE.md`, `CLOUD_FEASIBILITY.md`, `DATABASE_DESIGN.md`, `DEVELOPMENT_PLAN.md`, `HANDOFF.md`, `DEV_LOG.md`

---

## 2. 다음 단계(Phase 2) 착수 전 사용자 준비 항목

1. **Antigravity Remote Project 연결 (`https://antigravity.google.com`):**
   - Remote Project 생성 → GitHub 저장소 `m8crobe/fruit-archive` 연결
   - **Project Settings → Environment → Network Secrets** 등록:
     - 호스트(Allowed Host): `preview-qrnl--fruit-archive.amplify.app`
     - 인증 방식: `Bearer Token` (값은 로컬 PC의 `.secrets/preview_ingest_token.txt` 파일 내용 복사 — 채팅/Git 절대 노출 금지)
   - Settings에서 `AI Credit Overages = Never` 확인
2. **무료 공공데이터 API 키 발급 (초기 10개+ 품종 실제 데이터 시드용):**
   - 공공데이터포털(`data.go.kr`): 국립종자원 품종보호권/품종목록, KAMIS 도·소매가격, 농축수산물 표준코드
   - 농사로(`nongsaro.go.kr`): 과수 품종 정보 Open API

---

## 3. Phase 2 권장 작업 순서

1. Remote Agent에서 **Network Secrets**를 통한 `scripts/ingest/submit_output.py` 원격 1건 E2E 쓰기 검증
2. 초기 10개 검증 품종(+10~20개 확장) 실제 공식 마스터·시즌·출처·합법 이미지 데이터 구축 및 `preview` DB 적재
3. Antigravity Cloud Automation 수동 드라이런 1회로 실제 탐색·할당량 소모·무인 브라우저 동작 실측 후 일일 오전 6시(`CRON_TZ=Asia/Seoul 0 6 * * *`) 스케줄 활성화 검토
4. Phase 3: 감성 매거진형 과일 도감 6개 화면 + Data Lab 공개 페이지 구현 및 `production` 배포 승인 진행
