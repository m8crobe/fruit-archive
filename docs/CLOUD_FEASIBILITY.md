# CLOUD_FEASIBILITY — Antigravity & AWS Amplify Gen 3 기술·비용 검증

> 도입 당시의 가정과 한도 조사다. 실제 사용량과 청구 내역은 검증 범위 밖이다. 기존 Basic 및 수동 배포 조건은 [인수인계](HANDOFF.md)에 따른다.

> 검증 기준일: 2026-12-12  
> 1차 공식 출처: `https://antigravity.google/docs/remote-agents.md`, `commands/automation.md`, `sidecars.md`, `plans.md`, `browser.md`, `learn/permissions-and-unattended-runs.md` (직접 조회 완료) 및 AWS Amplify Gen 3 공식 문서 검색 결과.

---

## 1. Google Antigravity 우선 검증 10개 항목 결과

| # | 검증 항목 | 검증 결과 | 공식 근거 및 주의사항 | 미확인 / 추가 실측 필요 사항 |
| :-: | :--- | :---: | :--- | :--- |
| 1 | **Remote Agents 사용 가능 여부** | **지원 (조건부)** | 공식 문서(`remote-agents.md`): **개인 Google 계정 + 유료 Google AI Pro 또는 Ultra** 구독자에게 제공(점진적 배포 중). 무료·Plus·Google Workspace·GCP 비즈니스 계정은 **미지원**. | 사용자 본인 계정의 구독 등급 및 `antigravity.google.com`에서 `Remote` 런타임 활성화 여부 직접 확인 필요 |
| 2 | **Cloud Automation 예약 실행 가능 여부** | **지원** | 공식 문서(`commands/automation.md`): **Antigravity Web**에서 생성한 `/automation`은 클라우드 Remote Agents 환경에서 스케줄 실행됨. *(주의: 로컬 App의 `~/.gemini/config/sidecars/`는 로컬 실행이므로 혼동 금지)* | 실제 `antigravity.google.com` Automations 탭에서 GitHub 저장소 연결 프로젝트로 1회 수동/예약 드라이런 검증 필요 |
| 3 | **PC 종료 상태에서 실행 가능 여부** | **지원** | 공식 문서(`remote-agents.md`, `working-remotely.md`): Remote Agents 및 Cloud Automations는 Google 관리형 클라우드 샌드박스에서 동작하므로 로컬 PC가 꺼져 있거나 절전이어도 실행됨. *(Remote Control과 구분 필수)* | 실제 PC 종료 상태에서 1회 예약 실행 후 대화 이력 확인 필요 |
| 4 | **예약 작업의 시간대 및 실행 지연 여부** | **시간대 지원 / 지연 미확인** | 표준 5필드 cron에 **`CRON_TZ=Asia/Seoul`** IANA 타임존 고정 지원 (`CRON_TZ=Asia/Seoul 0 6 * * *`). | 공식 문서에 Cloud Automation의 정확한 jitter(지연 초/분) 수치가 명시되지 않음 → 활성화 후 3~7일 실행 시각 실측 필요 |
| 5 | **예약 에이전트의 웹 검색 및 브라우저 기능** | **지원 (권한 사전 설정 필수)** | Remote Agents에 **내장 클라우드 브라우저 에이전트** 포함(`remote-agents.md` 185행). 단, 무인 실행에서는 승인이 필요한 액션이 **자동 거부(auto-denied)**되므로 `agent_permissions`의 `access_grants` 및 Browser Actuation Rules에 대상 도메인 사전 허용 필요. | 무인 Cloud Automation에서 내장 브라우저가 판매처 SPA 페이지를 실제 승인 프롬프트 없이 열 수 있는지 1회 드라이런 확인 필요 |
| 6 | **외부 API 호출 가능 여부** | **지원** | Remote Agents 클라우드 환경에서 Python 스크립트 등으로 공공 API·AWS API 호출 가능. **Network Secrets** 기능으로 API 키/토큰을 쉘에 노출하지 않고 지정 호스트의 아웃바운드 HTTP 헤더에만 안전 주입 가능. | 클라우드 샌드박스 내 아웃바운드 프록시가 `data.go.kr` 등 한국 공공 도메인 및 AWS 도메인에 제한 없이 연결되는지 1회 테스트 필요 |
| 7 | **AWS DB에 대한 안전한 쓰기 연동** | **아키텍처상 가능 (설계 주의)** | **핵심 제약:** Antigravity Network Secrets는 고정 헤더/Bearer 주입 방식이므로, 요청마다 서명이 필요한 AWS SigV4 직접 호출에는 적합하지 않음. 따라서 **AWS Amplify 서버측에 Bearer 토큰을 검증하고 내부적으로 제한된 DB 쓰기만 수행하는 전용 Ingest API**를 두고, Remote Agent는 **Network Secrets(Bearer + 허용 호스트 제한)**로 해당 API만 호출하는 구조가 가장 안전함. | AWS Amplify Gen 3 프로젝트 생성 후 Ingest API 1건 쓰기 E2E 테스트 필요 |
| 8 | **실행 결과 및 로그 저장 가능 여부** | **지원 (이중 저장)** | Antigravity Web/App 대화 이력에 매 실행 기록이 남지만, 원격 컨테이너 파일시스템은 매 실행마다 초기화됨. 따라서 Data Lab용 로그는 **반드시 AWS PostgreSQL(`collection_runs`, `collection_errors`)에 영속 저장**해야 함. | 없음 (설계 확정) |
| 9 | **예약 실행에 필요한 AI 할당량** | **작업량 기반 산정** | 공식 문서(`plans.md`): 고정 호출 횟수가 아니라 **"수행한 작업량(work done)"** 기반 차감. Google AI Pro/Ultra는 5시간마다 기준 할당량 갱신(주간 상한 내). Automation 기본 모델은 **`Flash`**(또는 `Flash Lite` 선택 가능). **`AI Credit Overages = Never`** 설정으로 초과 과금 원천 차단 가능. | 1회 일일 조사(가격 20건+뉴스 10쿼리+신규 5쿼리)의 실제 할당량 소모 비율은 테스트 실행 후 Settings 표시기로 실측 필요 |
| 10 | **월 추가 운영비 발생 여부** | **월 0원 가능** | 기존 Antigravity(Google AI Pro/Ultra) 구독 유지 전제 시: AWS Amplify Gen 3 Basic($0) + Antigravity 포함 할당량(`AI Credit Overages = Never`) + 별도 Gemini API 미사용($0) + GitHub Actions 미사용($0) = **추가 운영비 $0/월**. | AWS S3 등 별도 외부 서비스 미연결 원칙 준수 필수 |

