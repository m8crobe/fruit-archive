import { createPublicBackendClient } from "@/lib/amplify-backend";

export const dynamic = "force-dynamic";

interface RunRow {
  id: number;
  run_key: string;
  execution_mode: string;
  started_at: string;
  status: string;
  new_prices_count: number;
  new_news_count: number;
  new_candidates_count: number;
}

/**
 * Phase 1 최소 연동 검증용 홈 페이지
 * (상세 도감 디자인 및 화면 구현은 Phase 3에서 진행하며, 현재는 AWS PostgreSQL 17 연결과
 *  Antigravity 쓰기 API 적재 결과를 즉시 확인할 수 있는 최소 화면만 제공한다.)
 */
export default async function HomePage() {
  let connected = false;
  let errorMessage: string | null = null;
  let counts = {
    fruit_categories: 0,
    published_varieties: 0,
    retailers: 0,
    products: 0,
    price_history: 0,
    news_articles: 0,
  };
  let recentRuns: RunRow[] = [];

  try {
    const client = createPublicBackendClient();
    const [cat, varRes, ret, prod, price, news, runs] = await Promise.all([
      client.from("fruit_categories").select("*", { count: "exact", head: true }),
      client.from("fruit_varieties").select("*", { count: "exact", head: true }),
      client.from("retailers").select("*", { count: "exact", head: true }),
      client.from("products").select("*", { count: "exact", head: true }),
      client.from("price_history").select("*", { count: "exact", head: true }),
      client.from("news_articles").select("*", { count: "exact", head: true }),
      client
        .from("collection_runs")
        .select(
          "id, run_key, execution_mode, started_at, status, new_prices_count, new_news_count, new_candidates_count",
        )
        .order("started_at", { ascending: false })
        .limit(5),
    ]);

    if (cat.error) {
      errorMessage = cat.error.message;
    } else {
      connected = true;
      counts = {
        fruit_categories: cat.count ?? 0,
        published_varieties: varRes.count ?? 0,
        retailers: ret.count ?? 0,
        products: prod.count ?? 0,
        price_history: price.count ?? 0,
        news_articles: news.count ?? 0,
      };
      recentRuns = (runs.data as RunRow[]) ?? [];
    }
  } catch (e) {
    errorMessage = e instanceof Error ? e.message : "백엔드 연결 대기 중";
  }

  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "48px 24px" }}>
      <p style={{ fontSize: 13, letterSpacing: "0.08em", color: "#6B705C", margin: 0 }}>
        FRUIT ARCHIVE · PHASE 1 INFRASTRUCTURE VERIFICATION
      </p>
      <h1 style={{ fontSize: 36, margin: "10px 0 8px", fontWeight: 700 }}>
        Fruit Archive — 과일 아카이브
      </h1>
      <p style={{ fontSize: 16, color: "#4A524C", margin: "0 0 32px" }}>
        세상에는 아직 맛보지 못한 과일이 많다. (AWS Amplify Gen 3 + PostgreSQL 17 최소 연동 상태)
      </p>

      <section
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid #E6E0D4",
          borderRadius: 12,
          padding: 24,
          marginBottom: 24,
        }}
      >
        <h2 style={{ fontSize: 18, margin: "0 0 12px" }}>백엔드 연결 상태</h2>
        <p style={{ margin: 0, fontWeight: 600, color: connected ? "#2D6A4F" : "#B5483A" }}>
          {connected
            ? "연결됨 — AWS Amplify Gen 3 PostgreSQL 17 (RLS 공개 읽기 정상)"
            : `미연결 — ${errorMessage ?? "초기화 필요"}`}
        </p>
      </section>

      <section
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
          gap: 12,
          marginBottom: 24,
        }}
      >
        {[
          ["과일 분류", counts.fruit_categories],
          ["공개 품종", counts.published_varieties],
          ["판매처", counts.retailers],
          ["등록 상품", counts.products],
          ["가격 이력", counts.price_history],
          ["관련 뉴스", counts.news_articles],
        ].map(([label, val]) => (
          <div
            key={String(label)}
            style={{
              backgroundColor: "#FFFFFF",
              border: "1px solid #E6E0D4",
              borderRadius: 10,
              padding: 16,
            }}
          >
            <div style={{ fontSize: 12, color: "#6B705C" }}>{label}</div>
            <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{val}</div>
          </div>
        ))}
      </section>

      <section
        style={{
          backgroundColor: "#FFFFFF",
          border: "1px solid #E6E0D4",
          borderRadius: 12,
          padding: 24,
        }}
      >
        <h2 style={{ fontSize: 18, margin: "0 0 12px" }}>최근 자동화·연동 실행 기록 (Data Lab 미리보기)</h2>
        {recentRuns.length === 0 ? (
          <p style={{ margin: 0, color: "#6B705C", fontSize: 14 }}>
            아직 기록된 실행 이력이 없습니다. (<code>POST /api/ingest</code> 연동 테스트 대기 중)
          </p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", borderBottom: "1px solid #E6E0D4" }}>
                <th style={{ padding: "8px 4px" }}>Run Key</th>
                <th style={{ padding: "8px 4px" }}>모드</th>
                <th style={{ padding: "8px 4px" }}>상태</th>
                <th style={{ padding: "8px 4px" }}>가격</th>
                <th style={{ padding: "8px 4px" }}>뉴스</th>
                <th style={{ padding: "8px 4px" }}>신규후보</th>
              </tr>
            </thead>
            <tbody>
              {recentRuns.map((run) => (
                <tr key={run.id} style={{ borderBottom: "1px solid #F0ECE3" }}>
                  <td style={{ padding: "8px 4px", fontFamily: "monospace" }}>{run.run_key}</td>
                  <td style={{ padding: "8px 4px" }}>{run.execution_mode}</td>
                  <td style={{ padding: "8px 4px" }}>{run.status}</td>
                  <td style={{ padding: "8px 4px" }}>{run.new_prices_count}</td>
                  <td style={{ padding: "8px 4px" }}>{run.new_news_count}</td>
                  <td style={{ padding: "8px 4px" }}>{run.new_candidates_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
