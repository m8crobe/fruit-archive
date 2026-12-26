# Fruit Archive — 소비자 판매 채널 가격·포장·배송비 조사 지침 (`PRICE_RESEARCH.md`)

## 1. 판매 채널 8분류 및 우선순위

| 채널 분류 (`retailer_group`) | 허용 `retailer_code` | 비고 |
|---|---|---|
| 백화점 (`department_store`) | `shinsegae`, `thehyundai`, `lotteon_dept` | `lotteon` robots.txt 차단·`shinsegae` WAF 403 시 우회 금지 |
| 대형마트 (`hypermarket`) | `emart`, `ssg`, `homeplus`, `lotteon_mart` | `ssg`/`emart` WAF 403·`homeplus` JS 렌더링 장벽 시 우회 금지 |
| 창고형 마트 (`warehouse_club`) | `traders`, `costco` | WAF 403·회원제 차단 우회 금지 |
| 온라인 전문몰 (`online_specialty`) | `kurly`, `oasis`, `tohome` | 마켓컬리(`kurly`) 최우선 정형 수집, 오아시스·투홈 보조 확인 |
| 온라인 오픈마켓 (`online_marketplace`) | `naver_shopping`, `gmarket`, `coupang`, `elevenst` | 플랫폼과 실제 `seller_name` 분리 필수, `coupang`/`gmarket` 403·`11st` robots 차단 우회 금지 |
| 산지 직송 (`farm_direct`) | `farm_direct_mall` | **우체국쇼핑(`mall.epost.go.kr`) 최우선 정형 수집** + 농가 직영·산지 직송 전문몰 (`platform_name`·`seller_name` 분리) |
| 생산자 직영몰 (`producer_official`) | `envy_official`, `other_official` | 브랜드·독점 유통사 공식 쇼핑몰 |
| 공공기관 조사 가격 (`public_retail_avg` / `wholesale_market`) | `kamis_retail`, `at_wholesale` | 일반 코드(공공 API)로 수집, 판매처 가격과 분리 |

## 2. 온라인·오프라인 및 판매자 분리

- `channel_type`은 `"online"` 또는 `"offline"`으로 명확히 기록합니다.
- 오픈마켓·종합몰 상품은 `platform_name`(예: `SSG.COM`, `G마켓`)과 실제 `seller_name`(예: `이마트`, `OO농원`)을 분리 기록합니다.
- 동일 상품이 여러 쇼핑 검색에 노출되더라도 중복 수집하지 않습니다.

## 3. 포장 규격 및 품질 등급 분류

- **원본 판매 단위 보존:** 상품 페이지에 표기된 그대로 `raw_package_unit`(예: `1팩`, `4~6입 봉`, `500g 박스`)을 기록합니다.
- **표준 포장 단위 (10종):** `팩`, `박스`, `소쿠리`, `봉`, `송이`, `통`, `개`, `세트`, `트레이`, `바구니` 중 해당하는 값으로 정규화합니다.
- **품질 등급 (`quality_tier`):**
  - `standard`: 일반 소비자용 생과
  - `home_ugly`: 가정용, 못난이, 흠과, 비품, 맛난이, 실속형
  - `gift`: 선물세트, 선물용, 명절·보자기 포장 (`is_gift_set = true`)
  - `premium`: 특선·프리미엄·백화점 고당도 선별
- 중량이나 과일 개수를 정확히 확인할 수 없으면 `weight_grams = null`, `quantity_count = null`로 둡니다. (상한 표기 `1.3kg 이내` 등은 추정 금지)

## 4. 가격·할인·배송비·품절 기록 원칙

1. **원본 상품 페이지 확인 필수:** 검색 결과 카드의 미끼 가격·최저 옵션 가격을 그대로 기록하지 않고, 실제 상품 상세 페이지에서 생과 옵션을 선택한 가격을 확인합니다.
2. **회원가·카드할인 분리:** `컬리멤버스`, `유니버스클럽`, `첫구매 특가`, `카드청구할인`은 `discount_condition`에 명시하고, 일반 비회원 누구나 구매 가능한 가격만 `regular_price_krw` / `sale_price_krw`에 기록합니다.
3. **배송비 규칙:**
   - 무료배송이 명확하면 `shipping_fee_included = true`, `base_shipping_fee_krw = 0`.
   - 유료 배송비가 확인되면 `base_shipping_fee_krw`, `free_shipping_threshold_krw`, `extra_shipping_note`(제주/도서산간 등), `min_order_quantity`를 기록합니다.
   - 페이지에서 배송비를 확인하지 못했으면 `base_shipping_fee_krw = null`, `shipping_fee_included = null`로 둡니다. (배송비 포함 총액은 일반 코드가 `shipping_known=true`일 때만 계산)
4. **품절·판매 종료 0원 저장 금지:** 판매 종료(`discontinued`), 일시 품절(`sold_out`), 수집 실패(`fetch_failed`) 상태에서는 가격이 화면에 `0원`으로 표시되더라도 반드시 `regular_price_krw = null`, `sale_price_krw = null`로 저장합니다.
5. **가공품 차단:** 주스·잼·청·건조·아이스크림·디저트·액자 등 비생과 상품은 수집하지 않습니다.
