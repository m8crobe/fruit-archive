import { readPages, runLimited, withRetry } from "@/lib/read-pages";
import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";
import { getOrLoadPublicApi } from "@/lib/public-api-cache";
import {
  consumeRateLimit,
  parsePositiveIntEnv,
  rateLimitHeaders,
  resolveClientIp,
} from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const CONTEXT_WINDOW_MS = 60_000;
const CONTEXT_CACHE_TTL_MS = 30_000;

function isMonthInRange(month: number, start: number, end: number): boolean {
  if (start <= end) {
    return month >= start && month <= end;
  }
  return month >= start || month <= end;
}

/**
 * GET /api/public/context
 * Antigravity AI Research Agent가 매일 새 세션 시작 시(STEP 1) 현재 DB 상태와
 * 이번 달(KST) 판매 시즌 품종, 등록 별칭, 확인이 오래된 상품 목록을 복구하기 위한 읽기 전용 API.
 */
export async function GET(request: Request) {
  const limit = parsePositiveIntEnv("PUBLIC_CONTEXT_RATE_LIMIT_PER_MIN", 30, 1, 300);
  const ip = resolveClientIp(request);
  const decision = consumeRateLimit(`public:context:${ip}`, limit, CONTEXT_WINDOW_MS);
  const rlHeaders = rateLimitHeaders(decision);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }

  try {
    const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const currentMonthKst = kstNow.getUTCMonth() + 1;
    const todayKst = kstNow.toISOString().slice(0, 10);

    const payload = await getOrLoadPublicApi(
      `public:context:${todayKst}`,
      CONTEXT_CACHE_TTL_MS,
      async () => {
        const client = createPublicBackendClient();

        const [varietiesRes, aliasesRes, seasonsRes, productsRes, runsRes] = await runLimited(
          [
            () =>
              readPages((from, to) =>
                client
                  .from("fruit_varieties")
                  .select(
                    "id, slug, name_ko, official_cultivar_name, korea_launch_status, korea_first_release_date",
                  )
                  .order("id")
                  .range(from, to),
              ),
            () =>
              readPages((from, to) =>
                client
                  .from("variety_aliases")
                  .select("variety_id, alias_name, is_ambiguous")
                  .order("id")
                  .range(from, to),
              ),
            () =>
              readPages((from, to) =>
                client
                  .from("seasonality")
                  .select("variety_id, season_type, start_month, end_month, peak_months")
                  .eq("season_type", "korea_retail_sale")
                  .order("id")
                  .range(from, to),
              ),
            () =>
              withRetry(() =>
                client
                  .from("products")
                  .select("id, current_status, last_checked_at")
                  .order("last_checked_at", { ascending: true })
                  .limit(30),
              ),
            () =>
              withRetry(() =>
                client
                  .from("collection_runs")
                  .select("run_key, started_at, status")
                  .order("started_at", { ascending: false })
                  .limit(3),
              ),
          ] as const,
          3,
        );

        if ([varietiesRes, aliasesRes, seasonsRes, productsRes, runsRes].some((r) => r.error)) {
          return null;
        }
        const seasonMap = new Map<number, boolean>();
        for (const s of seasonsRes.data ?? []) {
          const inSeason = isMonthInRange(currentMonthKst, Number(s.start_month), Number(s.end_month));
          if (inSeason) {
            seasonMap.set(Number(s.variety_id), true);
          }
        }

        const aliasesByVariety = new Map<number, Array<{ alias_name: string; is_ambiguous: boolean }>>();
        for (const a of aliasesRes.data ?? []) {
          const vid = Number(a.variety_id);
          const list = aliasesByVariety.get(vid) ?? [];
          list.push({
            alias_name: String(a.alias_name),
            is_ambiguous: Boolean(a.is_ambiguous),
          });
          aliasesByVariety.set(vid, list);
        }

        const varieties = (varietiesRes.data ?? []).map((v) => {
          const vid = Number(v.id);
          return {
            slug: v.slug,
            name_ko: v.name_ko,
            official_cultivar_name: v.official_cultivar_name,
            is_in_korea_season_now: seasonMap.get(vid) ?? false,
            aliases: aliasesByVariety.get(vid) ?? [],
          };
        });

        return {
          today_kst: todayKst,
          current_month_kst: currentMonthKst,
          in_season_variety_slugs: varieties.filter((v) => v.is_in_korea_season_now).map((v) => v.slug),
          registered_varieties: varieties,
          stale_products: productsRes.data ?? [],
          recent_runs: runsRes.data ?? [],
        };
      },
      (res) => res !== null,
    );

    if (!payload) {
      return NextResponse.json(
        { error: "CONTEXT_FETCH_FAILED" },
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
      { error: "CONTEXT_FETCH_FAILED" },
      { status: 500, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }
}
