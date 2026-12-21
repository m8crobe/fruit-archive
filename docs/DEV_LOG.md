# DEV_LOG — 개발 및 조사 일지

> 아래 기록은 작업 당시의 관측과 판단이다. 최신 수치와 정정 내역은 [검증 보고서](AUDIT.md)를 기준으로 한다.

> 원칙: 확인하지 못한 AI 사용량이나 작업 횟수는 임의로 기록하지 않는다.

---

## 2026-12-12 (Phase 0 — 조사, 아키텍처 전환 및 기술 검증)

### 1. 사용한 AI 도구 및 모델
- **도구:** Google Antigravity
- **모델:** Gemini 4 Neon (High) *(세션 내 모델 설정 기준. 정확한 토큰 사용량 및 호출 횟수는 확인 불가하므로 임의 기록하지 않음)*

### 2. 주요 작업 내용
- 프로젝트 작업 디렉토리 생성 (`fruit-archive` 저장소 루트)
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

---

## 2026-12-12 (초기 데이터 대량 구축 — 50종·175품종 확장, 스튜디오 배경·다중 후보 실물 사진 선별, 다채널 실측 가격·뉴스 적재 및 라이브 검증)

### 1. 사용한 AI 도구 및 모델
- **도구:** Google Antigravity (메인 에이전트 + 내장 브라우저 서브에이전트 `Model: flash` 3세션)
- **외부 오픈 API (인증키 불필요):** Wikimedia Commons MediaWiki API, 한국어·영문 Wikipedia/Wikidata MediaWiki API
- *(정확한 토큰·할당량 소비 수치는 런타임에서 조회 불가하므로 임의 기록하지 않음)*

### 2. 주요 작업 내용
- **5단계(Wave 1~5) 실존 과일·품종 대량 구축 및 AWS `preview` 적용 (`migrations/20261212050100`~`050600`):**
  - Wave 1(핵과·인과류 +7종·48품종), Wave 2(베리·포도·키위·무화과 +7종·47품종), Wave 3(감귤·만감류·시트러스 +7종·22품종), Wave 4(박과·멜론·석류·특수과일 +8종·17품종), Wave 5(열대·아열대 +15종·32품종) 순차 구축 및 적용.
  - 누적 과일 종류 **6종 → 50종 (+44종)**, 공개 품종 **10종 → 175종 (+165종)**, 관리 검색 키워드 **209개**, 모든 품종 출처 근거(`source_evidence`) 100% 확보(누락 0건).
- **스튜디오 톤 UI 개선 및 다중 후보(4~5장+) 실물 사진 선별·전수 검수 (`FruitVisual.tsx`, `FruitCatalogClient.tsx`, `migrations/20261212050600_curate_verified_photos.sql`):**
  - `scripts/catalog/build_wave_migration.py`로 품종당 Wikimedia Commons 오픈 라이선스(`PD`/`CC0`/`CC BY`/`CC BY-SA`) 후보 4~5장 이상을 수집하고 해상도·가로 비율·스튜디오 배경·단면·Featured/Quality 배지 기준으로 점수화해 선별, 전역 중복 이미지 방지(`used_commons_files.json`) 적용.
  - 전수 파일명·메타데이터·시각 감사 수행(`curate_clean_photos.py`, `rescue_iconic_photos.py`, `fix_3_photos.py`)으로 동명이의어·비과일·저품질 이미지(예: `Mount Rainier`, `Morus bassanus` 바닷새, `green fruit beetle`, `Watermelon Ukulele`, 잎 사진, 날짜 스탬프 사진 등) 전량 교체 또는 제거 → 최종 검증 실물 사진 **98종 (56.0%, 98파일 · 13.87 MB)** 확보.
  - `FruitVisual.tsx`에 먹음직스러운 따뜻한 크림-아이보리 스튜디오 배경과 미세 색감 보정, 50개 과일 종류 전체의 스튜디오 보태니컬 단면 팔레트를 적용.
  - `FruitCatalogClient.tsx`에 36개 단위 페이지네이션(`품종 더 보기` / `전체 모두 보기`)과 `실물 사진 확보 품종만`·`현재 판매가 확인 품종만` 빠른 필터 추가. `src/lib/fruit-data.ts`에 1,000행 초과 잘림 방지 `fetchAll` 페이지네이션 헬퍼 및 Data Lab `실물 사진 확보`·`가격 확보 품종` KPI 추가.
- **다채널 실시간 유통 가격 21건 및 HTTP 200 원문 확인 기사 6건 추가 적재 (`scripts/verify/bulk_prices_and_news_20261212.json`):**
  - 마켓컬리(`kurly`) 11건(배송비 3,000원·4만원↑ 무료 확인), 신세계백화점몰(`shinsegae`) 5건(배송비 3,000원·3만원↑ 무료 확인, 황금향 선물용 구분), 이마트몰(`emart`) 5건(카드혜택가 조건 분리, 비로그인 배송비 미표기 `NULL` 유지).
  - 세부 품종명이 명시되지 않은 6개 일반 상품(`당찬사과`, 일반 `딸기 500g`, `불로초 감귤`, 일반 `단감`, `제주 하우스 감귤`, `칠레산 아보카도`)은 Entity Resolution 검증 단계에서 자동 매칭을 차단하고 `collection_errors`(`AMBIGUOUS_CULTIVAR_HELD`)에 투명 기록.
  - 신규 원문 HTTP 200 검증 기사 5건(`서울경제`, `농업인신문` x2, `매일경제`, `Queen 이코노미퀸`) 추가 + 기존 `한국농정신문` 1건 품종 연결 확장 → 고유 뉴스 **9건 → 14건**.

