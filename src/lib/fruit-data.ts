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
  product_name: string;
  product_url: string;
  channel_type: string;
  weight_grams: number | null;
  quantity_count: number | null;
  current_status: string;
  observed_date_kst: string | null;
  regular_price_krw: number | null;
  sale_price_krw: number | null;
  effective_public_price_krw: number | null;
  price_per_100g_krw: number | null;
  price_per_unit_krw: number | null;
  discount_condition: string | null;
  is_member_only_price: boolean;
}

export interface PricePoint {
  observed_date_kst: string;
  effective_public_price_krw: number;
  price_per_100g_krw: number | null;
  retailer_name: string;
}

export interface CollectionRunRecord {
  id: number;
  run_key: string;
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

/**
 * 전체 공개 품종과 분류·브랜드·시즌·별칭 정보를 조합하여 반환한다.
 */
export async function getCatalogData(): Promise<{
  connected: boolean;
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
  recentNews: NewsArticleRecord[];
  currentMonthKst: number;
}> {
  const currentMonthKst = getCurrentKstMonth();
  try {
    const client = createPublicBackendClient();
    const [catRes, brandRes, varRes, seasonRes, aliasRes, newsRes] =
      await Promise.all([
        client.from("fruit_categories").select("*").order("id", { ascending: true }),
        client.from("brands").select("*").order("id", { ascending: true }),
        client.from("fruit_varieties").select("*").order("id", { ascending: true }),
        client.from("seasonality").select("*"),
        client.from("variety_aliases").select("*"),
        client
          .from("news_articles")
          .select("*")
          .order("published_at", { ascending: false })
          .limit(6),
      ]);

    if (catRes.error || varRes.error) {
      return {
        connected: false,
        categories: [],
        varieties: [],
        recentNews: [],
        currentMonthKst,
      };
    }

    const categories = (catRes.data as FruitCategory[]) ?? [];
    const brands = (brandRes.data as BrandRecord[]) ?? [];
    const seasons = (seasonRes.data as SeasonalityRecord[]) ?? [];
    const aliases = (aliasRes.data as VarietyAlias[]) ?? [];
    const rawVarieties = (varRes.data as FruitVariety[]) ?? [];

    const catMap = new Map(categories.map((c) => [c.id, c]));
    const brandMap = new Map(brands.map((b) => [b.id, b]));

    const varieties: EnrichedVariety[] = rawVarieties.map((v) => {
      const vSeasons = seasons.filter((s) => s.variety_id === v.id);
      const inSeason = vSeasons.some(
        (s) =>
          s.season_type === "korea_retail_sale" &&
          isMonthInRange(currentMonthKst, s.start_month, s.end_month),
      );
      return {
        ...v,
        category: catMap.get(v.category_id) ?? null,
        brand: v.brand_id ? (brandMap.get(v.brand_id) ?? null) : null,
        seasons: vSeasons,
        aliases: aliases.filter((a) => a.variety_id === v.id),
        is_in_korea_season_now: inSeason,
      };
    });

    return {
      connected: true,
      categories,
      varieties,
      recentNews: (newsRes.data as NewsArticleRecord[]) ?? [],
      currentMonthKst,
    };
  } catch {
    return {
      connected: false,
      categories: [],
      varieties: [],
      recentNews: [],
      currentMonthKst,
    };
  }
}

/**
 * 단일 품종 상세 데이터(교배 관계, 출처 근거, 판매처별 최신 가격, 과거 가격 시계열, 관련 뉴스) 조회
 */
export async function getVarietyDetail(slug: string): Promise<{
  variety: EnrichedVariety | null;
  relationships: VarietyRelationship[];
  evidences: SourceEvidenceRecord[];
  offers: PriceOfferView[];
  priceSeries: PricePoint[];
  news: NewsArticleRecord[];
}> {
  const catalog = await getCatalogData();
  const variety = catalog.varieties.find((v) => v.slug === slug) ?? null;
  if (!variety) {
    return {
      variety: null,
      relationships: [],
      evidences: [],
      offers: [],
      priceSeries: [],
      news: [],
    };
  }

  const client = createPublicBackendClient();
  const [relRes, evRes, matchRes, newsRelRes, retailersRes] = await Promise.all([
    client.from("variety_relationships").select("*").eq("variety_id", variety.id),
    client
      .from("source_evidence")
      .select("*")
      .eq("entity_type", "fruit_variety")
      .eq("entity_id", variety.id),
    client
      .from("product_variety_matches")
      .select("product_id")
      .eq("variety_id", variety.id)
      .eq("is_active", true),
    client.from("news_variety_relations").select("article_id").eq("variety_id", variety.id),
    client.from("retailers").select("id, retailer_code, name_ko"),
  ]);

  const retailerMap = new Map<number, { code: string; name: string }>();
  for (const r of retailersRes.data ?? []) {
    retailerMap.set(Number(r.id), {
      code: String(r.retailer_code),
      name: String(r.name_ko),
    });
  }

  const productIds = (matchRes.data ?? []).map((m) => Number(m.product_id));
  const offers: PriceOfferView[] = [];
  const priceSeries: PricePoint[] = [];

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
      };
      const pHist = history.filter((h) => Number(h.product_id) === pid);
      const latest = pHist.length > 0 ? pHist[pHist.length - 1] : null;

