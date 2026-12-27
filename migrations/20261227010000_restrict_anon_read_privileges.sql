-- Fruit Archive 프로덕션 보안 강화: 익명(anon/authenticated) 읽기 권한 최소화
-- 원칙:
-- 1) 기존 적용 마이그레이션은 수정하지 않고 새 타임스탬프 마이그레이션으로 권한을 축소한다.
-- 2) 공개 화면에 노출하지 않는 내부 열(판매처 식별자·원본 상품 URL·오류 target·탐색 출처 원문 등)은
--    anon/authenticated 역할의 열 단위 SELECT 권한에서 제외한다.
-- 3) 쓰기 및 내부 검증용 service_role 권한은 변경하지 않는다.

-- 1. collection_runs: 원문 배열(sources_visited, search_queries) 대신 건수만 공개할 수 있도록 생성 열 추가
alter table public.collection_runs
  add column if not exists sources_visited_count integer generated always as (
    case
      when jsonb_typeof(sources_visited) = 'array' then jsonb_array_length(sources_visited)
      else 0
    end
  ) stored,
  add column if not exists search_queries_count integer generated always as (
    case
      when jsonb_typeof(search_queries) = 'array' then jsonb_array_length(search_queries)
      else 0
    end
  ) stored;

-- 2. availability_history: 공개 화면·API에서 조회하지 않는 내부 이력 테이블 — anon/authenticated 읽기 회수
drop policy if exists "public_read_availability_history" on public.availability_history;
revoke select on public.availability_history from anon, authenticated;

-- 3. data_sources: 공개 RLS에서 개별 판매처(retailer) 행 제외
drop policy if exists "public_read_data_sources" on public.data_sources;
create policy "public_read_data_sources"
  on public.data_sources
  for select
  to anon, authenticated
  using (is_active = true and source_type <> 'retailer');

-- 4. products: 원본 URL, 상품명, 외부 상품 ID, 판매자·플랫폼·브랜드 등 내부 열 제외
revoke select on public.products from anon, authenticated;
grant select (
  id,
  retailer_id,
  raw_package_unit,
  standard_package_unit,
  package_spec_key,
  package_spec_label,
  size_grade,
  quality_tier,
  is_gift_set,
  total_weight_grams,
  weight_grams,
  fruit_count,
  quantity_count,
  current_status,
  last_checked_at
) on public.products to anon, authenticated;

-- 5. retailers: 판매처 코드·이름·URL 제외, 채널 그룹 및 건수 집계용 최소 열만 허용
revoke select on public.retailers from anon, authenticated;
grant select (
  id,
  retailer_group
) on public.retailers to anon, authenticated;

-- 6. price_history: source_url 및 프로모션/내부 수집 메타 열 제외
revoke select on public.price_history from anon, authenticated;
grant select (
  id,
  product_id,
  observed_date_kst,
  regular_price_krw,
  sale_price_krw,
  effective_public_price_krw,
  price_per_100g_krw,
  price_per_1kg_krw,
  price_per_unit_krw,
  is_member_only_price,
  has_card_or_coupon_discount,
  shipping_fee_included,
  base_shipping_fee_krw,
  free_shipping_threshold_krw,
  min_order_quantity,
  shipping_known,
  total_price_with_shipping_krw,
  price_type,
  package_spec_key,
  package_spec_label,
  quality_tier
) on public.price_history to anon, authenticated;

-- 7. collection_errors: 오류 target, safe_message, run_id 제외
revoke select on public.collection_errors from anon, authenticated;
grant select (
  id,
  stage,
  error_code,
  occurred_at
) on public.collection_errors to anon, authenticated;

-- 8. collection_runs: db_changes_summary, sources_visited, search_queries 원문 제외 (건수 열만 허용)
revoke select on public.collection_runs from anon, authenticated;
grant select (
  id,
  run_key,
  job_code,
  execution_mode,
  agent_model,
  started_at,
  finished_at,
  duration_seconds,
  status,
  targets_checked,
  validation_passed_count,
  validation_failed_count,
  new_products_count,
  new_prices_count,
  new_news_count,
  new_candidates_count,
  public_api_count,
  public_dataset_count,
  ai_search_count,
  ai_match_count,
  rule_handled_count,
  sources_visited_count,
  search_queries_count
) on public.collection_runs to anon, authenticated;

-- 9. collection_job_state: 내부 요약(last_summary) 제외
revoke select on public.collection_job_state from anon, authenticated;
grant select (
  id,
  job_code,
  automation_name,
  display_name,
  interval_days,
  model_name,
  last_run_at,
  last_success_at,
  next_due_at,
  last_status,
  updated_at
) on public.collection_job_state to anon, authenticated;

-- 10. product_variety_matches: 내부 매칭 근거 문구(match_basis) 제외
revoke select on public.product_variety_matches from anon, authenticated;
grant select (
  id,
  product_id,
  variety_id,
  is_active,
  validation_state
) on public.product_variety_matches to anon, authenticated;

-- 11. variety_spec_history: 판매처 건수 문구가 포함된 내부 reason 열 제외
revoke select on public.variety_spec_history from anon, authenticated;
grant select (
  id,
  variety_id,
  previous_spec_key,
  previous_spec_label,
  new_spec_key,
  new_spec_label,
  changed_at
) on public.variety_spec_history to anon, authenticated;
