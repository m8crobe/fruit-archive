import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";
import { computeJobDueStatus } from "@/lib/observations";
import { getOrLoadPublicApi } from "@/lib/public-api-cache";
import {
  consumeRateLimit,
  parsePositiveIntEnv,
  rateLimitHeaders,
  resolveClientIp,
} from "@/lib/rate-limit";
import { withRetry } from "@/lib/read-pages";

export const dynamic = "force-dynamic";

const JOB_STATUS_WINDOW_MS = 60_000;
const JOB_STATUS_CACHE_TTL_MS = 5_000;

/**
 * GET /api/public/job-status?job_code=fruit_price_tracker
 * Antigravity Cloud Automation이 AI 웹 검색을 시작하기 전에
 * 마지막 성공 실행 일시와 설정 주기(1일/3일/7일/30일)를 비교하여
 * 실행 대상 여부(is_due)를 먼저 판단할 수 있도록 제공하는 읽기 전용 API.
 */
export async function GET(request: Request) {
  const limit = parsePositiveIntEnv("PUBLIC_API_RATE_LIMIT_PER_MIN", 60, 1, 600);
  const ip = resolveClientIp(request);
  const decision = consumeRateLimit(`public:job-status:${ip}`, limit, JOB_STATUS_WINDOW_MS);
  const rlHeaders = rateLimitHeaders(decision);
  if (!decision.allowed) {
    return NextResponse.json(
      { error: "RATE_LIMITED" },
      { status: 429, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }

  const { searchParams } = new URL(request.url);
  const jobCode = searchParams.get("job_code");

  if (
    jobCode !== null &&
    !["fruit_price_tracker", "fruit_discovery", "official_cultivar_registry"].includes(jobCode)
  ) {
    return NextResponse.json(
      { error: "INVALID_JOB_CODE" },
      { status: 400, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }
  try {
    const cacheKey = `public:job-status:${jobCode ?? "all"}`;
    const rows = await getOrLoadPublicApi(
      cacheKey,
      JOB_STATUS_CACHE_TTL_MS,
      async () => {
        const client = createPublicBackendClient();
        const { data, error } = await withRetry(() => {
          const query = client
            .from("collection_job_state")
            .select(
              "id, job_code, automation_name, display_name, interval_days, model_name, last_run_at, last_success_at, next_due_at, last_status",
            )
            .order("id", { ascending: true });
          return jobCode ? query.eq("job_code", jobCode) : query;
        });
        if (error) return null;
        return data ?? [];
      },
      (res) => res !== null,
    );

    if (rows === null) {
      return NextResponse.json(
        { error: "JOB_STATE_QUERY_FAILED" },
        { status: 500, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
      );
    }

    if (jobCode && !rows.length) {
      return NextResponse.json(
        { error: "JOB_NOT_FOUND" },
        { status: 404, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
      );
    }
    const nowMs = Date.now();
    const jobs = rows.map((row) => {
      const intervalDays = Number(row.interval_days ?? 1);
      const due = computeJobDueStatus(row.last_success_at ? String(row.last_success_at) : null, intervalDays, nowMs);

      return {
        job_code: row.job_code,
        automation_name: row.automation_name,
        display_name:
          row.job_code === "fruit_price_tracker" ? "소비자 시세 및 공공 조사값 추적" : row.display_name,
        interval_days: intervalDays,
        model_name: row.model_name,
        last_run_at: row.last_run_at,
        last_success_at: row.last_success_at,
        next_due_at: due.next_due_at,
        last_status: row.last_status,
        is_due: due.is_due,
      };
    });

    return NextResponse.json(
      {
        checked_at: new Date(nowMs).toISOString(),
        jobs,
      },
      { headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  } catch {
    return NextResponse.json(
      { error: "JOB_STATUS_ERROR" },
      { status: 500, headers: { ...rlHeaders, "Cache-Control": "no-store" } },
    );
  }
}
