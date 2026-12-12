"use client";

import { useMemo, useState } from "react";
import {
  type PriceHistoryPoint,
  type PriceOfferView,
  type RepresentativeSpecRecord,
  type SpecHistoryRecord,
  availabilityLabel,
  formatKrw,
  qualityTierLabel,
  retailerGroupLabel,
} from "@/lib/fruit-data";

export type PeriodKey = "30d" | "90d" | "6m" | "1y" | "all";
type UnitMode = "representative" | "per_100g" | "per_1kg" | "per_unit" | string;
type PriceBasis = "product_price" | "with_shipping";

interface Props {
  varietyNameKo: string;
  representativeSpec: RepresentativeSpecRecord | null;
  specHistory: SpecHistoryRecord[];
  offers: PriceOfferView[];
  priceSeries: PriceHistoryPoint[];
  period?: PeriodKey;
  onPeriodChange?: (next: PeriodKey) => void;
}

interface ChartPoint {
  date: string;
  value: number;
  specLabel: string;
  retailerLabel: string;
  productCount: number;
  hasDiscount: boolean;
  basisLabel: string;
}

const SERIES_COLORS = [
  "#2F5D46",
  "#B84A39",
  "#A97920",
  "#3B6E8C",
  "#7D4E7A",
  "#5B7A3B",
  "#9B5B34",
];

const CHANNEL_GROUPS: Array<{
  key: string;
  label: string;
  color: string;
  dashed?: boolean;
  match: (group: string) => boolean;
}> = [
  {
    key: "group:online_all",
    label: "온라인 전체 (중앙값)",
    color: "#2B5B84",
    match: (g) =>
      [
        "online_specialty",
        "online_marketplace",
        "farm_direct",
        "producer_official",
        "hypermarket",
        "department_store",
      ].includes(g),
  },
  {
    key: "group:online_specialty",
    label: "온라인 전문몰",
    color: "#5E437A",
    match: (g) => g === "online_specialty",
  },
  {
    key: "group:online_marketplace",
    label: "온라인 오픈마켓",
    color: "#3A7D7C",
    match: (g) => g === "online_marketplace",
  },
  {
    key: "group:farm_direct",
    label: "산지 직송·직영몰",
    color: "#4F772D",
    match: (g) => g === "farm_direct" || g === "producer_official",
  },
  {
    key: "group:hypermarket",
    label: "대형마트",
    color: "#B84A39",
    match: (g) => g === "hypermarket" || g === "warehouse_club",
  },
  {
    key: "group:department_store",
    label: "백화점",
    color: "#9A6B2F",
    match: (g) => g === "department_store",
  },
  {
    key: "group:public_retail_avg",
    label: "공공기관 평균 소매가",
    color: "#6B7280",
    dashed: true,
    match: (g) => g === "public_retail_avg" || g === "wholesale_market",
  },
];

