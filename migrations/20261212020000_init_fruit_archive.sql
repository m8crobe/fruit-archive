-- Fruit Archive 초기 PostgreSQL 17 스키마, RLS 보안 정책 및 정적 기준 마스터 시드
-- 원칙:
-- 1) 모든 public 테이블에 RLS를 활성화하고 anon 역할에는 공개 읽기(SELECT) 전용 권한만 부여한다.
-- 2) 쓰기(INSERT/UPDATE)는 서버측 인증된 API(/api/ingest)가 service_role로만 수행한다.
-- 3) 가상 가격·가상 뉴스 데이터는 시드하지 않는다.

-- 1. 과일 대분류
create table public.fruit_categories (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name_ko text not null,
  name_en text,
  scientific_genus text,
  description_ko text,
  created_at timestamptz not null default now()
);

-- 2. 브랜드
create table public.brands (
  id bigint generated always as identity primary key,
  slug text not null unique,
  name_ko text not null,
  name_en text,
  owner_company text,
  country text,
  official_url text,
  created_at timestamptz not null default now()
);

-- 3. 과일 세부 품종 (추후 해외 과일 도감 확장 고려)
create table public.fruit_varieties (
  id bigint generated always as identity primary key,
  category_id bigint not null references public.fruit_categories(id),
  brand_id bigint references public.brands(id),
  slug text not null unique,
  official_cultivar_name text,
  name_ko text not null,
  name_en text,
  developer_country text,
  breeder_org text,
  cultivation_countries text[] not null default '{}',
  developed_year integer,
  is_korea_distributed boolean not null default true,
  korea_launch_status text not null default 'unverified'
    check (korea_launch_status in ('confirmed_selling', 'officially_announced', 'past_history', 'overseas_only', 'unverified')),
  korea_first_release_date date,
  first_discovered_at timestamptz not null default now(),
  appearance_color text,
  avg_weight_g numeric(8,2),
  brix_min numeric(4,1),
  brix_max numeric(4,1),
  acidity_note text,
  aroma_note text,
  texture_note text,
  ripening_required boolean,
  storage_guide text,
  diff_from_common text,
  hero_image_path text,
  hero_image_is_ai_generated boolean not null default false,
  publish_status text not null default 'draft'
    check (publish_status in ('draft', 'published', 'archived')),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index fruit_varieties_category_idx on public.fruit_varieties (category_id);
create index fruit_varieties_publish_idx on public.fruit_varieties (publish_status);

-- 4. 품종 별칭 (모호한 표기는 is_ambiguous=true로 규칙 자동 매칭 제외)
create table public.variety_aliases (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  alias_name text not null,
  alias_type text not null default 'common'
    check (alias_type in ('common', 'brand_trade', 'typo', 'en', 'official')),
  is_ambiguous boolean not null default false,
  created_at timestamptz not null default now(),
  unique (variety_id, alias_name)
);

-- 5. 품종 간 교배 및 비교 관계
create table public.variety_relationships (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  related_variety_id bigint references public.fruit_varieties(id) on delete set null,
  related_name_text text,
  relation_type text not null
    check (relation_type in ('maternal_parent', 'paternal_parent', 'mutation_of', 'sibling', 'comparable')),
  notes text,
  created_at timestamptz not null default now()
);

-- 6. 수확 시기 및 국내 판매 시즌 (엄격 분리)
create table public.seasonality (
  id bigint generated always as identity primary key,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  country_code text not null default 'KR',
  season_type text not null check (season_type in ('harvest', 'korea_retail_sale')),
  start_month smallint not null check (start_month between 1 and 12),
  end_month smallint not null check (end_month between 1 and 12),
  peak_months smallint[] not null default '{}',
  notes text,
  unique (variety_id, country_code, season_type)
);

-- 7. 데이터 출처 메타데이터
create table public.data_sources (
  id bigint generated always as identity primary key,
  source_code text not null unique,
  name text not null,
  source_type text not null
    check (source_type in ('gov_api', 'retailer', 'media', 'overseas_db', 'official_brand')),
  base_url text not null,
  license_type text,
  robots_policy_note text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- 8. 출처 근거 추적
create table public.source_evidence (
  id bigint generated always as identity primary key,
  entity_type text not null,
  entity_id bigint not null,
  field_name text not null,
  source_id bigint references public.data_sources(id),
  evidence_url text not null,
  evidence_quote text,
  verification_status text not null default 'verified'
    check (verification_status in ('verified', 'needs_review', 'conflict')),
  verified_at timestamptz not null default now()
);

create index source_evidence_entity_idx on public.source_evidence (entity_type, entity_id);

-- 9. 판매처 마스터
create table public.retailers (
  id bigint generated always as identity primary key,
  retailer_code text not null unique,
  name_ko text not null,
  channel_type text not null check (channel_type in ('online', 'offline', 'public_avg')),
  base_url text not null,
  collection_tier text not null check (collection_tier in ('tier1', 'tier2', 'public_aux', 'excluded')),
  created_at timestamptz not null default now()
);

-- 10. 자동화 수집 실행 기록 (Data Lab 핵심)
create table public.collection_runs (
  id bigint generated always as identity primary key,
  run_key text not null unique,
  execution_mode text not null
    check (execution_mode in ('scheduled_cloud_automation', 'manual_remote_run', 'local_dry_run')),
  agent_model text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  duration_seconds integer not null default 0,
  status text not null default 'running'
    check (status in ('running', 'success', 'partial_success', 'failed')),
  targets_checked integer not null default 0,
  validation_passed_count integer not null default 0,
  validation_failed_count integer not null default 0,
  new_products_count integer not null default 0,
  new_prices_count integer not null default 0,
  new_news_count integer not null default 0,
  new_candidates_count integer not null default 0,
  db_changes_summary jsonb not null default '{}'::jsonb,
  sources_visited jsonb not null default '[]'::jsonb,
  search_queries jsonb not null default '[]'::jsonb
);

create index collection_runs_started_idx on public.collection_runs (started_at desc);

-- 11. 수집 오류 기록 (민감 정보 및 스택 트레이스 제외)
create table public.collection_errors (
  id bigint generated always as identity primary key,
  run_id bigint not null references public.collection_runs(id) on delete cascade,
  stage text not null,
  target text not null,
  error_code text not null,
  safe_message text not null,
  occurred_at timestamptz not null default now()
);

create index collection_errors_run_idx on public.collection_errors (run_id);

-- 12. 판매 상품
create table public.products (
  id bigint generated always as identity primary key,
  retailer_id bigint not null references public.retailers(id),
  external_product_id text not null,
  product_name text not null,
  brand_name text,
  origin_country text,
  origin_region text,
  channel_type text not null default 'online' check (channel_type in ('online', 'offline')),
  weight_grams integer check (weight_grams is null or weight_grams > 0),
  quantity_count integer check (quantity_count is null or quantity_count > 0),
  product_url text not null,
  first_seen_at timestamptz not null default now(),
  last_checked_at timestamptz not null default now(),
  current_status text not null default 'unverified'
    check (current_status in ('in_stock', 'sold_out', 'discontinued', 'fetch_failed', 'unverified')),
  unique (retailer_id, external_product_id)
);

-- 13. 상품-품종 매칭 이력
create table public.product_variety_matches (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  variety_id bigint references public.fruit_varieties(id) on delete set null,
  match_method text not null check (match_method in ('rule_exact', 'ai_agent', 'human_verified')),
  validation_state text not null check (validation_state in ('auto_ready', 'needs_review', 'conflict', 'rejected')),
  match_basis text not null,
  is_active boolean not null default true,
  matched_at timestamptz not null default now()
);

create index product_variety_matches_prod_idx on public.product_variety_matches (product_id);

-- 14. 일별 가격 시계열 이력 (멱등성: product_id + observed_date_kst)
create table public.price_history (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  observed_date_kst date not null,
  observed_at timestamptz not null default now(),
  regular_price_krw integer check (regular_price_krw is null or regular_price_krw >= 100),
  sale_price_krw integer check (sale_price_krw is null or sale_price_krw >= 100),
  discount_condition text,
  is_member_only_price boolean not null default false,
  shipping_fee_included boolean,
  effective_public_price_krw integer,
  price_per_100g_krw integer,
  price_per_unit_krw integer,
  run_id bigint references public.collection_runs(id),
  unique (product_id, observed_date_kst)
);

create index price_history_prod_date_idx on public.price_history (product_id, observed_date_kst desc);

-- 15. 일별 판매 상태 이력
create table public.availability_history (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  observed_date_kst date not null,
  status text not null check (status in ('in_stock', 'sold_out', 'discontinued', 'fetch_failed', 'unverified')),
  observed_at timestamptz not null default now(),
  run_id bigint references public.collection_runs(id),
  unique (product_id, observed_date_kst)
);

create index availability_history_date_idx on public.availability_history (observed_date_kst desc, status);

-- 16. 뉴스 및 출시 정보 (기사 전문 저장 금지, 400자 이내 요약만 허용)
create table public.news_articles (
  id bigint generated always as identity primary key,
  source_id bigint references public.data_sources(id),
  title text not null,
  publisher text not null,
  source_url text not null unique,
  published_at date not null,
  collected_at timestamptz not null default now(),
  article_type text not null
    check (article_type in (
      'new_variety_development',
      'korea_first_launch',
      'seasonal_release',
      'new_import',
      'price_change',
      'cultivation_production',
      'distribution_expansion',
      'general_fruit_news',
      'low_relevance'
    )),
  summary_ko text not null check (char_length(summary_ko) <= 400),
  contains_new_variety boolean not null default false
);

create index news_articles_pub_idx on public.news_articles (published_at desc);

-- 17. 뉴스-품종 연결
create table public.news_variety_relations (
  id bigint generated always as identity primary key,
  article_id bigint not null references public.news_articles(id) on delete cascade,
  variety_id bigint not null references public.fruit_varieties(id) on delete cascade,
  relation_note text,
  unique (article_id, variety_id)
);

-- 18. 신규 품종 후보 검토 대기열 (자동 공개 차단, 내부 검토용)
create table public.discovery_candidates (
  id bigint generated always as identity primary key,
  fruit_category_name text not null,
  candidate_name_ko text not null,
  official_cultivar_name text,
  name_en text,
  brand_name text,
  origin_country text,
  korea_launch_status text not null default 'unverified'
    check (korea_launch_status in ('confirmed_selling', 'officially_announced', 'past_history', 'unverified')),
  korea_first_release_date text,
  korea_distribution_evidence text not null,
  evidence_urls jsonb not null default '[]'::jsonb,
  validation_state text not null check (validation_state in ('needs_review', 'conflict', 'rejected')),
  review_status text not null default 'pending'
    check (review_status in ('pending', 'approved', 'dismissed')),
  promoted_variety_id bigint references public.fruit_varieties(id),
  first_discovered_at timestamptz not null default now(),
  run_id bigint references public.collection_runs(id),
  unique (fruit_category_name, candidate_name_ko)
);

-- 19. AI 처리 로그
create table public.ai_processing_logs (
  id bigint generated always as identity primary key,
  run_id bigint not null references public.collection_runs(id) on delete cascade,
  task_type text not null,
  rule_handled_count integer not null default 0,
  ai_handled_count integer not null default 0,
  agent_model text,
  notes text,
  created_at timestamptz not null default now()
);

-- 20. AI 성능 평가 기록 (실측 평가 데이터셋 기반)
create table public.ai_evaluations (
  id bigint generated always as identity primary key,
  eval_version text not null unique,
  dataset_size integer not null check (dataset_size > 0),
  precision_score numeric(5,4),
  false_positive_rate numeric(5,4),
  needs_review_rate numeric(5,4),
  discovery_recall numeric(5,4),
  rule_vs_ai_comparison jsonb not null default '{}'::jsonb,
  evaluated_at timestamptz not null default now()
);

-- 21. 데이터 변경 이력
create table public.entity_change_logs (
  id bigint generated always as identity primary key,
  run_id bigint references public.collection_runs(id),
  entity_type text not null,
  entity_id bigint not null,
  action text not null check (action in ('insert', 'update')),
  changed_fields jsonb not null default '{}'::jsonb,
  changed_at timestamptz not null default now()
);

-- =====================================================================
-- Row-Level Security (RLS) 활성화 및 최소 권한 부여
-- 모든 public 테이블에 RLS 활성화, 공개 조회 테이블만 anon SELECT 허용
-- =====================================================================

alter table public.fruit_categories enable row level security;
alter table public.brands enable row level security;
alter table public.fruit_varieties enable row level security;
alter table public.variety_aliases enable row level security;
alter table public.variety_relationships enable row level security;
alter table public.seasonality enable row level security;
alter table public.data_sources enable row level security;
alter table public.source_evidence enable row level security;
alter table public.retailers enable row level security;
alter table public.collection_runs enable row level security;
alter table public.collection_errors enable row level security;
alter table public.products enable row level security;
alter table public.product_variety_matches enable row level security;
alter table public.price_history enable row level security;
alter table public.availability_history enable row level security;
alter table public.news_articles enable row level security;
alter table public.news_variety_relations enable row level security;
alter table public.discovery_candidates enable row level security;
alter table public.ai_processing_logs enable row level security;
alter table public.ai_evaluations enable row level security;
alter table public.entity_change_logs enable row level security;

-- 공개 도감 및 Data Lab 읽기 전용 정책 (anon, authenticated)
create policy "public_read_fruit_categories" on public.fruit_categories for select to anon, authenticated using (true);
create policy "public_read_brands" on public.brands for select to anon, authenticated using (true);
create policy "public_read_published_varieties" on public.fruit_varieties for select to anon, authenticated using (publish_status = 'published');
create policy "public_read_variety_aliases" on public.variety_aliases for select to anon, authenticated using (true);
create policy "public_read_variety_relationships" on public.variety_relationships for select to anon, authenticated using (true);
create policy "public_read_seasonality" on public.seasonality for select to anon, authenticated using (true);
create policy "public_read_data_sources" on public.data_sources for select to anon, authenticated using (true);
create policy "public_read_source_evidence" on public.source_evidence for select to anon, authenticated using (true);
create policy "public_read_retailers" on public.retailers for select to anon, authenticated using (true);
create policy "public_read_collection_runs" on public.collection_runs for select to anon, authenticated using (true);
create policy "public_read_collection_errors" on public.collection_errors for select to anon, authenticated using (true);
create policy "public_read_products" on public.products for select to anon, authenticated using (true);
create policy "public_read_product_matches" on public.product_variety_matches for select to anon, authenticated using (is_active = true and validation_state = 'auto_ready');
create policy "public_read_price_history" on public.price_history for select to anon, authenticated using (true);
create policy "public_read_availability_history" on public.availability_history for select to anon, authenticated using (true);
create policy "public_read_news_articles" on public.news_articles for select to anon, authenticated using (true);
create policy "public_read_news_relations" on public.news_variety_relations for select to anon, authenticated using (true);
create policy "public_read_ai_evaluations" on public.ai_evaluations for select to anon, authenticated using (true);

grant select on
  public.fruit_categories,
  public.brands,
  public.fruit_varieties,
  public.variety_aliases,
  public.variety_relationships,
  public.seasonality,
  public.data_sources,
  public.source_evidence,
  public.retailers,
  public.collection_runs,
  public.collection_errors,
  public.products,
  public.product_variety_matches,
  public.price_history,
  public.availability_history,
  public.news_articles,
  public.news_variety_relations,
  public.ai_evaluations
to anon, authenticated;

-- =====================================================================
-- 정적 기준 마스터 시드 (가상 가격·가상 뉴스 없음)
-- =====================================================================

insert into public.fruit_categories (slug, name_ko, name_en, scientific_genus, description_ko) values
  ('kiwi', '키위', 'Kiwifruit', 'Actinidia', '그린·골드·레드 과육 등 다양한 품종이 유통되는 다래나무과 과일'),
  ('apple', '사과', 'Apple', 'Malus', '국내 육성 품종부터 글로벌 클럽 품종까지 폭넓게 재배되는 장미과 과일'),
  ('strawberry', '딸기', 'Strawberry', 'Fragaria', '겨울~봄 시즌 중심으로 국내 신품종 개발이 가장 활발한 베리류 과일'),
  ('peach', '복숭아', 'Peach', 'Prunus', '백도·황도·천도 및 백육계 천도 등 시즌 변화가 뚜렷한 핵과류 과일'),
  ('grape', '포도', 'Grape', 'Vitis', '껍질째 먹는 청포도 및 다양한 신품종이 확산 중인 포도과 과일'),
  ('citrus', '감귤·만감류', 'Citrus & Mandarins', 'Citrus', '겨울철 제주를 중심으로 다양한 교배 만감류가 유통되는 운향과 과일')
on conflict (slug) do nothing;

insert into public.brands (slug, name_ko, name_en, owner_company, country, official_url) values
  ('zespri', '제스프리', 'Zespri', 'Zespri International', '뉴질랜드', 'https://www.zespri.com/ko-KR'),
  ('envy', '엔비', 'Envy', 'T&G Global / (주)에이치엔비아시아', '뉴질랜드', 'https://envyapple.co.kr')
on conflict (slug) do nothing;

insert into public.retailers (retailer_code, name_ko, channel_type, base_url, collection_tier) values
  ('homeplus', '홈플러스 온라인', 'online', 'https://mfront.homeplus.co.kr', 'tier1'),
  ('ssg', 'SSG.COM', 'online', 'https://www.ssg.com', 'tier1'),
  ('emart', '이마트몰', 'online', 'https://emart.ssg.com', 'tier1'),
  ('shinsegae', '신세계백화점몰', 'online', 'https://shinsegaemall.ssg.com', 'tier1'),
  ('kurly', '마켓컬리', 'online', 'https://www.kurly.com', 'tier1'),
  ('thehyundai', '더현대닷컴', 'online', 'https://www.thehyundai.com', 'tier1'),
  ('tohome', '현대식품관 투홈', 'online', 'https://tohome.thehyundai.com', 'tier2'),
  ('lotteon_mart', '롯데마트 (롯데온)', 'online', 'https://www.lotteon.com', 'excluded'),
  ('lotteon_dept', '롯데백화점 (롯데온)', 'online', 'https://www.lotteon.com', 'excluded'),
  ('traders', '트레이더스', 'online', 'https://traders.ssg.com', 'excluded'),
  ('costco', '코스트코 코리아', 'online', 'https://www.costco.co.kr', 'excluded'),
  ('kamis_retail', 'KAMIS 소매 평균 시세', 'public_avg', 'https://www.kamis.or.kr', 'public_aux')
on conflict (retailer_code) do nothing;
