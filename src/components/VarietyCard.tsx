import Link from "next/link";
import { FruitVisual } from "@/components/FruitVisual";
import {
  type EnrichedVariety,
  formatBrix,
  formatMonthRange,
  launchStatusLabel,
} from "@/lib/fruit-data";

export function VarietyCard({ variety }: { variety: EnrichedVariety }) {
  const krSeason = variety.seasons.find((s) => s.season_type === "korea_retail_sale");

  return (
    <Link
      href={`/fruits/${variety.slug}`}
      className="surface-card surface-card-clickable"
      style={{ display: "flex", flexDirection: "column" }}
    >
      <FruitVisual
        slug={variety.slug}
        nameKo={variety.name_ko}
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
          {variety.korea_first_release_date && (
            <span className="pill pill-accent">국내 출시 기록</span>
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
            margin: "0 0 16px",
            flex: 1,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {variety.diff_from_common ?? variety.texture_note ?? "공식 품종 특성 정리 중"}
        </p>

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
          <span>{krSeason ? `국내 시즌 ${formatMonthRange(krSeason.start_month, krSeason.end_month)}` : launchStatusLabel(variety.korea_launch_status)}</span>
          <strong style={{ color: "var(--ink-secondary)", fontWeight: 600 }}>
            {formatBrix(variety.brix_min, variety.brix_max)}
          </strong>
        </div>
      </div>
    </Link>
  );
}
