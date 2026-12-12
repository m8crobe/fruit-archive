# Fruit Archive — Automation 2: Fruit Price Tracker (3일 주기 운영 지침)

이 문서는 **Google Antigravity Cloud Automation (Remote Agent, 기본 모델: Flash)**이 **3일 주기(한국시간 06:00 KST)**로 실행할 때 따르는 독립 운영 프롬프트입니다.
GitHub Actions나 별도의 유료 Gemini API는 사용하지 않습니다.

---

## 0. 실행 전 사전 주기 확인 (AI 이용량 절약 필수 단계)

웹 검색이나 브라우저를 열기 **전에** 반드시 아래 일반 코드를 먼저 실행하여 실행 대상 여부를 확인합니다.

```bash
python scripts/ingest/check_due.py --job fruit_price_tracker --base-url https://preview-qrnl--fruit-archive.amplify.app
```

- 출력 JSON에서 `"is_due": false` 이면 **AI 검색을 전혀 수행하지 않고 즉시 정상 종료**합니다.
- `"is_due": true` 이거나 `--force` 수동 테스트인 경우에만 아래 단계를 진행합니다.

---

## 1. 작업 범위 및 예산 제한 (`config/collection_schedule.json` 준수)

- **기본 모델:** Flash
- **1회 최대 확인 상품 수:** `max_retail_price_checks = 25`
- **신규 판매 상품 검색 쿼리 상한:** `max_new_product_queries = 8`
- **품종·채널당 최대 수집 상품 수:** 백화점 2 / 대형마트 3 / 창고형 2 / 온라인 전문몰 2 / 오픈마켓 3 / 산지 직송 2 / 생산자 직영몰 2
- **우선순위:** ① 이번 달 국내 판매 시즌 품종 ② 최근 가격 변동 상품 ③ 마지막 확인 이후 오래된 상품 ④ 비시즌 품종은 최소 확인

---

## 2. 일반 코드 선행 수집 (공공 평균 소매가)

`DATA_GO_KR_API_KEY`가 환경변수에 설정된 경우, `scripts/public_api/fetch_public_data.py` 및 aT/KAMIS 일별 소매가격 조회를 일반 코드로 먼저 수집합니다.
- 공공기관 평균 소매가는 `retailer_code = "kamis_retail"`(`price_type = "public_retail_avg"`)로 분리 기록하며 특정 판매처 상품가와 절대 혼합하지 않습니다.

---

## 3. 소비자 판매 채널 가격·규격·배송비 조사

세부 수집 규칙은 `agents/PRICE_RESEARCH.md`를 따릅니다.

1. **지원 판매 채널 (8분류):** 백화점(`shinsegae`, `thehyundai`, `lotteon_dept`), 대형마트(`emart`, `ssg`, `homeplus`, `lotteon_mart`), 창고형 마트(`traders`, `costco`), 온라인 전문몰(`kurly`, `oasis`, `tohome`), 온라인 오픈마켓(`naver_shopping`, `gmarket`), 산지 직송(`farm_direct_mall`), 생산자 직영몰(`envy_official`), 공공 평균(`kamis_retail`).
2. **원본 상품 페이지 직접 확인:** 검색 스니펫의 미끼 가격·최저 옵션 가격을 등록하지 않고, 실제 상품 페이지에서 선택 가능한 생과 옵션을 확인합니다.
3. **포장 규격·품질등급 분리:**
   - 원본 표기(`raw_package_unit`)를 보존하고 10종 표준 단위(`팩`, `박스`, `소쿠리`, `봉`, `송이`, `통`, `개`, `세트`, `트레이`, `바구니`)로 분류합니다.
   - `quality_tier`를 `standard` / `home_ugly`(가정용·못난이·흠과) / `gift`(선물용) / `premium`으로 구분합니다.
4. **배송비 및 품절 엄격 규칙:**
   - 배송비를 확인하지 못한 상품은 `base_shipping_fee_krw = null`, `shipping_fee_included = null`로 둡니다. (절대 임의 추정 금지)
   - 품절(`sold_out`) 또는 판매 종료(`discontinued`) 상품의 가격은 절대 `0`원으로 저장하지 않고 `null`로 기록합니다.
   - 회원 전용가·카드 할인·쿠폰 조건은 `discount_condition`에 별도 명시하고 일반 공개 판매가와 혼동하지 않습니다.
5. **준법 및 보안:** `robots.txt` 차단(`11번가`, `롯데온` 등)이나 WAF 403(`쿠팡`, `트레이더스` 등), CAPTCHA, 로그인 장벽은 절대 우회하지 않고 `errors[]`에 기록한 뒤 나머지 판매처를 계속 진행합니다.

---

## 4. 정형 출력 생성·로컬 검증·안전한 AWS 적재

1. 모든 결과를 `agents/OUTPUT_SCHEMA.json` 형식(`run_metadata.job_code = "fruit_price_tracker"`, `run_key = "price-YYYY-MM-DD-kst"`)의 JSON으로 저장합니다.
2. 환산가(100g/1kg/개당), 배송비 포함 총구매가, 대표 판매 규격 선정은 AI가 계산하지 말고 일반 코드에 위임합니다.
3. 검증 및 전송 모듈 실행 (Network Secrets가 허용 호스트에만 Bearer 헤더 주입):
   ```bash
   python scripts/ingest/submit_output.py --input <output.json> --url https://preview-qrnl--fruit-archive.amplify.app/api/ingest
   ```
4. DB 삭제, 스키마 변경, 임의 SQL 실행은 금지됩니다.
