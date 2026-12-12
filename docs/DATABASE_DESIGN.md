# DATABASE_DESIGN — PostgreSQL 17 스키마 및 보안 설계

> 2026-12-13 한국 시간 기준 저장소에는 최초 구성 3개, 품종 확장 5개, 사진 이력 5개로 총 13개의 SQL이 있다. 기존 12개는 수정하지 않았다. 13번째 [사진 교체 SQL](../migrations/20261212051000_verified_replacement_photos.sql)은 수동 배포 대기 중이다. 로컬에서 27개 테이블의 RLS를 재확인했다. 운영 DB 권한은 직접 재조회하지 않았다.

---

## 1. 전체 테이블 구성 (총 27개 테이블, 전 테이블 RLS 활성화)

### A. 과일·품종·계보·시즌 마스터 (6개)
- `fruit_categories`: 과일 대분류 50종
- `brands`: 브랜드 마스터 (`제스프리`, `엔비` 등 — 실제 품종명과 엄격 분리)
- `fruit_varieties`: 품종 마스터 (`official_cultivar_name`, `korea_launch_status`, `korea_first_release_date`, `first_discovered_at` 분리, `hero_image_path`, `hero_image_is_ai_generated`)
- `variety_aliases`: 유통 별칭 및 모호 표기(`is_ambiguous=true` 시 자동 매칭 제외)
- `variety_relationships`: 육종 교배 계보 (`maternal_parent`, `paternal_parent`, `mutation_of`, `sibling`)
- `seasonality`: 산지 수확 시기(`harvest`) vs 국내 판매 시즌(`korea_retail_sale`) 엄격 분리

### B. 판매 채널·상품 포장·가격 시계열·대표 규격 (8개)
- `retailers`: 20개 판매처 + `retailer_group` 9분류 (`department_store`, `hypermarket`, `warehouse_club`, `online_specialty`, `online_marketplace`, `farm_direct`, `producer_official`, `public_retail_avg`, `wholesale_market`)
- `products`: 상품 고유 ID `(retailer_id, external_product_id)` 유니크, `platform_name` / `seller_name` 분리, `raw_package_unit` 원본 보존, `standard_package_unit`(10종 CHECK), `total_weight_grams`, `fruit_count`, `size_grade`, `quality_tier`(`standard`/`home_ugly`/`gift`/`premium`), `package_spec_key`, `package_spec_label`, `is_gift_set`, `collection_method`
- `product_variety_matches`: 상품-품종 매칭 이력 (`match_method`, `validation_state`, `match_basis`)
- `price_history`: `(product_id, observed_date_kst)` 멱등성 유니크, 정가·할인가·공개유효가, `price_per_100g_krw`, `price_per_1kg_krw`, `price_per_unit_krw`, `base_shipping_fee_krw`, `free_shipping_threshold_krw`, `extra_shipping_note`, `min_order_quantity`, `shipping_known`, `total_price_with_shipping_krw`(배송비 미확인 시 `NULL`), `package_spec_key`/`label` 스냅샷 보존, `quality_tier`, `price_type`, `collection_method`
- `availability_history`: `(product_id, observed_date_kst)` 일별 재고·판매 상태 이력 (`in_stock`, `sold_out`, `discontinued`, `fetch_failed`, `unverified`)
- `variety_representative_specs`: 품종별 자동 선정된 대표 판매 규격 및 선정 근거(`basis_label`, `distinct_retailer_count`, `distinct_product_count`)
- `variety_spec_history`: 대표 판매 규격 변경 이력 (과거 가격 재작성 없음)
- `discovery_candidates`: 신규 품종 검토 대기열 (`validation_state`에 `auto_ready` 불가 CHECK, 공개 화면 자동 노출 차단)

### C. 뉴스·출처 근거 (4개)
- `news_articles`: `source_url` 유니크, 400자 이내 사실 요약(`summary_ko`, 기사 전문 저장 금지)
- `news_variety_relations`: `(article_id, variety_id)` 다대다 연결
- `data_sources`: 공식 데이터 출처 및 `robots_policy_note`·라이선스 정책 (19개 등록)
- `source_evidence`: 품종·이미지·속성별 검증 출처 URL 및 확인 일시

### D. 외부 검색 인기도 및 검색 트렌드 (3개)
- `variety_search_keywords`: 품종별 대표 검색어(`primary`), 별칭(`alias`), 연관어(`related`), 동명이의어 제외어(`exclude_homonym`, 예: `금실`, `만년설`, `해금`, `엔비`, `레드키위`) — 175개 품종에 209개 키워드 등록
- `search_volume_snapshots`: 네이버 검색광고 API 월간 검색수 스냅샷 (`(variety_id, collected_date_kst, source_name)` 유니크, 기기별 10회 미만은 해당 값과 합계가 `NULL`, 양쪽 모두 미만이면 `is_below_threshold=true`. 순위는 공개 품종의 최신 유효 합계로 화면에서 계산)
- `search_trend_series`: 네이버 데이터랩 상대 검색 관심도 (`(variety_id, period_date, time_unit, source_name)` 유니크, `raw_relative_index`와 `anchor_variety_slug`·`anchor_normalized_index` 분리 저장)

### E. 자동화 실행·오류·평가·주기 상태 (6개)
- `collection_runs`: `run_key` 유니크(멱등성), `job_code`, 수집 방식별 건수(`public_api_count`, `public_dataset_count`, `ai_search_count`, `ai_match_count`, `rule_handled_count`), `sources_visited`, `search_queries`
- `collection_job_state`: `fruit_price_tracker`(3일), `fruit_discovery`(7일), `official_cultivar_registry`(30일)의 `last_run_at`, `last_success_at`, `next_due_at`, `last_status` 독립 관리
- `collection_errors`: 부분 실패·차단 로그 (재실행 시 중복 방지 체크)
- `ai_processing_logs`, `ai_evaluations`, `entity_change_logs`

---

## 2. 권한 분리 및 멱등성 보장

- **공개 읽기(`anon`, `authenticated`):** 전 테이블 RLS 활성화 + 공개 테이블 `SELECT` 전용 정책만 부여 (`INSERT`/`UPDATE`/`DELETE` 원천 차단). 민감 테이블(`discovery_candidates` 검토 대기열, `ai_processing_logs`)은 `anon` 비노출.
- **내부 쓰기(`POST /api/ingest`):** `INGEST_API_TOKEN` Bearer 인증 통과 후 서버측 AWS IAM SigV4(`service_role`)로만 허용된 UPSERT 실행. 운영 에이전트에게 `DELETE` 및 DDL 권한 미부여.
- **2회 재실행 멱등성 실증 완료:** 2026-12-12 라이브 `preview` 테스트에서 동일 `e2e-5fruits-2026-12-12-kst` payload를 2회 연속 제출한 결과 `run_id=3` 동일 반환 및 `products=12`, `price_history=12`, `news_articles=9` 중복 0건 확인.

- RLS는 행 접근을 제한한다. 기존 상품 및 수집 테이블의 SELECT 정책 자체가 특정 열의 비공개까지 보장하지는 않는다. 공개 화면과 컨텍스트 API는 별도로 필드와 출처를 걸러 낸다.
- 수정본은 실행 키를 선점하고 정규화한 JSON의 SHA-256을 실행 요약에 저장한다. 진행 중이거나 다른 본문이 같은 키를 제출하면 409를 반환한다. 과거 해시 없는 실행과 다중 테이블 처리 한계는 [인수인계](HANDOFF.md)에 정리했다.