---

## 2. AWS Amplify Gen 3 Basic 무료 플랜 검증

> **주의:** 기존 Amplify Gen 1/2(AppSync + DynamoDB + GraphQL)와 **Amplify Gen 3**는 완전히 다른 아키텍처이다. 아래 사양은 최신 Amplify Gen 3 공식 문서 기준이다.

### 2.1 Basic 무료 플랜 핵심 제원

| 항목 | AWS Amplify Gen 3 Basic 플랜 사양 | Fruit Archive 적합성 평가 |
| :--- | :--- | :--- |
| **요금 및 기간** | **$0 / 월** (12개월 체험 제한 없는 영구 기본 무료 티어) | 목표(월 0원) 충족 |
| **데이터베이스** | 관리형 서버리스 **PostgreSQL 17** (Aurora 기반) | 관계형 DB·시계열·정규화 요구 완벽 충족 |
| **DB 용량 제한** | **백엔드당 1 GB** (최대 2개 백엔드) | 연간 예상 50~120 MB 수준 → 1 GB로 수년간 충분 |
| **백엔드 컴퓨트** | **100 BCU-hrs / 월** (최대 스케일 1 BCU) | 채용담당자 소수 방문 + 일 1회 적재에 충분 |
| **Data API 및 인증** | 자동 생성 **PostgREST 호환 Data API (`/rest/...`)** + PostgreSQL **RLS** + Publishable Key(공개 읽기) + **IAM/SigV4**(서버 쓰기) | 공개 읽기(SELECT 전용 RLS)와 서버 쓰기 완벽 분리 |
| **직접 DB 접근** | 표준 PostgreSQL Connection String (`psql`, ORM) 및 IAM 임시 토큰(`signin:CreateOAuth2Token` + `amplifygen3:Connect`) 지원 | 마이그레이션·관리 및 백업(`pg_dump`) 용이 |
| **호스팅·트래픽** | **100 GB/월 데이터 전송**, **100만 요청/월**, 5 vCPU-hrs, 400 GB-hrs 메모리, AWS WAF/Shield Standard 포함 | 포트폴리오 트래픽 대비 압도적 여유 |
| **한도 초과 시 동작** | **초과 과금 기본 꺼짐 (Overages off by default)** — 한도 도달 시 자동 과금 대신 리소스 일시 정지 | 예상치 못한 과금 위험 원천 차단 |
| **유휴 수면 및 일시 중지** | 1) **5분 유휴 시 수면(Sleep)** → 재요청 시 수 초 내 자동 기상(콜드 스타트 소폭 발생)<br>2) **7일 완전 비활성 시 일시 중지(Pause)** → CLI(`aws amplifygen3 backend resume`) 수동 재개 필요 | 외부 예약 실행 여부를 확인해야 한다. 일시 중지 예방을 보장할 수 없다. |
| **리전 지원 (중요 제약 및 확정)** | 현재 **9개 리전만 지원**: `us-east-1`, `us-east-2`, `us-west-2`, `eu-west-1`, `eu-west-2`, `eu-north-1`, `ap-south-1`, `ap-southeast-2`, `ap-northeast-1`. **서울 리전(`ap-northeast-2`) 미지원.** 또한 AWS 신규 간편 무료 플랜(`New Project`)은 가입 시 홈 리전이 고정 배정됨 | 사용자 계정에 배정된 **`eu-north-1` (유럽 스톡홀름)** 확정 사용 *(Amplify Gen 3 공식 지원 리전 + 글로벌 CDN 호스팅)* |
| **이미지 / 객체 스토리지** | **Basic 플랜에 Amazon S3 무료 포함 없음.** 별도 S3 버킷 연결 시 AWS S3 표준 과금 정책 적용 | **S3 미사용 전략:** 초기 과일 대표 이미지(WebP 50~100KB × 50품종 ≈ 5~15MB)는 프론트엔드 정적 자산(`public/images/`)으로 번들링해 Amplify CDN(100GB/월 무료)으로 서빙 |
| **자체 예약 작업(Cron)** | 기본 내장 크론 없음 (AWS EventBridge/Lambda 별도 구성 시 별도 리소스 관리 필요) | **Antigravity Cloud Automation**이 전담하므로 별도 AWS Lambda/EventBridge 생성 불필요 |

