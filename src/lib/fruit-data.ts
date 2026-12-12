import { createPublicBackendClient } from "@/lib/amplify-backend";

export interface FruitCategory {
  id: number;
  slug: string;
  name_ko: string;
  name_en: string | null;
  scientific_genus: string | null;
  description_ko: string | null;
}

export interface BrandRecord {
  id: number;
  slug: string;
  name_ko: string;
  name_en: string | null;
  owner_company: string | null;
  country: string | null;
  official_url: string | null;
}

export interface SeasonalityRecord {
  id: number;
  variety_id: number;
  country_code: string;
  season_type: "harvest" | "korea_retail_sale";
  start_month: number;
  end_month: number;
  peak_months: number[];
  notes: string | null;
}

export interface VarietyAlias {
  id: number;
  variety_id: number;
  alias_name: string;
  alias_type: string;
  is_ambiguous: boolean;
}

export interface VarietyRelationship {
  id: number;
  variety_id: number;
  related_variety_id: number | null;
  related_name_text: string | null;
  relation_type: string;
  notes: string | null;
}

export interface SourceEvidenceRecord {
  id: number;
  entity_type: string;
  entity_id: number;
  field_name: string;
  source_id: number | null;
  evidence_url: string;
  evidence_quote: string | null;
  verification_status: string;
  verified_at: string;
}

export interface RepresentativeSpecRecord {
  variety_id: number;
  package_spec_key: string;
  package_spec_label: string;
  standard_package_unit: string | null;
  total_weight_grams: number | null;
  fruit_count: number | null;
  distinct_retailer_count: number;
  distinct_product_count: number;
  basis_label: string;
  selection_score: number;
  updated_at: string;
}

export interface SpecHistoryRecord {
  id: number;
  previous_spec_label: string | null;
  new_spec_label: string;
  reason: string;
  changed_at: string;
}

export interface SearchKeywordRecord {
  id: number;
  variety_id: number;
  keyword: string;
  normalized_keyword: string;
  keyword_role: "primary" | "alias" | "related" | "exclude_homonym";
  is_ambiguous: boolean;
  is_active_for_volume: boolean;
  notes: string | null;
}

export interface SearchVolumeSnapshotRecord {
  id: number;
  variety_id: number;
  collected_date_kst: string;
  target_period_label: string;
  keywords_used: string[];
  pc_monthly_volume: number | null;
  mobile_monthly_volume: number | null;
  total_monthly_volume: number | null;
  is_below_threshold: boolean;
  previous_total_volume: number | null;
  change_rate_pct: number | null;
  overall_rank: number | null;
  category_rank: number | null;
  source_name: string;
  collection_status: string;
  collected_at: string;
}

export interface SearchTrendPointRecord {
  id: number;
  variety_id: number;
  period_date: string;
  time_unit: "date" | "week" | "month";
  raw_relative_index: number;
  anchor_variety_slug: string | null;
  anchor_normalized_index: number | null;
  batch_key: string;
  source_name: string;
}

export interface FruitVariety {
  id: number;
  category_id: number;
  brand_id: number | null;
  slug: string;
  official_cultivar_name: string | null;
  name_ko: string;
  name_en: string | null;
  developer_country: string | null;
  breeder_org: string | null;
  cultivation_countries: string[];
  developed_year: number | null;
  is_korea_distributed: boolean;
  korea_launch_status: string;
  korea_first_release_date: string | null;
  first_discovered_at: string;
  appearance_color: string | null;
  avg_weight_g: number | null;
  brix_min: number | null;
  brix_max: number | null;
  acidity_note: string | null;
  aroma_note: string | null;
  texture_note: string | null;
  ripening_required: boolean | null;
  storage_guide: string | null;
  diff_from_common: string | null;
  hero_image_path: string | null;
  hero_image_is_ai_generated: boolean;
  publish_status: string;
  updated_at: string;
}

export interface EnrichedVariety extends FruitVariety {
  category: FruitCategory | null;
  brand: BrandRecord | null;
  seasons: SeasonalityRecord[];
  aliases: VarietyAlias[];
  representative_spec: RepresentativeSpecRecord | null;
  search_keywords: SearchKeywordRecord[];
  latest_search_volume: SearchVolumeSnapshotRecord | null;
  min_in_stock_price_krw: number | null;
  min_in_stock_per_100g_krw: number | null;
  active_offer_count: number;
  public_avg_price_krw: number | null;
  public_avg_per_100g_krw: number | null;
  public_avg_spec_label: string | null;
  public_avg_date: string | null;
  is_in_korea_season_now: boolean;
}

export interface NewsArticleRecord {
  id: number;
  title: string;
  publisher: string;
  source_url: string;
  published_at: string;
  collected_at: string;
  article_type: string;
  summary_ko: string;
  contains_new_variety: boolean;
}

