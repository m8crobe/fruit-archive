# DEV_LOG — 개발 및 조사 일지

> 원칙: 확인하지 못한 AI 사용량이나 작업 횟수는 임의로 기록하지 않는다.

---

## 2026-12-12 (Phase 0 — 조사, 아키텍처 전환 및 기술 검증)

### 1. 사용한 AI 도구 및 모델
- **도구:** Google Antigravity
- **모델:** Gemini 4 Neon (High) *(세션 내 모델 설정 기준. 정확한 토큰 사용량 및 호출 횟수는 확인 불가하므로 임의 기록하지 않음)*

### 2. 주요 작업 내용
- 프로젝트 작업 디렉토리 생성 (`C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`)
- AWS Amplify Gen 3 Basic 무료 플랜 공식 사양 및 리전·일시 중지·스토리지 정책 조사
- Google Antigravity 공식 1차 문서(`.md` 미러 9종: `llms.txt`, `remote-agents.md`, `sidecars.md`, `permissions.md`, `automation.md`, `permissions-and-unattended-runs.md`, `working-remotely.md`, `plans.md`, `browser.md`) 직접 조회 및 10개 우선 검증 항목 분석
- 국내외 농업·공공·해외 데이터 출처 조사(국립종자원, 농사로, KAMIS, 도매시장, 식약처, 참가격, 네이버 검색 API, USDA GRIN, NARO, UPOV PLUTO, APS, Zespri, FreshPlaza 등)
- 판매처 10곳 `robots.txt` 및 공공 피드 실제 HTTP 비침입적 조회 스크립트 작성 및 실행 (`scripts/verify/check_sources.py`)
- 초기 10개 과일 품종의 공식 품종명, 육종기관, 교배조합, 당도, 국내 출시 근거 교차 검증
- 운영 프롬프트 4종 및 정형 JSON Schema 작성 (`agents/DAILY_RESEARCH.md`, `PRICE_RESEARCH.md`, `DISCOVERY.md`, `VALIDATION.md`, `OUTPUT_SCHEMA.json`)
- 규칙 기반 파싱/가공품 필터/AI 경계 테스트(`verify_parser_and_ai_boundary.py`) 및 에이전트 정형 출력 검증·멱등성 테스트(`validate_agent_output.py`) 작성·실행
- `docs/` 폴더 한글 문서 10종 작성 완료

### 3. 검증한 사항
- **AWS Amplify Gen 3:** 관리형 PostgreSQL 17, 1 GB DB, 100 BCU-hrs, 100 GB 트래픽, 초과 과금 기본 꺼짐, 5분 수면 / 7일 비활성 일시 중지, **서울 리전(`ap-northeast-2`) 미지원 → 도쿄(`ap-northeast-1`) 사용 가능**, S3는 별도 과금 대상.
- **Antigravity Remote Agents / Cloud Automations:** 개인 Google AI Pro/Ultra 구독자 대상, PC 종료 상태 클라우드 실행 지원, `CRON_TZ=Asia/Seoul` 지원, 내장 브라우저 포함, Network Secrets(호스트 제한 프록시 헤더 주입) 지원, `AI Credit Overages = Never` 설정으로 추가 과금 차단 가능.
- **판매처 `robots.txt` 실측:**
  - 홈플러스 온라인(`mfront.homeplus.co.kr`): HTTP 200, `Content-Signal: ai-train=yes, search=yes, ai-input=yes`, Sitemap 제공
  - 더현대닷컴(`hi.thehyundai.com`): HTTP 200, AI 에이전트 UA 명시 관리, `Disallow: 0`
  - SSG.COM/이마트몰/신세계백화점, 마켓컬리: HTTP 200 (일부 경로 허용)
  - 롯데온(`lotteon.com`): `Disallow: /` 확인 / 트레이더스(`traders.ssg.com`): HTTP 403 / 코스트코(`costco.co.kr`): SPA HTML 반환 + 회원 전용가
- **규칙 vs AI 경계 및 출력 검증:** 18건 샘플에서 규칙 처리율 72.2%(13/18), 분기·중량·수량 정확도 18/18 달성. 출력 검증기에서 중복 1건 자동 제거, 가공품 1건 2차 차단, 중량 미확인 상품 100g 환산가 `None` 유지 검증 완료.

