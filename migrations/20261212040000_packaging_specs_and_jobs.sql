-- Fruit Archive 통합 확장 마이그레이션:
-- 1) 8대 판매 채널 분류(백화점/대형마트/창고형마트/온라인전문몰/오픈마켓/산지직송/생산자직영몰/공공조사·도매)
-- 2) 상품 포장 단위·규격·품질등급(일반/가정용·못난이·흠과/선물용/프리미엄)·판매자/플랫폼 분리
-- 3) 가격 이력 규격 보존·배송비·무료배송 조건·배송비 포함 총 구매가(배송비 미확인 시 NULL)·1kg 환산
-- 4) 대표 판매 규격 자동 선정(variety_representative_specs) 및 변경 이력(variety_spec_history)
-- 5) 검색 인기도·트렌드 테이블 3종(variety_search_keywords, search_volume_snapshots, search_trend_series)
-- 6) 자동화 작업 주기 상태(collection_job_state) 및 Wikimedia Commons 검증 이미지 2건 반영

-- 1. retailers 판매 채널 8분류(+도매 보조) 확장
alter table public.retailers
  add column if not exists retailer_group text not null default 'hypermarket'
    check (retailer_group in (
      'department_store',
      'hypermarket',
      'warehouse_club',
      'online_specialty',
      'online_marketplace',
      'farm_direct',
      'producer_official',
      'public_retail_avg',
      'wholesale_market'
    ));

update public.retailers set retailer_group = 'department_store'
  where retailer_code in ('shinsegae', 'thehyundai', 'lotteon_dept');
update public.retailers set retailer_group = 'hypermarket'
  where retailer_code in ('homeplus', 'ssg', 'emart', 'lotteon_mart');
update public.retailers set retailer_group = 'warehouse_club'
  where retailer_code in ('traders', 'costco');
update public.retailers set retailer_group = 'online_specialty'
  where retailer_code in ('kurly', 'tohome');
update public.retailers set retailer_group = 'public_retail_avg'
  where retailer_code = 'kamis_retail';

insert into public.retailers (retailer_code, name_ko, channel_type, base_url, collection_tier, retailer_group) values
  ('oasis', '오아시스마켓', 'online', 'https://www.oasis.co.kr', 'tier2', 'online_specialty'),
  ('coupang', '쿠팡', 'online', 'https://www.coupang.com', 'excluded', 'online_marketplace'),
  ('naver_shopping', '네이버쇼핑 · 스마트스토어', 'online', 'https://shopping.naver.com', 'tier2', 'online_marketplace'),
  ('gmarket', 'G마켓', 'online', 'https://www.gmarket.co.kr', 'tier2', 'online_marketplace'),
  ('elevenst', '11번가', 'online', 'https://www.11st.co.kr', 'excluded', 'online_marketplace'),
  ('envy_official', '엔비사과 공식몰', 'online', 'https://envyapple.co.kr', 'tier1', 'producer_official'),
  ('farm_direct_mall', '산지 직송 전문몰', 'online', 'https://www.data.go.kr', 'tier2', 'farm_direct'),
  ('at_wholesale', 'aT 공영도매시장 경락 시세', 'public_avg', 'https://www.data.go.kr', 'public_aux', 'wholesale_market')
on conflict (retailer_code) do nothing;

-- 2. products 포장 단위·규격·품질등급·판매자 분리 확장 (원본 판매 단위 보존)
alter table public.products
  add column if not exists platform_name text,
  add column if not exists seller_name text,
  add column if not exists raw_package_unit text,
  add column if not exists standard_package_unit text
    check (standard_package_unit is null or standard_package_unit in ('팩', '박스', '소쿠리', '봉', '송이', '통', '개', '세트', '트레이', '바구니')),
  add column if not exists package_count integer check (package_count is null or package_count > 0),
  add column if not exists total_weight_grams integer check (total_weight_grams is null or total_weight_grams > 0),
  add column if not exists unit_weight_grams integer check (unit_weight_grams is null or unit_weight_grams > 0),
  add column if not exists fruit_count integer check (fruit_count is null or fruit_count > 0),
  add column if not exists size_grade text,
  add column if not exists quality_tier text not null default 'standard'
    check (quality_tier in ('standard', 'home_ugly', 'gift', 'premium')),
  add column if not exists package_spec_key text,
  add column if not exists package_spec_label text,
  add column if not exists is_gift_set boolean not null default false,
  add column if not exists canonical_dedup_key text,
  add column if not exists collection_method text not null default 'ai_web_research'
    check (collection_method in ('public_api', 'public_dataset', 'ai_web_research', 'rule_parser'));

