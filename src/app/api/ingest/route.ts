import { createHash } from "node:crypto";
import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import schema from "../../../../agents/OUTPUT_SCHEMA.json";
import { kstDate } from "@/lib/observations";
import { invalidateFruitDataCache } from "@/lib/fruit-data";
import { isReferenceUrl } from "@/lib/public-display";
import { NextResponse } from "next/server";
import {
  createServerAdminClient,
  extractBearerToken,
  verifyIngestBearerToken,
} from "@/lib/amplify-backend";
import {
  consumeRateLimit,
  hashPrincipalKey,
  isRateLimited,
  parsePositiveIntEnv,
  rateLimitHeaders,
  resolveClientIp,
} from "@/lib/rate-limit";
import {
  computeUnitPrices,
  normalizePackageSpec,
  selectRepresentativeSpec,
  type ProductSpecCandidate,
} from "@/lib/packaging";

export const dynamic = "force-dynamic";

const INGEST_WINDOW_MS = 60_000;

const PROCESSED_KEYWORDS = [
  "주스",
  "쥬스",
  "에이드",
  "잼",
  "젤리",
  "스무디",
  "시럽",
  "퓨레",
  "건조",
  "말랭이",
  "동결건조",
  "아이스크림",
  "요거트",
  "캔디",
  "사탕",
  "타르트",
  "케이크",
  "음료",
  "농축액",
  "분말",
  "통조림",
  "냉동",
  "착즙",
  "과일청",
  "과일칩",
];
const PROCESSED_REGEXES = [
  /(?:딸기|키위|사과|복숭아|포도|감귤|레드향|과일|수제)청(?![가-힣])/,
  /(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)맛(?![가-힣])/,
  /(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)향(?![가-힣])/,
  /(?:사과|딸기|키위|과일)칩(?![가-힣])/,
];
const PROTECTED_VARIETY_TERMS = ["레드향", "천혜향", "황금향", "매향", "설향", "죽향", "아리향"];

const ALLOWED_RETAILERS = new Set([
  "ssg",
  "emart",
  "traders",
  "shinsegae",
  "lotteon_mart",
  "lotteon_dept",
  "homeplus",
  "thehyundai",
  "tohome",
  "costco",
  "kurly",
  "oasis",
  "coupang",
  "naver_shopping",
  "gmarket",
  "elevenst",
  "envy_official",
  "farm_direct_mall",
  "kamis_retail",
  "at_wholesale",
  "other_official",
]);

const ALLOWED_AVAILABILITY = new Set([
  "in_stock",
  "sold_out",
  "discontinued",
  "fetch_failed",
  "unverified",
]);

const ALLOWED_CANDIDATE_STATES = new Set(["needs_review", "conflict", "rejected"]);

const ALLOWED_COLLECTION_METHODS = new Set([
  "public_api",
  "public_dataset",
  "ai_web_research",
  "rule_parser",
]);

function isProcessedFood(name: string): boolean {
  const compact = name.normalize("NFKC").replace(/[\s\u200B-\u200D\uFEFF]+/g, "");
  if (/(사과|배|포도|귤|복숭아|딸기|레드향)즙|레드향청|과일칩/.test(compact)) return true;
  let masked = compact;
  for (const term of PROTECTED_VARIETY_TERMS) {
    masked = masked.replaceAll(term, "");
  }
  if (PROCESSED_KEYWORDS.some((kw) => masked.includes(kw))) {
    return true;
  }
  return PROCESSED_REGEXES.some((re) => re.test(masked));
}

function isValidHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !value.trim()) return false;
  try {
    const parsed = new URL(value);
    return (
      !parsed.username &&
      !parsed.password &&
      (parsed.protocol === "http:" || parsed.protocol === "https:")
    );
  } catch {
    return false;
  }
}

const validate = addFormats(new Ajv2020({ strict: false })).compile<IngestPayload>(schema);

// 응답 메시지는 내부 DB 오류나 원문을 포함하지 않는다.
async function checked<T extends { error: unknown }>(query: PromiseLike<T>): Promise<T> {
  const result = await query;
  if (result.error) throw new Error("저장소 처리 실패");
  return result;
}

