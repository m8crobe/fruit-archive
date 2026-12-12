"use client";

import { useMemo, useState } from "react";
import { VarietyCard } from "@/components/VarietyCard";
import type { EnrichedVariety, FruitCategory } from "@/lib/fruit-data";

type SortKey =
  | "popular"
  | "surging"
  | "release_desc"
  | "discovered_desc"
  | "name_asc"
  | "price_asc"
  | "price_desc"
  | "season";

interface Props {
  categories: FruitCategory[];
  varieties: EnrichedVariety[];
  initialCategory?: string;
}

const PAGE_SIZE = 36;

const SORT_LABELS: Record<SortKey, { label: string; note: string }> = {
  popular: {
    label: "인기순 (외부 월간 검색량)",
    note: "네이버 검색광고 API PC+모바일 월간 검색수 합산 기준이며, 검색량 미확인 품종은 실물 사진·제철 우선으로 정렬됩니다.",
  },
  surging: {
    label: "검색 관심도 급상승순",
    note: "직전 집계 대비 월간 검색량 상승률(%) 기준입니다.",
  },
  release_desc: {
    label: "신규 출시순 (국내 최초 출시일)",
    note: "서비스 발견일이 아닌 공식 확인된 국내 최초 출시일 최신순입니다.",
  },
  discovered_desc: {
    label: "최근 등록순",
    note: "Fruit Archive 데이터베이스에 최근 발견·등록된 순서입니다.",
  },
  name_asc: {
    label: "가나다순",
    note: "품종 한글명 가나다순 정렬입니다.",
  },
  price_asc: {
    label: "가격 낮은순 (100g당 환산가 기준)",
    note: "포장 중량이 다른 상품의 총액을 단순 비교하지 않고, 현재 판매 중인 일반 상품의 100g당 환산가 최저가 기준으로 비교합니다.",
  },
  price_desc: {
    label: "가격 높은순 (100g당 환산가 기준)",
    note: "현재 판매 중인 일반 상품의 100g당 환산가 기준 높은순 정렬이며, 가격 미확인 품종은 하단에 배치됩니다.",
  },
  season: {
    label: "제철순 (국내 판매 시즌)",
    note: "이번 달 국내 실제 소매 판매 시즌인 품종을 우선 배치합니다.",
  },
};

