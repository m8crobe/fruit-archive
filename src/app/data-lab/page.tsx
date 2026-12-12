import { getDataLabSnapshot } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

function computeNextKstSchedule(): string {
  const nowUtc = Date.now();
  const kstOffsetMs = 9 * 60 * 60 * 1000;
  const kstNow = new Date(nowUtc + kstOffsetMs);
  const next = new Date(kstNow.getTime());
  next.setUTCHours(6, 0, 0, 0);
  if (kstNow.getUTCHours() >= 6) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d} 06:00 KST (CRON_TZ=Asia/Seoul)`;
}

export default async function DataLabPage() {
  const snap = await getDataLabSnapshot();
  const nextSchedule = computeNextKstSchedule();

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">FRUIT ARCHIVE · DATA LAB</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          Data Lab — 자동화 운영 및 아키텍처
        </h1>
        <p className="hero-desc">
          채용담당자와 기술 검토자를 위해 공개하는 실제 데이터베이스 운영 현황입니다.
          모든 지표는 PostgreSQL 17 실행 기록을 직접 조회하며, API 키·인증정보·상세 스택 트레이스는 노출하지 않고 방문자의 임의 크롤링 실행을 차단합니다.
        </p>

        {/* 1. 핵심 실시간 DB 카운트 */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(165px, 1fr))",
            gap: 14,
            marginBottom: 28,
          }}
        >
          {[
            ["과일 종류", snap.counts.categories],
            ["등록 공개 품종", snap.counts.varieties],
            ["누적 상품", snap.counts.products],
            ["누적 가격 기록", snap.counts.prices],
            ["누적 뉴스", snap.counts.news],
            ["최근 신규 후보", snap.counts.recentCandidates],
            ["수집 성공률", snap.successRate !== null ? `${snap.successRate}%` : "집계 대기"],
          ].map(([label, val]) => (
            <div key={String(label)} className="surface-card" style={{ padding: "18px 20px" }}>
              <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>{label}</div>
              <div style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>{val}</div>
            </div>
          ))}
        </section>

        {/* 2. 스케줄 및 최근 실행 메타 */}
        <section className="surface-card" style={{ padding: 24, marginBottom: 32 }}>
          <div className="card-grid-2">
            <div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>최근 데이터 수집 일시</div>
              <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                {snap.lastRun ? snap.lastRun.started_at.replace("T", " ").slice(0, 19) + " UTC" : "기록 없음"}
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 10 }}>
                최근 성공 실행 일시
              </div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>
                {snap.lastSuccessRun
                  ? `${snap.lastSuccessRun.started_at.replace("T", " ").slice(0, 19)} UTC (${snap.lastSuccessRun.run_key})`
                  : "기록 없음"}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>다음 자동 수집 예정 시각</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: "var(--accent-botanical)", marginTop: 4 }}>
                {nextSchedule}
              </div>
              <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 10 }}>
                실행 엔진 및 과금 보호
              </div>
              <div style={{ fontSize: 14, marginTop: 2 }}>
                Google Antigravity Cloud Automation (Remote Agents) · AWS Amplify Gen 3 Basic ($0/월, <code>eu-north-1</code>)
              </div>
            </div>
          </div>
        </section>

        {/* 3. 최근 자동화 실행 이력 */}
        <section className="section-block" style={{ paddingTop: 0 }}>
          <div className="section-head">
            <div>
              <h2 className="section-title serif">최근 에이전트 실행 이력</h2>
              <p className="section-subtitle">
                실행 소요 시간, 검증 성공/실패 건수, 신규 적재 내역, 탐색 출처 및 사용 검색어
              </p>
            </div>
          </div>

          {snap.runs.length > 0 ? (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Run Key</th>
                    <th>실행 모드</th>
                    <th>상태</th>
                    <th>소요</th>
                    <th>검증(성공/실패)</th>
                    <th>가격 / 뉴스 / 후보</th>
                    <th>탐색 출처 · 검색어</th>
                  </tr>
                </thead>
                <tbody>
                  {snap.runs.map((run) => (
                    <tr key={run.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        <strong>{run.run_key}</strong>
                        <div style={{ color: "var(--ink-muted)" }}>
                          {run.started_at.replace("T", " ").slice(0, 19)}
                        </div>
                      </td>
                      <td>{run.execution_mode}</td>
                      <td>
                        <span
                          className={
                            run.status === "success"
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
                        <div>출처 {run.sources_visited?.length ?? 0}곳</div>
                        <div style={{ color: "var(--ink-muted)" }}>
                          검색어 {run.search_queries?.length ?? 0}건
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

        {/* 4. 최근 실패/차단 로그 & AI 평가 상태 */}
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
                        <th>코드</th>
                        <th>요약 (민감정보 제외)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snap.errors.map((e) => (
                        <tr key={e.id}>
                          <td>{e.stage}</td>
                          <td style={{ fontFamily: "monospace", fontSize: 12 }}>{e.error_code}</td>
                          <td>{e.safe_message}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="empty-box">기록된 수집 오류가 없습니다. (정상)</div>
              )}
            </div>

            <div>
              <h2 className="section-title serif" style={{ marginBottom: 14 }}>
                AI 품종 매칭 평가 현황
              </h2>
              {snap.evaluations.length > 0 ? (
                <div className="surface-card" style={{ padding: 20 }}>
                  <pre style={{ margin: 0, fontSize: 12, overflowX: "auto" }}>
                    {JSON.stringify(snap.evaluations[0], null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="empty-box">
                  <strong>정식 골든 평가 데이터셋 측정 대기 중</strong>
                  <p style={{ margin: "8px 0 0" }}>
                    충분한 실측 평가 데이터 없이 임의의 정확도 수치를 표시하지 않습니다.
                    Phase 0 초기 경계 검증(18건 샘플)에서는 일반 규칙 필터가 72.2%를 선처리하고, 모호 표기·신규 후보 27.8%만 AI 에이전트로 위임하도록 검증했습니다.
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 5. 파이프라인 구성도 · 클라우드 아키텍처 · 보안 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">데이터 파이프라인 및 클라우드 아키텍처</h2>
              <p className="section-subtitle">
                AI의 탐색·추론과 일반 코드의 결정론적 검증·멱등성 적재를 명확히 분리한 운영 설계
              </p>
            </div>
          </div>

          <div
            className="surface-card"
            style={{ padding: 24, marginBottom: 20 }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                gap: 14,
              }}
            >
              {[
                {
                  step: "01 · Scheduler & Agent",
                  title: "Antigravity Cloud Automation",
                  desc: "매일 06:00 KST (PC 종료 상태 실행). Remote Agent가 DB 컨텍스트 조회 후 우선순위 품목·신규 품종 탐색 및 정형 JSON 생성.",
                },
                {
                  step: "02 · Deterministic Guard",
                  title: "Python 검증·정규화 모듈",
                  desc: "JSON Schema 검사, 가공품 2차 차단, 날짜/단위 정규화, 중량 확인 시에만 100g당 환산, 중복 제거 및 멱등성 키 생성.",
                },
                {
                  step: "03 · Least-Privilege Write",
                  title: "Network Secrets → /api/ingest",
                  desc: "토큰은 컨테이너 쉘에 비노출(프록시 헤더 주입). API는 Bearer 검증 후 SigV4로 제한된 UPSERT만 수행(DELETE/DDL 차단).",
                },
                {
                  step: "04 · Persistence & Web",
                  title: "AWS Amplify Gen 3 (Basic $0)",
                  desc: "서버리스 PostgreSQL 17 + PostgREST Data API + 전 테이블 RLS(공개 SELECT 전용) + Next.js 글로벌 CDN 호스팅.",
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

          <div className="card-grid-2">
            <div className="surface-card" style={{ padding: 22 }}>
              <h3 className="serif" style={{ fontSize: 18, margin: "0 0 10px" }}>
                기술 스택
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--ink-secondary)", display: "grid", gap: 6 }}>
                <li><strong>프론트엔드 &amp; API:</strong> Next.js 16 (React 19, TypeScript)</li>
                <li><strong>클라우드 &amp; DB:</strong> AWS Amplify Gen 3 Basic ($0, PostgreSQL 17, RLS, PostgREST Data API)</li>
                <li><strong>AI 운영 에이전트:</strong> Google Antigravity Remote Agents + Cloud Automations</li>
                <li><strong>검증·제출 모듈:</strong> Python 3 (JSON Schema, 멱등성 키, 가공품 필터)</li>
              </ul>
            </div>

            <div className="surface-card" style={{ padding: 22 }}>
              <h3 className="serif" style={{ fontSize: 18, margin: "0 0 10px" }}>
                장애 대응 · 보안 가드레일
              </h3>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--ink-secondary)", display: "grid", gap: 6 }}>
                <li><strong>부분 실패 격리:</strong> 일부 판매처 403/타임아웃 시 <code>fetch_failed</code> 기록 후 나머지 수집 지속</li>
                <li><strong>프롬프트 인젝션 방어:</strong> 외부 웹 텍스트를 비신뢰 데이터로 취급, 임의 SQL·파일 삭제·DDL 권한 원천 제거</li>
                <li><strong>준법 수집:</strong> robots.txt·이용약관 준수, CAPTCHA/회원제 차단 우회 금지, 기사 전문 무단 저장 금지</li>
                <li><strong>7일 일시 중지 예방:</strong> 일일 오전 6시 파이프라인 접속으로 Amplify Basic 비활성 중지 자동 방지</li>
              </ul>
            </div>
          </div>
        </section>

        {/* 6. 등록된 데이터 출처 */}
        <section className="section-block">
          <h2 className="section-title serif" style={{ marginBottom: 16 }}>
            데이터 수집 출처 및 준법 정책 ({snap.sources.length}개)
          </h2>
          {snap.sources.length > 0 ? (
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
                  {snap.sources.map((s) => (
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
                      <td>{s.source_type}</td>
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
            <div className="empty-box">등록된 데이터 출처 정보를 불러오는 중입니다.</div>
          )}
        </section>
      </div>
    </main>
  );
}