### 4. 실패 및 문제점 (발견된 이슈)
- **한국어 가공품 필터 오탐 버그 발견 및 수정:** 1차 테스트에서 `"청"`(과일청) 키워드가 지명 `"산청"`(`산청 금실 딸기 500g`)에 부분 문자열 매칭되어 오탐 발생 → 접미사 문맥 정규식 및 품종 보호 리스트로 수정 후 18/18 통과.
- **공공 피드·인증서 실측 오류:**
  - `mafra.go.kr` 보도자료 RSS: HTTP 200이나 XML 파싱 실패(`no element found: line 52`)
  - `korea.kr/rss/dept_mafra.xml`, `freshplaza.com/rss/`: HTTP 404 (경로 변경/폐기)
  - `seed.go.kr`: Windows Python 환경에서 SSL 인증서 체인 검증 실패(`CERTIFICATE_VERIFY_FAILED`) → `data.go.kr` Open API 경유 필요 확인.
- **네이버 검색 API 약관 충돌:** 장기 DB 구축 금지 및 생성형 AI 입력 활용 금지 조항 확인 → 메인 파이프라인 채택 불가.
- **품종 출처 초기 혼동 수정:** 웹 요약에서 `해금` 키위를 농진청 육성으로 뭉뚱그린 결과 발견 → 재검증으로 **전라남도농업기술원(2010년 품종보호 제3080호, 금풍×옥천)** 및 `신비복숭아`의 정식 품종명 **`신비경복2호`**(경산 이윤도 명인) 확인.

### 5. 변경된 결정 사항
- **핵심 아키텍처 전환 (사용자 요청 반영):**
  - 기존: GitHub Actions(스케줄러) + Python 스크래퍼 + 별도 Gemini Developer API 호출
  - 변경: **Google Antigravity (Remote Agents + Cloud Automations) AI Research Agent 중심 운영** + Python 검증·적재 모듈 + AWS Amplify Gen 3 Basic (PostgreSQL 17)
  - GitHub Actions 스케줄러 및 별도 Gemini API 호출을 초기 필수 구성에서 제외.
  - 운영용 프롬프트 4종 + 출력 스키마(`agents/`)를 개발 프롬프트와 분리해 Git 관리하기로 확정.
- **AWS 쓰기 보안 구조 변경:** Antigravity Network Secrets의 고정 헤더 주입 특성에 맞춰, Remote Agent가 AWS SigV4 키나 DB 비밀번호를 직접 갖지 않고 **제한된 Bearer 인증 쓰기 API**만 호출하는 구조로 설계 변경.
- **이미지 호스팅 전략:** AWS S3 별도 과금을 피하기 위해 초기 대표 이미지는 프론트엔드 정적 자산(`public/images/`)으로 번들링해 Amplify CDN으로 서빙하기로 결정.

### 6. 사용자 확인이 필요한 부분
1. 개인 Google 계정의 **Google AI Pro 또는 Ultra** 구독 상태 및 `antigravity.google.com` Remote Agents / Automations 활성화 여부 확인
2. AWS Amplify Gen 3 Basic 프로젝트를 **도쿄 리전(`ap-northeast-1`)**에 생성해도 괜찮은지 승인 여부
3. 초기 MVP 판매처를 **Tier 1 4곳(홈플러스·SSG/이마트/신세계·마켓컬리·더현대) + KAMIS 보조**로 시작하고 롯데온·트레이더스·코스트코는 직접 수집에서 제외하는 방향 동의 여부
4. 공공데이터포털(`data.go.kr`) 및 농사로(`nongsaro.go.kr`) 무료 Open API 인증키 발급 진행 여부

### 7. Phase 1 완료 내역 (2026-12-12 이어서 진행)
- **리전 최종 확정:** 사용자 AWS 신규 간편 무료 플랜(`New Project`)이 `eu-north-1`(스톡홀름)로 고정 배정됨을 확인 → `eu-north-1`이 AWS Amplify Gen 3 공식 지원 9개 리전 중 하나임을 재확인하고 확정 적용.
- **Next.js 16.5.1 + TypeScript + Amplify Gen 3 백엔드 구성:**
  - `migrations/20261212020000_init_fruit_archive.sql` 작성 (21개 테이블, 전 테이블 RLS 활성화, `anon` SELECT 전용 정책, 과일 분류 6종·브랜드 2종·판매처 12종 정적 마스터 시드 — 가상 가격/뉴스 0건).
  - `/api/health`, `/api/public/summary`, 제한된 쓰기 API `POST /api/ingest` (Bearer 인증 + 가공품 2차 차단 + 중량 미확인 시 100g당 환산 `null` 강제 + 신규 후보 자동 공개 차단 + DELETE/DDL 원천 배제) 및 `scripts/ingest/submit_output.py` 구현.
- **발견 및 해결한 Windows 환경 이슈:**
  - `aws amplifygen3 local init` 실행 시 한국어 주석이 포함된 `.gitignore`를 Windows `cp949` 코덱으로 읽다 실패하는 이슈 발견 → `.gitignore` ASCII 영문 정리 및 `PYTHONUTF8=1` 설정으로 해결.
