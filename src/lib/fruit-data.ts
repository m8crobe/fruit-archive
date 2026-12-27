import { readPages, runLimited, withRetry } from "./read-pages";
import { normalizeVolume, rankVolumes, selectRecentOffers } from "./observations";
import {
  observedSpecKey,
  publicNote,
  publicSpecLabel,
  visibleImage,
  mentionsSeller,
  isReferenceUrl,
} from "./public-display";
import { createPublicBackendClient } from "@/lib/amplify-backend";
import { resetPublicApiCache } from "@/lib/public-api-cache";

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
  is_public: boolean;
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
  is_member_only_price: boolean;
  has_card_or_coupon_discount: boolean;
  shipping_fee_included: boolean | null;
  base_shipping_fee_krw: number | null;
  free_shipping_threshold_krw: number | null;
  min_order_quantity: number;
  shipping_known: boolean;
  total_price_with_shipping_krw: number | null;
}

export interface PriceHistoryPoint {
  observed_date_kst: string;
  product_id: number;
  is_public: boolean;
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
  sources_visited_count?: number | null;
  search_queries_count?: number | null;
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
}

export interface CollectionErrorRecord {
  id: number;
  run_id: number;
  stage: string;
  error_code: string;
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

function publicNews(news: NewsArticleRecord[]) {
  return news
    .filter((n) => isReferenceUrl(n.source_url) && !mentionsSeller(n.title + " " + n.publisher))
    .map((n) => ({
      ...n,
      summary_ko: publicNote(n.summary_ko) ?? "기사 원문에서 자세한 내용을 확인할 수 있습니다.",
    }));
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

type CatalogDataResult = {
  connected: boolean;
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
  recentNews: NewsArticleRecord[];
  latestSearchCollectedDate: string | null;
  currentMonthKst: number;
};

const DATA_CACHE_TTL_MS = 60_000;

let catalogCache: { key: number; expiresAt: number; value: CatalogDataResult } | null = null;
let catalogInflight: { key: number; promise: Promise<CatalogDataResult> } | null = null;
let dataLabCache: { expiresAt: number; value: Awaited<ReturnType<typeof loadDataLabSnapshot>> } | null =
  null;
let dataLabInflight: Promise<Awaited<ReturnType<typeof loadDataLabSnapshot>>> | null = null;

// 신규 적재 완료 직후 서버 프로세스 내 단기 캐시를 즉시 비운다.
export function invalidateFruitDataCache() {
  catalogCache = null;
  catalogInflight = null;
  dataLabCache = null;
  dataLabInflight = null;
  resetPublicApiCache();
}

export async function getCatalogData(): Promise<CatalogDataResult> {
  const currentMonthKst = getCurrentKstMonth();
  const now = Date.now();
  if (catalogCache && catalogCache.key === currentMonthKst && catalogCache.expiresAt > now) {
    return catalogCache.value;
  }
  if (catalogInflight && catalogInflight.key === currentMonthKst) {
    return catalogInflight.promise;
  }

  const promise = loadCatalogData(currentMonthKst).then((result) => {
    if (result.connected) {
      catalogCache = { key: currentMonthKst, expiresAt: Date.now() + DATA_CACHE_TTL_MS, value: result };
    }
    if (catalogInflight?.promise === promise) {
      catalogInflight = null;
    }
    return result;
  });

  catalogInflight = { key: currentMonthKst, promise };
  return promise;
}

async function loadCatalogData(currentMonthKst: number): Promise<CatalogDataResult> {
  try {
    const client = createPublicBackendClient();

    const fetchAll = <T>(table: string) =>
      readPages<T>((from, to) => client.from(table).select("*").order("id").range(from, to));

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
    ] = await runLimited(
      [
        () => fetchAll<FruitCategory>("fruit_categories"),
        () => fetchAll<BrandRecord>("brands"),
        () => fetchAll<FruitVariety>("fruit_varieties"),
        () => fetchAll<SeasonalityRecord>("seasonality"),
        () => fetchAll<VarietyAlias>("variety_aliases"),
        () => fetchAll<RepresentativeSpecRecord>("variety_representative_specs"),
        () => fetchAll<SearchKeywordRecord>("variety_search_keywords"),
        () =>
          readPages((from, to) =>
            client
              .from("search_volume_snapshots")
              .select("*")
              .order("collected_date_kst", { ascending: false })
              .order("id", { ascending: false })
              .range(from, to),
          ),
        () =>
          readPages((from, to) =>
            client
              .from("product_variety_matches")
              .select("product_id, variety_id")
              .eq("is_active", true)
              .eq("validation_state", "auto_ready")
              .order("id")
              .range(from, to),
          ),
        () =>
          readPages((from, to) =>
            client
              .from("products")
              .select(
                "id, retailer_id, current_status, is_gift_set, quality_tier, package_spec_key, package_spec_label",
              )
              .order("id")
              .range(from, to),
          ),
        () => withRetry(() => client.from("retailers").select("id, retailer_group")),
        () =>
          readPages((from, to) =>
            client
              .from("price_history")
              .select(
                "product_id, observed_date_kst, effective_public_price_krw, price_per_100g_krw, price_type",
              )
              .order("observed_date_kst", { ascending: false })
              .order("id")
              .range(from, to),
          ),
        () =>
          withRetry(() =>
            client.from("news_articles").select("*").order("published_at", { ascending: false }).limit(20),
          ),
      ] as const,
      3,
    );

    if (catRes.error || varRes.error || retailerRes.error || newsRes.error) {
      console.error("[getCatalogData] query error returned", {
        categories: Boolean(catRes.error),
        varieties: Boolean(varRes.error),
        retailers: Boolean(retailerRes.error),
        news: Boolean(newsRes.error),
      });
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
    const seasons = seasonRes.data.map((row) => ({ ...row, notes: publicNote(row.notes) }));
    const aliases = (aliasRes.data as VarietyAlias[]) ?? [];
    const repSpecs = repSpecRes.data.map((spec) => ({
      ...spec,
      package_spec_label: publicSpecLabel(spec.package_spec_label) ?? "규격 미확인",
    }));
    const keywords = (kwRes.data as SearchKeywordRecord[]) ?? [];
    const volumeRows = (volRes.data as SearchVolumeSnapshotRecord[]) ?? [];
    const rawVarieties = varRes.data.map((v) => ({
      ...v,
      diff_from_common: publicNote(v.diff_from_common),
      hero_image_path: visibleImage(v.slug, v.hero_image_path),
    }));

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const brandMap = new Map(brands.map((b) => [b.id, b]));
    const specMap = new Map(repSpecs.map((s) => [s.variety_id, s]));

    const latestVolByVariety = rankVolumes(
      volumeRows,
      new Map(rawVarieties.map((v) => [v.id, v.category_id])),
    );

    // 품종별 최신 판매 중 상품가(소비자 유통 표본 vs 공공기관 평균 소매가 엄격 분리)
    const retailerGroupMap = new Map<number, string>();
    for (const r of retailerRes.data ?? []) {
      retailerGroupMap.set(Number(r.id), String(r.retailer_group ?? "unknown"));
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
      const group = retailerGroupMap.get(Number(p.retailer_id)) ?? "unknown";
      const isPublic = group === "public_retail_avg";
      prodMap.set(Number(p.id), {
        retailer_group: group,
        current_status: String(p.current_status),
        is_gift_set: Boolean(p.is_gift_set),
        quality_tier: String(p.quality_tier ?? "standard"),
        package_spec_key: observedSpecKey(p.package_spec_key ?? null, isPublic),
        package_spec_label: publicSpecLabel(p.package_spec_label, isPublic),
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
      const group = prodMap.get(pid)?.retailer_group;
      if (!group || group === "unknown" || group !== h.price_type) continue;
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
      const pids = (prodIdsByVariety.get(v.id) ?? []).sort((a, b) => a - b);

      const repOffers: Array<{ price: number; per100g: number | null; observed_date_kst: string }> = [];
      const activePer100gStandard: Array<{ val: number; observed_date_kst: string }> = [];
      const activePer100gFallback: Array<{ val: number; observed_date_kst: string }> = [];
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
        if (p.retailer_group === "wholesale_market" || p.current_status !== "in_stock") continue;
        if (p.retailer_group === "public_retail_avg") {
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
        activeOfferCount += 1;
        if (!p.is_gift_set && p.quality_tier !== "gift") {
          if (
            p.quality_tier !== "home_ugly" &&
            (!repSpec || p.package_spec_key === repSpec.package_spec_key)
          ) {
            repOffers.push({
              price: lp.effective_public_price_krw,
              per100g: lp.price_per_100g_krw,
              observed_date_kst: lp.observed_date_kst,
            });
          }
          if (lp.price_per_100g_krw) {
            if (p.quality_tier === "home_ugly") {
              activePer100gFallback.push({
                val: lp.price_per_100g_krw,
                observed_date_kst: lp.observed_date_kst,
              });
            } else {
              activePer100gStandard.push({
                val: lp.price_per_100g_krw,
                observed_date_kst: lp.observed_date_kst,
              });
            }
          }
        }
      }
      // 카드 총액과 100g당 단가가 서로 다른 규격 상품에서 섞이지 않도록 대표 규격 최근 관측 최저가 상품 기준으로 정렬
      const recentRepOffers = selectRecentOffers(repOffers, 7).sort(
        (a, b) =>
          a.price - b.price ||
          (a.per100g ?? Number.MAX_SAFE_INTEGER) - (b.per100g ?? Number.MAX_SAFE_INTEGER),
      );
      const bestRepOffer = recentRepOffers[0] ?? null;
      const fallbackPer100g = selectRecentOffers(
        activePer100gStandard.length > 0 ? activePer100gStandard : activePer100gFallback,
        7,
      ).map((x) => x.val);

      return {
        ...v,
        category: catMap.get(v.category_id) ?? null,
        brand: v.brand_id ? (brandMap.get(v.brand_id) ?? null) : null,
        seasons: vSeasons,
        aliases: aliases.filter((a) => a.variety_id === v.id),
        representative_spec: repSpec,
        search_keywords: keywords.filter((k) => k.variety_id === v.id),
        latest_search_volume: latestVolByVariety.get(v.id) ?? null,
        min_in_stock_price_krw: bestRepOffer ? bestRepOffer.price : null,
        min_in_stock_per_100g_krw: bestRepOffer
          ? bestRepOffer.per100g
          : fallbackPer100g.length > 0
            ? Math.min(...fallbackPer100g)
            : null,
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
      recentNews: publicNews((newsRes.data as NewsArticleRecord[]) ?? []),
      latestSearchCollectedDate,
      currentMonthKst,
    };
  } catch (err) {
    console.error(
      "[getCatalogData] backend load failed:",
      err instanceof Error ? err.name : "unknown_error",
    );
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
  if (!catalog.connected) throw new Error("도감 조회 실패");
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
  const [relRes, evRes, specHistRes, matchRes, newsRelRes, retailersRes, volHistRes, trendRes] =
    await runLimited(
      [
        () => withRetry(() => client.from("variety_relationships").select("*").eq("variety_id", variety.id)),
        () =>
          withRetry(() =>
            client
              .from("source_evidence")
              .select("*")
              .in("entity_type", ["fruit_variety", "variety"])
              .eq("entity_id", variety.id),
          ),
        () =>
          withRetry(() =>
            client
              .from("variety_spec_history")
              .select("id, previous_spec_label, new_spec_label, changed_at")
              .eq("variety_id", variety.id)
              .order("changed_at", { ascending: false })
              .limit(5),
          ),
        () =>
          withRetry(() =>
            client
              .from("product_variety_matches")
              .select("product_id")
              .eq("variety_id", variety.id)
              .eq("is_active", true)
              .eq("validation_state", "auto_ready"),
          ),
        () => withRetry(() => client.from("news_variety_relations").select("article_id").eq("variety_id", variety.id)),
        () => withRetry(() => client.from("retailers").select("id, retailer_group")),
        () =>
          readPages((from, to) =>
            client
              .from("search_volume_snapshots")
              .select("*")
              .eq("variety_id", variety.id)
              .order("collected_date_kst")
              .order("id")
              .range(from, to),
          ),
        () =>
          readPages((from, to) =>
            client
              .from("search_trend_series")
              .select("*")
              .eq("variety_id", variety.id)
              .order("period_date")
              .order("id")
              .range(from, to),
          ),
      ] as const,
      3,
    );

  if ([relRes, evRes, specHistRes, matchRes, newsRelRes, retailersRes].some((r) => r.error)) {
    throw new Error("품종 상세 조회 실패");
  }
  const retailerMap = new Map(
    (retailersRes.data ?? []).map((r) => [Number(r.id), String(r.retailer_group)]),
  );

  const productIds = (matchRes.data ?? []).map((m) => Number(m.product_id));
  const offers: PriceOfferView[] = [];
  const priceSeries: PriceHistoryPoint[] = [];

  if (productIds.length > 0) {
    const [prodRes, histRes] = await runLimited(
      [
        () =>
          withRetry(() =>
            client
              .from("products")
              .select(
                "id, retailer_id, raw_package_unit, standard_package_unit, package_spec_key, package_spec_label, size_grade, quality_tier, is_gift_set, total_weight_grams, weight_grams, fruit_count, quantity_count, current_status",
              )
              .in("id", productIds),
          ),
        () =>
          readPages((from, to) =>
            client
              .from("price_history")
              .select(
                "id, product_id, observed_date_kst, regular_price_krw, sale_price_krw, effective_public_price_krw, price_per_100g_krw, price_per_1kg_krw, price_per_unit_krw, is_member_only_price, has_card_or_coupon_discount, shipping_fee_included, base_shipping_fee_krw, free_shipping_threshold_krw, min_order_quantity, shipping_known, total_price_with_shipping_krw, price_type, package_spec_key, package_spec_label, quality_tier",
              )
              .in("product_id", productIds)
              .order("observed_date_kst")
              .order("id")
              .range(from, to),
          ),
      ] as const,
      2,
    );
    if (prodRes.error) throw new Error("가격 조회 실패");

    const products = prodRes.data ?? [];
    const history = histRes.data ?? [];

    for (const p of products) {
      const pid = Number(p.id);
      const group = retailerMap.get(Number(p.retailer_id));
      if (!group || group === "wholesale_market") continue;
      const isPublic = group === "public_retail_avg";
      const pHist = history.filter((h) => Number(h.product_id) === pid && h.price_type === group);
      if (p.current_status !== "in_stock" && pHist.length) {
        // 이전 수집기의 품절일 가격도 공개 통계에서 제외한다.
        const row = pHist.at(-1)!;
        pHist[pHist.length - 1] = {
          ...row,
          effective_public_price_krw: null,
          price_per_100g_krw: null,
          price_per_1kg_krw: null,
          price_per_unit_krw: null,
          total_price_with_shipping_krw: null,
        };
      }
      const latest = pHist.length > 0 ? pHist[pHist.length - 1] : null;

      offers.push({
        product_id: pid,
        is_public: isPublic,
        raw_package_unit: publicNote(p.raw_package_unit),
        standard_package_unit: p.standard_package_unit ? String(p.standard_package_unit) : null,
        package_spec_key: observedSpecKey(p.package_spec_key ?? null, isPublic),
        package_spec_label: publicSpecLabel(p.package_spec_label, isPublic),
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
        min_order_quantity: latest?.min_order_quantity ? Number(latest.min_order_quantity) : 1,
        shipping_known: Boolean(latest?.shipping_known),
        total_price_with_shipping_krw: latest?.total_price_with_shipping_krw
          ? Number(latest.total_price_with_shipping_krw)
          : null,
      });

      for (const h of pHist) {
        if (h.effective_public_price_krw && Number(h.effective_public_price_krw) >= 100) {
          priceSeries.push({
            observed_date_kst: String(h.observed_date_kst),
            product_id: pid,
            is_public: isPublic,
            package_spec_key: observedSpecKey(h.package_spec_key ?? p.package_spec_key ?? null, isPublic),
            package_spec_label: publicSpecLabel(h.package_spec_label ?? p.package_spec_label, isPublic),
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
    const newsRes = await withRetry(() =>
      client
        .from("news_articles")
        .select("*")
        .in("id", articleIds)
        .order("published_at", { ascending: false }),
    );
    if (newsRes.error) throw new Error("뉴스 조회 실패");
    news = publicNews((newsRes.data as NewsArticleRecord[]) ?? []);
  }

  const volHist = (volHistRes.data as SearchVolumeSnapshotRecord[]).map(normalizeVolume);
  const latest = variety.latest_search_volume;
  if (latest && latest.id === volHist.at(-1)?.id) volHist[volHist.length - 1] = latest;

  // 사진 교체 마이그레이션은 두 종류의 엔터티 표기를 사용한다. 현재 사진의 마지막 근거만 노출한다.
  const evidence = ((evRes.data ?? []) as SourceEvidenceRecord[]).sort((a, b) => a.id - b.id);
  const photo = evidence.findLast((e) => e.field_name === "hero_image_path");
  return {
    variety,
    relationships: (relRes.data as VarietyRelationship[]) ?? [],
    evidences: evidence.filter(
      (e) =>
        (e.field_name !== "hero_image_path" || (variety.hero_image_path && e === photo)) &&
        (isReferenceUrl(e.evidence_url) || (e === photo && variety.hero_image_is_ai_generated)),
    ),
    specHistory: ((specHistRes.data as SpecHistoryRecord[]) ?? []).map((item) => ({
      ...item,
      previous_spec_label: publicSpecLabel(item.previous_spec_label),
      new_spec_label: publicSpecLabel(item.new_spec_label) ?? "규격 미확인",
      reason: item.previous_spec_label ? "규격 변경" : "초기 선정",
    })),
    offers,
    priceSeries,
    searchVolumeHistory: volHist,
    searchTrendSeries: (trendRes.data as SearchTrendPointRecord[]) ?? [],
    news,
  };
}

export async function getDataLabSnapshot() {
  const now = Date.now();
  if (dataLabCache && dataLabCache.expiresAt > now) {
    return dataLabCache.value;
  }
  if (dataLabInflight) {
    return dataLabInflight;
  }

  const promise = loadDataLabSnapshot()
    .then((result) => {
      dataLabCache = { expiresAt: Date.now() + DATA_CACHE_TTL_MS, value: result };
      return result;
    })
    .finally(() => {
      if (dataLabInflight === promise) {
        dataLabInflight = null;
      }
    });

  dataLabInflight = promise;
  return promise;
}

async function loadDataLabSnapshot() {
  const client = createPublicBackendClient();
  const runBaseColumns =
    "id,run_key,job_code,execution_mode,agent_model,started_at,finished_at,duration_seconds,status,validation_passed_count,validation_failed_count,new_products_count,new_prices_count,new_news_count,new_candidates_count,public_api_count,public_dataset_count,ai_search_count,ai_match_count,rule_handled_count";
  const loadRuns = async () => {
    try {
      return await readPages((from, to) =>
        client
          .from("collection_runs")
          .select(`${runBaseColumns},sources_visited_count,search_queries_count`)
          .order("started_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      );
    } catch {
      return await readPages((from, to) =>
        client
          .from("collection_runs")
          .select(runBaseColumns)
          .order("started_at", { ascending: false })
          .order("id", { ascending: false })
          .range(from, to),
      );
    }
  };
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
    pricesListRes,
    matchesListRes,
    sourcesRes,
    runsRes,
    jobsRes,
    errorsRes,
    evalsRes,
  ] = await runLimited(
    [
      () => withRetry(() => client.from("fruit_categories").select("id", { count: "exact", head: true })),
      () => withRetry(() => client.from("fruit_varieties").select("id", { count: "exact", head: true })),
      () =>
        readPages((from, to) =>
          client
            .from("fruit_varieties")
            .select("slug, hero_image_path, hero_image_is_ai_generated")
            .not("hero_image_path", "is", null)
            .order("id")
            .range(from, to),
        ),
      () => withRetry(() => client.from("products").select("id", { count: "exact", head: true })),
      () => withRetry(() => client.from("price_history").select("id", { count: "exact", head: true })),
      () => withRetry(() => client.from("news_articles").select("id", { count: "exact", head: true })),
      () => withRetry(() => client.from("variety_representative_specs").select("id", { count: "exact", head: true })),
      () => withRetry(() => client.from("variety_search_keywords").select("id", { count: "exact", head: true })),
      () =>
        readPages((from, to) =>
          client
            .from("search_volume_snapshots")
            .select(
              "variety_id, collected_date_kst, collection_status, total_monthly_volume, target_period_label, pc_monthly_volume, mobile_monthly_volume, is_below_threshold",
            )
            .order("collected_date_kst", { ascending: false })
            .order("id", { ascending: false })
            .range(from, to),
        ),
      () => withRetry(() => client.from("search_trend_series").select("id", { count: "exact", head: true })),
      () =>
        readPages((from, to) =>
          client
            .from("price_history")
            .select("product_id, effective_public_price_krw, price_type")
            .order("id")
            .range(from, to),
        ),
      () =>
        readPages((from, to) =>
          client
            .from("product_variety_matches")
            .select("variety_id, product_id")
            .eq("is_active", true)
            .eq("validation_state", "auto_ready")
            .order("id")
            .range(from, to),
        ),
      () => withRetry(() => client.from("data_sources").select("*").order("id", { ascending: true })),
      loadRuns,
      () =>
        withRetry(() =>
          client
            .from("collection_job_state")
            .select(
              "id, job_code, automation_name, display_name, interval_days, model_name, last_run_at, last_success_at, next_due_at, last_status",
            )
            .order("id", { ascending: true }),
        ),
      () =>
        withRetry(() =>
          client
            .from("collection_errors")
            .select("id, stage, error_code, occurred_at")
            .order("occurred_at", { ascending: false })
            .limit(12),
        ),
      () =>
        withRetry(() =>
          client.from("ai_evaluations").select("*").order("evaluated_at", { ascending: false }).limit(3),
        ),
    ] as const,
    3,
  );

  if (
    [
      catRes,
      varRes,
      prodCountRes,
      priceCountRes,
      newsRes,
      repSpecsRes,
      kwCountRes,
      trendCountRes,
      sourcesRes,
      jobsRes,
      errorsRes,
      evalsRes,
    ].some((r) => r.error)
  ) {
    console.error("[getDataLabSnapshot] backend query error returned");
    throw new Error("운영 지표 조회 실패");
  }
  const runs = (runsRes.data as CollectionRunRecord[]) ?? [];
  const jobs = (jobsRes.data as CollectionJobStateRecord[]) ?? [];
  const totalCandidatesLogged = runs.reduce((acc, r) => acc + (r.new_candidates_count ?? 0), 0);
  const completedRuns = runs.filter((r) => r.status !== "running");
  const successfulRuns = completedRuns.filter((r) => r.status === "success");
  const successRate =
    completedRuns.length > 0 ? Math.round((successfulRuns.length / completedRuns.length) * 100) : null;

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

  const volRows = (volRowsRes.data as SearchVolumeSnapshotRecord[]).map(normalizeVolume);
  const latest = new Map<number, SearchVolumeSnapshotRecord>();
  for (const row of volRows) if (!latest.has(row.variety_id)) latest.set(row.variety_id, row);
  const latestRows = [...latest.values()];
  const exact = latestRows.filter((row) => row.total_monthly_volume !== null).length;
  const below = latestRows.filter((row) => row.is_below_threshold).length;
  const partial = latestRows.filter(
    (row) =>
      row.total_monthly_volume === null &&
      (row.pc_monthly_volume !== null || row.mobile_monthly_volume !== null),
  ).length;
  const searchVarietiesWithVolume = exact + below + partial;
  const lastSearchCollectedDate = volRows[0]?.collected_date_kst ?? null;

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

  const pricedProductIds = new Set(
    pricesListRes.data
      .filter((p) => p.effective_public_price_krw != null && p.price_type !== "wholesale_market")
      .map((p) => Number(p.product_id)),
  );
  const pricedVarietiesCount = new Set(
    (matchesListRes.data ?? [])
      .filter((m) => pricedProductIds.has(Number(m.product_id)))
      .map((m) => Number(m.variety_id)),
  ).size;
  const totalVarCount = varRes.count ?? 0;
  const shown = photoVarRes.data.filter((row) => visibleImage(row.slug, row.hero_image_path));
  const photoVarCount = shown.filter((row) => !row.hero_image_is_ai_generated).length;
  const photoCoveragePct = totalVarCount > 0 ? Math.round((photoVarCount / totalVarCount) * 100) : 0;

  return {
    counts: {
      categories: catRes.count ?? 0,
      varieties: totalVarCount,
      photoVarieties: photoVarCount,
      photoCoveragePct,
      aiImages: shown.length - photoVarCount,
      heldImages: photoVarRes.data.length - shown.length,
      publicPrices: pricesListRes.data.filter((p) => p.price_type === "public_retail_avg").length,
      validPrices: pricesListRes.data.filter((p) => p.effective_public_price_krw !== null).length,
      partialRuns: completedRuns.filter((r) => r.status === "partial_success").length,
      completedRuns: completedRuns.length,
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
      exact,
      partial,
      below,
      lastCollectedDate: lastSearchCollectedDate,
      nextDueAt: jobs.find((j) => j.job_code === "fruit_discovery")?.next_due_at ?? null,
    },

    methodTotals,
    cumulativeSeries,
    successRate,
    lastRun: runs[0] ?? null,
    lastSuccessRun: successfulRuns[0] ?? null,
    jobs,
    runs: runs.slice(0, 20),
    errors: (errorsRes.data as CollectionErrorRecord[]) ?? [],
    sources: (sourcesRes.data as DataSourceRecord[]).filter(
      (s) => s.source_type !== "retailer" && !mentionsSeller(s.name) && isReferenceUrl(s.base_url),
    ),
    evaluations: evalsRes.data ?? [],
  };
}
