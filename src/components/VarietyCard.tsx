import { commodityLabel } from "@/lib/public-display";
import Link from "next/link";
import { FruitVisual } from "@/components/FruitVisual";
import {
  type EnrichedVariety,
  formatBrix,
  formatKrw,
  formatMonthRange,
  launchStatusLabel,
} from "@/lib/fruit-data";

export function VarietyCard({ variety }: { variety: EnrichedVariety }) {
  const krSeason = variety.seasons.find((s) => s.season_type === "korea_retail_sale");
  const vol = variety.latest_search_volume;

  return (
    <Link
      href={`/fruits/${variety.slug}`}
      className="surface-card surface-card-clickable"
      style={{ display: "flex", flexDirection: "column" }}
    >
      <FruitVisual
        slug={variety.slug}
        nameKo={variety.name_ko}
        categorySlug={variety.category?.slug}
        heroImagePath={variety.hero_image_path}
        isAiGenerated={variety.hero_image_is_ai_generated}
        height={192}
      />

      <div className="card-body" style={{ flex: 1, display: "flex", flexDirection: "column" }}>
        <div className="pill-row">
          {variety.category && <span className="pill">{variety.category.name_ko}</span>}
          {variety.is_in_korea_season_now && (
            <span className="pill pill-season">이번 달 판매 시즌</span>
          )}
          {vol?.overall_rank && (
            <span className="pill pill-accent">인기 {vol.overall_rank}위</span>
          )}
          {variety.representative_spec && (
            <span className="pill">대표 규격 {variety.representative_spec.package_spec_label}</span>
          )}
        </div>

        <h3 className="serif" style={{ fontSize: 20, margin: "0 0 4px", lineHeight: 1.3 }}>
          {variety.name_ko}
        </h3>
        <div style={{ fontSize: 12, color: "var(--ink-muted)", marginBottom: 10 }}>
          {variety.official_cultivar_name ? `품종명 ${variety.official_cultivar_name}` : ""}
          {variety.developer_country ? ` · ${variety.developer_country}` : ""}
        </div>

        <p
          style={{
            fontSize: 14,
            color: "var(--ink-secondary)",
            margin: "0 0 12px",
            flex: 1,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {variety.diff_from_common ?? variety.texture_note ?? "공식 품종 특성 정리 중"}
        </p>

        {(variety.min_in_stock_price_krw !== null ||
          variety.public_avg_price_krw !== null ||
          (vol && !vol.is_below_threshold && vol.total_monthly_volume !== null)) && (
          <div
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderRadius: 8,
              padding: "8px 10px",
              marginBottom: 12,
              fontSize: 12,
              display: "flex",
              justifyContent: "space-between",
              gap: 8,
              flexWrap: "wrap",
            }}
          >
            {variety.min_in_stock_price_krw !== null ? (
              <span>
                <strong style={{ color: "var(--accent-botanical)" }}>
                  {formatKrw(variety.min_in_stock_price_krw)}~
                </strong>
                {variety.min_in_stock_per_100g_krw !== null && (
                  <span style={{ color: "var(--ink-muted)" }}>
                    {" "}
                    (100g당 {formatKrw(variety.min_in_stock_per_100g_krw)})
                  </span>
                )}
              </span>
            ) : variety.public_avg_price_krw !== null ? (
              <span>
                <span style={{ color: "var(--ink-muted)", marginRight: 4 }}>{commodityLabel(variety.slug) ? "품목 참고가" : "공공 조사"}</span>
                <strong style={{ color: "var(--ink-primary)" }}>
                  {formatKrw(variety.public_avg_price_krw)}
                </strong>
                {variety.public_avg_spec_label && (
                  <span style={{ color: "var(--ink-muted)" }}>
                    {" "}
                    ({variety.public_avg_spec_label})
                  </span>
                )}
              </span>
            ) : (
              <span style={{ color: "var(--ink-muted)" }}>현재 시세 확인 중</span>
            )}
            {vol && !vol.is_below_threshold && vol.total_monthly_volume !== null && (
              <span style={{ color: "var(--ink-secondary)" }}>
                월 검색 {vol.total_monthly_volume.toLocaleString("ko-KR")}
              </span>
            )}
          </div>
        )}

        <div
          style={{
            borderTop: "1px solid #F0EAE0",
            paddingTop: 12,
            fontSize: 12,
            color: "var(--ink-muted)",
            display: "flex",
            justifyContent: "space-between",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span>
            {krSeason
              ? `국내 시즌 ${formatMonthRange(krSeason.start_month, krSeason.end_month)}`
              : launchStatusLabel(variety.korea_launch_status)}
          </span>
          <strong style={{ color: "var(--ink-secondary)", fontWeight: 600 }}>
            {formatBrix(variety.brix_min, variety.brix_max)}
          </strong>
        </div>
      </div>
    </Link>
  );
}
