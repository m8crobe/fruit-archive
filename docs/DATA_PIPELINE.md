# DATA_PIPELINE — Antigravity 기반 자동 수집 파이프라인 설계

## 1. 파이프라인 아키텍처 개요

본 파이프라인은 **GitHub Actions 대신 Google Antigravity Cloud Automation (Remote Agents)**을 스케줄러 겸 AI Research Agent 실행 런타임으로 사용하고, **일반 Python 검증 모듈**을 거쳐 **AWS Amplify Gen 3 PostgreSQL**에 안전하게 적재하는 2계층 구조로 설계한다.

```mermaid
flowchart TD
    A["Antigravity Cloud Automation<br/>CRON_TZ=Asia/Seoul 0 6 * * *<br/>(Google 관리형 클라우드 샌드박스)"] --> B["STEP 1: 운영 지침 로드 및<br/>AWS DB 현황 조회 (읽기 API)"]
    B --> C["STEP 2: 우선순위 선정<br/>(시즌·가격변동·오래된 상품·신상품)"]
    C --> D["STEP 3: AI Research Agent 실행<br/>웹 검색 + 내장 브라우저 + 공공 API"]
    D --> E["STEP 4: 교차 검증 및<br/>run_output.json 생성"]
    E --> F["STEP 5: Python 검증·정규화 모듈<br/>(Schema·가공품차단·환산·중복제거·멱등성)"]
    F --> G["STEP 6: Network Secrets 경유<br/>권한 제한 AWS 쓰기 API 호출"]
    G --> H["AWS Amplify Gen 3 PostgreSQL 17<br/>(상품·가격이력·뉴스·후보대기열·실행로그)"]
    H --> I["Fruit Archive 웹 & Data Lab<br/>(읽기 전용 RLS + PostgREST Data API)"]
```

---

## 2. 실행 스케줄 및 세션 컨텍스트 유지

- **실행 주기:** 매일 한국시간 오전 6시 (`CRON_TZ=Asia/Seoul 0 6 * * *`), 설정 변경 가능.
- **실행 모델:** Antigravity Automation 기본 모델인 **`Flash`** 우선 사용 (할당량 절감 필요 시 `Flash Lite` 선택 가능).
- **새 세션 컨텍스트 복구:** Cloud Automation은 매 실행마다 깨끗한 새 에이전트 세션과 새 클라우드 컨테이너에서 시작한다. 따라서 실행 시작 시:
  1. 연결된 GitHub 저장소의 `.agents/environment.json`으로 Python 의존성 자동 설치
  2. `agents/DAILY_RESEARCH.md` 등 운영 프롬프트 5종 로드
  3. AWS 읽기 API(또는 조회 스크립트)로 현재 DB의 품종·별칭·시즌·최근 확인일·대기 후보 스냅샷을 불러와 상태를 복구한다.

---

## 3. 에이전트 검색 우선순위 및 일일 예산 전략

매일 모든 품종을 무차별 검색하지 않고, 아래 우선순위 점수에 따라 **일일 예산(가격 확인 최대 20건, 뉴스 쿼리 최대 10건, 신규 탐색 쿼리 최대 5건)** 내에서 탐색한다.

1. **최우선 (P0):** 현재 월(KST) 판매 시즌에 해당하는 품종 (예: 4~5월 루비레드 키위, 6월 신비복숭아, 12~2월 레드향·딸기)
2. **우선 (P1):** 최근 7일 내 가격 변동 또는 품절↔재입고 전환이 관측된 상품
3. **우선 (P2):** 최근 뉴스·보도자료에 언급된 과일 및 판매처 신상품 카테고리
4. **일반 (P3):** 마지막 확인 이후 7일 이상 경과한 상품 및 필수 속성(당도·교배 등)이 `null`인 품종
5. **탐색 (P4):** 기존 DB에 없는 신규 품종 후보 탐색 및 기존 `discovery_candidates` 교차 검증

---

## 4. 7단계 상세 실행 흐름

