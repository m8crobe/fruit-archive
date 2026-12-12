import { NextResponse } from "next/server";
import { createPublicBackendClient } from "@/lib/amplify-backend";

export const dynamic = "force-dynamic";

/**
 * GET /api/health
 * 웹 서버 가동 상태 및 AWS Amplify Gen 3 PostgreSQL 백엔드 연결(anon 읽기) 상태를 확인한다.
 */
export async function GET() {
  const backendConfigured = Boolean(
    process.env.AMPLIFY_BACKEND_URL && process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
  );
  const ingestConfigured = Boolean(process.env.INGEST_API_TOKEN);

  if (!backendConfigured) {
    return NextResponse.json(
      {
        status: "degraded",
        backend_connected: false,
        ingest_token_configured: ingestConfigured,
        message: "백엔드 환경변수가 아직 연결되지 않았습니다.",
        checked_at: new Date().toISOString(),
      },
      { status: 503 },
    );
  }

  try {
    const client = createPublicBackendClient();
    const { count, error } = await client
      .from("fruit_categories")
      .select("*", { count: "exact", head: true });

    if (error) {
      return NextResponse.json(
        {
          status: "error",
          backend_connected: false,
          ingest_token_configured: ingestConfigured,
          error_code: error.code ?? "DB_QUERY_ERROR",
          checked_at: new Date().toISOString(),
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      status: "ok",
      backend_connected: true,
      ingest_token_configured: ingestConfigured,
      fruit_categories_count: count ?? 0,
      checked_at: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "error",
        backend_connected: false,
        ingest_token_configured: ingestConfigured,
        error_code: "HEALTH_CHECK_EXCEPTION",
        checked_at: new Date().toISOString(),
      },
      { status: 500 },
    );
  }
}