interface IngestPayload {
  variety_updates?: unknown[];
  schema_version?: string;
  run_metadata?: {
    run_key?: string;
    job_code?: string;
    execution_mode?: string;
    started_at?: string;
    finished_at?: string;
    timezone?: string;
    target_date_kst?: string;
    agent_model?: string | null;
    stats_override?: {
      public_api_count?: number;
      public_dataset_count?: number;
      ai_search_count?: number;
      ai_match_count?: number;
      rule_handled_count?: number;
    };
  };
  search_queries?: unknown[];
  sources_visited?: unknown[];
  price_observations?: Array<{
    retailer_code: string;
    external_product_id: string;
    product_name: string;
    product_url: string;
    channel_type: "online" | "offline";
    origin_country?: string | null;
    origin_region?: string | null;
    brand_name?: string | null;
    platform_name?: string | null;
    seller_name?: string | null;
    raw_package_unit?: string | null;
    standard_package_unit?: string | null;
    package_count?: number | null;
    weight_grams?: number | null;
    unit_weight_grams?: number | null;
    quantity_count?: number | null;
    size_grade?: string | null;
    quality_tier?: string | null;
    is_gift_set?: boolean;
    regular_price_krw?: number | null;
    sale_price_krw?: number | null;
    discount_condition?: string | null;
    is_member_only_price?: boolean;
    has_card_or_coupon_discount?: boolean;
    shipping_fee_included?: boolean | null;
    base_shipping_fee_krw?: number | null;
    free_shipping_threshold_krw?: number | null;
    extra_shipping_note?: string | null;
    min_order_quantity?: number | null;
    availability_status: string;
    observed_at: string;
    observed_date_kst?: string;
    collection_method?: string;
    match_decision?: {
      matched_variety_slug?: string | null;
      match_method?: "rule_exact" | "ai_agent" | "human_verified";
      validation_state?: string;
      basis?: string;
    };
    evidence_url: string;
  }>;
  news_items?: Array<{
    title: string;
    publisher: string;
    source_url: string;
    published_at: string;
    article_type: string;
    summary_ko: string;
    related_variety_slugs?: string[];
    contains_new_variety?: boolean;
  }>;
  discovery_candidates?: Array<{
    fruit_category_name: string;
    candidate_name_ko: string;
    official_cultivar_name?: string | null;
    name_en?: string | null;
    brand_name?: string | null;
    origin_country?: string | null;
    korea_launch_status?: string;
    korea_first_release_date?: string | null;
    korea_distribution_evidence: string;
    evidence_urls: string[];
    validation_state: string;
  }>;
  errors?: Array<{
    stage: string;
    target: string;
    error_code: string;
    message: string;
  }>;
  search_volume_snapshots?: Array<{
    variety_slug: string;
    collected_date_kst: string;
    target_period_label: string;
    keywords_used: string[];
    pc_monthly_volume?: number | null;
    mobile_monthly_volume?: number | null;
    is_below_threshold?: boolean;
    source_name?: string;
    collection_status?: "success" | "below_threshold" | "unverified" | "failed";
  }>;
  search_trend_series?: Array<{
    variety_slug: string;
    period_date: string;
    time_unit: "date" | "week" | "month";
    raw_relative_index: number;
    anchor_variety_slug?: string | null;
    anchor_normalized_index?: number | null;
    batch_key: string;
    source_name?: string;
  }>;
}

/**
 * POST /api/ingest
 * - Bearer 토큰 인증(INGEST_API_TOKEN) + 서버측 AWS IAM SigV4(service_role) 쓰기 전용 게이트웨이
 * - 포장 규격 표준화, 선물세트 구분, 100g/1kg/개당 결정론적 환산, 품절 0원 저장 차단
 * - 적재 후 영향받은 품종의 대표 판매 규격 자동 재선정 및 변경 이력 기록
 * - collection_job_state의 마지막 실행/성공 일시 및 다음 예정일(3일/7일/30일) 자동 갱신
 */
export async function POST(request: Request) {
  const clientIp = resolveClientIp(request);
  const authFailLimit = parsePositiveIntEnv("INGEST_AUTH_FAIL_RATE_LIMIT_PER_MIN", 10, 1, 100);
  const authFailKey = `ingest:auth_fail:${clientIp}`;
  const preAuthCheck = isRateLimited(authFailKey, authFailLimit);
  if (!preAuthCheck.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rateLimitHeaders(preAuthCheck), "Cache-Control": "no-store" } },
    );
  }

  const authHeader = request.headers.get("authorization");
  if (!verifyIngestBearerToken(authHeader)) {
    const failDecision = consumeRateLimit(authFailKey, authFailLimit, INGEST_WINDOW_MS);
    if (!failDecision.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED" },
        { status: 429, headers: { ...rateLimitHeaders(failDecision), "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { error: "UNAUTHORIZED" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const callerToken = extractBearerToken(authHeader) ?? "";
  const tokenHash = hashPrincipalKey(callerToken);
  const callerLimit = parsePositiveIntEnv("INGEST_RATE_LIMIT_PER_MIN", 20, 1, 300);
  const tokenGlobalLimit = parsePositiveIntEnv(
    "INGEST_TOKEN_RATE_LIMIT_PER_MIN",
    Math.max(callerLimit, 30),
    1,
    600,
  );
  const callerDecision = consumeRateLimit(
    `ingest:caller:${tokenHash}:${clientIp}`,
    callerLimit,
    INGEST_WINDOW_MS,
  );
  if (!callerDecision.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rateLimitHeaders(callerDecision), "Cache-Control": "no-store" } },
    );
  }
  const tokenDecision = consumeRateLimit(
    `ingest:token:${tokenHash}`,
    tokenGlobalLimit,
    INGEST_WINDOW_MS,
  );
  if (!tokenDecision.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rateLimitHeaders(tokenDecision), "Cache-Control": "no-store" } },
    );
  }
  const responseHeaders = { ...rateLimitHeaders(callerDecision), "Cache-Control": "no-store" };

  const maxBytes = 2 * 1024 * 1024;
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413, headers: responseHeaders });
  }
  let body: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) throw new Error();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.length) > maxBytes) {
        await reader.cancel();
        return NextResponse.json({ error: "PAYLOAD_TOO_LARGE" }, { status: 413, headers: responseHeaders });
      }
      chunks.push(value);
    }
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400, headers: responseHeaders });
  }

  if (
    !validate(body) ||
    !body.run_metadata?.run_key ||
    Date.parse(body.run_metadata.finished_at!) < Date.parse(body.run_metadata.started_at!) ||
    body.run_metadata.execution_mode === "local_dry_run" ||
    (body.news_items?.length ?? 0) > 100 ||
    (body.discovery_candidates?.length ?? 0) > 50 ||
    (body.search_queries?.length ?? 0) > 200 ||
    (body.sources_visited?.length ?? 0) > 200 ||
    (body.variety_updates?.length ?? 0) > 50 ||
    (body.search_volume_snapshots?.length ?? 0) > 200 ||
    (body.search_trend_series?.length ?? 0) > 500 ||
    (body.errors?.length ?? 0) > 100 ||
    body.price_observations?.some(
      (o) => o.observed_date_kst && o.observed_date_kst !== kstDate(Date.parse(o.observed_at)),
    )
  ) {
    return NextResponse.json({ error: "INVALID_INPUT" }, { status: 400, headers: responseHeaders });
  }
  try {
    const res = await ingest(body, createServerAdminClient());
    for (const [key, value] of Object.entries(responseHeaders)) {
      res.headers.set(key, value);
    }
    return res;
  } catch {
    return NextResponse.json({ error: "INGEST_FAILED" }, { status: 500, headers: responseHeaders });
  }
}