export interface PriceOfferView {
  product_id: number;
  retailer_name: string;
  retailer_code: string;
  retailer_group: string;
  platform_name: string | null;
  seller_name: string | null;
  product_name: string;
  product_url: string;
  channel_type: string;
  raw_package_unit: string | null;
  standard_package_unit: string | null;
  package_spec_key: string | null;
  package_spec_label: string | null;
  size_grade: string | null;
  quality_tier: string;
  is_gift_set: boolean;
  weight_grams: number | null;
  quantity_count: number | null;
  current_status: string;
  observed_date_kst: string | null;
  regular_price_krw: number | null;
  sale_price_krw: number | null;
  effective_public_price_krw: number | null;
  price_per_100g_krw: number | null;
  price_per_1kg_krw: number | null;
  price_per_unit_krw: number | null;
  discount_condition: string | null;
  is_member_only_price: boolean;
  has_card_or_coupon_discount: boolean;
  shipping_fee_included: boolean | null;
  base_shipping_fee_krw: number | null;
  free_shipping_threshold_krw: number | null;
  extra_shipping_note: string | null;
  min_order_quantity: number;
  shipping_known: boolean;
  total_price_with_shipping_krw: number | null;
  price_type: string;
  collection_method: string;
}

export interface PriceHistoryPoint {
  observed_date_kst: string;
  product_id: number;
  retailer_code: string;
  retailer_name: string;
  retailer_group: string;
  platform_name: string | null;
  seller_name: string | null;
  price_type: string;
  package_spec_key: string | null;
  package_spec_label: string | null;
  quality_tier: string;
  is_gift_set: boolean;
  effective_public_price_krw: number | null;
  regular_price_krw: number | null;
  sale_price_krw: number | null;
  price_per_100g_krw: number | null;
  price_per_1kg_krw: number | null;
  price_per_unit_krw: number | null;
  shipping_known: boolean;
  base_shipping_fee_krw: number | null;
  total_price_with_shipping_krw: number | null;
  has_discount: boolean;
}

export interface CollectionRunRecord {
  id: number;
  run_key: string;
  job_code: string;
  execution_mode: string;
  agent_model: string | null;
  started_at: string;
  finished_at: string | null;
  duration_seconds: number;
  status: string;
  targets_checked: number;
  validation_passed_count: number;
  validation_failed_count: number;
  new_products_count: number;
  new_prices_count: number;
  new_news_count: number;
  new_candidates_count: number;
  public_api_count: number;
  public_dataset_count: number;
  ai_search_count: number;
  ai_match_count: number;
  rule_handled_count: number;
  db_changes_summary: Record<string, unknown>;
  sources_visited: Array<{
    source_name?: string;
    domain?: string;
    access_method?: string;
    status?: string;
  }>;
  search_queries: Array<{
    purpose?: string;
    query?: string;
    channel?: string;
  }>;
}

export interface CollectionJobStateRecord {
  id: number;
  job_code: string;
  automation_name: string;
  display_name: string;
  interval_days: number;
  model_name: string;
  last_run_at: string | null;
  last_success_at: string | null;
  next_due_at: string | null;
  last_status: string;
  last_summary: Record<string, unknown>;
}

export interface CollectionErrorRecord {
  id: number;
  run_id: number;
  stage: string;
  target: string;
  error_code: string;
  safe_message: string;
  occurred_at: string;
}

export interface DataSourceRecord {
  id: number;
  source_code: string;
  name: string;
  source_type: string;
  base_url: string;
  license_type: string | null;
  robots_policy_note: string | null;
  is_active: boolean;
}

export interface ChannelBreakdownRow {
  retailer_group: string;
  label: string;
  product_count: number;
  in_stock_count: number;
  price_record_count: number;
}

export function getCurrentKstMonth(): number {
  const kst = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return kst.getUTCMonth() + 1;
}

export function isMonthInRange(month: number, start: number, end: number): boolean {
  if (start <= end) {
    return month >= start && month <= end;
  }
  return month >= start || month <= end;
}

export function formatMonthRange(start: number, end: number): string {
  return start === end ? `${start}월` : `${start}월 ~ ${end}월`;
}

export function formatKrw(val: number | null | undefined): string {
  if (val === null || val === undefined) return "미확인";
  return `${val.toLocaleString("ko-KR")}원`;
}

export function formatBrix(min: number | null, max: number | null): string {
  if (min !== null && max !== null) {
    return min === max ? `약 ${min}°Bx` : `${min} ~ ${max}°Bx`;
  }
  if (min !== null) return `${min}°Bx 이상`;
  if (max !== null) return `최대 ${max}°Bx`;
  return "공식 정량 수치 미확인";
}

export function launchStatusLabel(status: string): string {
  switch (status) {
    case "confirmed_selling":
      return "국내 유통 확인";
    case "officially_announced":
      return "국내 출시 발표";
    case "past_history":
      return "과거 국내 판매 이력";
    case "overseas_only":
      return "해외 품종";
    default:
      return "확인 중";
  }
}

export function availabilityLabel(status: string): string {
  switch (status) {
    case "in_stock":
      return "판매 중";
    case "sold_out":
      return "일시 품절";
    case "discontinued":
      return "판매 종료·비시즌";
    case "fetch_failed":
      return "수집 실패";
    default:
      return "미확인";
  }
}

