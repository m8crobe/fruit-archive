"use client";

import { useMemo, useState } from "react";
import { VarietyCard } from "@/components/VarietyCard";
import type { EnrichedVariety, FruitCategory } from "@/lib/fruit-data";

interface Props {
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
  initialCategory?: string;
}

export function FruitCatalogClient({
  categories,
  varieties,
  initialCategory = "all",
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [seasonFilter, setSeasonFilter] = useState<"all" | "in_season">("all");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return varieties.filter((v) => {
      if (selectedCategory !== "all" && v.category?.slug !== selectedCategory) {
        return false;
      }
      if (seasonFilter === "in_season" && !v.is_in_korea_season_now) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        v.name_ko,
        v.name_en ?? "",
        v.official_cultivar_name ?? "",
        v.breeder_org ?? "",
        v.developer_country ?? "",
        ...v.aliases.map((a) => a.alias_name),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [varieties, selectedCategory, seasonFilter, query]);

  return (
    <div>
      <div className="filter-bar">
        <input
          type="search"
          className="input-field"
          placeholder="품종명, 영문명, 공식 코드(ZES008, Scilate, 감평), 별칭 검색..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="select-field"
          aria-label="과일 종류 선택"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
        >
          <option value="all">모든 과일 종류</option>
          {categories.map((c) => (
            <option key={c.id} value={c.slug}>
              {c.name_ko}
            </option>
          ))}
        </select>
        <select
          className="select-field"
          aria-label="판매 시즌 필터"
          value={seasonFilter}
          onChange={(e) => setSeasonFilter(e.target.value as "all" | "in_season")}
        >
          <option value="all">전체 시즌</option>
          <option value="in_season">이번 달 국내 판매 시즌만</option>
        </select>
      </div>

      <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "0 0 18px" }}>
        총 <strong style={{ color: "var(--ink-primary)" }}>{filtered.length}개</strong> 품종 표시 중
      </p>

      {filtered.length === 0 ? (
        <div className="empty-box">조건에 맞는 품종이 없습니다. 검색어나 필터를 조정해 보세요.</div>
      ) : (
        <div className="card-grid">
          {filtered.map((v) => (
            <VarietyCard key={v.id} variety={v} />
          ))}
        </div>
      )}
    </div>
  );
}