create index if not exists products_spec_idx on public.products (package_spec_key);
create index if not exists products_quality_idx on public.products (quality_tier);

-- 3. price_history 규격·배송비·총구매가·품질등급·가격유형·수집방식 확장
alter table public.price_history
  add column if not exists package_spec_key text,
  add column if not exists package_spec_label text,
  add column if not exists raw_package_unit text,
  add column if not exists total_weight_grams integer check (total_weight_grams is null or total_weight_grams > 0),
  add column if not exists fruit_count integer check (fruit_count is null or fruit_count > 0),
  add column if not exists quality_tier text not null default 'standard'
    check (quality_tier in ('standard', 'home_ugly', 'gift', 'premium')),
  add column if not exists price_per_1kg_krw integer check (price_per_1kg_krw is null or price_per_1kg_krw >= 100),
  add column if not exists base_shipping_fee_krw integer check (base_shipping_fee_krw is null or base_shipping_fee_krw >= 0),
  add column if not exists free_shipping_threshold_krw integer check (free_shipping_threshold_krw is null or free_shipping_threshold_krw >= 0),
  add column if not exists extra_shipping_note text,
  add column if not exists min_order_quantity integer not null default 1 check (min_order_quantity >= 1),
  add column if not exists shipping_known boolean not null default false,
  add column if not exists total_price_with_shipping_krw integer check (total_price_with_shipping_krw is null or total_price_with_shipping_krw >= 100),
  add column if not exists has_card_or_coupon_discount boolean not null default false,
  add column if not exists price_type text not null default 'hypermarket'
    check (price_type in (
      'department_store',
      'hypermarket',
      'warehouse_club',
      'online_specialty',
      'online_marketplace',
      'farm_direct',
      'producer_official',
      'public_retail_avg',
      'wholesale_market'
    )),
  add column if not exists collection_method text not null default 'ai_web_research'
    check (collection_method in ('public_api', 'public_dataset', 'ai_web_research', 'rule_parser')),
  add column if not exists source_url text;

-- 4. collection_runs 수집 방식별 집계 컬럼 확장
alter table public.collection_runs
  add column if not exists job_code text not null default 'manual_test',
  add column if not exists public_api_count integer not null default 0,
  add column if not exists public_dataset_count integer not null default 0,
  add column if not exists ai_search_count integer not null default 0,
  add column if not exists ai_match_count integer not null default 0,
  add column if not exists rule_handled_count integer not null default 0;

create index if not exists collection_runs_job_idx on public.collection_runs (job_code, started_at desc);

