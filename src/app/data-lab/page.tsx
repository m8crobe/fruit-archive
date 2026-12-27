import { getDataLabSnapshot } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

function formatTs(ts: string | null | undefined): string {
  if (!ts) return "미실행";
  return ts.replace("T", " ").slice(0, 16) + " UTC";
}

export default async function DataLabPage() {
  const snap = await getDataLabSnapshot();

  const interval = (code: string) => {
    const days = snap.jobs.find((job) => job.job_code === code)?.interval_days;
    return days ? `${days}일` : "미설정";
  };
  const prices = interval("fruit_price_tracker");
  const discovery = interval("fruit_discovery");
  const registry = interval("official_cultivar_registry");
  const totalAiOps = snap.methodTotals.aiSearch + snap.methodTotals.aiMatch;
  const totalCodeOps =
    snap.methodTotals.ruleHandled +
    snap.methodTotals.publicApi +
    snap.methodTotals.publicDataset;
  const totalOps = totalAiOps + totalCodeOps;
  const aiRatio = totalOps > 0 ? Math.round((totalAiOps / totalOps) * 100) : 0;
  const codeRatio = totalOps > 0 ? 100 - aiRatio : 0;

  const cumSeries = snap.cumulativeSeries;
  const maxCum = Math.max(
    1,
    ...cumSeries.map((c) => Math.max(c.cumulative_prices, c.cumulative_products, c.cumulative_news)),
  );

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">FRUIT ARCHIVE · DATA LAB</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          Data Lab — 자동화 운영 및 아키텍처
        </h1>
        <p className="hero-desc">
          공개 품종과 수집 실행 기록을 집계합니다.
          완전 성공률은 종료된 실행 중 모든 단계를 통과한 비율입니다. 부분 성공과 실패도 분모에 포함합니다.
        </p>

        {/* 1. 데이터 축적 현황 KPI */}
        <section className="section-block" style={{ paddingTop: 0 }}>
          <div className="section-head">
            <div>
              <h2 className="section-title serif">데이터 축적 현황</h2>
              <p className="section-subtitle">
                PostgreSQL 17 공개 테이블(RLS SELECT 전용)에서 실시간 집계
              </p>
            </div>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
              gap: 12,
            }}
          >
            {[
              ["과일 종류", snap.counts.categories],
              ["등록 품종", snap.counts.varieties],
              [
                "공개 실물 사진",
                `${snap.counts.photoVarieties}종 (${snap.counts.photoCoveragePct}%)`,
              ],
              ["시세 기록 품종(품목 참고가 포함)", `${snap.counts.pricedVarieties}종`],
              ["대표 규격 확정 품종", snap.counts.specsConfirmedVarieties],
              ["AI 참고 이미지", snap.counts.aiImages],
              ["사진 공개 보류", snap.counts.heldImages],
              ["가격이 있는 기록", snap.counts.validPrices],
              ["공공 조사 기록", snap.counts.publicPrices],
              ["누적 상품", snap.counts.products],
              ["가격·상태 기록", snap.counts.prices],
              ["누적 뉴스", snap.counts.news],
              ["후보 처리 건수", snap.counts.recentCandidates],
              ["검색 응답 품종", snap.counts.searchVarietiesWithVolume],
              ["관리 검색 키워드", snap.counts.searchKeywords],
              ["부분 성공 / 종료", `${snap.counts.partialRuns} / ${snap.counts.completedRuns}`],
              ["완전 성공률", snap.successRate !== null ? `${snap.successRate}%` : "집계 대기"],
            ].map(([label, val]) => (
              <div key={String(label)} className="surface-card" style={{ padding: "16px 18px" }}>
                <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{label}</div>
                <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{val}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 2. 독립 자동화 운영 현황 ({prices} / {discovery} / {registry} 주기) */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">수집 작업 설정 및 최근 실행</h2>
              <p className="section-subtitle">
                DB에 기록된 주기와 마지막 실행 시각입니다. 수동 실행도 포함되며 외부 예약의 활성 여부는 확인할 수 없습니다.
              </p>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 270px), 1fr))",
              gap: 16,
            }}
          >
            {snap.jobs.map((job) => (
              <div key={job.id} className="surface-card" style={{ padding: 20 }}>
                <div className="pill-row">
                  <span className="pill pill-season">{job.interval_days}일 주기</span>
                  <span className="pill">모델: {job.model_name}</span>
                  <span
                    className={
                      job.last_status === "success" || job.last_status === "partial_success"
                        ? "pill pill-season"
                        : job.last_status === "failed"
                          ? "pill pill-accent"
                          : "pill"
                    }
                  >
                    {job.last_status}
                  </span>
                </div>
                <h3 className="serif" style={{ fontSize: 19, margin: "4px 0 6px" }}>
                  {job.automation_name}
                </h3>
                <p style={{ fontSize: 13, color: "var(--ink-secondary)", margin: "0 0 12px" }}>
                  {job.job_code === "fruit_price_tracker" ? "소비자 시세와 공공 소매 조사값 추적" : job.display_name}
                </p>
                <dl style={{ margin: 0, fontSize: 12, display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <dt style={{ color: "var(--ink-muted)" }}>최근 실행</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>{formatTs(job.last_run_at)}</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <dt style={{ color: "var(--ink-muted)" }}>최근 성공</dt>
                    <dd style={{ margin: 0, fontWeight: 600 }}>{formatTs(job.last_success_at)}</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <dt style={{ color: "var(--ink-muted)" }}>다음 실행 가능일</dt>
                    <dd style={{ margin: 0, fontWeight: 600, color: "var(--accent-botanical)" }}>
                      {job.next_due_at ? formatTs(job.next_due_at) : "최초 실행 대기"}
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </section>

        {/* 3. 데이터 수집 방식별 현황 & AI vs 일반 코드 비율 시각화 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">수집 방식별 처리 현황 및 AI·일반 코드 역할 분담</h2>
              <p className="section-subtitle">
                실행별 작업 횟수를 합산합니다. 한 레코드가 수집과 환산에 각각 집계될 수 있습니다.
              </p>
            </div>
          </div>

          <div className="card-grid-2" style={{ marginBottom: 18 }}>
            <div className="surface-card" style={{ padding: 22 }}>
              <h3 className="serif" style={{ fontSize: 18, margin: "0 0 12px" }}>
                실행 로그의 처리 건수 및 비율 (단계 간 중복 포함)
              </h3>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: 10,
                  marginBottom: 16,
                  fontSize: 13,
                }}
              >
                {[
                  ["외부 API 처리", snap.methodTotals.publicApi],
                  ["공개 데이터셋", snap.methodTotals.publicDataset],
                  ["AI 직접 검색", snap.methodTotals.aiSearch],
                  ["AI 품종 매칭", snap.methodTotals.aiMatch],
                  ["일반 코드 규칙·환산", snap.methodTotals.ruleHandled],
                  [
                    "검증 통과 / 차단",
                    `${snap.methodTotals.validationPassed} / ${snap.methodTotals.validationFailed}`,
                  ],
                ].map(([k, v]) => (
                  <div
                    key={String(k)}
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderRadius: 8,
                      padding: "8px 12px",
                    }}
                  >
                    <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>{k}</div>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>{v}</div>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginBottom: 6 }}>
                {totalOps ? `AI 처리 ${aiRatio}% · 일반 코드와 API 처리 ${codeRatio}%` : "처리 기록 대기 중"}
              </div>
              <svg viewBox="0 0 400 22" style={{ width: "100%", height: 22, display: "block" }} role="img" aria-label="AI와 일반 코드 처리 비율">
                <rect x="0" y="0" width="400" height="22" rx="11" fill="#ECE6DA" />
                {totalOps > 0 && (
                  <>
                    <rect
                      x="0"
                      y="0"
                      width={Math.round((aiRatio / 100) * 400)}
                      height="22"
                      rx="11"
                      fill="#B84A39"
                    />
                    <rect
                      x={Math.round((aiRatio / 100) * 400)}
                      y="0"
                      width={400 - Math.round((aiRatio / 100) * 400)}
                      height="22"
                      rx="6"
                      fill="#2F5D46"
                    />
                  </>
                )}
              </svg>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, marginTop: 6, color: "var(--ink-secondary)" }}>
                <span>● AI 탐색·매칭 ({totalAiOps}건)</span>
                <span>● 일반 코드·공공 API ({totalCodeOps}건)</span>
              </div>
            </div>

            <div className="surface-card" style={{ padding: 22 }}>
              <h3 className="serif" style={{ fontSize: 18, margin: "0 0 12px" }}>
                실행별 누적 처리량 (같은 항목 재처리 포함)
              </h3>
              {cumSeries.length > 0 ? (
                <div>
                  <svg
                    viewBox="0 0 440 160"
                    style={{ width: "100%", height: "auto", display: "block" }}
                    role="img"
                    aria-label="가격·상품·뉴스 누적 처리량"
                  >
                    {[0, 0.5, 1].map((r) => {
                      const y = 130 - r * 105;
                      const labelVal = Math.round(maxCum * r);
                      return (
                        <g key={r}>
                          <line x1="36" y1={y} x2="420" y2={y} stroke="#EFE9DC" />
                          <text x="4" y={y + 4} fontSize="10" fill="#788078">
                            {labelVal}
                          </text>
                        </g>
                      );
                    })}
                    {[
                      { key: "cumulative_prices" as const, color: "#2F5D46" },
                      { key: "cumulative_products" as const, color: "#3B6E8C" },
                      { key: "cumulative_news" as const, color: "#B84A39" },
                    ].map((s) => {
                      const pts = cumSeries.map((pt, idx) => {
                        const x =
                          cumSeries.length === 1
                            ? 228
                            : 36 + (idx / (cumSeries.length - 1)) * 384;
                        const y = 130 - (pt[s.key] / maxCum) * 105;
                        return { x, y, date: pt.date };
                      });
                      return (
                        <g key={s.key}>
                          {pts.length >= 2 && (
                            <path
                              d={pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ")}
                              fill="none"
                              stroke={s.color}
                              strokeWidth="2.2"
                            />
                          )}
                          {pts.map((p, i) => (
                            <circle key={i} cx={p.x} cy={p.y} r="3.8" fill={s.color} />
                          ))}
                        </g>
                      );
                    })}
                  </svg>
                  <div style={{ display: "flex", gap: 14, fontSize: 11, color: "var(--ink-secondary)", marginTop: 6 }}>
                    <span style={{ color: "#2F5D46" }}>● 가격 처리</span>
                    <span style={{ color: "#3B6E8C" }}>● 상품 처리</span>
                    <span style={{ color: "#B84A39" }}>● 뉴스 처리</span>
                  </div>
                </div>
              ) : (
                <div className="empty-box">실행 이력이 누적되면 시계열 그래프가 자동 생성됩니다.</div>
              )}
            </div>
          </div>

          {/* 공공 API vs AI 직접 검색 역할 비교표 */}
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>수집 주체</th>
                  <th>담당 데이터 영역</th>
                  <th>대표 출처</th>
                  <th>주기</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><strong>공공 API · 일반 코드</strong></td>
                  <td>공공 소매시세, 월간 검색량, 품종코드 조회 준비</td>
                  <td>국립종자원, aT/KAMIS, 네이버 검색광고 API</td>
                  <td>{prices} / {discovery} / {registry}</td>
                </tr>
                <tr>
                  <td><strong>Antigravity 리서치</strong></td>
                  <td>소비자 실제 시세·포장 규격 검증, 신규 유통 품종 발견, 보도자료 요약</td>
                  <td>공식 보도자료·농촌진흥청·위키미디어 오픈 라이선스·국내 유통 표본(내부 DB 전용)</td>
                  <td>{prices} / {discovery}</td>
                </tr>
                <tr>
                  <td><strong>결정론적 검증·집계 모듈</strong></td>
                  <td>JSON Schema 검사, 가공품 차단, 품절 0원 차단, 100g/1kg/개당·배송비 환산, 대표 규격 선정, 멱등성 적재</td>
                  <td><code>validate_agent_output.py</code>, <code>packaging.ts</code>, <code>/api/ingest</code></td>
                  <td>매 실행 필수</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* 4. 익명 시세 집계 원칙 & 검색 인기도 운영 지표 */}
        <section className="section-block">
          <div className="card-grid-2">
            <div>
              <h2 className="section-title serif" style={{ marginBottom: 14 }}>
                가격 수집 · 내부 보관 원칙
              </h2>
              <div className="surface-card" style={{ padding: 20 }}>
                <dl style={{ margin: 0, fontSize: 13, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>시세 기록 품종(품목 참고가 포함) 수</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{snap.counts.pricedVarieties}종</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>대표 규격 확정 품종 수</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{snap.counts.specsConfirmedVarieties}종</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>내부 검증 누적 표본 상품</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{snap.counts.products}건</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>가격·상태 시계열 기록</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{snap.counts.prices}건</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>공개 화면 판매처·링크 노출</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: "var(--accent-botanical)" }}>
                      비노출 (내부 DB 전용 보관)
                    </dd>
                  </div>
                </dl>
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: "1px solid #F1EBDF",
                    fontSize: 12,
                    color: "var(--ink-secondary)",
                    lineHeight: 1.6,
                  }}
                >
                  <strong>비광고성 도감 정책:</strong> 판매처·사이트 식별자와 원본 상품 URL은 가격 정합성 검증 및 중복 방지를 위해 PostgreSQL 내부 테이블에만 보관하며, 공개 웹사이트에서는 특정 쇼핑몰 홍보나 구매 유도를 배제하고 포장 규격별 익명 시세와 변동 추이만 제공합니다.
                </div>
              </div>
            </div>

            <div>
              <h2 className="section-title serif" style={{ marginBottom: 14 }}>
                검색 인기도·트렌드 운영 현황
              </h2>
              <div className="surface-card" style={{ padding: 20 }}>
                <dl style={{ margin: 0, fontSize: 13, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>검색 응답 품종 수</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {snap.counts.searchVarietiesWithVolume} / {snap.counts.varieties}종
                    </dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>관리 검색 키워드(제외어 포함)</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>{snap.counts.searchKeywords}개</dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>누적 월간 검색량 스냅샷 / 트렌드 행</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {snap.counts.searchVolumeRecords}건 / {snap.counts.searchTrendRecords}건
                    </dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>합계 확인 / 한쪽 확인 / 양쪽 10회 미만</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {snap.searchStats.exact} / {snap.searchStats.partial} / {snap.searchStats.below}종
                    </dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>최근 검색량 수집일</dt>
                    <dd style={{ margin: 0, fontWeight: 700 }}>
                      {snap.searchStats.lastCollectedDate ?? "미수집"}
                    </dd>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <dt style={{ color: "var(--ink-muted)" }}>다음 발굴 작업 가능일</dt>
                    <dd style={{ margin: 0, fontWeight: 700, color: "var(--accent-botanical)" }}>
                      {snap.searchStats.nextDueAt ? formatTs(snap.searchStats.nextDueAt) : "최초 실행 대기"}
                    </dd>
                  </div>
                </dl>
                <div
                  style={{
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: "1px solid #F1EBDF",
                    fontSize: 12,
                    color: "var(--ink-secondary)",
                    lineHeight: 1.6,
                  }}
                >
                  <strong>제공 API 및 산정 원칙:</strong> 네이버 검색광고 API(PC+모바일 월간 검색수 합산, 10 미만은 임의 추정 금지)와 선택 연동인 네이버 데이터랩 상대 지수를 분리 저장하며, 자체 방문자 수나 문서 수를 검색량으로 혼동하지 않습니다.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 5. 최근 자동화 실행 이력 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">최근 에이전트 실행 이력</h2>
              <p className="section-subtitle">
                작업 코드, 실행 소요 시간, 검증 성공/실패 건수, 처리 건수, 탐색 출처 및 사용 검색어
              </p>
            </div>
          </div>

          {snap.runs.length > 0 ? (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Run Key · Job</th>
                    <th>실행 모드 · 모델</th>
                    <th>상태</th>
                    <th>소요</th>
                    <th>검증(통과/차단)</th>
                    <th>가격 / 뉴스 / 후보</th>
                    <th>탐색 출처 · 검색어</th>
                  </tr>
                </thead>
                <tbody>
                  {snap.runs.map((run) => (
                    <tr key={run.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        <strong>{run.run_key}</strong>
                        <div style={{ color: "var(--accent-botanical)" }}>{run.job_code}</div>
                        <div style={{ color: "var(--ink-muted)" }}>
                          {run.started_at.replace("T", " ").slice(0, 19)}
                        </div>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div>{run.execution_mode}</div>
                        <div style={{ color: "var(--ink-muted)" }}>{run.agent_model ?? "-"}</div>
                      </td>
                      <td>
                        <span
                          className={
                            run.status === "success" || run.status === "partial_success"
                              ? "pill pill-season"
                              : run.status === "failed"
                                ? "pill pill-accent"
                                : "pill"
                          }
                        >
                          {run.status}
                        </span>
                      </td>
                      <td>{run.duration_seconds}s</td>
                      <td>
                        {run.validation_passed_count} / {run.validation_failed_count}
                      </td>
                      <td>
                        {run.new_prices_count} / {run.new_news_count} / {run.new_candidates_count}
                      </td>
                      <td style={{ fontSize: 12 }}>
                        <div>
                          출처{" "}
                          {typeof run.sources_visited_count === "number"
                            ? `${run.sources_visited_count}곳`
                            : "-"}
                        </div>
                        <div style={{ color: "var(--ink-muted)" }}>
                          검색어{" "}
                          {typeof run.search_queries_count === "number"
                            ? `${run.search_queries_count}건`
                            : "-"}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-box">아직 기록된 자동화 실행 이력이 없습니다.</div>
          )}
        </section>

        {/* 6. 부분 실패 로그 & AI 평가 현황 */}
        <section className="section-block">
          <div className="card-grid-2">
            <div>
              <h2 className="section-title serif" style={{ marginBottom: 14 }}>
                부분 실패 및 차단 기록
              </h2>
              {snap.errors.length > 0 ? (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>단계</th>
                        <th>발생 시각</th>
                        <th>코드</th>

                      </tr>
                    </thead>
                    <tbody>
                      {snap.errors.map((e) => (
                        <tr key={e.id}>
                          <td>{e.stage}</td>
                          <td>{formatTs(e.occurred_at)}</td>
                          <td style={{ fontFamily: "monospace", fontSize: 12 }}>{e.error_code}</td>

                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-box">기록된 수집 오류가 없습니다.</div>
              )}
            </div>

            <div>
              <h2 className="section-title serif" style={{ marginBottom: 14 }}>
                AI 품종 매칭 평가 현황
              </h2>
              {snap.evaluations.length > 0 ? (
                <div className="surface-card" style={{ padding: 20 }}>
                  <pre style={{ margin: 0, fontSize: 12, overflowX: "auto" }}>
                    평가 표본 {String(snap.evaluations[0].dataset_size)}건
                  </pre>
                </div>
              ) : (
                <div className="empty-box">
                  <strong>정식 골든 평가 데이터셋 측정 대기 중</strong>
                  <p style={{ margin: "8px 0 0" }}>
                    충분한 실측 평가 데이터 없이 임의의 정확도 수치를 표시하지 않습니다.

                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 7. 아키텍처 & 보안 가드레일 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">클라우드 아키텍처 및 데이터 파이프라인</h2>
              <p className="section-subtitle">
                AWS Amplify Gen 3 Basic (eu-north-1) · GitHub 소스 수동 배포 · 수집 설계
              </p>
            </div>
          </div>

          <div className="surface-card" style={{ padding: 22 }}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 14,
              }}
            >
              {[
                {
                  step: "01 · Dual Automations",
                  title: "Antigravity Cloud (Flash)",
                  desc: `가격(${prices}) · 품종 발굴과 검색량(${discovery}). check_due.py로 실행 여부 확인.`,
                },
                {
                  step: "02 · Hybrid Ingestion",
                  title: "공공 API + AI 리서치",
                  desc: "공공데이터·네이버 검색광고 API는 Python 일반 코드가 직접 호출, 소비자 유통 상품·보도자료는 AI가 원본 페이지 검증.",
                },
                {
                  step: "03 · Deterministic Guard",
                  title: "규격 표준화 · 멱등성 적재",
                  desc: "가공품 차단, 품절 0원 차단, 배송비 미확인 합산 금지, 대표 규격 자동 선정 후 제한된 /api/ingest UPSERT.",
                },
                {
                  step: "04 · Persistence & Web",
                  title: "AWS Amplify Gen 3 Basic",
                  desc: "PostgreSQL 17 + 전 테이블 RLS(공개 SELECT 전용) + Next.js 16 글로벌 CDN 호스팅.",
                },
              ].map((box) => (
                <div
                  key={box.step}
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    border: "1px solid var(--border-hairline)",
                    borderRadius: 12,
                    padding: 16,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent-botanical)" }}>
                    {box.step}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, margin: "4px 0 8px" }}>
                    {box.title}
                  </div>
                  <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>{box.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 8. 등록된 공식·공공·학술 데이터 출처 (개별 쇼핑몰 출처는 내부 DB 전용 보관) */}
        <section className="section-block">
          {(() => {
            const publicSources = snap.sources;
            return (
              <>
                <h2 className="section-title serif" style={{ marginBottom: 16 }}>
                  공공·학술·공식 데이터 출처 및 준법 정책 ({publicSources.length}개)
                </h2>
                {publicSources.length > 0 ? (
                  <div className="data-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>출처명</th>
                          <th>유형</th>
                          <th>라이선스 / 정책</th>
                          <th>비고</th>
                        </tr>
                      </thead>
                      <tbody>
                        {publicSources.map((s) => (
                          <tr key={s.id}>
                            <td>
                              <a
                                href={s.base_url}
                                target="_blank"
                                rel="noreferrer"
                                style={{ fontWeight: 600, textDecoration: "underline" }}
                              >
                                {s.name}
                              </a>
                            </td>
                            <td>{s.name.startsWith("네이버") ? "민간 API" : s.source_type}</td>
                            <td>{s.license_type ?? "공식 정책 준수"}</td>
                            <td style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                              {s.robots_policy_note ?? "-"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="empty-box">공개할 출처 정보가 없습니다.</div>
                )}
              </>
            );
          })()}
        </section>
      </div>
    </main>
  );
}