- **AWS Amplify Gen 3 `preview` 배포 및 라이브 E2E 검증 완료:**
  - 배포 URL: `https://preview-qrnl--fruit-archive.amplify.app` (마이그레이션 1건 적용 성공, Backend READY)
  - `INGEST_API_TOKEN` 시크릿 등록(`.secrets/preview_ingest_token.txt` 로컬 보관, 커밋 차단) 및 재배포
  - `scripts/verify/test_e2e_preview.py` 5개 테스트 전부 통과: `/api/health` 200, 무인증 `/api/ingest` 401 차단, 인증 `/api/ingest` 200 DB 쓰기(`run_id=1`), 동일 `run_key` 재전송 멱등성(`same_run_id=True`), `/api/public/summary` RLS 공개 읽기 200 확인.
- **Phase 2~3 로컬 MVP 구현 및 빌드 검증 완료 (2026-12-12 추가 진행, 권한 팝업 0회):**
  - `migrations/20261212030000_seed_verified_varieties.sql` 작성: 초기 10개 검증 품종 공식 마스터·별칭·교배·시즌(수확/판매 분리)·출처 근거(`source_evidence`) 시드 (가상 가격/뉴스 0건, 미확인 수치 `NULL`).
  - `GET /api/public/context` 및 `scripts/ingest/fetch_context.py` 추가, `POST /api/ingest`에 `product_variety_matches` 및 `news_variety_relations` 자동 연결 로직 확장.
  - 밝은 아이보리/크림 매거진·보태니컬 도감 디자인 시스템(`globals.css`, `FruitVisual.tsx`) 및 전체 7개 화면 구현 완료: 메인(`/`), 과일 도감(`/fruits`), 품종 상세(`/fruits/[slug]`, SVG 시계열 가격 차트 포함), 품종 비교(`/compare`), 신상 과일(`/new`), 과일 캘린더(`/calendar`), Data Lab(`/data-lab`).
  - 로컬 TypeScript 타입체크, Next.js 16.5.1 프로덕션 빌드, Python 파서·출력 검증 테스트 통과 및 로컬 Git 커밋 완료.
- **다음 작업:** 사용자 승인 후 AWS `preview` 재배포(10개 품종 시드 + 7개 화면 반영) 및 `git push` → Antigravity Remote Project + Network Secrets 연결 및 1회 수동 드라이런 실측.

---

## 2026-12-12 (후속 고도화 — 5개 품종 실데이터 E2E, 포장 규격·온라인 채널 확장, 검색 인기도·트렌드 구현 및 라이브 검증)

### 1. 사용한 AI 도구 및 모델
- **도구:** Google Antigravity (메인 에이전트 + 내장 브라우저 서브에이전트 `Model: flash`)
- *(정확한 토큰·할당량 소비 수치는 런타임에서 조회 불가하므로 임의 기록하지 않음)*

### 2. 주요 작업 내용
- **DB 확장 마이그레이션 작성 및 AWS `preview` 적용 (`migrations/20261212040000_packaging_specs_and_jobs.sql`):**
  - 판매처 8분류(+도매 보조) 20개 시드, 상품 포장 원본 보존·10종 표준 단위·4종 품질 등급(`standard`/`home_ugly`/`gift`/`premium`)·플랫폼/판매자 분리, 배송비·무료배송 기준·배송비 포함 총구매가(`shipping_known=false` 시 `NULL`), `variety_representative_specs`·`variety_spec_history`, 검색 인기도 테이블 3종(`variety_search_keywords` 17개 시드, `search_volume_snapshots`, `search_trend_series`), `collection_job_state`(3일/7일/30일) 및 Wikimedia Commons 검증 실물 사진 2건 반영.
- **결정론적 포장·가격·대표 규격·검증·API 모듈 구현:**
  - `src/lib/packaging.ts`, `src/app/api/ingest/route.ts`, `src/app/api/public/job-status/route.ts`, `scripts/ingest/check_due.py`, `scripts/public_api/fetch_public_data.py`, `scripts/public_api/fetch_search_trends.py`(네이버 검색광고 `<10` 보존 + 네이버 데이터랩 앵커 교차 정규화), `scripts/verify/validate_agent_output.py`, `config/collection_schedule.json`.
- **독립 운영 프롬프트 2종 추가 및 기존 프롬프트·스키마 갱신:**
  - `agents/FRUIT_PRICE_TRACKER.md`(3일, Flash), `agents/FRUIT_DISCOVERY.md`(7일, Flash), `agents/OUTPUT_SCHEMA.json` 등.
