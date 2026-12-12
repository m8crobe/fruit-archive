import { verifiedPhoto } from "@/lib/verified-photos";
import { commodityLabel } from "@/lib/public-display";
import { kstDate } from "@/lib/observations";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FruitVisual } from "@/components/FruitVisual";
import { VarietyAnalyticsClient } from "@/components/VarietyAnalyticsClient";
import {
  articleTypeLabel,
  formatBrix,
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
  const {
    variety,
    relationships,
    evidences,
    specHistory,
    offers,
    priceSeries,
    searchVolumeHistory,
    searchTrendSeries,
    news,
  } = await getVarietyDetail(slug);

  if (!variety) {
    notFound();
  }

  const photo = verifiedPhoto(variety.slug, variety.hero_image_path);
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
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 300px), 1fr))",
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
              categorySlug={variety.category?.slug}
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

        {/* 소비자 중심 가격 아카이브 + 외부 검색 트렌드 (기간 동기화 비교) */}
        <VarietyAnalyticsClient
          today={kstDate()}
          commodity={commodityLabel(variety.slug)}
          varietyNameKo={variety.name_ko}
          categoryNameKo={variety.category?.name_ko ?? null}
          representativeSpec={variety.representative_spec}
          specHistory={specHistory}
          offers={offers}
          priceSeries={priceSeries}
          searchKeywords={variety.search_keywords}
          searchVolumeHistory={searchVolumeHistory}
          searchTrendSeries={searchTrendSeries}
        />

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
                        {ev.field_name === "hero_image_path" && variety.hero_image_is_ai_generated
                          ? <span>AI 참고 이미지 · 실사 출처 없음</span>
                          : <a href={ev.evidence_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: "var(--accent-botanical)", textDecoration: "underline" }}
                        >
                          원문 보기 ↗
                        </a>}
                        {ev.field_name === "hero_image_path" && photo && (
                          <a
                            href={photo.licenseUrl}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: "var(--accent-botanical)", marginLeft: 12, textDecoration: "underline" }}
                          >
                            사진 이용 조건 ↗
                          </a>
                        )}
                        <div style={{ fontSize: 11, color: "var(--ink-muted)", marginTop: 2 }}>
                          검증 상태: {ev.verification_status} · 확인일: {ev.verified_at.slice(0, 10)}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="empty-box">공개할 수 있는 출처가 아직 없습니다.</div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