async function ingest(body: IngestPayload, admin: ReturnType<typeof createServerAdminClient>) {
  const meta = body.run_metadata!;
  const startedAt = meta.started_at ?? new Date().toISOString();
  const finishedAt = meta.finished_at ?? new Date().toISOString();
  const durationSeconds = Math.max(
    0,
    Math.round((new Date(finishedAt).getTime() - new Date(startedAt).getTime()) / 1000),
  );
  const jobCode = meta.job_code ?? "fruit_price_tracker";

  // 실행 키를 먼저 선점한다. 완료된 실행의 재전송은 최신 상품·일정·검토 상태를 바꾸지 않는다.
  const canonical = JSON.stringify(body, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
  const digest = createHash("sha256").update(canonical).digest("hex");
  const { data: existing } = await checked(
    admin
      .from("collection_runs")
      .select("id, status, job_code, db_changes_summary, validation_failed_count")
      .eq("run_key", meta.run_key)
      .maybeSingle(),
  );
  const conflict = () => NextResponse.json({ error: "RUN_KEY_CONFLICT" }, { status: 409 });
  const summary = existing?.db_changes_summary as Record<string, unknown> | undefined;
  if (existing) {
    if (
      existing.job_code !== jobCode ||
      existing.status === "running" ||
      (summary?.digest && summary.digest !== digest)
    )
      return conflict();
    if (existing.status !== "failed") {
      return NextResponse.json({
        ok: true,
        replayed: true,
        run_id: existing.id,
        run_key: meta.run_key,
        job_code: jobCode,
        status: existing.status,
        counts: summary?.counts ?? { validation_failed: existing.validation_failed_count },
        rejected: summary?.rejected ?? [],
      });
    }
  }
  const record = {
    run_key: meta.run_key,
    job_code: jobCode,
    execution_mode: meta.execution_mode,
    agent_model: meta.agent_model ?? null,
    started_at: startedAt,
    finished_at: null,
    duration_seconds: 0,
    status: "running",
    sources_visited: body.sources_visited,
    search_queries: body.search_queries,
    db_changes_summary: { digest },
  };
  const claim = existing
    ? admin.from("collection_runs").update(record).eq("id", existing.id).eq("status", "failed")
    : admin.from("collection_runs").insert(record);
  const { data: runRow, error: runErr } = await claim.select("id").single();
  if (runErr?.code === "23505" || (existing && !runRow)) return conflict();
  if (runErr || !runRow) throw new Error("실행 등록 실패");
  const runId = Number(runRow.id);
  try {
    return await storeObservations(admin, body, runId, digest, jobCode, finishedAt, durationSeconds);
  } catch {
    await admin
      .from("collection_runs")
      .update({ status: "failed", finished_at: new Date().toISOString() })
      .eq("id", runId)
      .eq("status", "running");
    throw new Error("적재 중단");
  }
}

async function storeObservations(
  admin: ReturnType<typeof createServerAdminClient>,
  body: IngestPayload,
  runId: number,
  digest: string,
  jobCode: string,
  finishedAt: string,
  durationSeconds: number,
) {
  const meta = body.run_metadata!;
  const rejected: Array<{ type: string; reason: string; target?: string }> = [];
  for (const _ of body.variety_updates ?? []) {
    rejected.push({ type: "variety_update", reason: "MANUAL_REVIEW_REQUIRED" });
  }
  let newProductsCount = 0;
  let newPricesCount = 0;
  let newNewsCount = 0;
  let newCandidatesCount = 0;
  let validationPassed = 0;

  let publicApiCount = 0;
  let publicDatasetCount = 0;
  let aiSearchCount = 0;
  let aiMatchCount = 0;
  let ruleHandledCount = 0;

  // 판매처(그룹 포함) & 품종 슬러그 캐시
  const [{ data: retailerRows }, { data: varietyRows }] = await Promise.all([
    checked(admin.from("retailers").select("id, retailer_code, retailer_group")),
    checked(admin.from("fruit_varieties").select("id, slug")),
  ]);

  const retailerMap = new Map<string, { id: number; group: string }>();
  for (const r of retailerRows ?? []) {
    retailerMap.set(String(r.retailer_code), {
      id: Number(r.id),
      group: String(r.retailer_group ?? "hypermarket"),
    });
  }

  const varietyMap = new Map<string, number>();
  for (const v of varietyRows ?? []) {
    varietyMap.set(String(v.slug), Number(v.id));
  }

  const touchedVarietyIds = new Set<number>();

  // 2. 가격·포장 규격·판매 상태 관측치 멱등성 적재 (과거 시계열 백필 시 최신 날짜가 products에 남도록 최신 관측부터 처리)
  const sortedObservations = [...(body.price_observations ?? [])].sort(
    (a, b) => Date.parse(b.observed_at) - Date.parse(a.observed_at),
  );
  const seenPriceKeys = new Set<string>();
  const upsertedProductIds = new Set<number>();
  const products = new Map<string, { id: number; lastChecked: number }>();
  for (const obs of sortedObservations) {
    const obsDateKst = kstDate(Date.parse(obs.observed_at));
    const slug = obs.match_decision?.matched_variety_slug;
    if (obs.match_decision?.validation_state === "auto_ready" && (!slug || !varietyMap.has(slug))) {
      rejected.push({ type: "price", reason: "UNKNOWN_VARIETY" });
      continue;
    }
    if (!ALLOWED_RETAILERS.has(obs.retailer_code)) {
      rejected.push({ type: "price", reason: "UNSUPPORTED_RETAILER", target: obs.retailer_code });
      continue;
    }
    if (!ALLOWED_AVAILABILITY.has(obs.availability_status)) {
      rejected.push({ type: "price", reason: "INVALID_AVAILABILITY", target: obs.external_product_id });
      continue;
    }
    if (!isValidHttpUrl(obs.product_url) || !isValidHttpUrl(obs.evidence_url)) {
      rejected.push({ type: "price", reason: "INVALID_URL", target: obs.external_product_id });
      continue;
    }
    if (isProcessedFood(obs.product_name)) {
      rejected.push({ type: "price", reason: "PROCESSED_FOOD_BLOCKED", target: obs.product_name });
      ruleHandledCount += 1;
      continue;
    }

    const weightG = obs.weight_grams ?? null;
    if (weightG !== null && (weightG < 10 || weightG > 50000)) {
      rejected.push({ type: "price", reason: "WEIGHT_OUT_OF_RANGE", target: obs.external_product_id });
      continue;
    }

    // 포장 단위·품질등급 정규화 (일반 코드 전담)
    const pkg = normalizePackageSpec({
      product_name: obs.product_name,
      raw_package_unit: obs.raw_package_unit,
      standard_package_unit: obs.standard_package_unit,
      package_count: obs.package_count,
      total_weight_grams: weightG,
      unit_weight_grams: obs.unit_weight_grams,
      fruit_count: obs.quantity_count,
      size_grade: obs.size_grade,
      quality_tier: obs.quality_tier,
      is_gift_set: obs.is_gift_set,
    });

    // 가격 환산 및 배송비 포함 총구매가 계산 (일반 코드 전담 — 품절 0원·배송비 미확인 추정 차단)
    const prices = computeUnitPrices({
      regular_price_krw: obs.regular_price_krw,
      sale_price_krw: obs.sale_price_krw,
      is_member_only_price: obs.is_member_only_price,
      base_shipping_fee_krw: obs.base_shipping_fee_krw,
      free_shipping_threshold_krw: obs.free_shipping_threshold_krw,
      shipping_fee_included: obs.shipping_fee_included,
      min_order_quantity: obs.min_order_quantity,
      total_weight_grams: pkg.total_weight_grams,
      fruit_count: pkg.fruit_count,
      availability_status: obs.availability_status,
    });

    if (
      prices.regular_price_krw !== null &&
      prices.sale_price_krw !== null &&
      prices.sale_price_krw > prices.regular_price_krw
    ) {
      rejected.push({ type: "price", reason: "SALE_GT_REGULAR", target: obs.external_product_id });
      continue;
    }

    const dedupKey = `${obs.retailer_code}|${obs.external_product_id}|${obsDateKst}`;
    if (seenPriceKeys.has(dedupKey)) {
      continue;
    }
    seenPriceKeys.add(dedupKey);

    const retailerInfo = retailerMap.get(obs.retailer_code);
    if (!retailerInfo) {
      rejected.push({ type: "price", reason: "RETAILER_NOT_SEEDED", target: obs.retailer_code });
      continue;
    }

    const collectionMethod = ALLOWED_COLLECTION_METHODS.has(obs.collection_method ?? "")
      ? obs.collection_method!
      : retailerInfo.group === "public_retail_avg" || retailerInfo.group === "wholesale_market"
        ? "public_api"
        : "ai_web_research";

    const productKey = JSON.stringify([retailerInfo.id, obs.external_product_id]);
    if (!products.has(productKey)) {
      const { data: previous } = await checked(
        admin
          .from("products")
          .select("id,last_checked_at")
          .eq("retailer_id", retailerInfo.id)
          .eq("external_product_id", obs.external_product_id)
          .maybeSingle(),
      );
      if (previous)
        products.set(productKey, {
          id: Number(previous.id),
          lastChecked: Date.parse(String(previous.last_checked_at)),
        });
    }
    const prior = products.get(productKey);
    const observed = Date.parse(obs.observed_at);
    // 백필은 과거 일자만 추가하고 더 최근 상품 상태나 같은 날의 최신 관측값을 되돌리지 않는다.
    if (prior && prior.lastChecked > observed && kstDate(prior.lastChecked) === obsDateKst) continue;
    const prodRow =
      prior && prior.lastChecked > observed
        ? prior
        : (
            await checked(
              admin
                .from("products")
                .upsert(
                  {
                    retailer_id: retailerInfo.id,
                    external_product_id: obs.external_product_id,
                    product_name: obs.product_name,
                    brand_name: obs.brand_name ?? null,
                    platform_name: obs.platform_name ?? null,
                    seller_name: obs.seller_name ?? null,
                    origin_country: obs.origin_country ?? null,
                    origin_region: obs.origin_region ?? null,
                    channel_type: obs.channel_type,
                    weight_grams: pkg.total_weight_grams,
                    quantity_count: pkg.fruit_count,
                    raw_package_unit: pkg.raw_package_unit,
                    standard_package_unit: pkg.standard_package_unit,
                    package_count: pkg.package_count,
                    total_weight_grams: pkg.total_weight_grams,
                    unit_weight_grams: pkg.unit_weight_grams,
                    fruit_count: pkg.fruit_count,
                    size_grade: pkg.size_grade,
                    quality_tier: pkg.quality_tier,
                    package_spec_key: pkg.package_spec_key,
                    package_spec_label: pkg.package_spec_label,
                    is_gift_set: pkg.is_gift_set,
                    collection_method: collectionMethod,
                    product_url: obs.product_url,
                    last_checked_at: obs.observed_at,
                    current_status: obs.availability_status,
                  },
                  { onConflict: "retailer_id,external_product_id" },
                )
                .select("id")
                .single(),
            )
          ).data;
    if (!prodRow) throw new Error("상품 저장 실패");
    const productId = Number(prodRow.id);
    products.set(productKey, {
      id: productId,
      lastChecked: Math.max(prior?.lastChecked || 0, observed),
    });
    if (!upsertedProductIds.has(productId)) {
      upsertedProductIds.add(productId);
      newProductsCount += 1;
    }

    // 판매 상태 이력 UPSERT
    await checked(
      admin.from("availability_history").upsert(
        {
          product_id: productId,
          observed_date_kst: obsDateKst,
          status: obs.availability_status,
          observed_at: obs.observed_at,
          run_id: runId,
        },
        { onConflict: "product_id,observed_date_kst" },
      ),
    );

    // 가격 이력 UPSERT (해당 시점 포장 규격 스냅샷 포함)
    const { error: priceErr } = await admin.from("price_history").upsert(
      {
        product_id: productId,
        observed_date_kst: obsDateKst,
        observed_at: obs.observed_at,
        regular_price_krw: prices.regular_price_krw,
        sale_price_krw: prices.sale_price_krw,
        discount_condition: obs.discount_condition ?? null,
        is_member_only_price: Boolean(obs.is_member_only_price),
        has_card_or_coupon_discount: Boolean(obs.has_card_or_coupon_discount),
        shipping_fee_included: obs.shipping_fee_included ?? null,
        base_shipping_fee_krw: prices.base_shipping_fee_krw,
        free_shipping_threshold_krw: prices.free_shipping_threshold_krw,
        extra_shipping_note: obs.extra_shipping_note ?? null,
        min_order_quantity:
          obs.min_order_quantity && obs.min_order_quantity >= 1 ? Math.round(obs.min_order_quantity) : 1,
        shipping_known: prices.shipping_known,
        total_price_with_shipping_krw: prices.total_price_with_shipping_krw,
        effective_public_price_krw: prices.effective_public_price_krw,
        price_per_100g_krw: prices.price_per_100g_krw,
        price_per_1kg_krw: prices.price_per_1kg_krw,
        price_per_unit_krw: prices.price_per_unit_krw,
        package_spec_key: pkg.package_spec_key,
        package_spec_label: pkg.package_spec_label,
        raw_package_unit: pkg.raw_package_unit,
        total_weight_grams: pkg.total_weight_grams,
        fruit_count: pkg.fruit_count,
        quality_tier: pkg.quality_tier,
        price_type: retailerInfo.group,
        collection_method: collectionMethod,
        source_url: obs.evidence_url,
        run_id: runId,
      },
      { onConflict: "product_id,observed_date_kst" },
    );

    if (priceErr) throw new Error("가격 저장 실패");

    if (collectionMethod === "public_api") publicApiCount += 1;
    else if (collectionMethod === "public_dataset") publicDatasetCount += 1;
    else if (collectionMethod === "ai_web_research") aiSearchCount += 1;
    newPricesCount += 1;
    validationPassed += 1;
    ruleHandledCount += 1; // 정규화·가격 환산은 일반 코드가 수행

    // 상품-품종 매칭 연결 (멱등성 보장)
    const matchedSlug = obs.match_decision?.matched_variety_slug;
    const matchState = obs.match_decision?.validation_state;
    const matchMethod = obs.match_decision?.match_method ?? "ai_agent";
    if (
      matchedSlug &&
      varietyMap.has(matchedSlug) &&
      (matchState === "auto_ready" || matchState === "needs_review" || matchState === "conflict")
    ) {
      const varietyId = varietyMap.get(matchedSlug)!;
      if (matchMethod === "ai_agent") aiMatchCount += 1;
      else ruleHandledCount += 1;

      if (matchState === "auto_ready") {
        touchedVarietyIds.add(varietyId);
      }

      const { data: existingMatch } = await checked(
        admin
          .from("product_variety_matches")
          .select("id")
          .eq("product_id", productId)
          .eq("variety_id", varietyId)
          .eq("is_active", true)
          .limit(1),
      );

      if (!existingMatch || existingMatch.length === 0) {
        await checked(
          admin.from("product_variety_matches").insert({
            product_id: productId,
            variety_id: varietyId,
            match_method: matchMethod,
            validation_state: matchState,
            match_basis: (obs.match_decision?.basis ?? "품종 매칭 확인").slice(0, 300),
            is_active: true,
          }),
        );
      }
    }
  }

  // 3. 뉴스 메타데이터 및 400자 이내 요약 UPSERT (기사 전문 저장 금지)
  for (const item of body.news_items ?? []) {
    if (!isReferenceUrl(item.source_url)) {
      rejected.push({ type: "news", reason: "INVALID_URL", target: item.title });
      continue;
    }
    if (!item.summary_ko || item.summary_ko.length > 400) {
      rejected.push({ type: "news", reason: "SUMMARY_TOO_LONG_OR_EMPTY", target: item.source_url });
      continue;
    }

    const { data: newsRow, error: newsErr } = await admin
      .from("news_articles")
      .upsert(
        {
          title: item.title,
          publisher: item.publisher,
          source_url: item.source_url,
          published_at: item.published_at,
          article_type: item.article_type,
          summary_ko: item.summary_ko,
          contains_new_variety: Boolean(item.contains_new_variety),
        },
        { onConflict: "source_url" },
      )
      .select("id")
      .single();

    if (newsErr || !newsRow) throw new Error("뉴스 저장 실패");
    newNewsCount += 1;
    aiSearchCount += 1;
    validationPassed += 1;

    const articleId = Number(newsRow.id);
    for (const slug of item.related_variety_slugs ?? []) {
      const varietyId = varietyMap.get(slug);
      if (varietyId) {
        await checked(
          admin
            .from("news_variety_relations")
            .upsert(
              { article_id: articleId, variety_id: varietyId },
              { onConflict: "article_id,variety_id" },
            ),
        );
      }
    }
  }

  // 4. 신규 품종 후보 검토 대기열 UPSERT (자동 공개 원천 차단)
  for (const cand of body.discovery_candidates ?? []) {
    if (!ALLOWED_CANDIDATE_STATES.has(cand.validation_state)) {
      rejected.push({
        type: "candidate",
        reason: "AUTO_PUBLISH_BLOCKED",
        target: cand.candidate_name_ko,
      });
      continue;
    }
    if (
      !Array.isArray(cand.evidence_urls) ||
      cand.evidence_urls.length === 0 ||
      !cand.evidence_urls.every((u) => isValidHttpUrl(u))
    ) {
      rejected.push({
        type: "candidate",
        reason: "MISSING_EVIDENCE_URL",
        target: cand.candidate_name_ko,
      });
      continue;
    }

    const { data: priorCandidate } = await checked(
      admin
        .from("discovery_candidates")
        .select("review_status")
        .eq("fruit_category_name", cand.fruit_category_name)
        .eq("candidate_name_ko", cand.candidate_name_ko)
        .maybeSingle(),
    );
    if (priorCandidate && priorCandidate.review_status !== "pending") {
      rejected.push({ type: "candidate", reason: "ALREADY_REVIEWED" });
      continue;
    }
    const { error: candErr } = await admin.from("discovery_candidates").upsert(
      {
        fruit_category_name: cand.fruit_category_name,
        candidate_name_ko: cand.candidate_name_ko,
        official_cultivar_name: cand.official_cultivar_name ?? null,
        name_en: cand.name_en ?? null,
        brand_name: cand.brand_name ?? null,
        origin_country: cand.origin_country ?? null,
        korea_launch_status: cand.korea_launch_status ?? "unverified",
        korea_first_release_date: cand.korea_first_release_date ?? null,
        korea_distribution_evidence: cand.korea_distribution_evidence,
        evidence_urls: cand.evidence_urls,
        validation_state: cand.validation_state,
        review_status: "pending",
        run_id: runId,
      },
      { onConflict: "fruit_category_name,candidate_name_ko" },
    );

    if (candErr) throw new Error("후보 저장 실패");
    newCandidatesCount += 1;
    aiSearchCount += 1;
    validationPassed += 1;
  }

  // 5. 품종별 대표 판매 규격 자동 재선정 및 변경 이력 기록 (과거 가격 재작성 없음)
  const retailerGroupById = new Map<number, string>();
  for (const r of retailerRows ?? []) {
    retailerGroupById.set(Number(r.id), String(r.retailer_group ?? "hypermarket"));
  }

  let specsUpdatedCount = 0;
  for (const varietyId of touchedVarietyIds) {
    const { data: matchRows } = await checked(
      admin
        .from("product_variety_matches")
        .select("product_id")
        .eq("variety_id", varietyId)
        .eq("is_active", true)
        .eq("validation_state", "auto_ready"),
    );

    const pids = (matchRows ?? []).map((m) => Number(m.product_id));
    if (pids.length === 0) continue;

    const { data: prodRows } = await checked(
      admin
        .from("products")
        .select(
          "id, retailer_id, package_spec_key, package_spec_label, standard_package_unit, total_weight_grams, fruit_count, quality_tier, is_gift_set, current_status, last_checked_at",
        )
        .in("id", pids),
    );

    const candidates: ProductSpecCandidate[] = (prodRows ?? []).map((p) => ({
      product_id: Number(p.id),
      retailer_id: Number(p.retailer_id),
      retailer_group: retailerGroupById.get(Number(p.retailer_id)) ?? "hypermarket",
      package_spec_key: p.package_spec_key ? String(p.package_spec_key) : null,
      package_spec_label: p.package_spec_label ? String(p.package_spec_label) : null,
      standard_package_unit: p.standard_package_unit ? String(p.standard_package_unit) : null,
      total_weight_grams: p.total_weight_grams ? Number(p.total_weight_grams) : null,
      fruit_count: p.fruit_count ? Number(p.fruit_count) : null,
      quality_tier: p.quality_tier ? String(p.quality_tier) : "standard",
      is_gift_set: Boolean(p.is_gift_set),
      current_status: String(p.current_status),
      last_checked_at: String(p.last_checked_at),
    }));

    const selected = selectRepresentativeSpec(candidates);
    if (!selected) continue;

    const { data: prevSpec } = await checked(
      admin
        .from("variety_representative_specs")
        .select("package_spec_key, package_spec_label")
        .eq("variety_id", varietyId)
        .maybeSingle(),
    );

    await checked(
      admin.from("variety_representative_specs").upsert(
        {
          variety_id: varietyId,
          package_spec_key: selected.package_spec_key,
          package_spec_label: selected.package_spec_label,
          standard_package_unit: selected.standard_package_unit,
          total_weight_grams: selected.total_weight_grams,
          fruit_count: selected.fruit_count,
          distinct_retailer_count: selected.distinct_retailer_count,
          distinct_product_count: selected.distinct_product_count,
          basis_label: selected.basis_label,
          selection_score: selected.selection_score,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "variety_id" },
      ),
    );
    specsUpdatedCount += 1;

    // 대표 판매 규격이 최초 확정되거나 변경된 경우에만 변경 이력 기록
    if (!prevSpec || prevSpec.package_spec_key !== selected.package_spec_key) {
      await checked(
        admin.from("variety_spec_history").insert({
          variety_id: varietyId,
          previous_spec_key: prevSpec?.package_spec_key ?? null,
          previous_spec_label: prevSpec?.package_spec_label ?? null,
          new_spec_key: selected.package_spec_key,
          new_spec_label: selected.package_spec_label,
          reason: prevSpec
            ? `수집 상품 분포 변화로 대표 규격 갱신 (${selected.distinct_retailer_count}개 판매처, ${selected.distinct_product_count}개 상품)`
            : `초기 대표 규격 자동 선정 (${selected.distinct_retailer_count}개 판매처, ${selected.distinct_product_count}개 상품)`,
        }),
      );
    }
  }

  // 5-B. 검색량 스냅샷 및 데이터랩 트렌드 적재 (일반 API 수집 결과 전용, <10 미만 추정 금지)
  let searchVolumesUpserted = 0;
  let searchTrendsUpserted = 0;
  for (const sv of body.search_volume_snapshots ?? []) {
    const vid = varietyMap.get(sv.variety_slug);
    if (!vid) {
      rejected.push({ type: "search_volume", reason: "UNKNOWN_VARIETY", target: sv.variety_slug });
      continue;
    }
    const isBelow = Boolean(sv.is_below_threshold) || sv.collection_status === "below_threshold";
    const known = !isBelow && !["unverified", "failed"].includes(sv.collection_status ?? "success");
    const pcVol =
      known &&
      !/PC\s*<\s*10/i.test(sv.target_period_label) &&
      typeof sv.pc_monthly_volume === "number" &&
      sv.pc_monthly_volume >= 0
        ? Math.round(sv.pc_monthly_volume)
        : null;
    const mobVol =
      known &&
      !/MO\s*<\s*10/i.test(sv.target_period_label) &&
      typeof sv.mobile_monthly_volume === "number" &&
      sv.mobile_monthly_volume >= 0
        ? Math.round(sv.mobile_monthly_volume)
        : null;
    const totalVol = pcVol !== null && mobVol !== null ? pcVol + mobVol : null;

    // 직전 스냅샷 조회하여 변화율 계산 (일반 코드)
    const { data: prevVolRows } = await checked(
      admin
        .from("search_volume_snapshots")
        .select("total_monthly_volume,target_period_label")
        .eq("source_name", sv.source_name ?? "naver_searchad_api")
        .eq("variety_id", vid)
        .lt("collected_date_kst", sv.collected_date_kst)
        .not("total_monthly_volume", "is", null)
        .order("collected_date_kst", { ascending: false })
        .limit(1),
    );
    const prevTotal =
      prevVolRows &&
      prevVolRows.length > 0 &&
      prevVolRows[0].total_monthly_volume !== null &&
      !/<\s*10/.test(String(prevVolRows[0].target_period_label))
        ? Number(prevVolRows[0].total_monthly_volume)
        : null;
    const changeRate =
      totalVol !== null && prevTotal !== null && prevTotal > 0
        ? Number((((totalVol - prevTotal) / prevTotal) * 100).toFixed(2))
        : null;

    const { error: svErr } = await admin.from("search_volume_snapshots").upsert(
      {
        variety_id: vid,
        collected_date_kst: sv.collected_date_kst,
        target_period_label: sv.target_period_label,
        keywords_used: sv.keywords_used ?? [],
        pc_monthly_volume: pcVol,
        mobile_monthly_volume: mobVol,
        total_monthly_volume: totalVol,
        is_below_threshold: isBelow,
        previous_total_volume: prevTotal,
        change_rate_pct: changeRate,
        source_name: sv.source_name ?? "naver_searchad_api",
        collection_status: isBelow ? "below_threshold" : (sv.collection_status ?? "success"),
        run_id: runId,
      },
      { onConflict: "variety_id,collected_date_kst,source_name" },
    );
    if (svErr) throw new Error("검색량 저장 실패");
    searchVolumesUpserted += 1;
    publicApiCount += 1;
    validationPassed += 1;
  }

  for (const st of body.search_trend_series ?? []) {
    const vid = varietyMap.get(st.variety_slug);
    if (!vid) {
      rejected.push({ type: "search_trend", reason: "UNKNOWN_VARIETY" });
      continue;
    }
    const { error: stErr } = await admin.from("search_trend_series").upsert(
      {
        variety_id: vid,
        period_date: st.period_date,
        time_unit: st.time_unit,
        raw_relative_index: st.raw_relative_index,
        anchor_variety_slug: st.anchor_variety_slug ?? null,
        anchor_normalized_index: st.anchor_normalized_index ?? null,
        batch_key: st.batch_key,
        source_name: st.source_name ?? "naver_datalab_search",
      },
      { onConflict: "variety_id,period_date,time_unit,source_name" },
    );
    if (stErr) throw new Error("트렌드 저장 실패");
    validationPassed += 1;
    searchTrendsUpserted += 1;
    publicApiCount += 1;
  }

  // 6. 부분 실패 및 차단 오류 로그 기록 (동일 run_id 재실행 시 중복 방지)
  for (const err of body.errors ?? []) {
    const safeTarget = err.target.split(/[?#]/, 1)[0].slice(0, 300);
    const safeCode = err.error_code.slice(0, 64);
    const { data: existingErr } = await checked(
      admin
        .from("collection_errors")
        .select("id")
        .eq("run_id", runId)
        .eq("stage", err.stage)
        .eq("target", safeTarget)
        .eq("error_code", safeCode)
        .limit(1),
    );
    if (!existingErr || existingErr.length === 0) {
      await checked(
        admin.from("collection_errors").insert({
          run_id: runId,
          stage: err.stage,
          target: safeTarget,
          error_code: safeCode,
          safe_message: `수집 단계 ${err.stage} · 오류 코드 ${safeCode}`,
        }),
      );
    }
  }

  // 7. 실행 최종 상태 및 수집 방식별 통계 갱신
  const hasErrors = (body.errors?.length ?? 0) > 0 || rejected.length > 0;
  const finalStatus = hasErrors ? (validationPassed ? "partial_success" : "failed") : "success";
  const counts = {
    products_upserted: newProductsCount,
    prices_upserted: newPricesCount,
    news_upserted: newNewsCount,
    candidates_upserted: newCandidatesCount,
    representative_specs_updated: specsUpdatedCount,
    volumes_upserted: searchVolumesUpserted,
    trends_upserted: searchTrendsUpserted,
    validation_passed: validationPassed,
    validation_failed: rejected.length,
    errors_logged: body.errors?.length ?? 0,
  };

  // 8. collection_job_state 주기 상태 갱신 (3일 / 7일 / 30일 독립 추적)
  const { data: jobRow } = await checked(
    admin
      .from("collection_job_state")
      .select("interval_days,last_run_at")
      .eq("job_code", jobCode)
      .maybeSingle(),
  );
  if (
    jobRow &&
    (!jobRow.last_run_at || Date.parse(String(jobRow.last_run_at)) <= Date.parse(finishedAt))
  ) {
    const nextDue = new Date(Date.parse(finishedAt) + Number(jobRow.interval_days) * 86400000);
    await checked(
      admin
        .from("collection_job_state")
        .update({
          last_run_at: finishedAt,
          last_status: finalStatus,
          ...(finalStatus === "failed"
            ? {}
            : { last_success_at: finishedAt, next_due_at: nextDue.toISOString() }),
          last_summary: { run_key: meta.run_key, ...counts },
          updated_at: new Date().toISOString(),
        })
        .eq("job_code", jobCode),
    );
  }

  await checked(
    admin
      .from("collection_runs")
      .update({
        status: finalStatus,
        finished_at: finishedAt,
        duration_seconds: durationSeconds,
        targets_checked: [
          body.price_observations,
          body.news_items,
          body.discovery_candidates,
          body.search_volume_snapshots,
          body.search_trend_series,
          body.variety_updates,
        ].reduce((n, items) => n + (items?.length ?? 0), 0),
        validation_passed_count: validationPassed,
        validation_failed_count: rejected.length,
        new_products_count: newProductsCount,
        new_prices_count: newPricesCount,
        new_news_count: newNewsCount,
        new_candidates_count: newCandidatesCount,
        public_api_count: publicApiCount,
        public_dataset_count: publicDatasetCount,
        ai_search_count: aiSearchCount,
        ai_match_count: aiMatchCount,
        rule_handled_count: ruleHandledCount,
        db_changes_summary: {
          ...counts,
          digest,
          counts,
          rejected: rejected.map(({ type, reason }) => ({ type, reason })),
        },
      })
      .eq("id", runId),
  );

  invalidateFruitDataCache();

  return NextResponse.json(
    {
      ok: finalStatus !== "failed",
      run_id: runId,
      run_key: meta.run_key,
      job_code: jobCode,
      status: finalStatus,
      counts,
      rejected,
    },
    { status: finalStatus === "failed" ? 422 : 200 },
  );
}