function median(nums: number[]): number {
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

function daysForPeriod(period: PeriodKey): number | null {
  switch (period) {
    case "30d":
      return 30;
    case "90d":
      return 90;
    case "6m":
      return 180;
    case "1y":
      return 365;
    default:
      return null;
  }
}

function formatPriceRange(prices: number[]): string {
  if (prices.length === 0) return "확인된 판매가 없음";
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return min === max
    ? formatKrw(min)
    : `${min.toLocaleString("ko-KR")} ~ ${max.toLocaleString("ko-KR")}원`;
}

export function InteractivePriceSection({
  varietyNameKo,
  representativeSpec,
  specHistory,
  offers,
  priceSeries,
  period: controlledPeriod,
  onPeriodChange,
}: Props) {
  const [unitMode, setUnitMode] = useState<UnitMode>("representative");
  const [internalPeriod, setInternalPeriod] = useState<PeriodKey>("all");
  const [priceBasis, setPriceBasis] = useState<PriceBasis>("product_price");
  const [channelFilter, setChannelFilter] = useState<string>("all");
  const [showMedianSeries, setShowMedianSeries] = useState(true);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [selectedRetailerCodes, setSelectedRetailerCodes] = useState<string[]>(() =>
    Array.from(new Set(priceSeries.map((p) => p.retailer_code))),
  );
  const [hoveredPoint, setHoveredPoint] = useState<ChartPoint | null>(null);

  const period = controlledPeriod ?? internalPeriod;
  const setPeriod = (next: PeriodKey) => {
    setInternalPeriod(next);
    onPeriodChange?.(next);
  };

  // 소비자 판매 상품 vs 공공 참고 시세 분리
  const retailOffers = useMemo(
    () =>
      offers.filter(
        (o) =>
          o.retailer_group !== "public_retail_avg" &&
          o.retailer_group !== "wholesale_market",
      ),
    [offers],
  );
  const publicAuxOffers = useMemo(
    () =>
      offers.filter(
        (o) =>
          o.retailer_group === "public_retail_avg" ||
          o.retailer_group === "wholesale_market",
      ),
    [offers],
  );

  // 판매 채널 필터 옵션
  const presentChannelGroups = useMemo(() => {
    const set = new Set(retailOffers.map((o) => o.retailer_group));
    return Array.from(set);
  }, [retailOffers]);

  const filteredRetailOffers = useMemo(() => {
    if (channelFilter === "all") return retailOffers;
    if (channelFilter === "online_all") {
      return retailOffers.filter((o) => o.channel_type === "online");
    }
    return retailOffers.filter((o) => o.retailer_group === channelFilter);
  }, [retailOffers, channelFilter]);

  // 판매 채널별 현재 판매가 범위 요약 (동일/비교 가능한 일반 상품 기준)
  const channelSummary = useMemo(() => {
    const activeStandard = retailOffers.filter(
      (o) =>
        o.current_status === "in_stock" &&
        o.effective_public_price_krw !== null &&
        o.quality_tier !== "gift" &&
        !o.is_gift_set,
    );
    const onlinePrices = activeStandard
      .filter((o) => o.channel_type === "online")
      .map((o) => o.effective_public_price_krw!);
    const hyperPrices = activeStandard
      .filter((o) => o.retailer_group === "hypermarket" || o.retailer_group === "warehouse_club")
      .map((o) => o.effective_public_price_krw!);
    const deptPrices = activeStandard
      .filter((o) => o.retailer_group === "department_store")
      .map((o) => o.effective_public_price_krw!);
    const directPrices = activeStandard
      .filter((o) => o.retailer_group === "farm_direct" || o.retailer_group === "producer_official")
      .map((o) => o.effective_public_price_krw!);
    const allPrices = activeStandard.map((o) => o.effective_public_price_krw!);
    const lowestProduct =
      activeStandard.length > 0
        ? activeStandard.reduce((best, cur) =>
            (cur.effective_public_price_krw ?? Infinity) <
            (best.effective_public_price_krw ?? Infinity)
              ? cur
              : best,
          )
        : null;

    return {
      onlineRange: formatPriceRange(onlinePrices),
      hyperRange: formatPriceRange(hyperPrices),
      deptRange: formatPriceRange(deptPrices),
      directRange: formatPriceRange(directPrices),
      lowestPrice: allPrices.length > 0 ? Math.min(...allPrices) : null,
      lowestOffer: lowestProduct,
    };
  }, [retailOffers]);

  // 대표 판매 규격 기준 현재 구매 가능(in_stock) 가격 범위 산출 (다른 중량 혼합 금지!)
  const repInStockOffers = useMemo(() => {
    const active = retailOffers.filter(
      (o) =>
        o.current_status === "in_stock" &&
        o.effective_public_price_krw !== null &&
        !o.is_gift_set &&
        o.quality_tier !== "gift",
    );
    if (!representativeSpec) return active;
    return active.filter((o) => o.package_spec_key === representativeSpec.package_spec_key);
  }, [retailOffers, representativeSpec]);

  const repPriceRange = useMemo(() => {
    const prices = repInStockOffers
      .map((o) => o.effective_public_price_krw!)
      .filter((n) => n >= 100);
    if (prices.length === 0) return null;
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const per100g = repInStockOffers
      .map((o) => o.price_per_100g_krw)
      .filter((n): n is number => n !== null && n > 0);
    const shipTotals = repInStockOffers
      .filter((o) => o.shipping_known && o.total_price_with_shipping_krw !== null)
      .map((o) => o.total_price_with_shipping_krw!);
    const latestDate = repInStockOffers
      .map((o) => o.observed_date_kst)
      .filter((d): d is string => Boolean(d))
      .sort()
      .at(-1);

    return {
      min,
      max,
      min100g: per100g.length > 0 ? Math.min(...per100g) : null,
      max100g: per100g.length > 0 ? Math.max(...per100g) : null,
      minWithShip: shipTotals.length > 0 ? Math.min(...shipTotals) : null,
      maxWithShip: shipTotals.length > 0 ? Math.max(...shipTotals) : null,
      latestDate: latestDate ?? null,
      retailerCount: new Set(repInStockOffers.map((o) => o.retailer_code)).size,
    };
  }, [repInStockOffers]);

  // 기타 확인된 포장 규격 목록
  const otherSpecs = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of priceSeries) {
      if (
        p.package_spec_key &&
        p.package_spec_label &&
        p.package_spec_key !== representativeSpec?.package_spec_key
      ) {
        map.set(p.package_spec_key, p.package_spec_label);
      }
    }
    return Array.from(map.entries());
  }, [priceSeries, representativeSpec]);

  // 그래프에 존재하는 판매처 목록
  const availableRetailers = useMemo(() => {
    const map = new Map<string, { name: string; group: string }>();
    for (const p of priceSeries) {
      if (!map.has(p.retailer_code)) {
        map.set(p.retailer_code, { name: p.retailer_name, group: p.retailer_group });
      }
    }
    return Array.from(map.entries());
  }, [priceSeries]);

  // 실제 데이터가 존재하는 채널 그룹만 토글 노출
  const availableChannelSeries = useMemo(
    () =>
      CHANNEL_GROUPS.filter((cg) =>
        priceSeries.some((p) => cg.match(p.retailer_group)),
      ),
    [priceSeries],
  );

  const toggleRetailer = (code: string) => {
    setSelectedRetailerCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const toggleChannelGroup = (key: string) => {
    setSelectedGroups((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  // 단위·기간·배송비 기준 필터 적용 후 그래프 계열 산출 (배송비 포함/제외 혼합 및 누락일 보간 금지)
  const { filteredPoints, seriesLines, stats, unitLabel, basisLabel } = useMemo(() => {
    const days = daysForPeriod(period);
    const cutoffIso =
      days !== null
        ? new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        : null;

    let label = representativeSpec?.package_spec_label ?? "대표 규격";
    if (unitMode === "per_100g") label = "100g당 환산가";
    else if (unitMode === "per_1kg") label = "1kg당 환산가";
    else if (unitMode === "per_unit") label = "개당 환산가";
    else if (unitMode !== "representative") {
      const found = otherSpecs.find(([k]) => k === unitMode);
      if (found) label = found[1];
    }

    const activeBasisLabel =
      priceBasis === "with_shipping" ? "배송비 포함 총액 기준" : "상품 판매가 기준";

    const extractValue = (p: PriceHistoryPoint): number | null => {
      // 배송비 포함 총액 모드에서는 배송비가 확인된(shipping_known=true) 상품만 사용 (혼합 금지!)
      if (priceBasis === "with_shipping") {
        if (!p.shipping_known || p.total_price_with_shipping_krw === null) return null;
        if (unitMode === "representative") {
          if (representativeSpec && p.package_spec_key !== representativeSpec.package_spec_key) {
            return null;
          }
          return p.total_price_with_shipping_krw;
        }
        // 환산 단위 모드에서 배송비 포함가는 상품 총액 단위로 비교하도록 대표/개별 규격에서만 허용
        if (unitMode === "per_100g" || unitMode === "per_1kg" || unitMode === "per_unit") {
          return null;
        }
        return p.package_spec_key === unitMode ? p.total_price_with_shipping_krw : null;
      }

      if (unitMode === "representative") {
        if (representativeSpec && p.package_spec_key !== representativeSpec.package_spec_key) {
          return null;
        }
        return p.effective_public_price_krw;
      }
      if (unitMode === "per_100g") return p.price_per_100g_krw;
      if (unitMode === "per_1kg") return p.price_per_1kg_krw;
      if (unitMode === "per_unit") return p.price_per_unit_krw;
      return p.package_spec_key === unitMode ? p.effective_public_price_krw : null;
    };

    const valid: Array<PriceHistoryPoint & { metricValue: number }> = [];
    for (const p of priceSeries) {
      if (cutoffIso && p.observed_date_kst < cutoffIso) continue;
      const val = extractValue(p);
      if (val === null || val < 100) continue;
      valid.push({ ...p, metricValue: val });
    }

    const lines: Array<{
      id: string;
      name: string;
      color: string;
      dashed: boolean;
      points: ChartPoint[];
    }> = [];

    const retailOnly = valid.filter(
      (p) => p.retailer_group !== "public_retail_avg" && p.retailer_group !== "wholesale_market",
    );

    if (showMedianSeries && retailOnly.length > 0) {
      const byDate = new Map<string, typeof retailOnly>();
      for (const p of retailOnly) {
        const arr = byDate.get(p.observed_date_kst) ?? [];
        arr.push(p);
        byDate.set(p.observed_date_kst, arr);
      }
      const pts: ChartPoint[] = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, arr]) => ({
          date,
          value: median(arr.map((x) => x.metricValue)),
          specLabel: label,
          retailerLabel: `전체 판매처 중앙값 (${new Set(arr.map((x) => x.retailer_code)).size}곳)`,
          productCount: new Set(arr.map((x) => x.product_id)).size,
          hasDiscount: arr.some((x) => x.has_discount),
          basisLabel: activeBasisLabel,
        }));
      lines.push({
        id: "__median__",
        name: "전체 판매처 중앙값",
        color: "#1F2421",
        dashed: false,
        points: pts,
      });
    }

    // 채널 그룹별 집계 계열 (단일 매장 가격이 아닌 그룹 중앙값임을 명확히 표기)
    for (const cg of availableChannelSeries) {
      if (!selectedGroups.includes(cg.key)) continue;
      const gPoints = valid.filter((p) => cg.match(p.retailer_group));
      if (gPoints.length === 0) continue;
      const byDate = new Map<string, typeof gPoints>();
      for (const p of gPoints) {
        const arr = byDate.get(p.observed_date_kst) ?? [];
        arr.push(p);
        byDate.set(p.observed_date_kst, arr);
      }
      const pts: ChartPoint[] = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, arr]) => ({
          date,
          value: median(arr.map((x) => x.metricValue)),
          specLabel: label,
          retailerLabel: `${cg.label} (그룹 집계 · ${new Set(arr.map((x) => x.retailer_code)).size}곳)`,
          productCount: new Set(arr.map((x) => x.product_id)).size,
          hasDiscount: arr.some((x) => x.has_discount),
          basisLabel: activeBasisLabel,
        }));
      lines.push({
        id: cg.key,
        name: cg.label,
        color: cg.color,
        dashed: Boolean(cg.dashed),
        points: pts,
      });
    }

    // 개별 판매처 계열
    availableRetailers.forEach(([code, info], idx) => {
      if (!selectedRetailerCodes.includes(code)) return;
      const rPoints = valid.filter((p) => p.retailer_code === code);
      if (rPoints.length === 0) return;
      const byDate = new Map<string, typeof rPoints>();
      for (const p of rPoints) {
        const arr = byDate.get(p.observed_date_kst) ?? [];
        arr.push(p);
        byDate.set(p.observed_date_kst, arr);
      }
      const pts: ChartPoint[] = Array.from(byDate.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, arr]) => ({
          date,
          value: Math.min(...arr.map((x) => x.metricValue)),
          specLabel: arr[0].package_spec_label ?? label,
          retailerLabel: info.name,
          productCount: new Set(arr.map((x) => x.product_id)).size,
          hasDiscount: arr.some((x) => x.has_discount),
          basisLabel: activeBasisLabel,
        }));
      lines.push({
        id: code,
        name: info.name,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        dashed: info.group === "public_retail_avg" || info.group === "wholesale_market",
        points: pts,
      });
    });

    const dates = Array.from(new Set(retailOnly.map((p) => p.observed_date_kst))).sort();
    const dailyValues = dates.map((d) => {
      const vals = retailOnly
        .filter((p) => p.observed_date_kst === d)
        .map((p) => p.metricValue);
      return { date: d, value: median(vals) };
    });

    const latest = dailyValues.at(-1) ?? null;
    const prev = dailyValues.length >= 2 ? dailyValues[dailyValues.length - 2] : null;
    const changePct =
      latest && prev && prev.value > 0
        ? Number((((latest.value - prev.value) / prev.value) * 100).toFixed(1))
        : null;

    const cutoff30 = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const cutoff90 = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);
    const v30 = dailyValues.filter((x) => x.date >= cutoff30).map((x) => x.value);
    const v90 = dailyValues.filter((x) => x.date >= cutoff90).map((x) => x.value);

    const allVals = retailOnly.map((p) => ({ date: p.observed_date_kst, val: p.metricValue }));
    const minEntry =
      allVals.length > 0
        ? allVals.reduce((best, cur) => (cur.val < best.val ? cur : best))
        : null;
    const maxEntry =
      allVals.length > 0
        ? allVals.reduce((best, cur) => (cur.val > best.val ? cur : best))
        : null;

    return {
      filteredPoints: valid,
      seriesLines: lines,
      unitLabel: label,
      basisLabel: activeBasisLabel,
      stats: {
        latestValue: latest?.value ?? null,
        latestDate: latest?.date ?? null,
        changePct,
        avg30d: v30.length > 0 ? Math.round(v30.reduce((a, b) => a + b, 0) / v30.length) : null,
        avg90d: v90.length > 0 ? Math.round(v90.reduce((a, b) => a + b, 0) / v90.length) : null,
        minValue: minEntry?.val ?? null,
        minDate: minEntry?.date ?? null,
        maxValue: maxEntry?.val ?? null,
        surveyCount: dates.length,
        activeRetailers: new Set(
          retailOffers
            .filter((o) => o.current_status === "in_stock" && o.effective_public_price_krw !== null)
            .map((o) => o.retailer_code),
        ).size,
      },
    };
  }, [
    priceSeries,
    period,
    unitMode,
    priceBasis,
    representativeSpec,
    otherSpecs,
    showMedianSeries,
    availableChannelSeries,
    selectedGroups,
    availableRetailers,
    selectedRetailerCodes,
    retailOffers,
  ]);

  // SVG 좌표 계산
  const chartDims = { width: 720, height: 250, padL: 66, padR: 24, padT: 22, padB: 32 };
  const allChartDates = Array.from(
    new Set(seriesLines.flatMap((l) => l.points.map((p) => p.date))),
  ).sort();
  const allChartVals = seriesLines.flatMap((l) => l.points.map((p) => p.value));
  const minY = allChartVals.length > 0 ? Math.min(...allChartVals) : 0;
  const maxY = allChartVals.length > 0 ? Math.max(...allChartVals) : 10000;
  const padSpan = Math.max(500, Math.round((maxY - minY) * 0.15));
  const yLow = Math.max(0, minY - padSpan);
  const yHigh = maxY + padSpan;

  const xPos = (date: string) => {
    if (allChartDates.length <= 1) return (chartDims.padL + chartDims.width - chartDims.padR) / 2;
    const idx = allChartDates.indexOf(date);
    return (
      chartDims.padL +
      (idx / (allChartDates.length - 1)) * (chartDims.width - chartDims.padL - chartDims.padR)
    );
  };
  const yPos = (val: number) =>
    chartDims.height -
    chartDims.padB -
    ((val - yLow) / Math.max(1, yHigh - yLow)) *
      (chartDims.height - chartDims.padT - chartDims.padB);

  return (
    <div>
      {/* 1. 소비자 중심 대표 가격 히어로 카드 (표시 우선순위 1~6) */}
      <div className="surface-card" style={{ padding: "24px 26px", marginBottom: 18 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: 20,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div className="pill-row">
              <span className="pill pill-season">
                대표 판매 규격: {representativeSpec ? representativeSpec.package_spec_label : "규격 수집 중"}
              </span>
              {representativeSpec && (
                <span className="pill">{representativeSpec.basis_label}</span>
              )}
            </div>

            {repPriceRange ? (
              <>
                <div
                  className="serif"
                  style={{ fontSize: 34, fontWeight: 700, letterSpacing: "-0.02em", margin: "6px 0 4px" }}
                >
                  {repPriceRange.min === repPriceRange.max
                    ? formatKrw(repPriceRange.min)
                    : `${repPriceRange.min.toLocaleString("ko-KR")} ~ ${repPriceRange.max.toLocaleString("ko-KR")}원`}
                </div>
                <div style={{ fontSize: 14, color: "var(--ink-secondary)" }}>
                  {repPriceRange.min100g !== null && repPriceRange.max100g !== null
                    ? repPriceRange.min100g === repPriceRange.max100g
                      ? `보조 비교 · 100g당 ${formatKrw(repPriceRange.min100g)}`
                      : `보조 비교 · 100g당 ${repPriceRange.min100g.toLocaleString("ko-KR")} ~ ${repPriceRange.max100g.toLocaleString("ko-KR")}원`
                    : "중량 미표기 상품은 100g당 환산가를 임의 계산하지 않습니다."}
                </div>
                {repPriceRange.minWithShip !== null && repPriceRange.maxWithShip !== null && (
                  <div style={{ fontSize: 13, color: "var(--accent-botanical)", marginTop: 4 }}>
                    배송비 확인 상품 총 구매가:{" "}
                    <strong>
                      {repPriceRange.minWithShip === repPriceRange.maxWithShip
                        ? formatKrw(repPriceRange.minWithShip)
                        : `${repPriceRange.minWithShip.toLocaleString("ko-KR")} ~ ${repPriceRange.maxWithShip.toLocaleString("ko-KR")}원`}
                    </strong>
                  </div>
                )}
              </>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div className="serif" style={{ fontSize: 22, fontWeight: 700, color: "var(--ink-secondary)" }}>
                  현재 확인된 구매 가능 가격 없음
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
                  비시즌·판매 종료 또는 가격 수집 대기 중이며, 과거 가격이나 품절 상품의 0원 가격을 현재 가격으로 표시하지 않습니다.
                </p>
              </div>
            )}
          </div>

          <div style={{ fontSize: 13, color: "var(--ink-muted)", textAlign: "right" }}>
            <div>
              최근 가격 확인:{" "}
              <strong style={{ color: "var(--ink-primary)" }}>
                {repPriceRange?.latestDate ?? offers[0]?.observed_date_kst ?? "미확인"}
              </strong>
            </div>
            <div style={{ marginTop: 4 }}>
              현재 판매 확인 판매처:{" "}
              <strong style={{ color: "var(--accent-botanical)" }}>
                {stats.activeRetailers}곳
              </strong>
            </div>
            <div style={{ marginTop: 4, fontSize: 12 }}>가격 수집 주기: 3일</div>
          </div>
        </div>

        {/* 판매 채널별 가격 범위 요약 바 (요구사항: 인터넷 / 대형마트 / 백화점 / 산지직송 / 최저가) */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 10,
            marginTop: 18,
            paddingTop: 16,
            borderTop: "1px solid #F1EBDF",
          }}
        >
          {[
            ["인터넷 구매 가격", channelSummary.onlineRange],
            ["대형마트 가격", channelSummary.hyperRange],
            ["백화점 가격", channelSummary.deptRange],
            ["산지 직송·직영몰", channelSummary.directRange],
            [
              "현재 확인 최저가",
              channelSummary.lowestOffer
                ? `${formatKrw(channelSummary.lowestPrice)} (${channelSummary.lowestOffer.retailer_name} · ${channelSummary.lowestOffer.package_spec_label ?? "규격 확인"})`
                : "확인 중",
            ],
          ].map(([k, v]) => (
            <div
              key={String(k)}
              style={{
                backgroundColor: "var(--bg-canvas)",
                border: "1px solid var(--border-hairline)",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>{k}</div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 3 }}>{v}</div>
            </div>
          ))}
        </div>

        {specHistory.length > 0 && (
          <div
            style={{
              marginTop: 12,
              fontSize: 12,
              color: "var(--ink-muted)",
            }}
          >
            대표 규격 이력: {specHistory[0].new_spec_label} ({specHistory[0].reason} ·{" "}
            {specHistory[0].changed_at.slice(0, 10)})
          </div>
        )}
      </div>

      {/* 2. 판매 채널 필터 & 판매처별 확인 상품 테이블 */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          marginBottom: 12,
        }}
      >
        <h3 className="serif" style={{ fontSize: 19, margin: 0 }}>
          판매 채널별 확인 상품 ({filteredRetailOffers.length} / {retailOffers.length}건)
        </h3>
        {retailOffers.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setChannelFilter("all")}
              className={channelFilter === "all" ? "btn-primary" : "btn-secondary"}
              style={{ padding: "5px 11px", fontSize: 12 }}
            >
              전체 채널
            </button>
            <button
              type="button"
              onClick={() => setChannelFilter("online_all")}
              className={channelFilter === "online_all" ? "btn-primary" : "btn-secondary"}
              style={{ padding: "5px 11px", fontSize: 12 }}
            >
              온라인 구매
            </button>
            {presentChannelGroups.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setChannelFilter(g)}
                className={channelFilter === g ? "btn-primary" : "btn-secondary"}
                style={{ padding: "5px 11px", fontSize: 12 }}
              >
                {retailerGroupLabel(g)}
              </button>
            ))}
          </div>
        )}
      </div>

      {filteredRetailOffers.length > 0 ? (
        <div className="data-table-wrap" style={{ marginBottom: 24 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>판매 채널 · 판매처</th>
                <th>상품명 · 등급 · 조건</th>
                <th>실제 포장 규격</th>
                <th>상태</th>
                <th style={{ textAlign: "right" }}>상품 가격</th>
                <th style={{ textAlign: "right" }}>배송비 포함</th>
                <th style={{ textAlign: "right" }}>100g당</th>
                <th>확인일</th>
              </tr>
            </thead>
            <tbody>
              {filteredRetailOffers.map((o) => (
                <tr key={o.product_id}>
                  <td>
                    <span className="pill" style={{ marginBottom: 4 }}>
                      {retailerGroupLabel(o.retailer_group)}
                    </span>
                    <div>
                      <strong>{o.retailer_name}</strong>
                    </div>
                    {o.seller_name && o.seller_name !== o.retailer_name && (
                      <div style={{ fontSize: 11, color: "var(--ink-secondary)" }}>
                        판매자: {o.seller_name}
                      </div>
                    )}
                    <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                      {o.channel_type === "online" ? "온라인 구매" : "오프라인 매장"}
                    </div>
                  </td>
                  <td>
                    <a
                      href={o.product_url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontWeight: 600, textDecoration: "underline" }}
                    >
                      {o.product_name}
                    </a>
                    <div className="pill-row" style={{ marginTop: 6, marginBottom: 0 }}>
                      {o.quality_tier !== "standard" && (
                        <span className="pill pill-accent">
                          {qualityTierLabel(o.quality_tier)}
                        </span>
                      )}
                      {o.size_grade && <span className="pill">{o.size_grade}</span>}
                      {o.min_order_quantity > 1 && (
                        <span className="pill">최소주문 {o.min_order_quantity}개</span>
                      )}
                      {o.is_member_only_price && (
                        <span className="pill pill-accent">회원 전용가 별도</span>
                      )}
                      {o.has_card_or_coupon_discount && (
                        <span className="pill">카드·쿠폰 조건 있음</span>
                      )}
                    </div>
                    {o.discount_condition && (
                      <div style={{ fontSize: 12, color: "var(--ink-secondary)", marginTop: 4 }}>
                        {o.discount_condition}
                      </div>
                    )}
                  </td>
                  <td>
                    <strong>{o.package_spec_label ?? o.raw_package_unit ?? "규격 미확인"}</strong>
                    {o.raw_package_unit && (
                      <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                        원본 표기: {o.raw_package_unit}
                      </div>
                    )}
                  </td>
                  <td>
                    <span
                      className={
                        o.current_status === "in_stock"
                          ? "pill pill-season"
                          : o.current_status === "discontinued" || o.current_status === "sold_out"
                            ? "pill"
                            : "pill pill-accent"
                      }
                    >
                      {availabilityLabel(o.current_status)}
                    </span>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <strong>
                      {o.current_status === "discontinued"
                        ? "판매 종료"
                        : formatKrw(o.effective_public_price_krw)}
                    </strong>
                    {o.regular_price_krw &&
                      o.sale_price_krw &&
                      o.sale_price_krw < o.regular_price_krw && (
                        <div
                          style={{
                            fontSize: 12,
                            color: "var(--ink-muted)",
                            textDecoration: "line-through",
                          }}
                        >
                          정가 {formatKrw(o.regular_price_krw)}
                        </div>
                      )}
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {o.current_status === "discontinued" ? (
                      <span style={{ color: "var(--ink-muted)", fontSize: 12 }}>-</span>
                    ) : o.shipping_known && o.total_price_with_shipping_krw !== null ? (
                      <div>
                        <strong>{formatKrw(o.total_price_with_shipping_krw)}</strong>
                        <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>
                          {o.base_shipping_fee_krw === 0
                            ? "무료배송"
                            : `배송비 ${formatKrw(o.base_shipping_fee_krw)}`}
                          {o.free_shipping_threshold_krw
                            ? ` (${o.free_shipping_threshold_krw.toLocaleString("ko-KR")}원↑ 무료)`
                            : ""}
                        </div>
                        {o.extra_shipping_note && (
                          <div style={{ fontSize: 10, color: "var(--ink-muted)" }}>
                            {o.extra_shipping_note}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span style={{ fontSize: 12, color: "var(--ink-muted)" }}>배송비 미확인</span>
                    )}
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    {o.price_per_100g_krw ? formatKrw(o.price_per_100g_krw) : "-"}
                  </td>
                  <td style={{ whiteSpace: "nowrap", fontSize: 13, color: "var(--ink-muted)" }}>
                    {o.observed_date_kst ?? "미확인"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-box" style={{ marginBottom: 24 }}>
          {retailOffers.length === 0
            ? "아직 연결된 판매처 상품이 없습니다. Fruit Price Tracker(3일 주기) 실행 시 확인된 실제 상품이 등록됩니다."
            : "선택하신 판매 채널에 해당하는 확인 상품이 없습니다."}
        </div>
      )}

      {publicAuxOffers.length > 0 && (
        <div className="empty-box" style={{ marginBottom: 24 }}>
          <strong>공공기관 참고 시세 (개별 판매처 가격과 분리 표시):</strong>{" "}
          {publicAuxOffers
            .map(
              (o) =>
                `${o.retailer_name} ${o.package_spec_label ?? ""} ${formatKrw(o.effective_public_price_krw)} (${o.observed_date_kst ?? ""})`,
            )
            .join(" · ")}
        </div>
      )}

      {/* 3. 인터랙티브 가격 변동 그래프 */}
      <div className="surface-card" style={{ padding: 24 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 12,
            flexWrap: "wrap",
            marginBottom: 14,
          }}
        >
          <div>
            <h3 className="serif" style={{ fontSize: 21, margin: "0 0 4px" }}>
              {varietyNameKo} 가격 추이
            </h3>
            <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
              기준: <strong style={{ color: "var(--ink-primary)" }}>{unitLabel}</strong> ·{" "}
              <strong style={{ color: "var(--accent-botanical)" }}>{basisLabel}</strong> · 수집 주기 3일 · 누락 보간 없음
            </div>
          </div>

          {/* 조회 기간 선택 */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {(
              [
                ["30d", "30일"],
                ["90d", "90일"],
                ["6m", "6개월"],
                ["1y", "1년"],
                ["all", "전체"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPeriod(key)}
                className={period === key ? "btn-primary" : "btn-secondary"}
                style={{ padding: "5px 11px", fontSize: 12 }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 상품가 기준 vs 배송비 포함가 기준 분리 토글 (절대 혼합 금지) */}
        <div
          style={{
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
            marginBottom: 12,
          }}
        >
          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-secondary)" }}>
            집계 기준:
          </span>
          <button
            type="button"
            onClick={() => {
              setPriceBasis("product_price");
              setHoveredPoint(null);
            }}
            className={priceBasis === "product_price" ? "btn-primary" : "btn-secondary"}
            style={{ padding: "5px 11px", fontSize: 12 }}
          >
            상품가 기준 (배송비 제외)
          </button>
          <button
            type="button"
            onClick={() => {
              setPriceBasis("with_shipping");
              if (["per_100g", "per_1kg", "per_unit"].includes(unitMode)) {
                setUnitMode("representative");
              }
              setHoveredPoint(null);
            }}
            className={priceBasis === "with_shipping" ? "btn-primary" : "btn-secondary"}
            style={{ padding: "5px 11px", fontSize: 12 }}
          >
            배송비 포함 총액 기준 (배송비 확인 상품만)
          </button>
        </div>

        {/* 표시 단위 전환 */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {(
            [
              ["representative", `대표 규격 (${representativeSpec?.package_spec_label ?? "자동"})`],
              ["per_100g", "100g당 가격"],
              ["per_1kg", "1kg당 가격"],
              ["per_unit", "개당 가격"],
            ] as const
          ).map(([key, label]) => {
            const disabledForShip =
              priceBasis === "with_shipping" && key !== "representative";
            return (
              <button
                key={key}
                type="button"
                disabled={disabledForShip}
                onClick={() => {
                  setUnitMode(key);
                  setHoveredPoint(null);
                }}
                className={unitMode === key ? "btn-primary" : "btn-secondary"}
                style={{
                  padding: "6px 12px",
                  fontSize: 12,
                  opacity: disabledForShip ? 0.45 : 1,
                }}
              >
                {label}
              </button>
            );
          })}
          {otherSpecs.map(([specKey, specLabel]) => (
            <button
              key={specKey}
              type="button"
              onClick={() => {
                setUnitMode(specKey);
                setHoveredPoint(null);
              }}
              className={unitMode === specKey ? "btn-primary" : "btn-secondary"}
              style={{ padding: "6px 12px", fontSize: 12 }}
            >
              규격: {specLabel}
            </button>
          ))}
        </div>

        {/* 판매 채널 그룹 & 개별 판매처 비교 토글 */}
        {(availableRetailers.length > 0 || availableChannelSeries.length > 0) && (
          <div
            style={{
              display: "grid",
              gap: 8,
              padding: "12px 14px",
              backgroundColor: "var(--bg-canvas)",
              borderRadius: 10,
              marginBottom: 16,
              fontSize: 12,
            }}
          >
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <strong style={{ color: "var(--ink-secondary)" }}>채널 계열:</strong>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                <input
                  type="checkbox"
                  checked={showMedianSeries}
                  onChange={(e) => setShowMedianSeries(e.target.checked)}
                />
                전체 판매처 중앙값
              </label>
              {availableChannelSeries.map((cg) => (
                <label
                  key={cg.key}
                  style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}
                >
                  <input
                    type="checkbox"
                    checked={selectedGroups.includes(cg.key)}
                    onChange={() => toggleChannelGroup(cg.key)}
                  />
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 99,
                      backgroundColor: cg.color,
                      display: "inline-block",
                    }}
                  />
                  {cg.label}
                </label>
              ))}
            </div>

            {availableRetailers.length > 0 && (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <strong style={{ color: "var(--ink-secondary)" }}>개별 판매처:</strong>
                {availableRetailers.map(([code, info], idx) => (
                  <label
                    key={code}
                    style={{ display: "inline-flex", alignItems: "center", gap: 4, cursor: "pointer" }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedRetailerCodes.includes(code)}
                      onChange={() => toggleRetailer(code)}
                    />
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 99,
                        backgroundColor: SERIES_COLORS[idx % SERIES_COLORS.length],
                        display: "inline-block",
                      }}
                    />
                    {info.name}
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 추가 가격 통계 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
            gap: 10,
            marginBottom: 18,
          }}
        >
          {[
            ["최근 확인가", formatKrw(stats.latestValue)],
            [
              "이전 조사 대비",
              stats.changePct === null
                ? "비교 축적 중"
                : stats.changePct > 0
                  ? `+${stats.changePct}% 상승`
                  : stats.changePct < 0
                    ? `${Math.abs(stats.changePct)}% 하락`
                    : "변동 없음",
            ],
            ["30일 평균", formatKrw(stats.avg30d)],
            ["90일 평균", formatKrw(stats.avg90d)],
            [
              "기간 최저가",
              stats.minValue !== null
                ? `${formatKrw(stats.minValue)} (${stats.minDate ?? ""})`
                : "미확인",
            ],
            ["기간 최고가", formatKrw(stats.maxValue)],
            ["가격 조사 횟수", `${stats.surveyCount}회`],
          ].map(([k, v]) => (
            <div
              key={String(k)}
              style={{
                backgroundColor: "var(--bg-canvas)",
                border: "1px solid var(--border-hairline)",
                borderRadius: 10,
                padding: "10px 12px",
              }}
            >
              <div style={{ fontSize: 11, color: "var(--ink-muted)" }}>{k}</div>
              <div style={{ fontSize: 14, fontWeight: 700, marginTop: 3 }}>{v}</div>
            </div>
          ))}
        </div>

        {/* SVG 선 그래프 또는 축적 안내 */}
        {filteredPoints.length === 0 ? (
          <div className="empty-box">
            선택하신 기준(<strong>{unitLabel} · {basisLabel}</strong>)에 해당하는 실제 수집 가격 데이터가 아직 없습니다.
            {priceBasis === "with_shipping"
              ? " 배송비가 확인되지 않은 상품은 배송비 포함 통계에 혼합하지 않습니다."
              : " 중량·개수 정보가 없는 상품은 환산 그래프에서 제외되며, 누락 가격을 임의로 생성하지 않습니다."}
          </div>
        ) : (
          <div>
            {allChartDates.length === 1 && (
              <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "0 0 10px" }}>
                현재 {allChartDates[0]} 기준 첫 가격 조사가 기록되었습니다. 3일 주기로 데이터가 축적되면 시계열 변동선이 자동으로 이어집니다.
              </p>
            )}

            <div style={{ overflowX: "auto" }}>
              <svg
                viewBox={`0 0 ${chartDims.width} ${chartDims.height}`}
                style={{ width: "100%", minWidth: 460, height: "auto", display: "block" }}
                role="img"
                aria-label={`${varietyNameKo} ${unitLabel} 가격 변동 그래프`}
              >
                {[0, 0.5, 1].map((ratio) => {
                  const v = Math.round(yLow + (yHigh - yLow) * ratio);
                  const y = yPos(v);
                  return (
                    <g key={ratio}>
                      <line
                        x1={chartDims.padL}
                        y1={y}
                        x2={chartDims.width - chartDims.padR}
                        y2={y}
                        stroke="#EFE9DC"
                      />
                      <text x={4} y={y + 4} fontSize="11" fill="#788078">
                        {v.toLocaleString("ko-KR")}
                      </text>
                    </g>
                  );
                })}

                {allChartDates.map((d, idx) => {
                  if (
                    allChartDates.length > 6 &&
                    idx !== 0 &&
                    idx !== allChartDates.length - 1 &&
                    idx % Math.ceil(allChartDates.length / 5) !== 0
                  ) {
                    return null;
                  }
                  return (
                    <text
                      key={d}
                      x={xPos(d)}
                      y={chartDims.height - 8}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#788078"
                    >
                      {d.slice(5)}
                    </text>
                  );
                })}

                {seriesLines.map((line) => {
                  const pathD = line.points
                    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xPos(p.date)} ${yPos(p.value)}`)
                    .join(" ");
                  return (
                    <g key={line.id}>
                      {line.points.length >= 2 && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke={line.color}
                          strokeWidth={line.id === "__median__" ? 2.8 : 2}
                          strokeDasharray={line.dashed ? "5 4" : undefined}
                        />
                      )}
                      {line.points.map((pt) => (
                        <circle
                          key={`${line.id}-${pt.date}`}
                          cx={xPos(pt.date)}
                          cy={yPos(pt.value)}
                          r={line.id === "__median__" ? 5.5 : 4.5}
                          fill={line.color}
                          stroke="#FFFFFF"
                          strokeWidth={1.8}
                          style={{ cursor: "pointer" }}
                          onMouseEnter={() => setHoveredPoint(pt)}
                          onClick={() => setHoveredPoint(pt)}
                        />
                      ))}
                    </g>
                  );
                })}
              </svg>
            </div>

            {hoveredPoint ? (
              <div
                style={{
                  marginTop: 12,
                  padding: "12px 16px",
                  backgroundColor: "var(--bg-subtle)",
                  borderRadius: 10,
                  fontSize: 13,
                  display: "flex",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <span>
                  <strong>확인일:</strong> {hoveredPoint.date}
                </span>
                <span>
                  <strong>{hoveredPoint.basisLabel}:</strong> {formatKrw(hoveredPoint.value)}
                </span>
                <span>
                  <strong>포장 규격:</strong> {hoveredPoint.specLabel}
                </span>
                <span>
                  <strong>판매처·계열:</strong> {hoveredPoint.retailerLabel}
                </span>
                <span>
                  <strong>사용 상품 수:</strong> {hoveredPoint.productCount}건
                </span>
                <span>
                  <strong>할인 여부:</strong> {hoveredPoint.hasDiscount ? "할인 포함" : "정상가"}
                </span>
              </div>
            ) : (
              <p style={{ marginTop: 10, marginBottom: 0, fontSize: 12, color: "var(--ink-muted)" }}>
                그래프의 데이터 지점에 마우스를 올리거나 터치하면 확인 날짜, 판매처, 포장 규격, 사용 상품 수와 할인 여부를 확인할 수 있습니다.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