export function retailerGroupLabel(group: string): string {
  switch (group) {
    case "department_store":
      return "백화점";
    case "hypermarket":
      return "대형마트";
    case "warehouse_club":
      return "창고형 마트";
    case "online_specialty":
      return "온라인 전문몰";
    case "online_marketplace":
      return "온라인 오픈마켓";
    case "farm_direct":
      return "산지 직송";
    case "producer_official":
      return "생산자 직영몰";
    case "public_retail_avg":
      return "공공기관 평균 소매가";
    case "wholesale_market":
      return "도매시장 시세";
    default:
      return "유통처";
  }
}

export function qualityTierLabel(tier: string): string {
  switch (tier) {
    case "home_ugly":
      return "가정용·못난이·흠과";
    case "gift":
      return "선물용·선물세트";
    case "premium":
      return "프리미엄";
    default:
      return "일반 상품";
  }
}

export function articleTypeLabel(type: string): string {
  const map: Record<string, string> = {
    new_variety_development: "신품종 개발",
    korea_first_launch: "국내 최초 출시",
    seasonal_release: "시즌 출시",
    new_import: "신규 수입",
    price_change: "가격 변화",
    cultivation_production: "재배·생산",
    distribution_expansion: "유통 확대",
    general_fruit_news: "과일 동향",
    low_relevance: "기타",
  };
  return map[type] ?? type;
}