      offers.push({
        product_id: pid,
        retailer_name: ret.name,
        retailer_code: ret.code,
        product_name: String(p.product_name),
        product_url: String(p.product_url),
        channel_type: String(p.channel_type),
        weight_grams: p.weight_grams ? Number(p.weight_grams) : null,
        quantity_count: p.quantity_count ? Number(p.quantity_count) : null,
        current_status: String(p.current_status),
        observed_date_kst: latest ? String(latest.observed_date_kst) : null,
        regular_price_krw: latest?.regular_price_krw ? Number(latest.regular_price_krw) : null,
        sale_price_krw: latest?.sale_price_krw ? Number(latest.sale_price_krw) : null,
        effective_public_price_krw: latest?.effective_public_price_krw
          ? Number(latest.effective_public_price_krw)
          : null,
        price_per_100g_krw: latest?.price_per_100g_krw ? Number(latest.price_per_100g_krw) : null,
        price_per_unit_krw: latest?.price_per_unit_krw ? Number(latest.price_per_unit_krw) : null,
        discount_condition: latest?.discount_condition ? String(latest.discount_condition) : null,
        is_member_only_price: Boolean(latest?.is_member_only_price),
      });

      for (const h of pHist) {
        if (h.effective_public_price_krw) {
          priceSeries.push({
            observed_date_kst: String(h.observed_date_kst),
            effective_public_price_krw: Number(h.effective_public_price_krw),
            price_per_100g_krw: h.price_per_100g_krw ? Number(h.price_per_100g_krw) : null,
            retailer_name: ret.name,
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

  return {
    variety,
    relationships: (relRes.data as VarietyRelationship[]) ?? [],
    evidences: (evRes.data as SourceEvidenceRecord[]) ?? [],
    offers,
    priceSeries,
    news,
  };
}

/**
 * Data Lab 공개 기술·운영 대시보드 데이터 조회 (실제 DB 기반, 민감 정보 배제)
 */
export async function getDataLabSnapshot() {
  const client = createPublicBackendClient();
  const [
    catRes,
    varRes,
    prodRes,
    priceRes,
    newsRes,
    sourcesRes,
    runsRes,
    errorsRes,
    evalsRes,
  ] = await Promise.all([
    client.from("fruit_categories").select("*", { count: "exact", head: true }),
    client.from("fruit_varieties").select("*", { count: "exact", head: true }),
    client.from("products").select("*", { count: "exact", head: true }),
    client.from("price_history").select("*", { count: "exact", head: true }),
    client.from("news_articles").select("*", { count: "exact", head: true }),
    client.from("data_sources").select("*").order("id", { ascending: true }),
    client
      .from("collection_runs")
      .select("*")
      .order("started_at", { ascending: false })
      .limit(14),
    client
      .from("collection_errors")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(10),
    client
      .from("ai_evaluations")
      .select("*")
      .order("evaluated_at", { ascending: false })
      .limit(3),
  ]);

  const runs = (runsRes.data as CollectionRunRecord[]) ?? [];
  const totalCandidatesLogged = runs.reduce((acc, r) => acc + (r.new_candidates_count ?? 0), 0);
  const completedRuns = runs.filter((r) => r.status !== "running");
  const successfulRuns = completedRuns.filter(
    (r) => r.status === "success" || r.status === "partial_success",
  );
  const successRate =
    completedRuns.length > 0
      ? Math.round((successfulRuns.length / completedRuns.length) * 100)
      : null;

  return {
    counts: {
      categories: catRes.count ?? 0,
      varieties: varRes.count ?? 0,
      products: prodRes.count ?? 0,
      prices: priceRes.count ?? 0,
      news: newsRes.count ?? 0,
      recentCandidates: totalCandidatesLogged,
    },
    successRate,
    lastRun: runs[0] ?? null,
    lastSuccessRun: successfulRuns[0] ?? null,
    runs,
    errors: (errorsRes.data as CollectionErrorRecord[]) ?? [],
    sources: (sourcesRes.data as DataSourceRecord[]) ?? [],
    evaluations: evalsRes.data ?? [],
  };
}
