import Link from "next/link";
import { VarietyCard } from "@/components/VarietyCard";
import { getCatalogData } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

export default async function NewFruitsPage() {
  const { connected, varieties } = await getCatalogData();
  if (!connected) throw new Error("도감 조회 실패");

  // 국내 최초 출시일이 공식 확인된 품종과, 최근 국내 육성·유통 확인 품종을 구분
  const officialReleaseConfirmed = varieties
    .filter((v) => v.korea_first_release_date !== null)
    .sort((a, b) =>
      String(b.korea_first_release_date).localeCompare(String(a.korea_first_release_date)),
    );

  const sortPhotoFirst = (list: typeof varieties) =>
    [...list].sort((a, b) => {
      if (Boolean(a.hero_image_path) !== Boolean(b.hero_image_path)) {
        return a.hero_image_path ? -1 : 1;
      }
      return a.id - b.id;
    });

  const domesticBred = sortPhotoFirst(
    varieties.filter((v) => v.developer_country === "대한민국"),
  );
  const importedOrClub = sortPhotoFirst(
    varieties.filter((v) => v.developer_country !== "대한민국"),
  );

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">NEW &amp; RECENT RELEASES</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          신상 과일 · 국내 출시 이력
        </h1>
        <p className="hero-desc">
          서비스가 처음 발견한 날짜(<code>first_discovered_at</code>)와 실제 국내 최초 출시일(<code>korea_first_release_date</code>)을 엄격하게 구분하여 기록합니다.
        </p>

        <section className="section-block" style={{ paddingTop: 12 }}>
          <div className="section-head">
            <div>
              <h2 className="section-title serif">국내 최초 출시일 공식 확인 품종</h2>
              <p className="section-subtitle">
                제조사·수입사 공식 보도자료 또는 공적 기록으로 국내 첫 출하일이 확인된 품종
              </p>
            </div>
          </div>

          {officialReleaseConfirmed.length > 0 ? (
            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>실제 국내 최초 출시일</th>
                    <th>품종명</th>
                    <th>공식 품종코드</th>
                    <th>개발 국가 · 기관</th>
                    <th>서비스 최초 등록일</th>
                  </tr>
                </thead>
                <tbody>
                  {officialReleaseConfirmed.map((v) => (
                    <tr key={v.id}>
                      <td>
                        <strong style={{ color: "var(--accent-terracotta)" }}>
                          {v.korea_first_release_date}
                        </strong>
                      </td>
                      <td>
                        <Link href={`/fruits/${v.slug}`} style={{ fontWeight: 700, textDecoration: "underline" }}>
                          {v.name_ko}
                        </Link>
                      </td>
                      <td>{v.official_cultivar_name ?? "미확인"}</td>
                      <td>
                        {v.developer_country} · {v.breeder_org}
                      </td>
                      <td style={{ color: "var(--ink-muted)" }}>
                        {v.first_discovered_at.slice(0, 10)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-box">공식 출시일이 확인된 품종을 불러오는 중입니다.</div>
          )}
        </section>

        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">국내 개발 신품종 ({domesticBred.length}종)</h2>
              <p className="section-subtitle">
                농촌진흥청·도 농업기술원 및 국내 민간 육종가가 개발한 국산 품종
              </p>
            </div>
          </div>
          <div className="card-grid">
            {domesticBred.map((v) => (
              <VarietyCard key={v.id} variety={v} />
            ))}
          </div>
        </section>

        <section className="section-block">
          <div className="section-head">
            <div>
              <h2 className="section-title serif">해외 육성 · 국내 유통·수입 품종 ({importedOrClub.length}종)</h2>
              <p className="section-subtitle">
                해외에서 개발되어 국내 수입 판매 또는 국내 독점·보급 재배되는 품종
              </p>
            </div>
          </div>
          <div className="card-grid">
            {importedOrClub.map((v) => (
              <VarietyCard key={v.id} variety={v} />
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
