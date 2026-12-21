import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";
import { runLimited, withRetry } from "@/lib/read-pages";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/summary
 * 공개 도감 및 Data Lab 상태 확인용 읽기 전용 요약 API.
 * RLS(anon SELECT 전용)를 통해 공개 허용된 데이터만 안전하게 집계한다.
 */
export async function GET() {
  try {
    const client = createPublicBackendClient();

    const [categoriesRes, varietiesRes, retailersRes, productsRes, pricesRes, newsRes, runsRes] =
      await runLimited(
        [
          () => withRetry(() => client.from("fruit_categories").select("*", { count: "exact", head: true })),
          () => withRetry(() => client.from("fruit_varieties").select("*", { count: "exact", head: true })),
          () => withRetry(() => client.from("retailers").select("*", { count: "exact", head: true })),
          () => withRetry(() => client.from("products").select("*", { count: "exact", head: true })),
          () => withRetry(() => client.from("price_history").select("*", { count: "exact", head: true })),
          () => withRetry(() => client.from("news_articles").select("*", { count: "exact", head: true })),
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
      return NextResponse.json({ error: "PUBLIC_SUMMARY_FAILED" }, { status: 503 });
    }
    return NextResponse.json({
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
    });
  } catch {
    return NextResponse.json({ error: "PUBLIC_SUMMARY_FAILED" }, { status: 500 });
  }
}