export function FruitCatalogClient({
  categories,
  varieties,
  initialCategory = "all",
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [seasonFilter, setSeasonFilter] = useState<"all" | "in_season">("all");
  const [onlyPhoto, setOnlyPhoto] = useState(false);
  const [onlyPriced, setOnlyPriced] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("popular");
  const [query, setQuery] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const hasAnySearchVolume = useMemo(
    () =>
      varieties.some(
        (v) =>
          v.latest_search_volume &&
          !v.latest_search_volume.is_below_threshold &&
          v.latest_search_volume.total_monthly_volume !== null,
      ),
    [varieties],
  );

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = varieties.filter((v) => {
      if (selectedCategory !== "all" && v.category?.slug !== selectedCategory) {
        return false;
      }
      if (seasonFilter === "in_season" && !v.is_in_korea_season_now) {
        return false;
      }
      if (onlyPhoto && !v.hero_image_path) {
        return false;
      }
      if (onlyPriced && v.active_offer_count === 0 && v.public_avg_price_krw === null) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        v.name_ko,
        v.name_en ?? "",
        v.official_cultivar_name ?? "",
        v.breeder_org ?? "",
        v.developer_country ?? "",
        v.category?.name_ko ?? "",
        ...v.aliases.map((a) => a.alias_name),
        ...v.search_keywords.map((k) => k.keyword),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    const list = [...filtered];
    list.sort((a, b) => {
      switch (sortKey) {
        case "popular": {
          const av =
            a.latest_search_volume && !a.latest_search_volume.is_below_threshold
              ? (a.latest_search_volume.total_monthly_volume ?? -1)
              : -1;
          const bv =
            b.latest_search_volume && !b.latest_search_volume.is_below_threshold
              ? (b.latest_search_volume.total_monthly_volume ?? -1)
              : -1;
          if (bv !== av) return bv - av;
          if (Boolean(a.hero_image_path) !== Boolean(b.hero_image_path)) {
            return a.hero_image_path ? -1 : 1;
          }
          if ((a.active_offer_count > 0) !== (b.active_offer_count > 0)) {
            return a.active_offer_count > 0 ? -1 : 1;
          }
          if ((a.public_avg_price_krw !== null) !== (b.public_avg_price_krw !== null)) {
            return a.public_avg_price_krw !== null ? -1 : 1;
          }
          if (a.is_in_korea_season_now !== b.is_in_korea_season_now) {
            return a.is_in_korea_season_now ? -1 : 1;
          }
          return a.id - b.id;
        }
        case "surging": {
          const ac = a.latest_search_volume?.change_rate_pct ?? -99999;
          const bc = b.latest_search_volume?.change_rate_pct ?? -99999;
          if (bc !== ac) return bc - ac;
          return a.id - b.id;
        }
        case "release_desc": {
          const ad = a.korea_first_release_date ?? "0000-00-00";
          const bd = b.korea_first_release_date ?? "0000-00-00";
          if (bd !== ad) return bd.localeCompare(ad);
          return a.id - b.id;
        }
        case "discovered_desc":
          return b.first_discovered_at.localeCompare(a.first_discovered_at);
        case "name_asc":
          return a.name_ko.localeCompare(b.name_ko, "ko-KR");
        case "price_asc": {
          const ap = a.min_in_stock_per_100g_krw ?? Number.MAX_SAFE_INTEGER;
          const bp = b.min_in_stock_per_100g_krw ?? Number.MAX_SAFE_INTEGER;
          if (ap !== bp) return ap - bp;
          return a.id - b.id;
        }
        case "price_desc": {
          const ap = a.min_in_stock_per_100g_krw ?? -1;
          const bp = b.min_in_stock_per_100g_krw ?? -1;
          if (bp !== ap) return bp - ap;
          return a.id - b.id;
        }
        case "season": {
          if (a.is_in_korea_season_now !== b.is_in_korea_season_now) {
            return a.is_in_korea_season_now ? -1 : 1;
          }
          if (Boolean(a.hero_image_path) !== Boolean(b.hero_image_path)) {
            return a.hero_image_path ? -1 : 1;
          }
          return a.name_ko.localeCompare(b.name_ko, "ko-KR");
        }
      }
    });
    return list;
  }, [varieties, selectedCategory, seasonFilter, onlyPhoto, onlyPriced, sortKey, query]);

  const displayed = filteredAndSorted.slice(0, visibleCount);
  const hasMore = visibleCount < filteredAndSorted.length;

  return (
    <div>
      <div className="filter-bar">
        <input
          type="search"
          className="input-field"
          placeholder="과일 종류, 품종명, 영문명, 공식 코드, 별칭 검색..."
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
        />
        <select
          className="select-field"
          aria-label="과일 종류 선택"
          value={selectedCategory}
          onChange={(e) => {
            setSelectedCategory(e.target.value);
            setVisibleCount(PAGE_SIZE);
          }}
        >
          <option value="all">모든 과일 종류 ({categories.length}종)</option>
          {categories.map((c) => {
            const cnt = varieties.filter((v) => v.category_id === c.id).length;
            return (
              <option key={c.id} value={c.slug}>
                {c.name_ko} ({cnt})
              </option>
            );
          })}
        </select>
        <select
          className="select-field"
          aria-label="판매 시즌 필터"
          value={seasonFilter}
          onChange={(e) => {
            setSeasonFilter(e.target.value as "all" | "in_season");
            setVisibleCount(PAGE_SIZE);
          }}
        >
          <option value="all">전체 시즌</option>
          <option value="in_season">이번 달 국내 판매 시즌만</option>
        </select>
        <select
          className="select-field"
          aria-label="정렬 기준 선택"
          value={sortKey}
          onChange={(e) => setSortKey(e.target.value as SortKey)}
        >
          {(Object.keys(SORT_LABELS) as SortKey[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key].label}
            </option>
          ))}
        </select>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          margin: "0 0 16px",
          fontSize: 13,
          color: "var(--ink-muted)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <span>
            총 <strong style={{ color: "var(--ink-primary)" }}>{filteredAndSorted.length}개</strong> 품종
            {filteredAndSorted.length > displayed.length ? ` 중 ${displayed.length}개 표시` : " 표시 중"}
          </span>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={onlyPhoto}
              onChange={(e) => {
                setOnlyPhoto(e.target.checked);
                setVisibleCount(PAGE_SIZE);
              }}
            />
            실물 사진 확보 품종만
          </label>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={onlyPriced}
              onChange={(e) => {
                setOnlyPriced(e.target.checked);
                setVisibleCount(PAGE_SIZE);
              }}
            />
            현재 시세·공공평균 확인 품종만
          </label>
        </div>
        <span>
          {SORT_LABELS[sortKey].note}
          {(sortKey === "popular" || sortKey === "surging") && !hasAnySearchVolume
            ? " (현재 네이버 검색광고 API 키 연동 전)"
            : ""}
        </span>
      </div>

      {displayed.length === 0 ? (
        <div className="empty-box">조건에 맞는 품종이 없습니다. 검색어나 필터를 조정해 보세요.</div>
      ) : (
        <>
          <div className="card-grid">
            {displayed.map((v) => (
              <VarietyCard key={v.id} variety={v} />
            ))}
          </div>

          {hasMore && (
            <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 28 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
              >
                품종 더 보기 ({filteredAndSorted.length - displayed.length}개 남음)
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setVisibleCount(filteredAndSorted.length)}
              >
                전체 {filteredAndSorted.length}개 모두 보기
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