- **프론트엔드 UI 전면 고도화:**
  - `InteractivePriceSection.tsx`: 대표 판매 규격 히어로, 판매 채널별 가격 범위 5종, 채널 필터, 배송비 포함 총액(미확인 분리), 품질 등급 배지, `상품가 기준` vs `배송비 포함 총액 기준` 그래프 분리 토글, 채널 그룹·개별 판매처 계열 비교.
  - `SearchTrendSection.tsx` & `VarietyAnalyticsClient.tsx`: 가격 그래프와 기간 동기화된 검색량·12개월 트렌드 그래프(단위 분리, 인과관계 비단정 안내).
  - `FruitCatalogClient.tsx`: 8종 정렬(인기순·급상승순·신규출시순·최근등록순·가나다순·가격 낮은순/높은순 100g당 기준·제철순) 추가.
  - `page.tsx` 및 `data-lab/page.tsx`: 최근 가격 확인 과일, 검색 인기도 섹션(임의 점수 금지), Data Lab 11개 KPI·3개 독립 자동화 카드·AI vs 일반 코드 SVG 바·누적 추이 SVG·9개 판매 채널 현황·검색 인기도 현황 구현.

### 3. 검증한 사항 (실측 완료)
- **5개 품종 실데이터 직접 수집·원본 검증 (`scripts/verify/e2e_5fruits_real_output.json`):**
  - 마켓컬리 3건(판매 중, 배송비 3,000원/4만원↑ 무료 확인), SSG.COM/이마트몰 4건(판매 중, 비로그인 배송비 미표기 확인), 엔비사과 공식몰(스마트스토어 `hnb_story1`) 1건(실속 5kg 무료배송·제주 추가배송비 확인), 홈플러스 온라인 4건(판매 종료 `price=NULL`) = **총 12개 실물 상품**.
  - 언론사 원본 HTTP 200·제목·발행일 직접 확인 기사 **9건** (`resolved_real_news.json`).
  - Wikimedia Commons API 라이선스 검증 실사 **2종** (`CC BY 4.0`, `Public domain`).
- **AWS Amplify Gen 3 `preview` 배포 및 2회 반복 적재 중복 방지 테스트 (`e2e_5fruits_live_proof.json`):**
  - 1차·2차 동일 payload 적재 시 모두 HTTP 200, `run_id = 3` 동일 유지, `products = 12`, `price_history = 12`, `news_articles = 9`, `representative_specs_updated = 5` 중복 0건 확인.
  - `check_due.py` 실측: `fruit_price_tracker` `is_due = false` (`next_due_at = 2026-12-15`), `fruit_discovery` `is_due = true` 확인.
- **라이브 웹사이트 8개 페이지 브라우저 검증 (`https://preview-qrnl--fruit-archive.amplify.app`):**
  - 홈, 도감(8종 정렬), 5개 품종 상세, Data Lab 모두 HTTP 200, 콘솔 오류 0건, 깨진 이미지 0건 확인.

### 4. 실패 및 문제점 (발견·수정 내역)
- 검색 요약문이 생성한 일부 뉴스 URL이 404/타 기사로 판명됨 → grounding 최종 URL HTTP 200 직접 검증으로 100% 교체.
- 홈플러스 정적 JSON-LD `price: "0"` 반환 → 브라우저 실화면에서 `판매종료` 확인 후 `null` 저장 정책으로 차단.
- 마켓컬리 킹스베리 `23,900원`은 회원 전용 옵션 → 공개가 `24,900원`으로 정정하고 조건 분리 표기.
- 도감 100g당 가격 정렬 시 `엔비사과 공식몰 실속 5kg (home_ugly, 338원/100g)`이 일반 상품과 함께 최저가로 노출됨 → 일반/프리미엄 상품이 존재하면 `home_ugly`를 기본 100g당 비교에서 제외하도록 `src/lib/fruit-data.ts` 수정 및 재배포.
- 쿠팡(WAF 403), 롯데온·11번가(`robots.txt Disallow: /`)는 준법 원칙에 따라 우회하지 않고 차단 로그(`collection_errors`)에 기록.

### 5. 사용자 확인이 필요한 부분
1. 공공데이터포털(`DATA_GO_KR_API_KEY`), 농사로(`NONGSARO_API_KEY`), 네이버 검색광고(`NAVER_SEARCHAD_*`), 네이버 데이터랩(`NAVER_CLIENT_*`) 무료 인증키 발급 및 등록 여부
2. 로컬 `main` 브랜치 GitHub 푸시 및 `antigravity.google.com` Remote Project·Network Secrets·2개 Cloud Automation(`Fruit Price Tracker` 3일 / `Fruit Discovery` 7일) 활성화 진행 여부
3. `production` 환경 최종 배포 시점 결정
