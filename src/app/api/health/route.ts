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

const HEALTH_WINDOW_MS = 60_000;
const HEALTH_CACHE_TTL_MS = 5_000;

/**
 * GET /api/health
 * 최소 서비스 가동 여부만 반환한다.
 * 토큰 설정 여부, 내부 데이터 건수, DB 오류 코드는 외부로 노출하지 않는다.
 */
export async function GET(request: Request) {
  const limit = parsePositiveIntEnv("PUBLIC_API_RATE_LIMIT_PER_MIN", 60, 1, 600);
  const ip = resolveClientIp(request);
  const decision = consumeRateLimit(`health:${ip}`, limit, HEALTH_WINDOW_MS);
  const rlHeaders = rateLimitHeaders(decision);
  if (!decision.allowed) {
    return NextResponse.json(
      { status: "rate_limited" },
      { status: 429, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }

  const backendConfigured = Boolean(
    process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
  if (!backendConfigured) {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }

  try {
    const healthy = await getOrLoadPublicApi(
      "health",
      HEALTH_CACHE_TTL_MS,
      async () => {
        const client = createPublicBackendClient();
        const { error } = await client
          .from("fruit_categories")
          .select("id", { count: "exact", head: true });
        return !error;
      },
      (ok) => ok,
    );

    if (!healthy) {
      return NextResponse.json(
        { status: "unavailable" },
        { status: 503, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { status: "ok" },
      { status: 200, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { status: "unavailable" },
      { status: 503, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }
}
