# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> AWS Amplify Gen 3 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (`eu-north-1`, Basic \$0 무료 플랜)

---

## 1. 현재 단계 및 완료된 산출물

**현재 상태:** **Phase 0 + Phase 1 + Phase 2(초기 10개 검증 품종 마스터 마이그레이션 & 수집 API 고도화) + Phase 3(전체 7개 감성 과일 도감 & Data Lab 웹 MVP 구현·빌드 검증)** 로컬 코드 완성 및 커밋 완료!

### 구현 완료된 화면 (7개 전체)
1. **메인 화면 (`/`):** 밝은 아이보리/크림 에디토리얼 히어로, 이번 달 국내 판매 시즌 과일, 생소한 품종 큐레이션, 과일 종류별 탐색, 국내 출시 기록, 최신 뉴스
2. **과일 도감 (`/fruits`):** 종류별 필터, 이번 달 시즌 필터, 품종명·공식 코드·영문명·별칭 실시간 검색
3. **품종 상세 (`/fruits/[slug]`):** 과일 단면 보태니컬 비주얼(실물 사진 연결 시 자동 전환 + AI 이미지 명시 배지 지원), 일반 품종과의 차이점, 맛·당도·산미·향·식감, 교배 계보, 후숙·보관법, 수확 vs 국내 판매 시즌 분리, 판매처별 가격 테이블, 과거 가격 SVG 시계열 차트, 관련 뉴스, 출처 근거(`source_evidence`)
4. **품종 비교 (`/compare`):** 동일 과일 종류 내 복수 품종 비교표 (키위 3종, 딸기 3종 등)
5. **신상 과일 (`/new`):** 실제 국내 최초 출시일과 서비스 최초 발견일 엄격 분리 타임라인
6. **과일 캘린더 (`/calendar`):** 1~12월 월별 탭, 산지 수확 시기 vs 국내 소매 판매 시즌 분리 탐색
7. **Data Lab (`/data-lab`):** 실제 PostgreSQL 17 기반 실시간 DB 수치, 최근 에이전트 실행 이력(소요시간·검증 성공/실패·출처·검색어), 부분 실패 기록, AI 평가 현황, 파이프라인/클라우드 아키텍처, 준법·보안 가드레일

### 구현 완료된 DB 마이그레이션 및 API
- `migrations/20261212020000_init_fruit_archive.sql`: 21개 테이블, 전 테이블 RLS 활성화, `anon` SELECT 전용 정책, 기준 마스터 (AWS `preview` 적용 완료)
- `migrations/20261212030000_seed_verified_varieties.sql`: 초기 10개 검증 품종(루비레드·엔비·금실·만년설·킹스베리·신비복숭아·해금·감황·레드향·샤인머스캣) 공식 마스터·별칭·교배·시즌·출처 근거 시드 *(가상 가격/뉴스 0건, 다음 `amplifygen3 deploy` 시 자동 적용)*
- `GET /api/health`, `GET /api/public/summary`, `GET /api/public/context` (에이전트 컨텍스트 복구용)
- `POST /api/ingest` (Bearer 인증 + SigV4 `service_role` + 품종 매칭·뉴스 연결·가공품 차단·중량 미확인 시 100g 환산 `null` 강제·신규 후보 자동 공개 차단·멱등성 UPSERT)

---

## 2. 돌아오신 후 바로 실행할 2가지 (외부 배포 및 GitHub 푸시)

1. **AWS Amplify Gen 3 `preview` 배포** (초기 10개 품종 마이그레이션 + 7개 전체 도감/Data Lab 화면 즉시 반영):
   ```powershell
   Set-Location C:\Users\82103\.gemini\antigravity\scratch\fruit-archive
   $env:PYTHONUTF8="1"; $env:AWS_REGION="eu-north-1"
   aws amplifygen3 deploy --env preview --region eu-north-1
   ```
2. **GitHub 푸시 (`m8crobe/fruit-archive`):**
   ```powershell
   git -C C:\Users\82103\.gemini\antigravity\scratch\fruit-archive push -u origin main
   ```

---

## 3. 그다음 단계 (Antigravity Remote Automation 연결)

1. `https://antigravity.google.com`에서 Remote Project 생성 → `m8crobe/fruit-archive` 연결
2. **Network Secrets**에 `preview-qrnl--fruit-archive.amplify.app` 허용 호스트 + `.secrets/preview_ingest_token.txt` Bearer 토큰 등록 (`AI Credit Overages = Never` 확인)
3. Remote Agent에서 `python scripts/ingest/fetch_context.py` 및 `agents/DAILY_RESEARCH.md` 기반 1회 수동 드라이런 실행 → 실제 가격·뉴스 적재 및 할당량 실측
4. 검증 완료 후 사용자 승인 하에 `production` 배포 및 일일 오전 6시(`CRON_TZ=Asia/Seoul 0 6 * * *`) Cloud Automation 활성화