export async function getCatalogData(): Promise<{
  connected: boolean;
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
  recentNews: NewsArticleRecord[];
  latestSearchCollectedDate: string | null;
  currentMonthKst: number;
}> {
  const currentMonthKst = getCurrentKstMonth();
  try {
    const client = createPublicBackendClient();

    // PostgREST 기본 1,000건 상한을 안전하게 넘기기 위한 페이지네이션 조회 헬퍼
    const fetchAll = async <T,>(
      table: string,
      selectCols = "*",
      orderCol?: string,
      ascending = true,
      maxPages = 5,
    ): Promise<{ data: T[]; error: unknown }> => {
      const all: T[] = [];
      const pageSize = 1000;
      for (let page = 0; page < maxPages; page++) {
        let q = client.from(table).select(selectCols).range(page * pageSize, (page + 1) * pageSize - 1);
        if (orderCol) q = q.order(orderCol, { ascending });
        const res = await q;
        if (res.error) return { data: all, error: res.error };
        const rows = (res.data as T[]) ?? [];
        all.push(...rows);
        if (rows.length < pageSize) break;
      }
      return { data: all, error: null };
    };

    const [
      catRes,
      brandRes,
      varRes,
      seasonRes,
      aliasRes,
      repSpecRes,
      kwRes,
      volRes,
      matchRes,
      prodRes,
      retailerRes,
      priceRes,
      newsRes,
    ] = await Promise.all([
      fetchAll<FruitCategory>("fruit_categories", "*", "id", true, 2),
      fetchAll<BrandRecord>("brands", "*", "id", true, 2),
      fetchAll<FruitVariety>("fruit_varieties", "*", "id", true, 3),
      fetchAll<SeasonalityRecord>("seasonality", "*", "id", true, 4),
      fetchAll<VarietyAlias>("variety_aliases", "*", "id", true, 4),
      fetchAll<RepresentativeSpecRecord>("variety_representative_specs", "*", "id", true, 3),
      fetchAll<SearchKeywordRecord>("variety_search_keywords", "*", "id", true, 4),
      client
        .from("search_volume_snapshots")
        .select("*")
        .order("collected_date_kst", { ascending: false })
        .limit(500),
      client
        .from("product_variety_matches")
        .select("product_id, variety_id")
        .eq("is_active", true)
        .eq("validation_state", "auto_ready")
        .limit(1000),
      client
        .from("products")
        .select("id, retailer_id, current_status, is_gift_set, quality_tier, package_spec_key, package_spec_label")
        .limit(1000),
      client
        .from("retailers")
        .select("id, retailer_group")
        .limit(100),
      fetchAll<{
        product_id: number;
        observed_date_kst: string;
        effective_public_price_krw: number | null;
        price_per_100g_krw: number | null;
      }>(
        "price_history",
        "product_id, observed_date_kst, effective_public_price_krw, price_per_100g_krw",
        "observed_date_kst",
        false,
        5,
      ),
      client
        .from("news_articles")
        .select("*")
        .order("published_at", { ascending: false })
        .limit(8),
    ]);

    if (catRes.error || varRes.error) {
      return {
        connected: false,
        categories: [],
        varieties: [],
        recentNews: [],
        latestSearchCollectedDate: null,
        currentMonthKst,
      };
    }

    const categories = (catRes.data as FruitCategory[]) ?? [];
    const brands = (brandRes.data as BrandRecord[]) ?? [];
    const seasons = (seasonRes.data as SeasonalityRecord[]) ?? [];
    const aliases = (aliasRes.data as VarietyAlias[]) ?? [];
    const repSpecs = (repSpecRes.data as RepresentativeSpecRecord[]) ?? [];
    const keywords = (kwRes.data as SearchKeywordRecord[]) ?? [];
    const volumeRows = (volRes.data as SearchVolumeSnapshotRecord[]) ?? [];
    const rawVarieties = (varRes.data as FruitVariety[]) ?? [];

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const brandMap = new Map(brands.map((b) => [b.id, b]));
    const specMap = new Map(repSpecs.map((s) => [s.variety_id, s]));

    // 품종별 최신 검색량 스냅샷 1건 추출
    const latestVolByVariety = new Map<number, SearchVolumeSnapshotRecord>();
    for (const row of volumeRows) {
      if (!latestVolByVariety.has(row.variety_id)) {
        latestVolByVariety.set(row.variety_id, row);
      }
    }

    // 순위가 DB에 아직 비어 있다면 최신 스냅샷 기준으로 전체/카테고리 순위 동적 계산
    const rankedSnaps = Array.from(latestVolByVariety.values())
      .filter((s) => s.total_monthly_volume !== null && !s.is_below_threshold)
      .sort((a, b) => (b.total_monthly_volume ?? 0) - (a.total_monthly_volume ?? 0));
    const varietyCatMap = new Map(rawVarieties.map((v) => [v.id, v.category_id]));
    const catRankCounter = new Map<number, number>();
    rankedSnaps.forEach((snap, idx) => {
      if (snap.overall_rank === null) {
        snap.overall_rank = idx + 1;
      }
      const cid = varietyCatMap.get(snap.variety_id) ?? 0;
      const nextCatRank = (catRankCounter.get(cid) ?? 0) + 1;
      catRankCounter.set(cid, nextCatRank);
      if (snap.category_rank === null) {
        snap.category_rank = nextCatRank;
      }
    });

    // 품종별 최신 판매 중 상품가(소비자 유통 표본 vs 공공기관 평균 소매가 엄격 분리)
    const retailerGroupMap = new Map<number, string>();
    for (const r of retailerRes.data ?? []) {
      retailerGroupMap.set(Number(r.id), String(r.retailer_group ?? "hypermarket"));
    }

    const prodMap = new Map<
      number,
      {
        retailer_group: string;
        current_status: string;
        is_gift_set: boolean;
        quality_tier: string;
        package_spec_key: string | null;
        package_spec_label: string | null;
      }
    >();
    for (const p of prodRes.data ?? []) {
      prodMap.set(Number(p.id), {
        retailer_group: retailerGroupMap.get(Number(p.retailer_id)) ?? "hypermarket",
        current_status: String(p.current_status),
        is_gift_set: Boolean(p.is_gift_set),
        quality_tier: String(p.quality_tier ?? "standard"),
        package_spec_key: p.package_spec_key ? String(p.package_spec_key) : null,
        package_spec_label: p.package_spec_label ? String(p.package_spec_label) : null,
      });
    }

    const latestPriceByProd = new Map<
      number,
      {
        observed_date_kst: string;
        effective_public_price_krw: number | null;
        price_per_100g_krw: number | null;
      }
    >();
    for (const h of priceRes.data ?? []) {
      const pid = Number(h.product_id);
      if (!latestPriceByProd.has(pid)) {
        latestPriceByProd.set(pid, {
          observed_date_kst: String(h.observed_date_kst),
          effective_public_price_krw: h.effective_public_price_krw
            ? Number(h.effective_public_price_krw)
            : null,
          price_per_100g_krw: h.price_per_100g_krw ? Number(h.price_per_100g_krw) : null,
        });
      }
    }

    const prodIdsByVariety = new Map<number, number[]>();
    for (const m of matchRes.data ?? []) {
      const vid = Number(m.variety_id);
      const pid = Number(m.product_id);
      const list = prodIdsByVariety.get(vid) ?? [];
      list.push(pid);
      prodIdsByVariety.set(vid, list);
    }

    const varieties: EnrichedVariety[] = rawVarieties.map((v) => {
      const vSeasons = seasons.filter((s) => s.variety_id === v.id);
      const inSeason = vSeasons.some(
        (s) =>
          s.season_type === "korea_retail_sale" &&
          isMonthInRange(currentMonthKst, s.start_month, s.end_month),
      );
      const repSpec = specMap.get(v.id) ?? null;
      const pids = prodIdsByVariety.get(v.id) ?? [];

      const activePrices: number[] = [];
      const activePer100gStandard: number[] = [];
      const activePer100gFallback: number[] = [];
      let activeOfferCount = 0;
      let publicAvg: {
        price: number;
        per100g: number | null;
        specLabel: string | null;
        date: string;
      } | null = null;

      for (const pid of pids) {
        const p = prodMap.get(pid);
        const lp = latestPriceByProd.get(pid);
        if (!p || !lp?.effective_public_price_krw) {
          continue;
        }
        // 공공기관 조사 평균 소매가(aT/KAMIS)는 소비자 유통 표본과 엄격 분리
        if (p.retailer_group === "public_retail_avg" || p.retailer_group === "wholesale_market") {
          if (!publicAvg || lp.observed_date_kst > publicAvg.date) {
            publicAvg = {
              price: lp.effective_public_price_krw,
              per100g: lp.price_per_100g_krw,
              specLabel: p.package_spec_label,
              date: lp.observed_date_kst,
            };
          }
          continue;
        }
        if (p.current_status !== "in_stock") {
          continue;
        }
        activeOfferCount += 1;
        if (!p.is_gift_set && p.quality_tier !== "gift") {
          if (
            p.quality_tier !== "home_ugly" &&
            (!repSpec || p.package_spec_key === repSpec.package_spec_key)
          ) {
            activePrices.push(lp.effective_public_price_krw);
          }
          if (lp.price_per_100g_krw) {
            if (p.quality_tier === "home_ugly") {
              activePer100gFallback.push(lp.price_per_100g_krw);
            } else {
              activePer100gStandard.push(lp.price_per_100g_krw);
            }
          }
        }
      }
      const activePer100g =
        activePer100gStandard.length > 0 ? activePer100gStandard : activePer100gFallback;

      return {
        ...v,
        category: catMap.get(v.category_id) ?? null,
        brand: v.brand_id ? (brandMap.get(v.brand_id) ?? null) : null,
        seasons: vSeasons,
        aliases: aliases.filter((a) => a.variety_id === v.id),
        representative_spec: repSpec,
        search_keywords: keywords.filter((k) => k.variety_id === v.id),
        latest_search_volume: latestVolByVariety.get(v.id) ?? null,
        min_in_stock_price_krw: activePrices.length > 0 ? Math.min(...activePrices) : null,
        min_in_stock_per_100g_krw: activePer100g.length > 0 ? Math.min(...activePer100g) : null,
        active_offer_count: activeOfferCount,
        public_avg_price_krw: publicAvg?.price ?? null,
        public_avg_per_100g_krw: publicAvg?.per100g ?? null,
        public_avg_spec_label: publicAvg?.specLabel ?? null,
        public_avg_date: publicAvg?.date ?? null,
        is_in_korea_season_now: inSeason,
      };
    });

    const latestSearchCollectedDate = volumeRows[0]?.collected_date_kst ?? null;

    return {
      connected: true,
      categories,
      varieties,
      recentNews: (newsRes.data as NewsArticleRecord[]) ?? [],
      latestSearchCollectedDate,
      currentMonthKst,
    };
  } catch {
    return {
      connected: false,
      categories: [],
      varieties: [],
      recentNews: [],
      latestSearchCollectedDate: null,
      currentMonthKst,
    };
  }
}