| 단계 | 수행 주체 | 주요 작업 |
| :---: | :--- | :--- |
| **STEP 1** | Python 조회 스크립트 | AWS 공개 조회 API(또는 읽기 전용 엔드포인트)에서 등록 품종·별칭·우선순위 상품 목록·최근 실행일 조회 |
| **STEP 2** | AI Research Agent | 우선순위 기반 오늘의 가격 확인 대상, 뉴스 검색어, 신규 품종 탐색 쿼리 선정 |
| **STEP 3** | AI Research Agent | 공공 API(KAMIS/농사로/종자원) + 웹 검색 + 내장 브라우저로 허용 판매처 상품 페이지·공식 보도자료 확인 |
| **STEP 4** | AI Research Agent | 비정형 정보 구조화, 품종 매칭, 신규 품종 후보 분리, 교차 검증 후 `agents/OUTPUT_SCHEMA.json` 규격 `run_output.json` 생성 |
| **STEP 5** | Python 검증 모듈 | JSON Schema 검증, 가공품 2차 차단, 날짜/단위 정규화, `weight_grams` 존재 시에만 100g당 가격 환산, 멱등성 키 생성 및 중복 제거 |
| **STEP 6** | Python 적재 모듈 | Antigravity **Network Secrets** 프록시를 통해 권한이 제한된 AWS 쓰기 API 호출 (UPSERT only, 신규 후보는 검토 대기열 전용) |
| **STEP 7** | Python 적재 모듈 | `collection_runs`, `collection_errors`, `agent_run_details`(검색어·출처·소요시간·변경건수) 기록 |

---

## 5. 장애·부분 실패 대응 및 보안 설계

### 5.1 부분 실패 격리 (Partial Failure Resilience)
- 특정 판매처가 HTTP 403/429/타임아웃으로 실패하더라도 전체 파이프라인을 중단하지 않는다.
- 해당 상품은 `availability_status: "fetch_failed"`, 가격 `null`로 기록하며(과거 가격을 현재 가격으로 복사 금지), `errors` 배열에 원인 코드만 기록하고 나머지 출처 수집을 완료한다.
- 일시적 네트워크 오류에는 최대 3회 지수 백오프(2초 → 4초 → 8초)를 적용한다.

### 5.2 중복 실행 방지 및 멱등성
- `run_metadata.run_key` (예: `daily-2026-12-12-kst`)에 `UNIQUE` 제약을 두고, 가격 이력은 `(product_id, observed_date_kst)` 복합 유니크 키로 `ON CONFLICT DO UPDATE` 처리하여 동일 일자 재실행 시 중복 레코드 생성을 원천 차단한다.

### 5.3 보안 및 프롬프트 인젝션 방어
- **최소 권한 쓰기 게이트웨이:** 운영 에이전트에게 DB 관리자 계정, `DELETE`, `DROP`, `ALTER`, AWS 인프라 제어 권한을 절대 부여하지 않는다.
- **Network Secrets 격리:** AWS 쓰기 API용 Bearer 토큰은 Antigravity **Network Secrets**에 저장하여, 원격 컨테이너 쉘·환경변수·LLM 컨텍스트에 키가 노출되지 않고 지정된 AWS API 호스트로 나가는 요청 헤더에만 프록시가 자동 주입되도록 구성한다.
- **프롬프트 인젝션 방어:** 수집된 웹페이지·기사·상품 설명은 순수 데이터로만 처리하며, 페이지 내 명령문으로 도구를 실행하거나 설정을 바꾸지 않도록 지침과 권한 규칙(`Deny` > `Ask` > `Allow`)을 이중 적용한다.
- **무인 실행 권한 최소화:** Antigravity Cloud Automation의 `agent_permissions`는 필요한 스크립트 명령과 허용 도메인(`read_url`, `execute_url`)으로만 스코핑하고 와일드카드(`*`) 부여를 금지한다.
- **AWS Amplify 7일 비활성 일시 중지 방지:** 매일 오전 6시 실행되는 파이프라인의 DB 조회·적재 자체가 AWS Amplify Gen 3 Basic 플랜의 7일 비활성 일시 중지(Pause)를 자연스럽게 예방한다.

---

## 6. Data Lab 기록 항목 매핑

매 실행 종료 시 아래 항목을 DB에 영속 저장하여 Data Lab에서 시각화한다(AI 내부 추론 텍스트·민감 키·상세 스택 트레이스는 제외):

- `started_at`, `finished_at`, `duration_seconds` (실행 일시 및 소요 시간)
- `sources_visited` (탐색한 출처 및 성공/차단 상태)
- `search_queries` (사용한 검색어 목록 및 목적)
- `discovered_candidates_count` (신규 품종 후보 수)
- `validation_passed_count`, `validation_failed_count` (검증 성공/실패 건수)
- `new_price_records_count`, `new_news_records_count` (신규 가격·뉴스 기록 수)
- `db_changes_summary` (데이터 변경 내역 요약)
- `errors` (실패 원인 코드 및 안전 요약)
- 최근 성공 실행 일시 및 다음 예정 실행 시각 (`KST 06:00`)
