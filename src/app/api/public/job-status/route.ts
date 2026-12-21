import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";

export const dynamic = "force-dynamic";

/**
 * GET /api/public/job-status?job_code=fruit_price_tracker
 * Antigravity Cloud Automation이 AI 웹 검색을 시작하기 전에
 * 마지막 성공 실행 일시와 설정 주기(3일/7일/30일)를 비교하여
 * 실행 대상 여부(is_due)를 먼저 판단할 수 있도록 제공하는 읽기 전용 API.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const jobCode = searchParams.get("job_code");

  if (
    jobCode !== null &&
    !["fruit_price_tracker", "fruit_discovery", "official_cultivar_registry"].includes(jobCode)
  ) {
    return NextResponse.json({ error: "INVALID_JOB_CODE" }, { status: 400 });
  }
  try {
    const client = createPublicBackendClient();
    const query = client.from("collection_job_state").select("*").order("id", { ascending: true });
    const { data, error } = jobCode ? await query.eq("job_code", jobCode) : await query;

    if (error) {
      return NextResponse.json({ error: "JOB_STATE_QUERY_FAILED" }, { status: 500 });
    }

    if (jobCode && !data?.length) return NextResponse.json({ error: "JOB_NOT_FOUND" }, { status: 404 });
    const nowMs = Date.now();
    // 예약 실행 소요 시간(수 분)으로 다음 날 동일 시각 크론이 1~2분 차이로 건너뛰지 않도록 2시간 유예 버퍼 적용
    const CRON_GRACE_MS = 2 * 60 * 60 * 1000;
    const jobs = (data ?? []).map((row) => {
      const intervalDays = Number(row.interval_days ?? 1);
      const lastSuccessMs = row.last_success_at ? Date.parse(String(row.last_success_at)) : NaN;
      const computedNextDueMs = Number.isNaN(lastSuccessMs)
        ? nowMs
        : lastSuccessMs + intervalDays * 24 * 60 * 60 * 1000;
      const isDue = Number.isNaN(lastSuccessMs) || nowMs + CRON_GRACE_MS >= computedNextDueMs;

      return {
        job_code: row.job_code,
        automation_name: row.automation_name,
        display_name:
          row.job_code === "fruit_price_tracker" ? "소비자 시세 및 공공 조사값 추적" : row.display_name,
        interval_days: intervalDays,
        model_name: row.model_name,
        last_run_at: row.last_run_at,
        last_success_at: row.last_success_at,
        next_due_at: new Date(computedNextDueMs).toISOString(),
        last_status: row.last_status,
        is_due: isDue,
      };
    });

    return NextResponse.json({
      checked_at: new Date(nowMs).toISOString(),
      jobs,
    });
  } catch {
    return NextResponse.json({ error: "JOB_STATUS_ERROR" }, { status: 500 });
  }
}