export async function getVarietyDetail(slug: string): Promise<{
  variety: EnrichedVariety | null;
  relationships: VarietyRelationship[];
  evidences: SourceEvidenceRecord[];
  specHistory: SpecHistoryRecord[];
  offers: PriceOfferView[];
  priceSeries: PriceHistoryPoint[];
  searchVolumeHistory: SearchVolumeSnapshotRecord[];
  searchTrendSeries: SearchTrendPointRecord[];
  news: NewsArticleRecord[];
}> {
  const catalog = await getCatalogData();
  const variety = catalog.varieties.find((v) => v.slug === slug) ?? null;
  if (!variety) {
    return {
      variety: null,
      relationships: [],
      evidences: [],
      specHistory: [],
      offers: [],
      priceSeries: [],
      searchVolumeHistory: [],
      searchTrendSeries: [],
      news: [],
    };
  }

  const client = createPublicBackendClient();
  const [
    relRes,
    evRes,
    specHistRes,
    matchRes,
    newsRelRes,
    retailersRes,
    volHistRes,
    trendRes,
  ] = await Promise.all([
    client.from("variety_relationships").select("*").eq("variety_id", variety.id),
    client
      .from("source_evidence")
      .select("*")
      .eq("entity_type", "fruit_variety")
      .eq("entity_id", variety.id),
    client
      .from("variety_spec_history")
      .select("id, previous_spec_label, new_spec_label, reason, changed_at")
      .eq("variety_id", variety.id)
      .order("changed_at", { ascending: false })
      .limit(5),
    client
      .from("product_variety_matches")
      .select("product_id")
      .eq("variety_id", variety.id)
      .eq("is_active", true)
      .eq("validation_state", "auto_ready"),
    client.from("news_variety_relations").select("article_id").eq("variety_id", variety.id),
    client.from("retailers").select("id, retailer_code, name_ko, retailer_group"),
    client
      .from("search_volume_snapshots")
      .select("*")
      .eq("variety_id", variety.id)
      .order("collected_date_kst", { ascending: true }),
    client
      .from("search_trend_series")
      .select("*")
      .eq("variety_id", variety.id)
      .order("period_date", { ascending: true }),
  ]);

  const retailerMap = new Map<number, { code: string; name: string; group: string }>();
  for (const r of retailersRes.data ?? []) {
    retailerMap.set(Number(r.id), {
      code: String(r.retailer_code),
      name: String(r.name_ko),
      group: String(r.retailer_group ?? "hypermarket"),
    });
  }

  const productIds = (matchRes.data ?? []).map((m) => Number(m.product_id));
  const offers: PriceOfferView[] = [];
  const priceSeries: PriceHistoryPoint[] = [];

  if (productIds.length > 0) {
    const [prodRes, histRes] = await Promise.all([
      client.from("products").select("*").in("id", productIds),
      client
        .from("price_history")
        .select("*")
        .in("product_id", productIds)
        .order("observed_date_kst", { ascending: true }),
    ]);

    const products = prodRes.data ?? [];
    const history = histRes.data ?? [];

    for (const p of products) {
      const pid = Number(p.id);
      const ret = retailerMap.get(Number(p.retailer_id)) ?? {
        code: "unknown",
        name: "판매처",
        group: "hypermarket",
      };
      const pHist = history.filter((h) => Number(h.product_id) === pid);
      const latest = pHist.length > 0 ? pHist[pHist.length - 1] : null;

      offers.push({
        product_id: pid,
        retailer_name: ret.name,
        retailer_code: ret.code,
        retailer_group: ret.group,
        platform_name: p.platform_name ? String(p.platform_name) : null,
        seller_name: p.seller_name ? String(p.seller_name) : null,
        product_name: String(p.product_name),
        product_url: String(p.product_url),
        channel_type: String(p.channel_type),
        raw_package_unit: p.raw_package_unit ? String(p.raw_package_unit) : null,
        standard_package_unit: p.standard_package_unit ? String(p.standard_package_unit) : null,
        package_spec_key: p.package_spec_key ? String(p.package_spec_key) : null,
        package_spec_label: p.package_spec_label ? String(p.package_spec_label) : null,
        size_grade: p.size_grade ? String(p.size_grade) : null,
        quality_tier: p.quality_tier ? String(p.quality_tier) : p.is_gift_set ? "gift" : "standard",
        is_gift_set: Boolean(p.is_gift_set),
        weight_grams: p.total_weight_grams
          ? Number(p.total_weight_grams)
          : p.weight_grams
            ? Number(p.weight_grams)
            : null,
        quantity_count: p.fruit_count
          ? Number(p.fruit_count)
          : p.quantity_count
            ? Number(p.quantity_count)
            : null,
        current_status: String(p.current_status),
        observed_date_kst: latest ? String(latest.observed_date_kst) : null,
        regular_price_krw: latest?.regular_price_krw ? Number(latest.regular_price_krw) : null,
        sale_price_krw: latest?.sale_price_krw ? Number(latest.sale_price_krw) : null,
        effective_public_price_krw: latest?.effective_public_price_krw
          ? Number(latest.effective_public_price_krw)
          : null,
        price_per_100g_krw: latest?.price_per_100g_krw ? Number(latest.price_per_100g_krw) : null,
        price_per_1kg_krw: latest?.price_per_1kg_krw ? Number(latest.price_per_1kg_krw) : null,
        price_per_unit_krw: latest?.price_per_unit_krw ? Number(latest.price_per_unit_krw) : null,
        discount_condition: latest?.discount_condition ? String(latest.discount_condition) : null,
        is_member_only_price: Boolean(latest?.is_member_only_price),
        has_card_or_coupon_discount: Boolean(latest?.has_card_or_coupon_discount),
        shipping_fee_included:
          latest?.shipping_fee_included === true
            ? true
            : latest?.shipping_fee_included === false
              ? false
              : null,
        base_shipping_fee_krw:
          latest?.base_shipping_fee_krw !== null && latest?.base_shipping_fee_krw !== undefined
            ? Number(latest.base_shipping_fee_krw)
            : null,
        free_shipping_threshold_krw:
          latest?.free_shipping_threshold_krw !== null &&
          latest?.free_shipping_threshold_krw !== undefined
            ? Number(latest.free_shipping_threshold_krw)
            : null,
        extra_shipping_note: latest?.extra_shipping_note ? String(latest.extra_shipping_note) : null,
        min_order_quantity: latest?.min_order_quantity ? Number(latest.min_order_quantity) : 1,
        shipping_known: Boolean(latest?.shipping_known),
        total_price_with_shipping_krw: latest?.total_price_with_shipping_krw
          ? Number(latest.total_price_with_shipping_krw)
          : null,
        price_type: latest?.price_type ? String(latest.price_type) : ret.group,
        collection_method: p.collection_method ? String(p.collection_method) : "ai_web_research",
      });

      for (const h of pHist) {
        if (h.effective_public_price_krw && Number(h.effective_public_price_krw) >= 100) {
          priceSeries.push({
            observed_date_kst: String(h.observed_date_kst),
            product_id: pid,
            retailer_code: ret.code,
            retailer_name: ret.name,
            retailer_group: ret.group,
            platform_name: p.platform_name ? String(p.platform_name) : null,
            seller_name: p.seller_name ? String(p.seller_name) : null,
            price_type: h.price_type ? String(h.price_type) : ret.group,
            package_spec_key: h.package_spec_key
              ? String(h.package_spec_key)
              : p.package_spec_key
                ? String(p.package_spec_key)
                : null,
            package_spec_label: h.package_spec_label
              ? String(h.package_spec_label)
              : p.package_spec_label
                ? String(p.package_spec_label)
                : null,
            quality_tier: h.quality_tier
              ? String(h.quality_tier)
              : p.quality_tier
                ? String(p.quality_tier)
                : "standard",
            is_gift_set: Boolean(p.is_gift_set),
            effective_public_price_krw: Number(h.effective_public_price_krw),
            regular_price_krw: h.regular_price_krw ? Number(h.regular_price_krw) : null,
            sale_price_krw: h.sale_price_krw ? Number(h.sale_price_krw) : null,
            price_per_100g_krw: h.price_per_100g_krw ? Number(h.price_per_100g_krw) : null,
            price_per_1kg_krw: h.price_per_1kg_krw ? Number(h.price_per_1kg_krw) : null,
            price_per_unit_krw: h.price_per_unit_krw ? Number(h.price_per_unit_krw) : null,
            shipping_known: Boolean(h.shipping_known),
            base_shipping_fee_krw:
              h.base_shipping_fee_krw !== null && h.base_shipping_fee_krw !== undefined
                ? Number(h.base_shipping_fee_krw)
                : null,
            total_price_with_shipping_krw: h.total_price_with_shipping_krw
              ? Number(h.total_price_with_shipping_krw)
              : null,
            has_discount:
              Boolean(
                h.sale_price_krw &&
                  h.regular_price_krw &&
                  Number(h.sale_price_krw) < Number(h.regular_price_krw),
              ) || Boolean(h.has_card_or_coupon_discount),
          });
        }
      }
    }
  }

  const articleIds = (newsRelRes.data ?? []).map((n) => Number(n.article_id));
  let news: NewsArticleRecord[] = [];
  if (articleIds.length > 0) {
    const newsRes = await client
      .from("news_articles")
      .select("*")
      .in("id", articleIds)
      .order("published_at", { ascending: false });
    news = (newsRes.data as NewsArticleRecord[]) ?? [];
  }

  const volHist = ((volHistRes.data as SearchVolumeSnapshotRecord[]) ?? []).map((row) => ({ ...row }));
  if (volHist.length > 0 && variety.latest_search_volume) {
    const last = volHist[volHist.length - 1];
    if (last.overall_rank === null) last.overall_rank = variety.latest_search_volume.overall_rank;
    if (last.category_rank === null) last.category_rank = variety.latest_search_volume.category_rank;
  }

  return {
    variety,
    relationships: (relRes.data as VarietyRelationship[]) ?? [],
    evidences: (evRes.data as SourceEvidenceRecord[]) ?? [],
    specHistory: (specHistRes.data as SpecHistoryRecord[]) ?? [],
    offers,
    priceSeries,
    searchVolumeHistory: volHist,
    searchTrendSeries: (trendRes.data as SearchTrendPointRecord[]) ?? [],
    news,
  };
}