### 3. 검증한 사항 (실측 완료)
- **AWS `preview` 배포 및 9종 마이그레이션 적용:** `DeploymentID 1emqb1nwnc` 배포 성공, TypeScript(`tsc --noEmit`) 오류 0건(미사용 레거시 `PriceChart.tsx` 제거).
- **AWS DB 2회 반복 적재(중복 방지) 검증 (`scripts/verify/bulk_ingest_live_proof.json`):**
  - `run_id = 5` (`bulk-seed-prices-news-2026-12-12-kst`), 1차·2차 모두 HTTP 200, `same_run_id = true`, `counts_identical_after_rerun = true`, `rejected = 0`, `representative_specs_updated = 12`, `errors_logged = 6`.
  - 최종 DB 실측: 과일 종류 **50**, 등록 품종 **175**, 실물 사진 **98 (56%)**, 가격 확보 품종 **17**(현재 판매 중 16 + 비시즌 종료 1), 누적 상품 **33**, 가격 기록 **33**, 뉴스 **14**, 검색 키워드 **209**.
- **라이브 웹사이트 브라우저 검증 (`https://preview-qrnl--fruit-archive.amplify.app`):**
  - 홈(`/`), 도감(`/fruits`: 175종·36개 페이지네이션·실물 사진 98종·현재 판매가 16종 필터), 신규 상세 5곳(`/fruits/shine-muscat`, `/fruits/singo-pear`, `/fruits/fuji-apple`, `/fruits/hwanggeumhyang-benimadonna`, `/fruits/musang-king-durian`), Data Lab(`/data-lab`) 모두 HTTP 200, 깨진 이미지 **0건** 확인.
  - 황금향 선물용 배지 분리, 신고배 3채널 비교(무료배송·배송비 포함·배송비 미확인), 무상킹 두리안 매일경제 기사 연결 정상 동작 확인.

### 4. 실패 및 문제점 (발견·수정 내역)
- `migrations/20261212050100_wave1_pome_stone.sql` 초기 생성 시 DB CHECK 제약조건(`data_sources.source_type`, `variety_aliases.alias_type`) 불일치 발생 → `'gov_api'`, `'common'`으로 표준화해 해결.
- AWS Amplify Gen 3가 이미 적용된 마이그레이션 SQL의 SHA 체크섬 불변성을 검증해 기존 파일 재작성 시 배포 실패(`0qoz6oyjy2`) → 이미 적용된 Wave 1·2 SQL 원복(`restore_applied_w1_w2.py`) 후 사진 교체 내역을 신규 마이그레이션(`20261212050600_curate_verified_photos.sql`)으로 분리해 해결(`1emqb1nwnc` 성공).
- Wikimedia Commons 단순 품종명 검색에서 동명이의어·비과일 사진 혼입 확인 → 과일 관련 메타데이터 필수 필터 + 전수 파일명/육안 감사로 100% 정화.
- `public/images/varieties/bartlett-pear.png` 미참조 중복 파일 정리 완료(최종 98개 파일 = DB 98개 사진 1:1 일치).

### 5. 사용자 확인이 필요한 부분
1. 공공데이터포털(`DATA_GO_KR_API_KEY`), 농사로(`NONGSARO_API_KEY`), 네이버 검색광고(`NAVER_SEARCHAD_*`), 네이버 데이터랩(`NAVER_CLIENT_*`) 무료 인증키 발급 여부
2. 로컬 `main` 브랜치 GitHub 푸시 및 `antigravity.google.com` Remote Project·Network Secrets·2개 Cloud Automation(`Fruit Price Tracker` 3일 / `Fruit Discovery` 7일) 활성화 진행 여부
3. `production` 환경 최종 배포 시점 결정

---

## 2026-12-12 (실물 사진 대폭 확충 — 농촌진흥청 공공누리 제1유형 15종·다국어 Commons 10종 추가, 엔비사과 실사 교체 및 메인 100% 실사 우선 노출)

