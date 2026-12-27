import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";
import { getOrLoadPublicApi } from "@/lib/public-api-cache";
import {
  consumeRateLimit,
  parsePositiveIntEnv,
  rateLimitHeaders,
  resolveClientIp,
} from "@/lib/rate-limit";
import { runLimited, withRetry } from "@/lib/read-pages";

export const dynamic = "force-dynamic";

const SUMMARY_WINDOW_MS = 60_000;
const SUMMARY_CACHE_TTL_MS = 30_000;

/**
 * GET /api/public/summary
 * 공개 도감 및 Data Lab 상태 확인용 읽기 전용 요약 API.
 * RLS 및 열 단위 SELECT 권한을 통해 공개 허용된 데이터만 안전하게 집계한다.
 */
export async function GET(request: Request) {
  const limit = parsePositiveIntEnv("PUBLIC_API_RATE_LIMIT_PER_MIN", 60, 1, 600);
  const ip = resolveClientIp(request);
  const decision = consumeRateLimit(`public:summary:${ip}`, limit, SUMMARY_WINDOW_MS);
  const rlHeaders = rateLimitHeaders(decision);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }

  try {
    const payload = await getOrLoadPublicApi(
      "public:summary",
      SUMMARY_CACHE_TTL_MS,
      async () => {
        const client = createPublicBackendClient();

        const [categoriesRes, varietiesRes, retailersRes, productsRes, pricesRes, newsRes, runsRes] =
          await runLimited(
            [
              () => withRetry(() => client.from("fruit_categories").select("id", { count: "exact", head: true })),
              () => withRetry(() => client.from("fruit_varieties").select("id", { count: "exact", head: true })),
              () => withRetry(() => client.from("retailers").select("id", { count: "exact", head: true })),
              () => withRetry(() => client.from("products").select("id", { count: "exact", head: true })),
              () => withRetry(() => client.from("price_history").select("id", { count: "exact", head: true })),
              () => withRetry(() => client.from("news_articles").select("id", { count: "exact", head: true })),
              () =>
                withRetry(() =>
                  client
                    .from("collection_runs")
                    .select(
                      "id, run_key, execution_mode, agent_model, started_at, finished_at, duration_seconds, status, targets_checked, validation_passed_count, validation_failed_count, new_products_count, new_prices_count, new_news_count, new_candidates_count",
                    )
                    .order("started_at", { ascending: false })
                    .limit(5),
                ),
            ] as const,
            3,
          );

        if (
          [categoriesRes, varietiesRes, retailersRes, productsRes, pricesRes, newsRes, runsRes].some(
            (r) => r.error,
          )
        ) {
          return null;
        }
        return {
          counts: {
            fruit_categories: categoriesRes.count ?? 0,
            published_varieties: varietiesRes.count ?? 0,
            retailers: retailersRes.count ?? 0,
            products: productsRes.count ?? 0,
            price_history: pricesRes.count ?? 0,
            news_articles: newsRes.count ?? 0,
          },
          recent_runs: runsRes.data ?? [],
          generated_at: new Date().toISOString(),
        };
      },
      (res) => res !== null,
    );

    if (!payload) {
      return NextResponse.json(
        { error: "PUBLIC_SUMMARY_FAILED" },
        { status: 503, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(payload, {
      headers: {
        ...rlHeaders,
        "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "PUBLIC_SUMMARY_FAILED" },
      { status: 500, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }
}
