# DATA_PIPELINE — 자동 수집 주기·포장 규격·대표 규격·가격 그래프 설계

> 최종 업데이트: 2026-12-12

---

## 1. 수집 대상별 자동 수집 주기 (`config/collection_schedule.json`)

하드코딩을 배제하고 `config/collection_schedule.json`과 PostgreSQL `collection_job_state` 테이블로 주기와 실행 이력을 관리합니다.

| 수집 대상 | 수집 주기 | 담당 Automation / 모듈 | 기본 모델 | 비고 |
|---|---|---|---|---|
| 백화점·대형마트·온라인몰·산지직송 판매 가격 | **3일** | `Fruit Price Tracker` | Flash | AWS Amplify Basic 7일 비활성 중지 자동 예방 |
| 판매 여부 및 품절 상태 | **3일** | `Fruit Price Tracker` | Flash | 품절/판매종료 시 0원 저장 금지 (`null`) |
| 공공기관 평균 소매가격 (aT/KAMIS) | **3일** | `Fruit Price Tracker` (일반 코드) | Rule/API | 개별 판매처 가격과 별도 계열 분리 |
| 신규 과일 및 품종 발견 | **7일** | `Fruit Discovery` | Flash | 신규 후보는 검토 대기열(`needs_review`) 강제 |
| 과일 관련 뉴스 및 출시 정보 | **7일** | `Fruit Discovery` | Flash | 원본 URL HTTP 200 검증, 400자 요약만 저장 |
| 기존 품종 미확인 정보 보완 | **7일** | `Fruit Discovery` | Flash | `NULL` 항목만 선택 보완 |
| 외부 검색 인기도 및 검색 트렌드 | **7일** | `Fruit Discovery` (`fetch_search_trends.py`) | Rule/API | 네이버 검색광고·데이터랩 일반 코드 전담 |
| 공식 품종 등록 데이터 (국립종자원·농사로) | **30일** | `Official Cultivar Sync` | Rule/API | 제공처 갱신 주기 반영, 불필요 호출 방지 |
| 불확실한 데이터 재검증 | **필요시** | 수동/온디맨드 | Flash | `needs_review` / `conflict` 항목 대상 |

---

## 2. 2-Automation 구조 및 AI 이용량 최적화

- **GitHub Actions 예약 실행 및 별도 유료 Gemini API를 사용하지 않습니다.**
- **사전 주기 판정 (`scripts/ingest/check_due.py`):** Antigravity Cloud Automation이 3일·7일 크론을 직접 지원하지 않거나 일일 트리거로 실행되더라도, AI 검색을 시작하기 전에 `GET /api/public/job-status`를 일반 코드로 먼저 조회해 `is_due = false`이면 AI 호출 0회로 즉시 종료합니다.
- **실행 예산 제한:** `config/collection_schedule.json`에 `max_retail_price_checks=25`, `max_discovery_queries=10`, 품종·판매 채널별 최대 상품 수(2~3개)를 제한합니다.
- **우선순위 선정:** 현재 국내 판매 시즌 품종 → 최근 가격 변동 상품 → 오래 미확인 상품 순으로 조사하며, 비시즌 품종(예: 12월의 루비레드 키위)은 우선순위를 낮춥니다.
- **기본 모델:** 2개 Automation 모두 **Flash**를 기본 모델로 사용합니다.

---

## 3. 포장 규격 표준화 및 대표 판매 규격 선정 알고리즘 (`src/lib/packaging.ts`)

### 3.1 포장 단위 및 품질 등급
- 원본 상품 표기(`raw_package_unit`)를 반드시 보존합니다.
- 표준 포장 단위는 10종(`팩`, `박스`, `소쿠리`, `봉`, `송이`, `통`, `개`, `세트`, `트레이`, `바구니`)으로 정규화합니다.
- 품질 등급(`quality_tier`)은 `standard`(일반) / `home_ugly`(가정용·못난이·흠과·실속) / `gift`(선물용·선물세트) / `premium`(프리미엄)으로 분리합니다.