### 1. 주요 작업 내용
- **100% 실제 사진 원칙 유지 (AI 생성 이미지 0건):**
  - **엔비 사과 실사 교체:** 기존 녹색 배경 사진 대신 Wikimedia Commons `CC BY 3.0 us`의 흰 접시 위 붉은 엔비 사과 + 갈변 적은 흰 과육 단면 사진(`/images/varieties/envy-apple.jpg?v=2`, 캐시 버스터 적용)으로 교체.
  - **농촌진흥청·대한민국 정책브리핑 공공누리 제1유형(출처표시) 공식 실물 사진 15종 확보 (`migrations/20261212050700_add_kogl_and_multilingual_photos.sql`):**
    - 모든 페이지에서 `"공공누리" 제1유형:출처표시` 명시(제2~4유형 제외)를 확인한 뒤 첨부 `.hwpx` 보도자료에서 원본 파일명·캡션 매칭 및 전수 육안 감사를 거쳐 15종 확보: `설향`, `금실`, `킹스베리`, `비타베리`, `아리향`, `하이베리` 딸기, `아리수`, `홍로`, `피크닉`, `썸머킹` 사과, `원황`, `그린시스` 배, `홍주씨들리스` 포도, `옐로드림` 천도복숭아, `윈터프린스` 만감류.
    - `data_sources`에 `rda_kogl1_press` 등록 및 전 품종 `source_evidence`에 원문 보도자료 URL과 공공누리 제1유형 출처 표기 저장.
  - **다국어 Wikimedia Commons 오픈 라이선스 실물 사진 10종 추가:**
    - 일본어·한국어·영문 정밀 검색 및 전수 육안 감사를 거쳐 10종 확보: `레드향(甘平)`, `카라향`, `사과대추`, `좌등금 체리(佐藤錦)`, `스위트하트 체리`, `챈들러 블루베리`, `에메랄드 블루베리`, `개구리참외`, `미니 파인애플(Victoria)`, `남홈 영코코넛` (저품질·오매칭 후보 `Suika-2.jpg`·노란 파파야 등 육안 감사 차단).
  - **최종 실물 사진 확보 현황:** **98종(56.0%) → 123종 / 175종 (70.3%)**, 123개 최적화 JPEG 파일 (`16.58 MB`).
- **메인(`/`)·도감(`/fruits`)·신상(`/new`) 실물 사진 우선 노출 개선:**
  - `src/app/page.tsx`: 메인 화면 전체 13개 카드(스포트라이트 1 + 최근 가격 확인 4 + 이번 달 판매 시즌 4 + 생소한 품종 큐레이션 4)에 실물 사진이 검증된 다양한 과일 종류가 중복 없이 노출되도록 개선(기존 14장 중 10장 일러스트 → **13장 중 13장 100% 실물 사진**).
  - `src/components/FruitCatalogClient.tsx` & `src/app/new/page.tsx`: 기본 정렬(`인기순` 검색량 미확인 구간)·`제철순` 및 신상 페이지에서 실물 사진 확보 품종을 우선 배치해 상단 그리드 일러스트 공백 제거.
  - `src/lib/fruit-data.ts`: 품종 상세 `product_variety_matches` 조회에 `.eq("validation_state", "auto_ready")` 방어 필터 추가.

### 2. 검증한 사항 (AWS `preview` 배포 `g83o16rbgl` 및 라이브 브라우저 확인)
- 10번째 마이그레이션(`20261212050700_add_kogl_and_multilingual_photos`) 적용 성공(1 applied, 9 skipped), HTTP 200.
- 라이브 브라우저 검증(`https://preview-qrnl--fruit-archive.amplify.app`):
  - 메인(`/`): 13/13 카드 100% 실물 사진(일러스트 0건, 깨진 이미지 0건), 엔비 사과 새 사진(`/images/varieties/envy-apple.jpg?v=2`) 반영 확인.
  - 도감(`/fruits`): 기본 화면 상위 36/36 카드 100% 실물 사진, `실물 사진 확보 품종만` 필터 정확히 **123종**, `딸기` 카테고리 국산 6품종 실사 렌더링 확인.
  - 상세(`/fruits/kingsberry-strawberry`, `/fruits/yellow-dream-nectarine`): 실사 로딩 및 `공공누리 제1유형: 출처표시` 출처 표기 확인.
  - Data Lab(`/data-lab`): `실물 사진 확보 123종 (70%)` KPI 반영 확인.

### 3. 모델 이원화 정책 반영 (사용자 지시사항)
- **결정 사항:** 일상적인 3일/7일 반복 수집(`Fruit Price Tracker`, 텍스트 탐색·뉴스 분류)은 `Flash` 모델을 유지하되, **신규 품종의 최초 대표 사진 탐색·후보 4~5장 시각 비교 선별은 `Hydrogen` (`Pro` 티어)**, **원본 실사(변형 허용 라이선스 한정)의 배경 정리·스튜디오 톤 편집은 편집 성능이 우수한 이미지 편집 모델**을 사용하도록 `config/collection_schedule.json`, `agents/FRUIT_DISCOVERY.md`, `agents/DISCOVERY.md`, `docs/AI_DESIGN.md`에 공식 반영함.

---

## 2026-12-12 (과일 사진 18종 전면 리뉴얼 — 골드 스탠다드 적용·인물 사진 전면 제거 & 공개 화면 판매채널·사이트명 비노출)

