import Link from "next/link";
import { notFound } from "next/navigation";
import { FruitVisual } from "@/components/FruitVisual";
import { PriceChart } from "@/components/PriceChart";
import {
  articleTypeLabel,
  availabilityLabel,
  formatBrix,
  formatKrw,
  formatMonthRange,
  getVarietyDetail,
  launchStatusLabel,
} from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

function relationTypeLabel(type: string): string {
  switch (type) {
    case "maternal_parent":
      return "모본 (어미 품종)";
    case "paternal_parent":
      return "부본 (아비 품종)";
    case "mutation_of":
      return "자연 돌연변이 기원";
    case "sibling":
      return "자매 품종";
    default:
      return "비교 품종";
  }
}

export default async function VarietyDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { variety, relationships, evidences, offers, priceSeries, news } =
    await getVarietyDetail(slug);

  if (!variety) {
    notFound();
  }

  const harvestSeasons = variety.seasons.filter((s) => s.season_type === "harvest");
  const saleSeasons = variety.seasons.filter((s) => s.season_type === "korea_retail_sale");

  return (
    <main className="page-shell">
      <div className="container">
        <div style={{ marginBottom: 18, fontSize: 13, color: "var(--ink-muted)" }}>
          <Link href="/fruits">← 과일 도감으로 돌아가기</Link>
        </div>

        {/* 상단 프로필 */}
        <section
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: 32,
            alignItems: "start",
            paddingBottom: 36,
            borderBottom: "1px solid var(--border-hairline)",
          }}
        >
          <div className="surface-card">
            <FruitVisual
              slug={variety.slug}
              nameKo={variety.name_ko}
              heroImagePath={variety.hero_image_path}
              isAiGenerated={variety.hero_image_is_ai_generated}
              height={320}
            />
          </div>

          <div>
            <div className="pill-row">
              {variety.category && <span className="pill">{variety.category.name_ko}</span>}
              {variety.brand && <span className="pill">브랜드 · {variety.brand.name_ko}</span>}
              {variety.is_in_korea_season_now && (
                <span className="pill pill-season">이번 달 국내 판매 시즌</span>
              )}
              <span className="pill">{launchStatusLabel(variety.korea_launch_status)}</span>
            </div>

            <h1 className="hero-title serif" style={{ fontSize: 38, marginBottom: 6 }}>
              {variety.name_ko}
            </h1>
            <p style={{ fontSize: 14, color: "var(--ink-muted)", margin: "0 0 18px" }}>
              {variety.name_en ?? ""}
              {variety.official_cultivar_name
                ? ` · 공식 품종명: ${variety.official_cultivar_name}`
                : ""}
            </p>

            {variety.diff_from_common && (
              <div
                style={{
                  backgroundColor: "var(--bg-subtle)",
                  borderRadius: "var(--radius-md)",
                  padding: "16px 18px",
                  marginBottom: 20,
                }}
              >
                <div style={{ fontSize: 12, fontWeight: 700, color: "var(--accent-botanical)", marginBottom: 4 }}>
                  일반 품종과의 차이점
                </div>
                <p style={{ margin: 0, fontSize: 15, color: "var(--ink-primary)" }}>
                  {variety.diff_from_common}
                </p>
              </div>
            )}

            <dl
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: "12px 20px",
                margin: 0,
                fontSize: 14,
              }}
            >
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>개발 국가 · 육종기관</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {variety.developer_country ?? "미확인"}
                  {variety.breeder_org ? ` · ${variety.breeder_org}` : ""}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>주요 재배 국가</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {variety.cultivation_countries.length > 0
                    ? variety.cultivation_countries.join(", ")
                    : "미확인"}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>확인된 당도</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {formatBrix(variety.brix_min, variety.brix_max)}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>국내 최초 출시일</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {variety.korea_first_release_date ?? "공식 출시일 미확인"}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>후숙 필요 여부</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {variety.ripening_required === null
                    ? "미확인"
                    : variety.ripening_required
                      ? "후숙 필요"
                      : "바로 섭취 가능"}
                </dd>
              </div>
              <div>
                <dt style={{ fontSize: 12, color: "var(--ink-muted)" }}>최근 업데이트</dt>
                <dd style={{ margin: "2px 0 0", fontWeight: 600 }}>
                  {variety.updated_at.slice(0, 10)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* 맛·식감·보관 & 계보·시즌 */}
        <section className="section-block">
          <div className="card-grid-2">
            <div className="surface-card" style={{ padding: 24 }}>
              <h2 className="serif" style={{ fontSize: 20, margin: "0 0 16px" }}>
                외관 · 맛 · 식감 · 보관
              </h2>
              <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12, fontSize: 14 }}>
                <li>
                  <strong style={{ color: "var(--ink-muted)", display: "block", fontSize: 12 }}>외관 및 색상</strong>
                  {variety.appearance_color ?? "미확인"}
                </li>
                <li>
                  <strong style={{ color: "var(--ink-muted)", display: "block", fontSize: 12 }}>산미</strong>
                  {variety.acidity_note ?? "미확인"}
                </li>
                <li>
                  <strong style={{ color: "var(--ink-muted)", display: "block", fontSize: 12 }}>향</strong>
                  {variety.aroma_note ?? "미확인"}
                </li>
                <li>
                  <strong style={{ color: "var(--ink-muted)", display: "block", fontSize: 12 }}>식감</strong>
                  {variety.texture_note ?? "미확인"}
                </li>
                <li>
                  <strong style={{ color: "var(--ink-muted)", display: "block", fontSize: 12 }}>후숙 및 보관 방법</strong>
                  {variety.storage_guide ?? "미확인"}
                </li>
              </ul>
            </div>

            <div className="surface-card" style={{ padding: 24 }}>
              <h2 className="serif" style={{ fontSize: 20, margin: "0 0 16px" }}>
                교배 계보 · 수확 및 판매 시즌
              </h2>
              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 12, color: "var(--ink-muted)", fontWeight: 700, marginBottom: 6 }}>
                  교배 관계
                </div>
                {relationships.length > 0 ? (
                  <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
                    {relationships.map((r) => (
                      <li key={r.id} style={{ marginBottom: 4 }}>
                        <strong>{relationTypeLabel(r.relation_type)}:</strong>{" "}
                        {r.related_name_text ?? "확인 중"}
                        {r.notes ? ` (${r.notes})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p style={{ margin: 0, fontSize: 14, color: "var(--ink-secondary)" }}>
                    공식 공개된 교배 부모본 정보 미확인
                  </p>
                )}
              </div>

              <div style={{ marginBottom: 18 }}>
                <div style={{ fontSize: 12, color: "var(--ink-muted)", fontWeight: 700, marginBottom: 6 }}>
                  수확 시기 vs 국내 판매 시즌
                </div>
                <div style={{ display: "grid", gap: 8, fontSize: 14 }}>
                  {harvestSeasons.map((s) => (
                    <div key={s.id}>
                      <span className="pill" style={{ marginRight: 8 }}>수확 ({s.country_code})</span>
                      <strong>{formatMonthRange(s.start_month, s.end_month)}</strong>
                      {s.notes ? ` · ${s.notes}` : ""}
                    </div>
                  ))}
                  {saleSeasons.map((s) => (
                    <div key={s.id}>
                      <span className="pill pill-season" style={{ marginRight: 8 }}>국내 판매</span>
                      <strong>{formatMonthRange(s.start_month, s.end_month)}</strong>
                      {s.notes ? ` · ${s.notes}` : ""}
                    </div>
                  ))}
                </div>
              </div>

              {variety.aliases.length > 0 && (
                <div>
                  <div style={{ fontSize: 12, color: "var(--ink-muted)", fontWeight: 700, marginBottom: 6 }}>
                    유통 별칭 및 표기
                  </div>
                  <div className="pill-row">
                    {variety.aliases.map((a) => (
                      <span key={a.id} className="pill">
                        {a.alias_name}
                        {a.is_ambiguous ? " (모호 표기·자동매칭 제외)" : ""}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 판매처별 가격 & 과거 가격 그래프 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">판매처별 가격 및 시계열 이력</h2>
              <p className="section-subtitle">
                회원 전용가·카드 할인은 일반 판매가와 분리 표기하며, 중량 미확인 상품은 100g당 가격을 임의 계산하지 않습니다.
              </p>
            </div>
          </div>

          {offers.length > 0 ? (
            <div className="data-table-wrap" style={{ marginBottom: 20 }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>판매처</th>
                    <th>상품명</th>
                    <th>상태</th>
                    <th>일반 판매가</th>
                    <th>중량 / 수량</th>
                    <th>100g당 환산</th>
                    <th>최근 확인일</th>
                  </tr>
                </thead>
                <tbody>
                  {offers.map((o) => (
                    <tr key={o.product_id}>
                      <td>
                        <strong>{o.retailer_name}</strong>
                        <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>{o.channel_type}</div>
                      </td>
                      <td>
                        <a
                          href={o.product_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ textDecoration: "underline" }}
                        >
                          {o.product_name}
                        </a>
                        {o.discount_condition && (
                          <div style={{ fontSize: 12, color: "var(--accent-terracotta)" }}>
                            조건: {o.discount_condition}
                          </div>
                        )}
                      </td>
                      <td>{availabilityLabel(o.current_status)}</td>
                      <td>
                        <strong>{formatKrw(o.effective_public_price_krw)}</strong>
                        {o.regular_price_krw &&
                          o.sale_price_krw &&
                          o.regular_price_krw !== o.sale_price_krw && (
                            <div style={{ fontSize: 12, color: "var(--ink-muted)", textDecoration: "line-through" }}>
                              정가 {formatKrw(o.regular_price_krw)}
                            </div>
                          )}
                      </td>
                      <td>
                        {o.weight_grams ? `${o.weight_grams}g` : "중량 미확인"}
                        {o.quantity_count ? ` / ${o.quantity_count}입` : ""}
                      </td>
                      <td>{o.price_per_100g_krw ? formatKrw(o.price_per_100g_krw) : "미계산"}</td>
                      <td>{o.observed_date_kst ?? "미확인"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-box" style={{ marginBottom: 20 }}>
              현재 연결된 실제 판매처 상품이 아직 수집되지 않았습니다. Antigravity 일일 리서치 에이전트가 허용된 판매처에서 이 품종을 확인하면 자동 표시됩니다.
            </div>
          )}

          <PriceChart series={priceSeries} />
        </section>

        {/* 관련 뉴스 & 데이터 출처 */}
        <section className="section-block">
          <div className="card-grid-2">
            <div>
              <h2 className="section-title serif" style={{ marginBottom: 16 }}>
                관련 뉴스 및 출시 소식
              </h2>
              {news.length > 0 ? (
                <div style={{ display: "grid", gap: 12 }}>
                  {news.map((n) => (
                    <a
                      key={n.id}
                      href={n.source_url}
                      target="_blank"
                      rel="noreferrer"
                      className="surface-card surface-card-clickable"
                      style={{ padding: 18 }}
                    >
                      <div className="pill-row">
                        <span className="pill">{articleTypeLabel(n.article_type)}</span>
                        <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                          {n.publisher} · {n.published_at}
                        </span>
                      </div>
                      <div style={{ fontWeight: 700, marginBottom: 6 }}>{n.title}</div>
                      <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>{n.summary_ko}</div>
                    </a>
                  ))}
                </div>
              ) : (
                <div className="empty-box">아직 이 품종에 연결된 수집 기사가 없습니다.</div>
              )}
            </div>

            <div>
              <h2 className="section-title serif" style={{ marginBottom: 16 }}>
                검증된 데이터 출처
              </h2>
              {evidences.length > 0 ? (
                <div className="surface-card" style={{ padding: 20 }}>
                  <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12, fontSize: 13 }}>
                    {evidences.map((ev) => (
                      <li key={ev.id} style={{ borderBottom: "1px solid #F1EBDF", paddingBottom: 10 }}>
                        <div style={{ fontWeight: 600 }}>{ev.evidence_quote ?? ev.field_name}</div>
                        <a
                          href={ev.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "var(--accent-botanical)", textDecoration: "underline" }}
                        >
                          {ev.evidence_url}
                        </a>
                        <div style={{ fontSize: 11, color: "var(--ink-muted)", marginTop: 2 }}>
                          검증 상태: {ev.verification_status} · 확인일: {ev.verified_at.slice(0, 10)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="empty-box">등록된 출처 근거를 불러오는 중입니다.</div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