### 3.2 대표 판매 규격 자동 선정 알고리즘 (`selectRepresentativeSpec`)
1. **후보 풀 정제:** 공공 평균가·도매시세·선물세트(`gift`)를 제외합니다. 일반 소비자용(`standard`/`premium`) 상품이 존재하면 `home_ugly`(못난이·실속 대용량)는 대표 규격 경쟁에서 제외합니다.
2. **중복 수집 왜곡 방지:** 동일 상품이 여러 날 반복 수집되어도 `products` 테이블의 고유 상품 1건으로만 집계합니다. 동일 판매처의 유사 상품 중복 등록도 판매처당 최대 2건까지만 가산(`retailerCap = 2`)합니다.
3. **가중 점수 계산:**
   $$\text{score} = (\text{고유 판매처 수} \times 3.0) + (\text{판매처 상한 적용 고유 상품 수} \times 1.5) + (\text{현재 판매 중 상품 수} \times 1.0) + (\text{최근 30일 확인 상품 수} \times 0.5)$$
4. **정직한 표현 기준:** 실제 판매량 데이터가 없으므로 `"가장 많이 팔린 규격"`이라고 표시하지 않습니다.
   - 고유 판매처 2곳 이상 또는 고유 상품 3건 이상: `"수집 상품 중 가장 흔한 규격"`
   - 데이터 부족 시: `"수집 상품 중 확인된 규격"`
5. **변경 이력 보존:** 대표 규격이 변경되면 `variety_spec_history`에 사유와 시점을 기록하되, 과거 `price_history` 행은 절대 재작성하지 않습니다.

---

## 4. 가격 환산 및 배송비 포함 총구매가 원칙 (`computeUnitPrices`)

- **일반 코드 전담:** 100g당·1kg당·개당 환산가 및 배송비 포함 총구매가는 AI가 계산하지 않고 `packaging.ts` 및 `validate_agent_output.py`가 계산합니다.
- **중량·수량 미확인 시 `NULL` 유지:** `4~6입 봉 (1.3kg 이내)`처럼 상한/범위만 표기된 상품은 100g당 가격을 임의 계산하지 않습니다.
- **배송비 포함 총액 원칙:**
  - 무료배송(`shipping_fee_included=true`) 또는 기본 배송비(`base_shipping_fee_krw`)가 페이지에서 확인된 경우에만 `shipping_known=true` 및 `total_price_with_shipping_krw`를 계산합니다.
  - SSG.COM 비로그인 페이지처럼 배송비를 확인할 수 없는 상품은 `shipping_known=false`, `total_price_with_shipping_krw=null`로 두고 화면에 `"배송비 미확인"`으로 표시합니다.
  - **비혼합 원칙:** 그래프 및 통계에서 `상품가 기준(배송비 제외)`과 `배송비 포함 총액 기준`을 토글로 분리해 절대 혼합 집계하지 않습니다.

---

## 5. 가격 변동 그래프 데이터 정확성 10대 보장 규칙

1. 동일 상품의 가격이 변하지 않았더라도 실제 확인한 날은 기록합니다.
2. 수집에 실패한 날의 가격을 임의로 생성하지 않습니다.
3. 누락된 날짜를 직선 보간해 실제 가격처럼 꾸미지 않습니다.
4. 판매 종료(`discontinued`)와 수집 실패(`fetch_failed`)를 구분합니다.
5. 품절·판매 종료를 `0원`으로 저장하지 않습니다 (`price = NULL`).
6. 다른 중량·규격의 상품을 동일 대표 규격 추이에 혼합하지 않습니다.
7. 대표 규격이 변경되어도 과거 `price_history`의 `package_spec_key` 스냅샷을 유지합니다.
8. 판매처 구성 변동에 의한 평균 왜곡을 완화하기 위해 전체 판매처 계열은 **중앙값(median)**을 사용하고, 그룹 집계임을 툴팁에 명시합니다.
9. 공공기관 평균 소매가는 점선 별도 계열로 분리 관리합니다.
10. 과거 가격 데이터가 1회차뿐이거나 없는 신규 품종은 `"첫 조사 기록 / 축적 중"`임을 정직하게 안내합니다.
