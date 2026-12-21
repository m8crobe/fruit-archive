import { readPages, runLimited, withRetry } from "@/lib/read-pages";
import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";

export const dynamic = "force-dynamic";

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
export async function GET() {
  try {
    const client = createPublicBackendClient();
    const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000);
    const currentMonthKst = kstNow.getUTCMonth() + 1;
    const todayKst = kstNow.toISOString().slice(0, 10);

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
      return NextResponse.json({ error: "CONTEXT_FETCH_FAILED" }, { status: 503 });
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

    return NextResponse.json({
      today_kst: todayKst,
      current_month_kst: currentMonthKst,
      in_season_variety_slugs: varieties.filter((v) => v.is_in_korea_season_now).map((v) => v.slug),
      registered_varieties: varieties,
      stale_products: productsRes.data ?? [],
      recent_runs: runsRes.data ?? [],
    });
  } catch {
    return NextResponse.json({ error: "CONTEXT_FETCH_FAILED" }, { status: 500 });
  }
}
