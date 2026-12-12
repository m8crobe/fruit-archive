import { NextResponse } from "next/server";
import {
  createServerAdminClient,
  verifyIngestBearerToken,
} from "@/lib/amplify-backend";

export const dynamic = "force-dynamic";

// 가공품 2차 차단 필터 (지명 '산청', 품종 '레드향' 등 오탐 방지 패턴 포함)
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
];
const PROCESSED_REGEXES = [
  /(?:딸기|키위|사과|복숭아|포도|감귤|레드향|과일|수제)청(?![가-힣])/,
  /(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)맛(?![가-힣])/,
  /(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)향(?![가-힣])/,
  /(?:사과|딸기|키위|과일)칩(?![가-힣])/,
];
const PROTECTED_VARIETY_TERMS = [
  "레드향",
  "천혜향",
  "황금향",
  "매향",
  "설향",
  "죽향",
  "아리향",
];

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
  "kamis_retail",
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

function isProcessedFood(name: string): boolean {
  let masked = name;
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
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

interface IngestPayload {
  schema_version?: string;
  run_metadata?: {
    run_key?: string;
    execution_mode?: string;
    started_at?: string;
    finished_at?: string;
    timezone?: string;
    target_date_kst?: string;
    agent_model?: string | null;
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
    regular_price_krw?: number | null;
    sale_price_krw?: number | null;
    discount_condition?: string | null;
    is_member_only_price?: boolean;
    shipping_fee_included?: boolean | null;
    weight_grams?: number | null;
    quantity_count?: number | null;
    availability_status: string;
    observed_at: string;
    match_decision?: {
      matched_variety_slug?: string | null;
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
}

/**
 * POST /api/ingest
 * Antigravity Remote Agent (Network Secrets: Bearer Token) -> Python 검증 모듈 -> 본 쓰기 API.
 * - 인증된 호출자만 허용 (INGEST_API_TOKEN)
 * - DELETE / DDL / 임의 SQL은 원천적으로 제공하지 않으며, 허용된 테이블의 멱등성 UPSERT만 수행한다.
 * - 신규 품종 후보는 검토 대기열(discovery_candidates)에만 저장하며 공개 도감에 자동 게시하지 않는다.
 */
export async function POST(request: Request) {
  if (!verifyIngestBearerToken(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  let body: IngestPayload;
  try {
    body = (await request.json()) as IngestPayload;
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  if (body.schema_version !== "1.0.0" || !body.run_metadata?.run_key) {
    return NextResponse.json(
      { error: "INVALID_SCHEMA_OR_RUN_KEY" },
      { status: 400 },
    );
  }

  const meta = body.run_metadata;
  const targetDateKst = meta.target_date_kst;
  if (!targetDateKst || !/^\d{4}-\d{2}-\d{2}$/.test(targetDateKst)) {
    return NextResponse.json(
      { error: "INVALID_TARGET_DATE_KST" },
      { status: 400 },
    );
  }

  const admin = createServerAdminClient();
  const startedAt = meta.started_at ?? new Date().toISOString();
  const finishedAt = meta.finished_at ?? new Date().toISOString();
  const durationSeconds = Math.max(
    0,
    Math.round(
      (new Date(finishedAt).getTime() - new Date(startedAt).getTime()) / 1000,
    ),
  );

  // 1. 실행 이력 레코드 UPSERT (run_key 기반 멱등성)
  const { data: runRow, error: runErr } = await admin
    .from("collection_runs")
    .upsert(
      {
        run_key: meta.run_key,
        execution_mode: meta.execution_mode ?? "manual_remote_run",
        agent_model: meta.agent_model ?? null,
        started_at: startedAt,
        finished_at: finishedAt,
        duration_seconds: durationSeconds,
        status: "running",
        sources_visited: body.sources_visited ?? [],
        search_queries: body.search_queries ?? [],
      },
      { onConflict: "run_key" },
    )
    .select("id")
    .single();

  if (runErr || !runRow) {
    return NextResponse.json(
      { error: "RUN_UPSERT_FAILED", detail: runErr?.message ?? "unknown" },
      { status: 500 },
    );
  }

  const runId = runRow.id as number;
  const rejected: Array<{ type: string; reason: string; target?: string }> = [];
  let newProductsCount = 0;
  let newPricesCount = 0;
  let newNewsCount = 0;
  let newCandidatesCount = 0;
  let validationPassed = 0;

  // 판매처 코드 및 품종 슬러그 -> ID 캐시
  const [{ data: retailerRows }, { data: varietyRows }] = await Promise.all([
    admin.from("retailers").select("id, retailer_code"),
    admin.from("fruit_varieties").select("id, slug"),
  ]);
  const retailerMap = new Map<string, number>();
  for (const r of retailerRows ?? []) {
    retailerMap.set(r.retailer_code as string, r.id as number);
  }
  const varietyMap = new Map<string, number>();
  for (const v of varietyRows ?? []) {
    varietyMap.set(v.slug as string, v.id as number);
  }

  // 2. 가격 및 판매 상태 관측치 멱등성 적재
  const seenPriceKeys = new Set<string>();
  for (const obs of body.price_observations ?? []) {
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
      continue;
    }

    const regP = obs.regular_price_krw ?? null;
    const saleP = obs.sale_price_krw ?? null;
    if (regP !== null && saleP !== null && saleP > regP) {
      rejected.push({ type: "price", reason: "SALE_GT_REGULAR", target: obs.external_product_id });
      continue;
    }
    const weightG = obs.weight_grams ?? null;
    if (weightG !== null && (weightG < 10 || weightG > 50000)) {
      rejected.push({ type: "price", reason: "WEIGHT_OUT_OF_RANGE", target: obs.external_product_id });
      continue;
    }

    const dedupKey = `${obs.retailer_code}|${obs.external_product_id}|${targetDateKst}`;
    if (seenPriceKeys.has(dedupKey)) {
      continue;
    }
    seenPriceKeys.add(dedupKey);

    const retailerId = retailerMap.get(obs.retailer_code);
    if (!retailerId) {
      rejected.push({ type: "price", reason: "RETAILER_NOT_SEEDED", target: obs.retailer_code });
      continue;
    }

    const { data: prodRow, error: prodErr } = await admin
      .from("products")
      .upsert(
        {
          retailer_id: retailerId,
          external_product_id: obs.external_product_id,
          product_name: obs.product_name,
          brand_name: obs.brand_name ?? null,
          origin_country: obs.origin_country ?? null,
          origin_region: obs.origin_region ?? null,
          channel_type: obs.channel_type,
          weight_grams: weightG,
          quantity_count: obs.quantity_count ?? null,
          product_url: obs.product_url,
          last_checked_at: obs.observed_at,
          current_status: obs.availability_status,
        },
        { onConflict: "retailer_id,external_product_id" },
      )
      .select("id")
      .single();

    if (prodErr || !prodRow) {
      rejected.push({ type: "price", reason: "PRODUCT_UPSERT_FAILED", target: obs.external_product_id });
      continue;
    }
    newProductsCount += 1;
    const productId = prodRow.id as number;

    // 판매 상태 이력 UPSERT
    await admin.from("availability_history").upsert(
      {
        product_id: productId,
        observed_date_kst: targetDateKst,
        status: obs.availability_status,
        observed_at: obs.observed_at,
        run_id: runId,
      },
      { onConflict: "product_id,observed_date_kst" },
    );

    // 중량 미확인 시 100g당 가격 절대 임의 계산 금지 (null 유지)
    const effectivePrice = obs.is_member_only_price
      ? regP
      : (saleP ?? regP);
    const pricePer100g =
      effectivePrice !== null && weightG !== null && weightG > 0
        ? Math.round((effectivePrice * 100) / weightG)
        : null;
    const qty = obs.quantity_count ?? null;
    const pricePerUnit =
      effectivePrice !== null && qty !== null && qty > 0
        ? Math.round(effectivePrice / qty)
        : null;

    const { error: priceErr } = await admin.from("price_history").upsert(
      {
        product_id: productId,
        observed_date_kst: targetDateKst,
        observed_at: obs.observed_at,
        regular_price_krw: regP,
        sale_price_krw: saleP,
        discount_condition: obs.discount_condition ?? null,
        is_member_only_price: Boolean(obs.is_member_only_price),
        shipping_fee_included: obs.shipping_fee_included ?? null,
        effective_public_price_krw: effectivePrice,
        price_per_100g_krw: pricePer100g,
        price_per_unit_krw: pricePerUnit,
        run_id: runId,
      },
      { onConflict: "product_id,observed_date_kst" },
    );

    if (priceErr) {
      rejected.push({ type: "price", reason: "PRICE_UPSERT_FAILED", target: obs.external_product_id });
      continue;
    }

    newPricesCount += 1;
    validationPassed += 1;

    // 상품-품종 매칭 연결 (유효한 slug 존재 시)
    const matchedSlug = obs.match_decision?.matched_variety_slug;
    const matchState = obs.match_decision?.validation_state;
    if (
      matchedSlug &&
      varietyMap.has(matchedSlug) &&
      (matchState === "auto_ready" || matchState === "needs_review" || matchState === "conflict")
    ) {
      const varietyId = varietyMap.get(matchedSlug)!;
      const { data: existingMatch } = await admin
        .from("product_variety_matches")
        .select("id")
        .eq("product_id", productId)
        .eq("variety_id", varietyId)
        .eq("is_active", true)
        .limit(1);
      if (!existingMatch || existingMatch.length === 0) {
        await admin.from("product_variety_matches").insert({
          product_id: productId,
          variety_id: varietyId,
          match_method: "ai_agent",
          validation_state: matchState,
          match_basis: (obs.match_decision?.basis ?? "에이전트 품종 매칭").slice(0, 300),
          is_active: true,
        });
      }
    }
  }

  // 3. 뉴스 메타데이터 및 400자 이내 요약 UPSERT (기사 전문 저장 금지)
  for (const item of body.news_items ?? []) {
    if (!isValidHttpUrl(item.source_url)) {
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

    if (newsErr || !newsRow) {
      rejected.push({ type: "news", reason: "NEWS_UPSERT_FAILED", target: item.source_url });
      continue;
    }
    newNewsCount += 1;
    validationPassed += 1;

    // 뉴스-품종 다대다 연결 (멱등성 UPSERT)
    const articleId = newsRow.id as number;
    for (const slug of item.related_variety_slugs ?? []) {
      const varietyId = varietyMap.get(slug);
      if (varietyId) {
        await admin.from("news_variety_relations").upsert(
          { article_id: articleId, variety_id: varietyId },
          { onConflict: "article_id,variety_id" },
        );
      }
    }
  }

  // 4. 신규 품종 후보 (검토 대기열 전용 — 자동 공개 차단)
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

    if (candErr) {
      rejected.push({ type: "candidate", reason: "CANDIDATE_UPSERT_FAILED", target: cand.candidate_name_ko });
      continue;
    }
    newCandidatesCount += 1;
    validationPassed += 1;
  }

  // 5. 부분 실패 및 차단 오류 로그 기록
  for (const err of body.errors ?? []) {
    await admin.from("collection_errors").insert({
      run_id: runId,
      stage: err.stage,
      target: err.target.slice(0, 300),
      error_code: err.error_code.slice(0, 64),
      safe_message: err.message.slice(0, 500),
    });
  }

  // 6. 실행 최종 상태 갱신
  const hasErrors = (body.errors?.length ?? 0) > 0 || rejected.length > 0;
  const finalStatus = hasErrors ? "partial_success" : "success";

  await admin
    .from("collection_runs")
    .update({
      status: finalStatus,
      targets_checked:
        (body.price_observations?.length ?? 0) +
        (body.news_items?.length ?? 0) +
        (body.discovery_candidates?.length ?? 0),
      validation_passed_count: validationPassed,
      validation_failed_count: rejected.length,
      new_products_count: newProductsCount,
      new_prices_count: newPricesCount,
      new_news_count: newNewsCount,
      new_candidates_count: newCandidatesCount,
      db_changes_summary: {
        products_upserted: newProductsCount,
        prices_upserted: newPricesCount,
        news_upserted: newNewsCount,
        candidates_upserted: newCandidatesCount,
        rejected_count: rejected.length,
      },
    })
    .eq("id", runId);

  return NextResponse.json({
    ok: true,
    run_id: runId,
    run_key: meta.run_key,
    status: finalStatus,
    counts: {
      products_upserted: newProductsCount,
      prices_upserted: newPricesCount,
      news_upserted: newNewsCount,
      candidates_upserted: newCandidatesCount,
      validation_passed: validationPassed,
      validation_failed: rejected.length,
      errors_logged: body.errors?.length ?? 0,
    },
    rejected,
  });
}
