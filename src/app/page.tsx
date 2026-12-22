import Link from "next/link";
import { FruitVisual } from "@/components/FruitVisual";
import { VarietyCard } from "@/components/VarietyCard";
import { articleTypeLabel, formatKrw, getCatalogData } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const {
    connected,
    categories,
    varieties,
    recentNews,
    latestSearchCollectedDate,
    currentMonthKst,
  } = await getCatalogData();

  // 실물 사진이 검증된 품종을 메인 카드 상단에 우선 배치 (AI 이미지 미사용)
  const sortPhotoFirst = <T extends (typeof varieties)[number]>(list: T[]) =>
    [...list].sort((a, b) => {
      if (Boolean(a.hero_image_path) !== Boolean(b.hero_image_path)) {
        return a.hero_image_path ? -1 : 1;
      }
      if ((a.active_offer_count > 0) !== (b.active_offer_count > 0)) {
        return a.active_offer_count > 0 ? -1 : 1;
      }
      return a.id - b.id;
    });

  // 다양한 과일 종류가 고르게 노출되도록 중복 카테고리 완화 선별
  const pickDiversePhotoCards = (
    pool: typeof varieties,
    count: number,
    excludeSlugs: Set<string>,
  ) => {
    const ordered = sortPhotoFirst(pool).filter((v) => !excludeSlugs.has(v.slug));
    const chosen: typeof varieties = [];
    const seenCat = new Set<number>();
    for (const v of ordered) {
      if (chosen.length >= count) break;
      if (!seenCat.has(v.category_id)) {
        chosen.push(v);
        seenCat.add(v.category_id);
      }
    }
    if (chosen.length < count) {
      const chosenIds = new Set(chosen.map((c) => c.id));
      for (const v of ordered) {
        if (chosen.length >= count) break;
        if (!chosenIds.has(v.id)) {
          chosen.push(v);
          chosenIds.add(v.id);
        }
      }
    }
    return chosen;
  };

  const heroSpotlight = varieties.find((v) => v.slug === "rubyred-kiwi") ?? varieties[0] ?? null;
  const shownSlugs = new Set<string>(heroSpotlight ? [heroSpotlight.slug] : []);

  const pricedVarieties = pickDiversePhotoCards(
    varieties.filter((v) => v.active_offer_count > 0),
    4,
    shownSlugs,
  );
  for (const v of pricedVarieties) shownSlugs.add(v.slug);

  const inSeasonVarieties = pickDiversePhotoCards(
    varieties.filter((v) => v.is_in_korea_season_now),
    4,
    shownSlugs,
  );
  for (const v of inSeasonVarieties) shownSlugs.add(v.slug);

  const ranked = varieties
    .filter(
      (v) =>
        v.latest_search_volume &&
        !v.latest_search_volume.is_below_threshold &&
        v.latest_search_volume.total_monthly_volume !== null,
    )
    .sort((a,b) => a.latest_search_volume!.overall_rank! - b.latest_search_volume!.overall_rank!);
  const popularTop10 = ranked.slice(0,10);

  const surgingVarieties = varieties
    .filter(
      (v) =>
        v.latest_search_volume?.change_rate_pct !== null &&
        v.latest_search_volume?.change_rate_pct !== undefined &&
        v.latest_search_volume.change_rate_pct > 0,
    )
    .sort(
      (a, b) =>
        (b.latest_search_volume?.change_rate_pct ?? 0) -
        (a.latest_search_volume?.change_rate_pct ?? 0),
    )
    .slice(0, 4);

  const seasonalPopular = ranked.filter((v) => v.is_in_korea_season_now).slice(0, 4);

  const recentReleaseVarieties = varieties
    .filter((v) => v.korea_first_release_date !== null)
    .sort((a, b) =>
      String(b.korea_first_release_date).localeCompare(String(a.korea_first_release_date)),
    );

  const preferredRareSlugs = [
    "yellow-dream-nectarine",
    "redhyang-kanpei",
    "hongju-seedless-grape",
    "greensis-pear",
    "musang-king-durian",
    "rubyred-kiwi",
  ];
  const rareHighlights = sortPhotoFirst(
    varieties.filter((v) => preferredRareSlugs.includes(v.slug)),
  )
    .sort((a, b) => preferredRareSlugs.indexOf(a.slug) - preferredRareSlugs.indexOf(b.slug))
    .slice(0, 4);

  return (
    <main className="page-shell">
      <div className="container">
        {/* 에디토리얼 히어로 */}
        <section className="hero-editorial">
          <div>
            <p className="eyebrow">DATA-DRIVEN KOREAN FRUIT ARCHIVE</p>
            <h1 className="hero-title serif">
              세상에는 아직 맛보지 못한
              <br />
              과일이 많다.
            </h1>
            <p className="hero-desc">
              국내에서 유통되는 희귀·신품종 과일의 실제 품종명, 육종 계보, 대표 포장 규격 기준 시장 시세와
              외부 검색 트렌드를 공공 API와 Antigravity AI Research Agent로 축적하는 과일 아카이브입니다.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href="/fruits" className="btn-primary">
                과일 도감 탐색하기 ({varieties.length}개 품종)
              </Link>
              <Link href="/calendar" className="btn-secondary">
                {currentMonthKst}월 제철 캘린더
              </Link>
              <Link href="/data-lab" className="btn-secondary">
                Data Lab 운영 현황
              </Link>
            </div>
          </div>

          {heroSpotlight && (
            <Link
              href={`/fruits/${heroSpotlight.slug}`}
              className="surface-card surface-card-clickable"
            >
              <FruitVisual
                slug={heroSpotlight.slug}
                nameKo={heroSpotlight.name_ko}
                categorySlug={heroSpotlight.category?.slug}
                heroImagePath={heroSpotlight.hero_image_path}
                isAiGenerated={heroSpotlight.hero_image_is_ai_generated}
                height={240}
              />
              <div className="card-body">
                <div className="pill-row">
                  <span className="pill pill-accent">아카이브 스포트라이트</span>
                  {heroSpotlight.official_cultivar_name && (
                    <span className="pill">품종명 {heroSpotlight.official_cultivar_name}</span>
                  )}
                </div>
                <h2 className="serif" style={{ fontSize: 22, margin: "0 0 8px" }}>
                  {heroSpotlight.name_ko}
                </h2>
                <p style={{ fontSize: 14, color: "var(--ink-secondary)", margin: 0 }}>
                  {heroSpotlight.diff_from_common}
                </p>
              </div>
            </Link>
          )}
        </section>

        {!connected && (
          <div className="empty-box" style={{ marginTop: 24 }}>
            지금 도감 정보를 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.
          </div>
        )}

        {/* 1. 최근 가격이 확인된 과일 */}
        {pricedVarieties.length > 0 && (
          <section className="section-block">
            <div className="section-head">
              <div>
                <h2 className="section-title serif">최근 실제 시세가 확인된 과일</h2>
                <p className="section-subtitle">
                  국내 실제 유통 시장에서 확인한 대표 포장 규격 기준 시세입니다. (개별 판매처·구매 링크 미노출)
                </p>
              </div>
              <Link href="/fruits" className="section-more">
                가격순으로 도감 보기 →
              </Link>
            </div>
            <div className="card-grid">
              {pricedVarieties.slice(0, 4).map((v) => (
                <VarietyCard key={v.id} variety={v} />
              ))}
            </div>
          </section>
        )}

        {/* 2. 외부 검색 인기도 (TOP 10 · 급상승 · 과일 종류별 · 제철 인기) */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">외부 검색 인기도 · 트렌드</h2>
              <p className="section-subtitle">
                네이버 검색광고 월간 검색수 · PC와 모바일 모두 수치가 확인된 품종 기준
                {latestSearchCollectedDate ? ` · 최근 업데이트 ${latestSearchCollectedDate}` : ""}
              </p>
            </div>
            <Link href="/fruits" className="section-more">
              인기순 정렬로 보기 →
            </Link>
          </div>

          {popularTop10.length > 0 ? (
            <div style={{ display: "grid", gap: 18 }}>
              <div className="surface-card" style={{ padding: 20 }}>
                <h3 className="serif" style={{ fontSize: 18, margin: "0 0 12px" }}>
                  지금 인기 있는 과일 TOP {popularTop10.length}
                </h3>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
                    gap: 10,
                  }}
                >
                  {popularTop10.map((v, idx) => (
                    <Link
                      key={v.id}
                      href={`/fruits/${v.slug}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 14px",
                        backgroundColor: "var(--bg-canvas)",
                        border: "1px solid var(--border-hairline)",
                        borderRadius: 10,
                      }}
                    >
                      <span>
                        <strong style={{ color: "var(--accent-terracotta)", marginRight: 8 }}>
                          {idx + 1}
                        </strong>
                        <strong>{v.name_ko}</strong>
                      </span>
                      <span style={{ fontSize: 12, color: "var(--ink-muted)", whiteSpace: "nowrap", flexShrink: 0, marginLeft: 8 }}>
                        월 {v.latest_search_volume?.total_monthly_volume?.toLocaleString("ko-KR")}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              {(surgingVarieties.length > 0 || seasonalPopular.length > 0) && (
                <div className="card-grid-2">
                  <div className="surface-card" style={{ padding: 20 }}>
                    <h3 className="serif" style={{ fontSize: 17, margin: "0 0 10px" }}>
                      최근 관심도 급상승 과일
                    </h3>
                    {surgingVarieties.length > 0 ? (
                      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
                        {surgingVarieties.map((v) => (
                          <li key={v.id}>
                            <Link href={`/fruits/${v.slug}`} style={{ fontWeight: 600 }}>
                              {v.name_ko}{" "}
                              <span style={{ color: "var(--accent-botanical)" }}>
                                (+{v.latest_search_volume?.change_rate_pct}%)
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ margin: 0, fontSize: 13, color: "var(--ink-muted)" }}>
                        2회 이상 주간 스냅샷 축적 시 급상승률이 산출됩니다.
                      </p>
                    )}
                  </div>

                  <div className="surface-card" style={{ padding: 20 }}>
                    <h3 className="serif" style={{ fontSize: 17, margin: "0 0 10px" }}>
                      {currentMonthKst}월 관심도 높은 제철 과일
                    </h3>
                    {seasonalPopular.length > 0 ? (
                      <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 8 }}>
                        {seasonalPopular.map((v) => (
                          <li key={v.id}>
                            <Link href={`/fruits/${v.slug}`} style={{ fontWeight: 600 }}>
                              {v.name_ko} · 월{" "}
                              {v.latest_search_volume?.total_monthly_volume?.toLocaleString("ko-KR")}회
                              {v.min_in_stock_price_krw
                                ? ` · 확인가 ${formatKrw(v.min_in_stock_price_krw)}~`
                                : ""}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p style={{ margin: 0, fontSize: 13, color: "var(--ink-muted)" }}>
                        이번 달 판매 시즌 품종의 검색량이 집계되면 표시됩니다.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="empty-box">
              PC와 모바일 검색수가 모두 확인된 품종이 생기면 순위가 표시됩니다.
            </div>
          )}
        </section>

        {/* 3. 이번 달 판매 시즌 과일 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">{currentMonthKst}월, 지금 국내 판매 시즌인 과일</h2>
              <p className="section-subtitle">
                수확 시기와 구분된 국내 실제 소매 유통 시즌 기준입니다.
              </p>
            </div>
            <Link href="/calendar" className="section-more">
              월별 캘린더 전체 보기 →
            </Link>
          </div>
          {inSeasonVarieties.length > 0 ? (
            <div className="card-grid">
              {inSeasonVarieties.slice(0, 4).map((v) => (
                <VarietyCard key={v.id} variety={v} />
              ))}
            </div>
          ) : (
            <div className="empty-box">이번 달 국내 판매 시즌으로 등록된 품종을 불러오는 중입니다.</div>
          )}
        </section>

        {/* 4. 생소한 품종 추천 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">생소한 품종 큐레이션</h2>
              <p className="section-subtitle">
                일반 품종과 과육 색상·향·출하 기간이 뚜렷하게 다른 국내 유통 품종들입니다.
              </p>
            </div>
            <Link href="/compare" className="section-more">
              품종 나란히 비교하기 →
            </Link>
          </div>
          <div className="card-grid">
            {(rareHighlights.length > 0 ? rareHighlights : varieties.slice(0, 4)).map((v) => (
              <VarietyCard key={v.id} variety={v} />
            ))}
          </div>
        </section>

        {/* 5. 과일 종류별 탐색 */}
        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">과일 종류별 탐색</h2>
              <p className="section-subtitle">
                과일 대분류별로 세부 품종과 교배 계보를 살펴보세요.
              </p>
            </div>
            <Link href="/fruits" className="section-more">
              전체 도감 보기 →
            </Link>
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(170px, 1fr))",
              gap: 14,
            }}
          >
            {categories.map((cat) => {
              const count = varieties.filter((v) => v.category_id === cat.id).length;
              return (
                <Link
                  key={cat.id}
                  href={`/fruits?category=${cat.slug}`}
                  className="surface-card surface-card-clickable"
                  style={{ padding: "18px 20px" }}
                >
                  <div style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                    {cat.scientific_genus ?? cat.name_en ?? ""}
                  </div>
                  <div className="serif" style={{ fontSize: 19, fontWeight: 700, margin: "4px 0" }}>
                    {cat.name_ko}
                  </div>
                  <div style={{ fontSize: 13, color: "var(--accent-botanical)", fontWeight: 600 }}>
                    등록 품종 {count}종
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 6. 최근 국내 출시 & 최신 뉴스 */}
        <section className="section-block">
          <div className="card-grid-2" style={{ alignItems: "start" }}>
            <div>
              <div className="section-head">
                <div>
                  <h2 className="section-title serif">국내 출시 기록</h2>
                  <p className="section-subtitle">
                    서비스 발견일이 아닌 실제 국내 최초 출시 확인 품종
                  </p>
                </div>
                <Link href="/new" className="section-more">
                  신상 과일 보기 →
                </Link>
              </div>
              {recentReleaseVarieties.length > 0 ? (
                <>
                  <div className="home-feed-scroll home-feed-releases">
                    {recentReleaseVarieties.map((v) => (
                      <Link
                        key={v.id}
                        href={`/fruits/${v.slug}`}
                        className="surface-card surface-card-clickable"
                        style={{ padding: "16px 20px", display: "block" }}
                      >
                        <div style={{ fontSize: 12, color: "var(--accent-terracotta)", fontWeight: 600 }}>
                          국내 첫 출하 {v.korea_first_release_date}
                        </div>
                        <div className="serif" style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                          {v.name_ko} {v.official_cultivar_name ? `(${v.official_cultivar_name})` : ""}
                        </div>
                        <div style={{ fontSize: 13, color: "var(--ink-secondary)", marginTop: 4 }}>
                          {v.breeder_org ?? v.developer_country}
                        </div>
                      </Link>
                    ))}
                  </div>
                  {recentReleaseVarieties.length > 3 && (
                    <p className="home-feed-hint">
                      총 {recentReleaseVarieties.length}건 · 아래로 스크롤해 더 보기
                    </p>
                  )}
                </>
              ) : (
                <div className="empty-box">
                  공식 국내 최초 출시일이 확인된 품종이 추가되면 자동으로 표시됩니다.
                </div>
              )}
            </div>

            <div>
              <div className="section-head">
                <div>
                  <h2 className="section-title serif">최신 과일·출시 뉴스</h2>
                  <p className="section-subtitle">
                    저작권 정책 준수 · 원문 링크 및 400자 이내 요약만 기록
                  </p>
                </div>
              </div>
              {recentNews.length > 0 ? (
                <>
                  <div className="home-feed-scroll home-feed-news">
                    {recentNews.map((n) => (
                      <a
                        key={n.id}
                        href={n.source_url}
                        target="_blank"
                        rel="noreferrer"
                        className="surface-card surface-card-clickable"
                        style={{ padding: "16px 20px", display: "block" }}
                      >
                        <div className="pill-row">
                          <span className="pill">{articleTypeLabel(n.article_type)}</span>
                          <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>
                            {n.publisher} · {n.published_at}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
                          {n.title}
                        </div>
                        <div
                          className="home-feed-news-summary"
                          style={{ fontSize: 13, color: "var(--ink-secondary)" }}
                        >
                          {n.summary_ko}
                        </div>
                      </a>
                    ))}
                  </div>
                  {recentNews.length > 3 && (
                    <p className="home-feed-hint">
                      총 {recentNews.length}건 · 아래로 스크롤해 더 보기
                    </p>
                  )}
                </>
              ) : (
                <div className="empty-box">
                  아직 수집된 기사가 없습니다. Antigravity 리서치 에이전트가 실행되면 공식 보도자료 및 출시 기사가 자동 축적됩니다.
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