### 1. 주요 작업 내용
- **사용자 피드백 기반 사진 18종 전면 교체 (`migrations/20261212050800_upgrade_studio_photos_and_cleanup.sql`, 캐시 버스터 `?v=2` 적용):**
  - **확정 사진 기준 (`agents/DISCOVERY.md` 반영):** 단일 과일이 예쁘게 보이거나 절단면이 탐스러운 사진 최우선 / **사람·손·장갑, 플라스틱 트레이·발포망·스티커, 거친 망고 씨 노출, 지저분한 절단면, 꽃·먼 나무 사진 원천 배제**.
  - **사용자 지적 8종 교체:** `금실딸기`, `킹스베리`, `설향딸기`, `신고배`, `남독마이골드망고`(씨 제거·과육 단면), `레드향`(깔끔한 단면) → 오픈 라이선스 실사 기반 스튜디오 보정 완료; `황금향`(`File:Beni madonna.jpg`, CC BY-SA 4.0) 및 `천혜향`(`File:Setoka_image.jpg`, CC BY-SA 4.0) → 무보정 단일 과일 스튜디오 실사 교체.
  - **전수 육안 감사(123장 콘택트시트) 기반 인물·손·오매칭 10종 전면 교체:**
    - 무보정 오픈 라이선스 실사 교체 5종: `크랜베리`(`File:Cranberries20101210.jpg`), `캔탈로프 멜론`(USDA Public Domain), `델라웨어 포도`(`File:Delaware (grape).JPG`), `블랙망고 수박`(`File:Watermelon yellow 2024 G1.jpg`, CC BY 4.0), `발렌시아 오렌지`(`File:Orange-Whole-&-Split.jpg`, CC BY-SA 3.0) — 와이드/세로 원본은 4:3 스튜디오 여백 정렬해 카드 잘림 방지.
    - 오픈 라이선스 실사 기반 스튜디오 보정 4종: `레드 용과`(백육 오매칭·손 제거 → 적육 단면 반영), `켄트 망고`(원거리 나무·종이라벨 제거 → 무씨 과육 단면), `복조 대추`(노점 인물 제거), `얼스 머스크멜론`(인물·발포망·가격표 제거).
    - `남고 매실`: 기존 매화꽃 오매칭을 열매 스튜디오 참고 이미지로 교체(`hero_image_is_ai_generated = true` 정직 표기).
- **공개 UI 비광고성 전환 — 판매채널·판매처명·구매 링크 완전 제거 (내부 DB 전용 보관 유지):**
  - `src/components/InteractivePriceSection.tsx`: 판매 채널별 가격 범위 5카드, 채널 필터 버튼, 개별 판매처·구매 URL 테이블(`상품 페이지 →`), 그래프 채널·개별 판매처 토글을 전부 제거하고 **대표 판매 규격 시장 시세 히어로 + 포장 규격별 익명 시세 요약표 + 단일 시장 중앙값 시세 변동 그래프(기간·단위·배송비 기준 전환 유지)** 로 재구성.
  - `src/components/VarietyAnalyticsClient.tsx`, `src/app/page.tsx`, `src/app/data-lab/page.tsx`: 개별 마트·백화점·쇼핑몰명과 `판매 채널별 수집 현황` 표를 공개 화면에서 제거하고 `가격 수집 · 내부 보관 원칙` 안내 및 비광고성 출처 표(공공·학술·공식 출처만 공개)로 정돈.
  - PostgreSQL 내부 스키마(`retailers`, `products`, `price_history`, `product_url`, `/api/ingest`)는 가격 정합성 검증·중복 방지를 위해 그대로 유지.

### 2. 검증한 사항 (AWS `preview` 배포 `8groc9q96m` 및 라이브 브라우저 확인)
- 11번째 마이그레이션(`20261212050800_upgrade_studio_photos_and_cleanup`) 적용 성공(`1 applied, 10 skipped`), TypeScript 오류 0건, HTTP 200.
- 라이브 브라우저 실측(`https://preview-qrnl--fruit-archive.amplify.app`):
  - `/`: 13/13 이미지 HTTP 200/304, 깨진 이미지 0건, 쇼핑 UI·판매채널 노출 0건.
  - `/fruits`: 전체 175종 중 123/123 사진 HTTP 200/304(실패 0건), 교체 `?v=2` 19종(신규 18 + 기존 엔비사과) 정상 로드 확인.
  - `/fruits/singo-pear`: 신규 신고 배 스튜디오 사진(`/images/varieties/singo-pear.jpg?v=2`) 및 익명 `시장 시세 및 가격 변동 아카이브`·`포장 규격별 확인 시세`·`시세 변동 추이` 정상 표시, 판매처명·판매채널·쇼핑 구매 링크 **0건** 확인.
  - `/data-lab`: `가격 수집 · 내부 보관 원칙` 섹션 정상 표시, `판매 채널별 수집 현황` 표 완전 제거 확인.

---

## 2026-12-12 (공공 API 키 연동 — aT/KAMIS 20개 품종 90일 공식 소매 시세 649건 실측 적재 및 라이브 그래프 검증)

### 1. 주요 작업 내용
- **사용자 발급 공공 인증키 안전 저장 (`.secrets/api_keys.env`, Git 커밋 차단 확인):**
  - 공공데이터포털(`data.go.kr`) 통합 키(`DATA_GO_KR_API_KEY`) 및 농림축산식품 공공데이터 포털(`data.mafra.go.kr`) 키(`MAFRA_API_KEY`)를 로컬 `.secrets/`에 저장하고 실응답 HTTP 200 검증 완료.
  - 국립종자원 품종코드 API(`Grid_20200114000000000604_1`) 실응답 확인(`INFO-000`, 등록 품종코드 **55,493건**).