-- 5. 품종별 대표 판매 규격 및 변경 이력
create table if not exists public.variety_representative_specs (
  id bigint generated always as identity primary key,
  variety_id bigint not null unique references public.fruit_varieties(id) on delete cascade,
  package_spec_key text not null,
  package_spec_label text not null,
  standard_package_unit text,
  total_weight_grams integer,
  fruit_count integer,
  distinct_retailer_count integer not null default 0,
  distinct_product_count integer not null default 0,
  basis_label text not null default '수집 상품 중 확인된 규격',
  selection_score numeric(8,2) not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.variety_spec_history (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  previous_spec_key text,
  previous_spec_label text,
  new_spec_key text not null,
  new_spec_label text not null,
  reason text not null,
  changed_at timestamptz not null default now()
);

create index if not exists variety_spec_history_var_idx on public.variety_spec_history (variety_id, changed_at desc);

-- 6. 검색 인기도 및 트렌드 테이블 3종 (네이버 검색광고 월간검색량과 데이터랩 상대지수 엄격 분리)
create table if not exists public.variety_search_keywords (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  keyword text not null,
  normalized_keyword text not null,
  keyword_role text not null default 'primary'
    check (keyword_role in ('primary', 'alias', 'related', 'exclude_homonym')),
  is_ambiguous boolean not null default false,
  is_active_for_volume boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  unique (variety_id, normalized_keyword)
);

create index if not exists variety_search_keywords_var_idx on public.variety_search_keywords (variety_id);

-- 네이버 검색광고 API 월간 검색량 스냅샷 (주간 수집 시 각 행은 월간 검색량의 스냅샷임)
-- '< 10' 미만은 임의 숫자를 생성하지 않고 is_below_threshold=true, 수치는 NULL 유지
create table if not exists public.search_volume_snapshots (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  collected_date_kst date not null,
  target_period_label text not null,
  keywords_used text[] not null default '{}',
  pc_monthly_volume integer check (pc_monthly_volume is null or pc_monthly_volume >= 0),
  mobile_monthly_volume integer check (mobile_monthly_volume is null or mobile_monthly_volume >= 0),
  total_monthly_volume integer check (total_monthly_volume is null or total_monthly_volume >= 0),
  is_below_threshold boolean not null default false,
  previous_total_volume integer,
  change_rate_pct numeric(7,2),
  overall_rank integer,
  category_rank integer,
  source_name text not null default 'naver_searchad_api',
  collection_status text not null default 'success'
    check (collection_status in ('success', 'below_threshold', 'unverified', 'failed')),
  run_id bigint references public.collection_runs(id),
  collected_at timestamptz not null default now(),
  unique (variety_id, collected_date_kst, source_name)
);

create index if not exists search_volume_var_date_idx on public.search_volume_snapshots (variety_id, collected_date_kst desc);

-- 네이버 데이터랩 상대 검색 관심도 (서로 다른 배치 간 직접 비교 금지 -> anchor_normalized_index로 공통 기준 정규화)
create table if not exists public.search_trend_series (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  period_date date not null,
  time_unit text not null default 'month' check (time_unit in ('date', 'week', 'month')),
  raw_relative_index numeric(6,2) not null,
  anchor_variety_slug text,
  anchor_normalized_index numeric(8,2),
  batch_key text not null,
  source_name text not null default 'naver_datalab_search',
  collected_at timestamptz not null default now(),
  unique (variety_id, period_date, time_unit, source_name)
);

create index if not exists search_trend_var_date_idx on public.search_trend_series (variety_id, period_date asc);

-- 7. 자동화 작업 주기 및 실행 상태 (3일/7일/30일 설정값 기반 관리)
create table if not exists public.collection_job_state (
  id bigint generated always as identity primary key,
  job_code text not null unique,
  automation_name text not null,
  display_name text not null,
  interval_days integer not null check (interval_days >= 1),
  model_name text not null default 'Flash',
  last_run_at timestamptz,
  last_success_at timestamptz,
  next_due_at timestamptz,
  last_status text not null default 'never_run'
    check (last_status in ('never_run', 'running', 'success', 'partial_success', 'failed', 'skipped_not_due')),
  last_summary jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- RLS 활성화 및 공개 읽기(SELECT) 전용 부여
alter table public.variety_representative_specs enable row level security;
alter table public.variety_spec_history enable row level security;
alter table public.variety_search_keywords enable row level security;
alter table public.search_volume_snapshots enable row level security;
alter table public.search_trend_series enable row level security;
alter table public.collection_job_state enable row level security;

create policy "public_read_variety_rep_specs" on public.variety_representative_specs for select to anon, authenticated using (true);
create policy "public_read_variety_spec_history" on public.variety_spec_history for select to anon, authenticated using (true);
create policy "public_read_variety_search_keywords" on public.variety_search_keywords for select to anon, authenticated using (true);
create policy "public_read_search_volume_snapshots" on public.search_volume_snapshots for select to anon, authenticated using (true);
create policy "public_read_search_trend_series" on public.search_trend_series for select to anon, authenticated using (true);
create policy "public_read_collection_job_state" on public.collection_job_state for select to anon, authenticated using (true);

grant select on
  public.variety_representative_specs,
  public.variety_spec_history,
  public.variety_search_keywords,
  public.search_volume_snapshots,
  public.search_trend_series,
  public.collection_job_state
to anon, authenticated;

-- 자동 수집 주기 기준 작업 시드 (하드코딩 방지용 DB 관리 기준값)
insert into public.collection_job_state (job_code, automation_name, display_name, interval_days, model_name, last_status) values
  ('fruit_price_tracker', 'Fruit Price Tracker', '백화점·대형마트·온라인몰·산지직송 가격 및 공공 평균가 추적', 3, 'Flash', 'never_run'),
  ('fruit_discovery', 'Fruit Discovery', '신규 품종 발견·뉴스·품종 보완·검색 인기도 및 트렌드 수집', 7, 'Flash', 'never_run'),
  ('official_cultivar_registry', 'Official Cultivar Sync', '공식 품종 등록 데이터(국립종자원·농사로)', 30, 'Rule/API', 'never_run')
on conflict (job_code) do nothing;

-- 초기 10개 검증 품종의 대표 검색 키워드 시드 (띄어쓰기 중복 집계 방지 · 동명이의어 오염 차단)
insert into public.variety_search_keywords (variety_id, keyword, normalized_keyword, keyword_role, is_ambiguous, is_active_for_volume, notes)
select fv.id, k.keyword, k.normalized_keyword, k.keyword_role, k.is_ambiguous, k.is_active_for_volume, k.notes
from (
  values
    ('rubyred-kiwi', '루비레드 키위', '루비레드키위', 'primary', false, true, '띄어쓰기 제거 기준 단일 집계 (제스프리 루비레드 키위와 중복 합산 주의)'),
    ('rubyred-kiwi', '제스프리 루비레드 키위', '제스프리루비레드키위', 'alias', false, false, '연관·브랜드 결합 검색어 (중복 합산 방지용 별도 참조)'),
    ('rubyred-kiwi', '레드키위', '레드키위', 'exclude_homonym', true, false, '국산 홍양 등 타 품종 포함 가능성으로 인기 합산 제외'),
    ('envy-apple', '엔비사과', '엔비사과', 'primary', false, true, '대표 품종 검색어 (엔비 단독은 동명이의어 오염으로 제외)'),
    ('envy-apple', '엔비', '엔비', 'exclude_homonym', true, false, '영어 단어/브랜드 등 동명이의어 오염 차단'),
    ('geumsil-strawberry', '금실딸기', '금실딸기', 'primary', false, true, '대표 품종 검색어 (금실 단독은 일반 명사 동명이의어 오염으로 제외)'),
    ('geumsil-strawberry', '금실', '금실', 'exclude_homonym', true, false, '일반 명사(부부 금실 등) 동명이의어 오염 차단'),
    ('mannyeonseol-strawberry', '만년설 딸기', '만년설딸기', 'primary', false, true, '대표 품종 검색어 (만년설 단독은 산/자연명사 오염으로 제외)'),
    ('mannyeonseol-strawberry', '만년설', '만년설', 'exclude_homonym', true, false, '산/액자 등 일반 명사 동명이의어 오염 차단'),
    ('kingsberry-strawberry', '킹스베리', '킹스베리', 'primary', false, true, '고유 품종명 대표 검색어'),
    ('kingsberry-strawberry', '킹스베리 딸기', '킹스베리딸기', 'alias', false, false, '보조 검색어 (중복 집계 방지)'),
    ('sinbi-peach', '신비복숭아', '신비복숭아', 'primary', false, true, '대표 품종 검색어 (신비 단독 동명이의어 제외)'),
    ('haegeum-gold-kiwi', '해금 골드키위', '해금골드키위', 'primary', false, true, '대표 품종 검색어 (해금 단독은 악기 동명이의어 오염으로 제외)'),
    ('haegeum-gold-kiwi', '해금', '해금', 'exclude_homonym', true, false, '전통 악기 해금 동명이의어 오염 차단'),
    ('gamhwang-kiwi', '감황 키위', '감황키위', 'primary', false, true, '대표 품종 검색어'),
    ('redhyang-kanpei', '레드향', '레드향', 'primary', false, true, '국내 대표 유통명 검색어'),
    ('shine-muscat', '샤인머스캣', '샤인머스캣', 'primary', false, true, '대표 품종 검색어 (데이터랩 교차 배치 정규화 기준 앵커 후보)')
) as k(slug, keyword, normalized_keyword, keyword_role, is_ambiguous, is_active_for_volume, notes)
join public.fruit_varieties fv on fv.slug = k.slug
on conflict (variety_id, normalized_keyword) do nothing;

-- 데이터 출처 추가 (네이버 검색광고, 네이버 데이터랩, Wikimedia Commons, 엔비사과 공식몰)
insert into public.data_sources (source_code, name, source_type, base_url, license_type, robots_policy_note, is_active) values
  ('wikimedia_commons', 'Wikimedia Commons (오픈 라이선스 실물 사진)', 'overseas_db', 'https://commons.wikimedia.org', 'CC0 / Public domain / CC BY 4.0', 'MediaWiki API로 라이선스·저작자 검증 후 출처 표기 사용', true),
  ('naver_searchad_api', '네이버 검색광고 API (월간 검색수)', 'gov_api', 'https://naver.github.io/searchad-apidoc/', '네이버 검색광고 API 이용약관 준수', '광고 집행 없이 무료 발급, <10 미만 임의 추정 금지, 제3자 재배포 금지', true),
  ('naver_datalab_search', '네이버 데이터랩 검색어 트렌드 API', 'gov_api', 'https://developers.naver.com/docs/serviceapi/datalab/search/search.md', '네이버 오픈API 이용약관 준수', '일 1,000회 무료, 앵커 교차 정규화 적용, AI 입력/제3자 재배포 금지', true),
  ('envy_official_mall', '엔비사과 공식몰 (생산자·독점유통 직영)', 'official_brand', 'https://envyapple.co.kr', '공개 웹 조회', 'robots.txt Allow: / 확인', true)
on conflict (source_code) do nothing;

-- Wikimedia Commons 공식 API 검증 완료 실물 이미지 2건 반영 및 라이선스 출처 기록
update public.fruit_varieties
set hero_image_path = '/images/varieties/rubyred-kiwi.jpg',
    hero_image_is_ai_generated = false,
    updated_at = now()
where slug = 'rubyred-kiwi';

update public.fruit_varieties
set hero_image_path = '/images/varieties/envy-apple.jpg',
    hero_image_is_ai_generated = false,
    updated_at = now()
where slug = 'envy-apple';

insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status)
select 'fruit_variety', fv.id, 'hero_image_path', ds.id, e.url, e.quote, 'verified'
from (
  values
    ('rubyred-kiwi', 'https://commons.wikimedia.org/wiki/File:Zespri_RubyRed_20250410_193135.jpg', '실물 이미지 출처: Wikimedia Commons (Author: Prosperosity, License: CC BY 4.0)'),
    ('envy-apple', 'https://commons.wikimedia.org/wiki/File:Envy_Apple.jpg', '실물 이미지 출처: Wikimedia Commons (Author: Spelchec, License: Public domain)')
) as e(slug, url, quote)
join public.fruit_varieties fv on fv.slug = e.slug
join public.data_sources ds on ds.source_code = 'wikimedia_commons'
where not exists (
  select 1 from public.source_evidence se
  where se.entity_type = 'fruit_variety'
    and se.entity_id = fv.id
    and se.field_name = 'hero_image_path'
);