---

## 3. 월간 데이터 증가량·DB 용량·트래픽·비용 추정

### 3.1 예상 DB 용량 증가량 (보수적 추정)
- **일일 수집 가정:** 가격 관측 20건/일, 뉴스 5건/일, 실행·오류·검색어 로그 1건/일, 신규 후보 1건/일
- **월간 레코드 증가 (30일 기준):**
  - `price_history` + `availability_history`: ~600행/월 (행당 인덱스 포함 약 1.5 KB → **~0.9 MB/월**)
  - `news_articles` (전문 저장 금지, 400자 요약): ~150행/월 (행당 약 3 KB → **~0.45 MB/월**)
  - `collection_runs` + `collection_errors` + `source_evidence`: ~300행/월 (**~0.6 MB/월**)
  - `fruit_varieties` + `products` + `discovery_candidates` + 기타: 월 ~0.5 MB
- **합계:** **월 약 2.5 ~ 5 MB** (인덱스·WAL·메타데이터 여유 3배 적용해도 **연간 약 60 ~ 150 MB**).
- 초기 추정치다. 운영 가능 기간은 실측 사용량과 적용 요금제에 따라 달라진다.

### 3.2 예상 트래픽 및 컴퓨트
- 채용담당자 및 소수 방문자 월 100~500명 가정 시:
  - 월 페이지뷰: ~2,000 PV, 이미지+API 전송량: **< 2 GB/월** (한도 100 GB의 2%)
  - BCU 사용량: 일일 수집(약 5~10분간 간헐 DB 호출) + 방문자 조회 → **월 5~15 BCU-hrs 추정** (한도 100 BCU-hrs의 15% 이내)

### 3.3 월간 추가 운영비 요약

| 구성 요소 | 선택 플랜 | 월 추가 비용 |
| :--- | :--- | :---: |
| AWS Amplify Gen 3 (호스팅 + PostgreSQL 17 + Data API) | Basic 무료 플랜 (`eu-north-1`) | **$0** |
| Google Antigravity (Remote Agents + Cloud Automations) | 기존 사용자 구독 포함 (`AI Credit Overages = Never`) | **$0** (추가분 없음) |
| 공공데이터 API (공공데이터포털, 농사로) | 무료 오픈 API | **$0** |
| 별도 Gemini API / GitHub Actions / Amazon S3 | 미사용 | **$0** |
| **총 월 추가 운영비** | | **0원 ($0/월)** |
