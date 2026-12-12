# AI_DESIGN — Google Antigravity AI Research Agent 설계 및 평가 체계

> 모델 구분과 평가 방법은 설계안이다. 수집 이력은 [운영 지표](https://fruit-archive.amplify.app/data-lab)에서 확인한다. 유료 API나 업그레이드를 추가하지 않는다.

## 1. 아키텍처 전환 요약

초기 구상(외부 스크래퍼 + 별도 Gemini Developer API 호출)에서 **Google Antigravity (Remote Agents + Cloud Automations) 자체가 주기별 조사에 참여하도록 설계한 구조**로 전환했다.

- **AI가 담당하는 핵심 영역 (비정형·추론·탐색):**
  1. 기존 DB 현황(시즌, 미확인 기간, 가격 변동)을 읽고 오늘의 탐색 우선순위와 검색어를 능동적으로 선정
  2. 웹 검색·내장 브라우저로 실제 판매처 상품 페이지 및 공식 보도자료 교차 확인
  3. 비정형 텍스트(상품명·기사·보도자료)에서 과일/품종/브랜드/원산지/가격 조건 추출 및 **Entity Resolution (품종 매칭)**
  4. 기존 DB에 없는 **신규 과일·품종 후보 탐지** 및 국내 유통 근거 확인
  5. 뉴스 유형 9종 분류 및 저작권 준수 400자 이내 자체 요약
  6. 출처 기반 품종 특징 정리 (정량 수치 임의 생성 금지) 및 `agents/OUTPUT_SCHEMA.json` 정형 JSON 생성
- **일반 코드(Python 검증·적재 모듈)가 담당하는 영역 (결정론적·무결성):**
  1. JSON Schema 검증 및 필수 필드·URL 형식 검사
  2. 날짜(ISO 8601/KST), 중량(g), 가격(KRW) 정규화
  3. **중량 확인 건에 한한 100g당 환산가 계산** (중량 미확인 시 무조건 `null` 유지)
  4. 가공품 2차 차단 필터 및 가격 이상치·할인가 역전 검사
  5. 멱등성 키 생성 및 중복 레코드 제거
  6. 신규 품종 후보 자동 공개 차단(검토 대기열 강제)
  7. 권한이 제한된 AWS 쓰기 API 호출 및 실행 로그 기록

### 1.1 작업 성격별 AI 모델 이원화 정책 (Model Tiering)

비용·할당량 효율과 도감 시각 품질을 동시에 달성하기 위해 작업 성격에 따라 모델을 분리한다 (`config/collection_schedule.json` 관리).

| 작업 구분 | 실행 빈도 | 사용 모델 | 선정 이유 |
| :--- | :--- | :--- | :--- |
| 가격·재고 추적 (`Fruit Price Tracker`) | 3일 주기 반복 | **Flash** | 반복 실행 비중이 가장 높아 할당량 최적화 우선 |
| 신규 품종 텍스트 탐색·뉴스 분류 (`Fruit Discovery`) | 7일 주기 반복 | **Flash** | 정형 추출·분류 중심으로 경량 모델 효율 우수 |
| **신규 품종 최초 대표 사진 탐색·시각 선별** | **품종당 최초 1회** | **Hydrogen (`Pro` 티어)** | 후보 4~5장 이상을 직접 시각(Vision) 비교해 깔끔하고 먹음직스러운 실사 1장을 확정하는 1회성 고부가가치 판단 작업 |
| **최초 대표 사진 배경·구도 스튜디오 편집** | **품종당 최초 1회 (필요 시)** | **편집 특화 이미지 모델 (`image-generator` 편집 모드)** | 변형 허용 오픈 라이선스(`CC BY`/`CC0`/`PD`/`공공누리 1유형`) 원본 실사의 과일 본체는 보존하고 어수선한 배경만 심플·먹음직스러운 스튜디오 톤으로 정돈 (원본 출처·편집 여부 기록) |
| 모호·충돌 데이터 재검증 (`on_demand`) | 필요 시 | **Hydrogen (`Pro` 티어)** | 품종 오매칭·출처 충돌 정밀 판정 |
| 공공 API·검색량·가격 환산·대표 규격 선정 | 3일/7일/30일 | **일반 코드 (AI 미사용)** | 결정론적 정확성 보장 및 AI 이용량 0 |

---

## 2. AI 운영 프롬프트 버전 관리 구조

개발용 대화 프롬프트와 실제 주기별 운영용 프롬프트를 완전히 분리하여 Git 저장소의 `agents/` 디렉토리에서 버전 관리한다.

| 파일 | 역할 |
| :--- | :--- |
| [`agents/DAILY_RESEARCH.md`](../agents/DAILY_RESEARCH.md) | 독립 운영 지침의 목차와 공통 검증 기준 |
| [`agents/PRICE_RESEARCH.md`](../agents/PRICE_RESEARCH.md) | 판매처 우선순위, 가격/할인/회원가 분리, 중량 미확인 규칙, 5가지 판매 상태 정의 |
| [`agents/DISCOVERY.md`](../agents/DISCOVERY.md) | 4대 탐색 축(신상품·공공발표·신규수입·연관품종), 포함/제외 기준, 후보 대기열 정책 |
| [`agents/VALIDATION.md`](../agents/VALIDATION.md) | 4단계 검증 상태(`auto_ready`, `needs_review`, `conflict`, `rejected`) 및 출처 필수 체크리스트 |
| [`agents/OUTPUT_SCHEMA.json`](../agents/OUTPUT_SCHEMA.json) | Draft 2020-12 JSON Schema (Data Lab 기록 항목 및 검증 모듈 입력 규격) |

---

## 3. 핵심 AI 처리 태스크 설계

### 3.1 Entity Resolution (품종 매칭)
단순 문자열 일치가 아니라 **브랜드, 별칭, 실제 품종명, 원산지, 상품 상세 설명, 공식 자료**를 종합한다.

| 상품명 예시 | 규칙 1차 판정 | AI 에이전트 최종 판정 | 처리 이유 |
| :--- | :--- | :--- | :--- |
| `제스프리 루비레드 키위 500g` | `ZES008` 즉시 매칭 | `auto_ready` | 브랜드+품종명 모두 명확 |
| `제스프리 레드 키위 6입` | 보류 → AI 위임 | 상세 페이지 확인 시 `ZES008`, 미확인 시 `needs_review` | 축약 표기 문맥 확인 필요 |
| `국산 레드키위 선물세트 1.5kg` | 보류 → AI 위임 | **`matched_variety_slug: null` (`needs_review`)** | 국내 재배 홍양 등 타 품종 가능성 → `ZES008` 오매칭 차단 |
| `프리미엄 제주 골드키위 10입` | 보류 → AI 위임 | **`matched_variety_slug: null` (`needs_review`)** | 해금·감황·스위트골드 복수 품종 가능성 |

### 3.2 뉴스 9종 분류 및 저작권 준수
- 분류 Enum: `new_variety_development`, `korea_first_launch`, `seasonal_release`, `new_import`, `price_change`, `cultivation_production`, `distribution_expansion`, `general_fruit_news`, `low_relevance`.
- 기사 전문 저장 금지, `summary_ko` 400자 이내 자체 사실 요약 + 원본 `source_url` 필수.

### 3.3 AI 신뢰도 관리 원칙
- LLM이 임의로 출력하는 숫자(예: `0.95`)를 정확도로 표시하지 않는다.
- 대신 **4단계 상태(`auto_ready` / `needs_review` / `conflict` / `rejected`)**와 검증 가능한 근거(`evidence_url`, `basis`)를 기록한다.
- 모든 신규 품종 후보(`discovery_candidates`)는 Python 검증 모듈에서 `auto_ready`를 원천 거부하여 **검토 대기열에만 적재**되도록 강제한다.

---

## 4. 최소 검증 코드 실행 결과 및 실제 발견된 오탐 사례

### 4.1 규칙 기반 경계 검증 ([`scripts/verify/verify_parser_and_ai_boundary.py`](../scripts/verify/verify_parser_and_ai_boundary.py))
초기 10개 품종 + 모호 표기 + 가공품 + 신규 품종 후보 18건 샘플([`sample_eval_dataset.json`](../scripts/verify/sample_eval_dataset.json))로 실행한 결과:

- **1차 실행에서 실제 버그(한국어 부분문자열 오탐) 발견:**
  - `산청 금실 딸기 500g`이 가공품 제외 키워드 `"청"`(과일청)에 걸려 가공품으로 오분류됨 (`17/18`).
  - 지명(`산청`), 과일명(`청포도`), 품종명(`레드향`, `설향`, `매향`)이 1음절 가공품 접미사(`청`, `향`, `맛`)와 충돌하는 현상을 실증.
- **개선 후 2차 실행 결과:**
  - 문맥·접미사 정규식(`(?:딸기|키위|...|과일|수제)청(?![가-힣])`) 및 품종 보호 리스트 적용 후 **분기 정확도 18/18 (100%), 중량 파싱 18/18, 수량 파싱 18/18** 달성.
  - **규칙 기반 처리율(AI 판단 생략 가능 비율): 72.2% (13/18건)** — 명확한 품종 11건 + 가공품 2건은 일반 코드가 처리하고, 모호 표기·신규 후보 5건(27.8%)만 AI 판단에 집중.

### 4.2 정형 출력 검증·멱등성 테스트 ([`scripts/verify/validate_agent_output.py`](../scripts/verify/validate_agent_output.py))
샘플 에이전트 출력 4건 가격 레코드 입력 시:
- 스키마 유효성: `True`
- 동일 일자·동일 상품 중복 1건 자동 제거 (`deduped_price_count: 1`)
- AI가 실수로 통과시킨 가공품(`금실 딸기잼 300g`) 1건을 Python 2차 필터가 정상 차단 (`rejected_count: 1`)
- 중량 확인 상품(`500g`, `13,900원`) → `price_per_100g_krw: 2780` 산출
- 중량 미확인 상품(`6입`, `weight_grams: null`) → `price_per_100g_krw: None` 유지, `price_per_unit_krw: 1830` 산출

---

## 5. AI 성능 평가 체계 설계 (Phase 2 구축 목표)

충분한 검증 데이터가 확보되기 전에는 Data Lab에 임의의 정확도 수치를 표시하지 않는다. Phase 2에서 아래 골든 평가 체계를 구축한다.

1. **골든 평가 데이터셋 (`ai_evaluations`):** 실제 유통 상품명 100~200건 + 뉴스 제목/요약 50건에 사람이 검증한 정답 품종/분류를 라벨링.
2. **핵심 평가 지표:**
   - 품종 매칭 정밀도(Precision) 및 재현율(Recall)
   - **오매칭 비율(False Positive Rate)** — 가장 치명적 지표, 목표 < 2%
   - 미확인 보류율(`needs_review` 비율) — 불확실할 때 안전하게 보류하는 능력 측정
   - 신규 품종 탐지 재현율
   - 규칙 기반 처리 vs AI 처리 비율 및 실행당 소요 시간·할당량 효율
3. **비교 기준선:** 규칙 기반 단독 vs 규칙 + Antigravity AI Research Agent 성능 비교 결과를 Data Lab에 공개.