- **결정론적 aT/KAMIS 공공 시세 수집 모듈 구현 (`scripts/public_api/collect_at_kamis_prices.py`):**
  - `apis.data.go.kr/B552845/recent/price` 및 `B552845/perDay/price` (`cond[ctgry_cd::EQ]` + 30일 분할 조회) 연동.
  - 품종명이 1:1 정확 일치하는 **20개 과일 품종(21개 시계열)**만 엄격 매핑(냉동 블루베리·다품종 혼재 일반 품목·2025년 이전 구 조사 중단 항목 배제, 개수 단위 중량 임의 추정 금지) → 최근 90일 일별 전국 소매 중앙값 **649건** 수집 완료.
- **다중 날짜 멱등성 적재 및 공공 평균 시세 UI 지원 (`DeploymentID r6pz39ptad`):**
  - `src/app/api/ingest/route.ts`: 관측치별 `observed_date_kst` 날짜 오름차순 적재 지원(90일 과거 백필 시 최신 상태 유지).
  - `src/lib/fruit-data.ts`, `VarietyCard.tsx`, `FruitCatalogClient.tsx`, `InteractivePriceSection.tsx`: 소비자 실판매가와 공공 평균 소매가(`aT/KAMIS`)를 엄격히 분리하면서도, 개별 실판매가가 아직 없는 품종은 `공공 평균` 배지 및 90일 공공 시세 추이 그래프·통계를 정직하게 표시하도록 확장.

### 2. 검증한 사항 (AWS DB 멱등성 및 라이브 브라우저 실측)
- **8개 배치 적재 (`run_id=7..14`) & 재실행 멱등성 검증:** 649건 전원 HTTP 200·거부 0건, Batch 8 재전송 시 `products=54`, `price_history=682` 완전 동일(`IDEMPOTENT=True`).
- **라이브 브라우저 검증 (`https://preview-qrnl--fruit-archive.amplify.app`):**
  - `/data-lab`: `가격 확보 품종 28종`, `누적 상품 54건`, `누적 가격 기록 682건`, `공공 API 수집 649건` 실측 반영 확인.
  - `/fruits`: `현재 시세·공공평균 확인 품종만` 필터 시 **27종**(시장 시세 16 + 공공 평균 11) 표시 확인.
  - `/fruits/hongro-apple`: `공공기관 조사 평균 소매가 (aT/KAMIS)` `22,458원` 및 90일 실제 시계열 변동 그래프(31회 조사·최저 19,800원·최고 25,900원·30일 평균 23,394원·전일 대비 6.8% 하락), 판매처·구매 링크 0건 확인.

---

## 2026-12-12 (네이버 검색광고 API 키 연동 — 전체 175종 실제 월간 검색량·인기순 TOP 10 라이브 활성화)

### 1. 주요 작업 내용
- **네이버 검색광고 API 키 안전 저장 (`.secrets/api_keys.env`, Git 제외) 및 전체 175종 수집 (`scripts/public_api/collect_naver_searchad_all.py`):**
  - 1차 수집 결과 상위 45종 감사 과정에서 일반 과일명·동명이의어 오염 5건(`바나나`, `블랙베리`, `라즈베리`, `서양배`, `포멜로`)을 즉시 발견·차단하고 세부 품종 키워드(`캐번디시바나나`, `체스터블랙베리`, `헤리티지라즈베리`, `바틀렛배`, `포멜로과일`)로 정화 후 재수집.
  - 최종 결과: 전체 **175 / 175종** 오류 0건(실수치 확보 **142종** = PC+MO 117 + MO 실측/PC<10 25, 월 10회 미만 `below_threshold` **33종** 임의 추정 0건).
- **네이버 데이터랩 정책 변경 확인:** 네이버가 데이터랩 신규 신청을 `NAVER API HUB`(네이버 클라우드 플랫폼)로 이관해 기존 `developers.naver.com` 목록에서 제외됨을 확인 → 유료·결제수단 등록 부담을 피하고 네이버 검색광고 월간 검색량 스냅샷 탭을 기본 노출(`src/components/SearchTrendSection.tsx`)하도록 개선.
- **AWS DB 3배치 멱등성 적재 (`run_id 17..19`) & 상세 순위 동기화:** 175건 전부 HTTP 200·거부 0건, 재전송 `same_run_id=True`. `src/lib/fruit-data.ts` 상세 페이지에 동적 `overall_rank`·`category_rank` 전달 및 메인 TOP 10 우측 검색량 줄바꿈 방지 보강.

### 2. 검증한 사항 (라이브 브라우저 실측)
- `/` 메인: `지금 인기 있는 과일 TOP 10` (`1 대봉감 월 54,730`, `2 황금향 월 50,120`, `3 감홍 사과 월 48,440`, `4 엔비 사과 월 30,260`, `5 부사 월 18,710`, `6 천혜향 월 18,650`, `7 레드향 월 17,680`, `8 애플망고 월 15,670`, `9 설향 딸기 월 14,360`, `10 한라봉 월 14,240`) 및 `12월 관심도 높은 제철 과일` 정상 표시 확인.
- `/fruits`: 기본 정렬 `인기순 (외부 월간 검색량)` 및 `인기 1위~5위` 배지 정상 표시 확인.
- `/data-lab`: `검색량 확보 품종 175 / 175종`, `누적 월간 검색량 스냅샷 175건`, `검색 트렌드 수집 성공률 100%`, `공공 API 수집 824건` 실측 반영 확인.