export async function getDataLabSnapshot() {
  const client = createPublicBackendClient();
  const [
    catRes,
    varRes,
    photoVarRes,
    prodCountRes,
    priceCountRes,
    newsRes,
    repSpecsRes,
    kwCountRes,
    volRowsRes,
    trendCountRes,
    retailersRes,
    prodsListRes,
    pricesListRes,
    matchesListRes,
    sourcesRes,
    runsRes,
    jobsRes,
    errorsRes,
    evalsRes,
  ] = await Promise.all([
    client.from("fruit_categories").select("*", { count: "exact", head: true }),
    client.from("fruit_varieties").select("*", { count: "exact", head: true }),
    client
      .from("fruit_varieties")
      .select("*", { count: "exact", head: true })
      .not("hero_image_path", "is", null)
      .eq("hero_image_is_ai_generated", false),
    client.from("products").select("*", { count: "exact", head: true }),
    client.from("price_history").select("*", { count: "exact", head: true }),
    client.from("news_articles").select("*", { count: "exact", head: true }),
    client.from("variety_representative_specs").select("*", { count: "exact", head: true }),
    client.from("variety_search_keywords").select("*", { count: "exact", head: true }),
    client
      .from("search_volume_snapshots")
      .select("variety_id, collected_date_kst, collection_status, total_monthly_volume")
      .order("collected_date_kst", { ascending: false })
      .limit(500),
    client.from("search_trend_series").select("*", { count: "exact", head: true }),
    client.from("retailers").select("id, retailer_group"),
    client.from("products").select("id, retailer_id, current_status").limit(1000),
    client.from("price_history").select("product_id, price_type").limit(2000),
    client
      .from("product_variety_matches")
      .select("variety_id, product_id")
      .eq("is_active", true)
      .eq("validation_state", "auto_ready")
      .limit(1000),
    client.from("data_sources").select("*").order("id", { ascending: true }),
    client
      .from("collection_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(20),
    client.from("collection_job_state").select("*").order("id", { ascending: true }),
    client
      .from("collection_errors")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(12),
    client
      .from("ai_evaluations")
      .select("*")
      .order("evaluated_at", { ascending: false })
      .limit(3),
  ]);

  const runs = (runsRes.data as CollectionRunRecord[]) ?? [];
  const jobs = (jobsRes.data as CollectionJobStateRecord[]) ?? [];
  const totalCandidatesLogged = runs.reduce((acc, r) => acc + (r.new_candidates_count ?? 0), 0);
  const completedRuns = runs.filter((r) => r.status !== "running");
  const successfulRuns = completedRuns.filter(
    (r) => r.status === "success" || r.status === "partial_success",
  );
  const successRate =
    completedRuns.length > 0
      ? Math.round((successfulRuns.length / completedRuns.length) * 100)
      : null;

  const methodTotals = runs.reduce(
    (acc, r) => ({
      publicApi: acc.publicApi + (r.public_api_count ?? 0),
      publicDataset: acc.publicDataset + (r.public_dataset_count ?? 0),
      aiSearch: acc.aiSearch + (r.ai_search_count ?? 0),
      aiMatch: acc.aiMatch + (r.ai_match_count ?? 0),
      ruleHandled: acc.ruleHandled + (r.rule_handled_count ?? 0),
      validationPassed: acc.validationPassed + (r.validation_passed_count ?? 0),
      validationFailed: acc.validationFailed + (r.validation_failed_count ?? 0),
    }),
    {
      publicApi: 0,
      publicDataset: 0,
      aiSearch: 0,
      aiMatch: 0,
      ruleHandled: 0,
      validationPassed: 0,
      validationFailed: 0,
    },
  );

  // 판매 채널별 상품·가격 집계
  const retailerGroupById = new Map<number, string>();
  for (const r of retailersRes.data ?? []) {
    retailerGroupById.set(Number(r.id), String(r.retailer_group ?? "hypermarket"));
  }
  const channelOrder = [
    "department_store",
    "hypermarket",
    "warehouse_club",
    "online_specialty",
    "online_marketplace",
    "farm_direct",
    "producer_official",
    "public_retail_avg",
    "wholesale_market",
  ];
  const channelMap = new Map<string, ChannelBreakdownRow>();
  for (const g of channelOrder) {
    channelMap.set(g, {
      retailer_group: g,
      label: retailerGroupLabel(g),
      product_count: 0,
      in_stock_count: 0,
      price_record_count: 0,
    });
  }
  for (const p of prodsListRes.data ?? []) {
    const g = retailerGroupById.get(Number(p.retailer_id)) ?? "hypermarket";
    const row = channelMap.get(g);
    if (row) {
      row.product_count += 1;
      if (p.current_status === "in_stock") row.in_stock_count += 1;
    }
  }
  for (const ph of pricesListRes.data ?? []) {
    const g = String(ph.price_type ?? "hypermarket");
    const row = channelMap.get(g);
    if (row) {
      row.price_record_count += 1;
    }
  }
  const channelBreakdown = Array.from(channelMap.values());

  // 검색 인기도·트렌드 운영 지표
  const volRows = volRowsRes.data ?? [];
  const searchVarietiesWithVolume = new Set(
    volRows
      .filter((r) => r.collection_status === "success" || r.collection_status === "below_threshold")
      .map((r) => Number(r.variety_id)),
  ).size;
  const searchSuccessCount = volRows.filter(
    (r) => r.collection_status === "success" || r.collection_status === "below_threshold",
  ).length;
  const searchSuccessRate =
    volRows.length > 0 ? Math.round((searchSuccessCount / volRows.length) * 100) : null;
  const lastSearchCollectedDate = volRows[0]?.collected_date_kst
    ? String(volRows[0].collected_date_kst)
    : null;

  // 시간순 누적 추이 (실제 collection_runs 기반)
  const chronological = [...runs].reverse();
  let cumPrices = 0;
  let cumNews = 0;
  let cumProducts = 0;
  const cumulativeSeries = chronological.map((r) => {
    cumPrices += r.new_prices_count ?? 0;
    cumNews += r.new_news_count ?? 0;
    cumProducts += r.new_products_count ?? 0;
    return {
      date: r.started_at.slice(0, 10),
      run_key: r.run_key,
      cumulative_prices: cumPrices,
      cumulative_news: cumNews,
      cumulative_products: cumProducts,
    };
  });

  const pricedProductIds = new Set((pricesListRes.data ?? []).map((p) => Number(p.product_id)));
  const pricedVarietiesCount = new Set(
    (matchesListRes.data ?? [])
      .filter((m) => pricedProductIds.has(Number(m.product_id)))
      .map((m) => Number(m.variety_id)),
  ).size;
  const totalVarCount = varRes.count ?? 0;
  const photoVarCount = photoVarRes.count ?? 0;
  const photoCoveragePct =
    totalVarCount > 0 ? Math.round((photoVarCount / totalVarCount) * 100) : 0;

  return {
    counts: {
      categories: catRes.count ?? 0,
      varieties: totalVarCount,
      photoVarieties: photoVarCount,
      photoCoveragePct,
      pricedVarieties: pricedVarietiesCount,
      products: prodCountRes.count ?? 0,
      prices: priceCountRes.count ?? 0,
      news: newsRes.count ?? 0,
      recentCandidates: totalCandidatesLogged,
      specsConfirmedVarieties: repSpecsRes.count ?? 0,
      searchKeywords: kwCountRes.count ?? 0,
      searchVolumeRecords: volRows.length,
      searchTrendRecords: trendCountRes.count ?? 0,
      searchVarietiesWithVolume,
    },
    searchStats: {
      successRate: searchSuccessRate,
      lastCollectedDate: lastSearchCollectedDate,
      nextDueAt:
        jobs.find((j) => j.job_code === "fruit_discovery")?.next_due_at ?? null,
    },
    channelBreakdown,
    methodTotals,
    cumulativeSeries,
    successRate,
    lastRun: runs[0] ?? null,
    lastSuccessRun: successfulRuns[0] ?? null,
    jobs,
    runs,
    errors: (errorsRes.data as CollectionErrorRecord[]) ?? [],
    sources: (sourcesRes.data as DataSourceRecord[]) ?? [],
    evaluations: evalsRes.data ?? [],
  };
}
