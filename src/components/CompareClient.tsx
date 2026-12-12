"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { FruitVisual } from "@/components/FruitVisual";
import {
  type EnrichedVariety,
  type FruitCategory,
  formatBrix,
  formatMonthRange,
} from "@/lib/fruit-data";

export function CompareClient({
  categories,
  varieties,
}: {
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
}) {
  // 2개 이상 품종이 있는 카테고리를 기본 선택 (예: 키위, 딸기)
  const comparableCategories = useMemo(
    () => categories.filter((c) => varieties.filter((v) => v.category_id === c.id).length >= 2),
    [categories, varieties],
  );

  const [selectedCat, setSelectedCat] = useState<string>(
    comparableCategories[0]?.slug ?? categories[0]?.slug ?? "",
  );

  const items = useMemo(
    () => varieties.filter((v) => v.category?.slug === selectedCat),
    [varieties, selectedCat],
  );

  return (
    <div>
      <div className="filter-bar compare-select">
        <select
          aria-label="비교할 과일 선택"
          value={selectedCat}
          className="select-field"
          onChange={(event) => setSelectedCat(event.target.value)}
        >
          {comparableCategories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name_ko} ({varieties.filter((v) => v.category_id === c.id).length}개 품종)
            </option>
          ))}
        </select>
      </div>
      <div className="filter-bar compare-buttons">
        {comparableCategories.map((c) => {
          const count = varieties.filter((v) => v.category_id === c.id).length;
          const active = c.slug === selectedCat;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSelectedCat(c.slug)}
              className={active ? "btn-primary" : "btn-secondary"}
              style={{ padding: "8px 14px", fontSize: 13 }}
            >
              {c.name_ko} ({count})
            </button>
          );
        })}
      </div>

      {items.length < 2 ? (
        <div className="empty-box">
          이 과일 종류에는 현재 {items.length}개 품종만 등록되어 있습니다. 다른 과일 종류(예: 키위,
          딸기)를 선택하면 여러 품종을 나란히 비교할 수 있습니다.
        </div>
      ) : (
        <div
          className="data-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="품종별 비교표, 좌우로 스크롤"
        >
          <table className="data-table comparison">
            <thead>
              <tr>
                <th style={{ width: 150 }}>비교 항목</th>
                {items.map((v) => (
                  <th key={v.id} style={{ minWidth: 210 }}>
                    <Link href={`/fruits/${v.slug}`} style={{ textDecoration: "underline" }}>
                      {v.name_ko}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>대표 이미지</th>
                {items.map((v) => (
                  <td key={v.id}>
                    <div style={{ borderRadius: 10, overflow: "hidden" }}>
                      <FruitVisual
                        slug={v.slug}
                        nameKo={v.name_ko}
                        height={130}
                        categorySlug={v.category?.slug}
                        heroImagePath={v.hero_image_path}
                        isAiGenerated={v.hero_image_is_ai_generated}
                      />
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th>공식 품종명</th>
                {items.map((v) => (
                  <td key={v.id}>
                    <strong>{v.official_cultivar_name ?? "미확인"}</strong>
                  </td>
                ))}
              </tr>
              <tr>
                <th>개발 국가 · 기관</th>
                {items.map((v) => (
                  <td key={v.id}>
                    {v.developer_country ?? "미확인"}
                    {v.breeder_org ? ` · ${v.breeder_org}` : ""}
                  </td>
                ))}
              </tr>
              <tr>
                <th>확인된 당도</th>
                {items.map((v) => (
                  <td key={v.id}>
                    <strong>{formatBrix(v.brix_min, v.brix_max)}</strong>
                  </td>
                ))}
              </tr>
              <tr>
                <th>산미 · 향</th>
                {items.map((v) => (
                  <td key={v.id}>
                    <div>{v.acidity_note ?? "미확인"}</div>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                      {v.aroma_note ?? ""}
                    </div>
                  </td>
                ))}
              </tr>
              <tr>
                <th>식감</th>
                {items.map((v) => (
                  <td key={v.id}>{v.texture_note ?? "미확인"}</td>
                ))}
              </tr>
              <tr>
                <th>국내 판매 시즌</th>
                {items.map((v) => {
                  const s = v.seasons.find((x) => x.season_type === "korea_retail_sale");
                  return (
                    <td key={v.id}>{s ? formatMonthRange(s.start_month, s.end_month) : "미확인"}</td>
                  );
                })}
              </tr>
              <tr>
                <th>후숙 여부</th>
                {items.map((v) => (
                  <td key={v.id}>
                    {v.ripening_required === null
                      ? "미확인"
                      : v.ripening_required
                        ? "후숙 필요"
                        : "바로 섭취"}
                  </td>
                ))}
              </tr>
              <tr>
                <th>일반 품종과의 차이</th>
                {items.map((v) => (
                  <td key={v.id}>{v.diff_from_common ?? "미확인"}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