---

## 2026-12-12 (인기 상위 미확보 품종 실물 사진 14종 추가 — 인기 TOP 10 사진 100% 완성 & 총 137종/78.3%)

### 1. 주요 작업 내용
- **공공누리 제1유형(농진청·정책브리핑) HWPX XML 원본 캡션 정밀 검증 + 다국어 오픈 라이선스 교차 탐색:**
  - `extract_rda_wave3.py` / `check_captions_and_new_sources.py` / `fetch_w5.py` / `fetch_jako_and_ov.py`로 농촌진흥청 보도자료 `.hwpx`의 `section0.xml` 원문 캡션·원본 파일명을 전수 대조하여 타 품종 혼입(예: 단감 `감풍`을 `태추`로 오매칭할 위험, 워터마크 포도, 플라스틱 라벨·테이블보 노출 사진)을 원천 차단.
  - **인기 상위 20종 중 10종 확보:**
    - `감홍 사과` (#1, 48,440/mo — 농진청 공공누리 1유형 `dataNo=100000783037`, `감홍사과.png`)
    - `죽향 딸기` (#5, 3,340/mo — 웜 아이보리 AI 스튜디오 참고 이미지, `hero_image_is_ai_generated = true` + 반투명 `"AI 스튜디오 참고"` 배지 정직 표기)
    - `쓰가루(아오리) 사과` (#6, 3,260/mo — 영국 National Fruit Collection 공식 표본·단면, `OGL 2` / Wikimedia Commons, 하단 눈금자 제외 + 4:3 여백 정렬)
    - `루비에스 미니사과` (#12, 1,050/mo — 농진청 공공누리 1유형 `dataNo=100000752474` 화이트 스튜디오)
    - `그린 파파야` (#13, 960/mo — Wikimedia Commons `File:Carica papaya 19zz.jpg`, `CC BY-SA 4.0`)
    - `황금배` (#14, 820/mo — 농진청 공공누리 1유형 `dataNo=100000608638`, `IMG_0026_황금배_보정.jpg`)
    - `추희 자두` (#16, 630/mo — 농진청 공공누리 1유형 `dataNo=100000804680`)
    - `시나노스위트 사과` (#17, 440/mo — Openverse/Flickr `SDIM0017`, `CC BY 2.0`, 1024×683 원본 확보 후 상단 여백 정리)
    - `감황 키위` (#18, 320/mo — 농진청 공공누리 1유형 `dataNo=100000790854` 화이트 스튜디오 단면)
    - `화산 배` (#19, 280/mo — 농진청 공공누리 1유형 `dataNo=100000608638`)
  - **추가 확보 4종:** `신화 배`(농진청 공공누리 1유형 `dataNo=100000798381`), `청수 포도`(농진청 공공누리 1유형 `dataNo=100000436160`), `선프레 천도복숭아`(Wikimedia Commons `File:Nectarine on white.jpg`, `CC BY-SA 4.0`), `미홍 복숭아`(정책브리핑 공공누리 1유형 `newsId=156139264`, 하단 자막 제거).
- **UI & DB 마이그레이션 (`migrations/20261212050900_add_popular_missing_photos.sql`):**
  - `src/components/FruitVisual.tsx`: AI 참고 이미지 배지를 어두운 검정 박스 대신 밝고 절제된 반투명 필(`AI 스튜디오 참고`)로 개선.
  - `data_sources`에 `openverse_cc` 멱등 등록 및 14종 `hero_image_path`·`hero_image_is_ai_generated`·`source_evidence` 일괄 반영 → 전체 사진 확보율 **137 / 175종 (78.3%)**, 인기 TOP 10 **10/10종 100%** 사진 확보.
- **정직한 미확보 잔여 10종 기록:** `태추 단감`, `청도반시`, `만년설 딸기`, `신비복숭아`, `무등산수박`, `추황배`, `머루포도(MBA)`, `양광 사과`, `애플수박`, `해금 골드키위`는 상업·재배포 가능한 고품질 오픈 라이선스 실물 사진이 전무하며 이미지 생성기 할당량(`HTTP 429`) 냉각 중이므로 타 품종 오매칭 없이 기존 보태니컬 일러스트로 정직 유지.

### 2. 검증한 사항 (AWS `preview` 배포 `olyrxw9ri0` 및 라이브 브라우저 확인)
- 12번째 마이그레이션(`20261212050900_add_popular_missing_photos.sql`) 적용 성공(`1 applied, 11 skipped`), TypeScript 오류 0건, HTTP 200.
- 라이브 브라우저 실측(`https://preview-qrnl--fruit-archive.amplify.app`):
  - `/`: 13/13 이미지 HTTP 304 정상 로드(실패 0건), 인기 TOP 10 정상 노출.
  - `/fruits`: 전체 175종 중 **137/137장 사진 HTTP 200/304 정상 로드**(오류 0건, 보태니컬 일러스트 38종), 신규 14종 전원 가시 영역 정상 표시 확인.
  - `/fruits/gamhong-apple`: 농진청 공공누리 1유형 감홍 사과 실사(`538×320`), 전체 3위·사과 1위·월 48,440회·검증 출처 정상 확인.
  - `/fruits/jukhyang-strawberry`: 죽향 딸기 스튜디오 참고 이미지 및 반투명 `AI 스튜디오 참고` 배지 정상 확인.

---

## 2026-12-12 (AWS Amplify Gen 3 Production 무료 배포 — `https://fruit-archive.amplify.app` 오픈 및 데이터 100% 무손실 이관)

### 1. 무료 운영 및 과금 정책 검증
- **AWS Amplify Gen 3 Basic 무료 플랜 (`$0/월`) 공식 사양 재확인:** 앱당 **2개 환경(`preview` + `production`)** 및 백엔드 2개·브랜치 10개·백엔드당 월 100 BCU-시간·DB 1 GB·트래픽 100 GB 기본 포함, 초과 시 자동 과금(pay-as-you-go overages) 없이 백엔드 자동 일시 중지 동작 확인.
- **무료 기본 도메인 할당:** 유료 도메인 구매나 Route 53 유료 호스팅 영역 생성 없이 `production` 기본 도메인 **`https://fruit-archive.amplify.app`** 즉시 할당·HTTPS 활성화 확인.
- **기존 Preview 보존:** `https://preview-qrnl--fruit-archive.amplify.app` (`source-upload` 브랜치) 및 기존 데이터 전혀 삭제·훼손 없이 병행 유지, 월 누적 BCU 사용량 `2.90 / 100 BCU-hours` 확인.

### 2. 배포·시크릿·데이터 무손실 이관 및 자동화 연동 갱신
- **시크릿 등록:** `aws amplifygen3 var set INGEST_API_TOKEN --secret --env production --region eu-north-1`로 stdin 경유 안전 등록(`INGEST_API_TOKEN=******`).
- **Production 최초 배포 (`DeploymentID 1sw4xrezhi`):** 12개 SQL 마이그레이션(`20261212020000`~`20261212050900`) 전량 적용 성공(`25s`), Next.js 빌드·배포 완료(`58s`), `https://fruit-archive.amplify.app` HTTP 200 응답 확인.
- **실측 동적 데이터 100% 무손실 이관 & 멱등성 검증:**
  - 무인증 `POST /api/ingest` HTTP 401 차단 확인 후, 검증 완료된 4종 실측 데이터(소비자 5종·대량 21종+뉴스·aT/KAMIS 90일 소매가 649건 8배치·네이버 검색광고 175종 3배치, 총 13배치) 전부 HTTP 200·거부 0건으로 이관 완료.
  - 재실행 멱등성 검증(`same_run_id=True`, 거부 0건) 및 `Production` vs `Preview` `/api/public/summary` **1:1 완전 일치** 확인(`fruit_categories=50`, `published_varieties=175`, `retailers=20`, `products=54`, `price_history=682`, `news_articles=14`).
- **Antigravity 자동화 연동 기본 타깃 갱신:** `agents/FRUIT_DISCOVERY.md`, `agents/FRUIT_PRICE_TRACKER.md`, `scripts/ingest/check_due.py`, `scripts/ingest/fetch_context.py`, `scripts/public_api/collect_naver_searchad_all.py`, `README.md`, `docs/HANDOFF.md`의 기본 URL을 `https://fruit-archive.amplify.app`으로 갱신하고 `check_due.py`·`fetch_context.py` 실동작 검증 완료(`is_due=false`, `next_due_at=2026-12-15T09:04:22Z`).

### 3. 라이브 브라우저 검증 (`https://fruit-archive.amplify.app`)
- `/` 메인: HTTPS 정상, 13/13 이미지 로드(오류 0건), `지금 인기 있는 과일 TOP 10` 실측 검색량 정상 표시.
- `/fruits` 도감: 기본 `인기순` 정렬, 상위 4개 카드(`대봉감`·`황금향`·`감홍 사과`·`엔비 사과`) 실사 정상 표시.
- `/fruits/hongro-apple`: aT/KAMIS 공공 평균 소매가 `22,458원` 및 90일 SVG 시세 변동 그래프 정상 표시, 판매처·구매 링크 0건 확인.
- `/data-lab`: `과일 종류 50종`, `등록 품종 175종`, `가격 확보 품종 28종`, `누적 상품 54건`, `누적 가격 기록 682건`, `누적 뉴스 14건`, `검색량 확보 175/175종`, `공공 API 수집 824건` 실측 반영 확인.

---

## 2026-12-12 · 운영 공개 자료 재검증 및 수동 배포용 소스 정비

- Production과 보존용 Preview의 6개 요약 집계를 대조했다. 운영 7개 화면 유형을 2개 너비에서, 로컬 배포용 빌드를 3개 너비에서 확인했다. [검증 보고서](AUDIT.md)에 발견 사항과 검증 한계를 기록했다.
- 금액이 있는 678건의 환산값을 확인했다. 공공 조사와 소비자 표본을 구분하고, 품종이 특정되지 않은 공공 7개 연결은 품목 참고가로 표시했다. 품절·종료만 확인된 기록 4건은 금액 계산에서 제외했다.
- 이전 기록의 검색량 합계 142종을 정정한다. 양쪽 기기가 확인된 117종만 합산한다. 한쪽 미만 25종과 양쪽 미만 33종은 추정하지 않는다. 과거 행은 보존했다.
- Data Lab에서 부분 성공과 완전 성공을 분리했다. 종료된 수동 실행 13회 중 11회가 완전 성공이었다. 사진 137장 중 47장은 검토가 끝날 때까지 일러스트로 대체했다. 실사 88장과 AI 참고 2장을 표시한다.
- 공개 응답 필드를 줄이고 인증 후 입력 검증, 실행 키 충돌 및 재시도, 적재 오류 처리와 수집 스크립트를 개선했다. Node 테스트 8개와 Python 테스트 3개, 타입 검사, 빌드를 통과했다.
- 기존 마이그레이션 12개의 체크섬을 유지했다. 운영·Preview에 배포하거나 쓰기 요청을 보내지 않았다. GitHub와 AWS는 자동으로 연결하지 않으며 [수동 배포 절차](HANDOFF.md)를 따른다.
- 커밋 전 Gitleaks 검사에서 변경분 탐지는 0건이었다. 전체 추적 파일에서 탐지한 2건은 기존 로컬 검증 예시와 결과에 반복된 동일한 날짜 기반 실행 식별자였다. 검사 범위에서 실제 인증정보 노출은 발견하지 못했다.

## 2026-12-13 · 품종 사진 22장 보완

- 최초에 보류한 47종과 미등록 38종을 대상으로 위키미디어 공용과 농촌진흥청 보도자료를 조사했다. [사진과 출처 목록](PHOTO_SOURCES.md)에 품종명, 해상도, 저자, 이용 조건과 남은 대상을 정리했다. 위키미디어 공용의 실사 19장으로 교체하고 농촌진흥청 사진 3장을 처음 연결했다. 새 AI 이미지는 없다.
- 스위트골드 후보 중 생성 이력이 들어 있는 자료를 제외하고 2022년 보도자료의 실사를 선택했다. 공공누리 사이트의 응답 오류로 국내 3장의 이용 조건은 농촌진흥청 저작권 정책으로 연결했다. 각 원문에 공공누리 제1유형이 표시돼 있다.
- 기존 SQL 12개의 체크섬을 보존하고 `20261212051000_verified_replacement_photos.sql`을 추가했다. PGlite에서 품종 22건과 출처 근거 22건을 대조하고 재실행해도 중복이 없음을 확인했다. 기존 사진과 출처는 보존했다. 27개 테이블 모두 RLS가 켜져 있고 SELECT 외 정책은 없었다.
- 보류한 옛 경로를 계속 차단하고 새 디렉터리의 승인한 품종과 파일만 연결했다. 상세 화면에 라이선스 링크를 추가했다. 사진 바로 옆에 촬영자 표시를 요청한 두 파일은 작은 카드에도 이름을 표기한다.
- 로컬 배포용 빌드를 Chromium 1440px와 390px에서 검증했다. 도감 175품종 중 이미지 112장이 열렸고 실사 필터는 110종이었다. 비교 30개 분류의 155품종은 도감과 모두 일치했다. 새 22개 상세의 사진·출처와 이용 조건을 확인했다. Data Lab에 실사 110종(63%), AI 2종, 보류 28종이 표시됐다.
- TypeScript 검사와 빌드, Node.js 테스트 9건, Python 테스트 3건을 통과했다. AWS는 수동 배포 방식으로 유지했다. 이번 변경은 Preview와 Production에 적용하지 않았다.

---

## 2026-12-21 · 1일 주기 자동 수집 전환 및 Antigravity 예약 자동화 구성

- 사용자 요청에 따라 당분간 `fruit_price_tracker` 및 `fruit_discovery` 수집 주기를 **1일 주기**로 전환(`migrations/20261221010000_set_daily_collection_interval.sql`, `config/collection_schedule.json`, `agents/FRUIT_PRICE_TRACKER.md`, `agents/FRUIT_DISCOVERY.md`). 공식 품종 등록(`official_cultivar_registry`)은 30일 유지.
- `src/app/api/public/job-status/route.ts`에 2시간 크론 유예 버퍼를 추가해 매일 오전 6시 KST 실행이 전날 실행 소요 시간(수 분) 때문에 격일로 건너뛰는 현상을 방지.
- `scripts/ingest/submit_output.py`에 환경변수 `INGEST_API_TOKEN` 미설정 시 로컬 `.secrets/preview_ingest_token.txt` 자동 로드 폴백을 추가해 로컬 예약 자동화와 클라우드 Network Secrets 환경을 모두 무인 지원.
- TypeScript 타입체크, TS 테스트, Python 테스트 통과 후 `preview`(`mq8x0b0rur`) 선행 검증 및 `production`(`3s0c2og8ay`) 배포 완료.
- Antigravity 로컬 예약 자동화 2종(`Fruit Price Tracker` 매일 06:00 KST, `Fruit Discovery` 매일 06:30 KST) 등록 완료.
- 미적용 상태였던 사진 22장 보완 SQL(`20261212051000` → `20261221020000_verified_replacement_photos.sql`)의 타임스탬프를 AWS 적용 순서에 맞게 정렬하고, Windows 리베이스 과정에서 LF→CRLF로 변한 `20261221010000` 줄바꿈을 원래 바이트(LF)로 복원 후 `preview`(`6rguo6afr2`) 및 `production`(`d7lgucvfv0`) 배포 완료.
