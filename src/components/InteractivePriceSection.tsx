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
  seriesLabel: string;
  sampleCount: number;
  hasDiscount: boolean;
  basisLabel: string;
}

interface AnonSpecSummaryRow {
  key: string;
  specLabel: string;
  qualityTier: string;
  status: string;
  sampleCount: number;
  minPrice: number | null;
  maxPrice: number | null;
  minWithShip: number | null;
  maxWithShip: number | null;
  minPer100g: number | null;
  maxPer100g: number | null;
  latestDate: string | null;
}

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

function formatRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return "-";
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
  const defaultUnitMode: UnitMode = useMemo(() => {
    if (representativeSpec) return "representative";
    const firstPub = offers.find(
      (o) =>
        (o.retailer_group === "public_retail_avg" || o.retailer_group === "wholesale_market") &&
        o.package_spec_key,
    );
    return firstPub?.package_spec_key ?? "representative";
  }, [representativeSpec, offers]);

  const [unitMode, setUnitMode] = useState<UnitMode>(defaultUnitMode);
  const [internalPeriod, setInternalPeriod] = useState<PeriodKey>("all");
  const [priceBasis, setPriceBasis] = useState<PriceBasis>("product_price");
  const [showPublicAux, setShowPublicAux] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<ChartPoint | null>(null);

  const period = controlledPeriod ?? internalPeriod;
  const setPeriod = (next: PeriodKey) => {
    setInternalPeriod(next);
    onPeriodChange?.(next);
  };

  // 소비자 유통 시장 표본 vs 공공기관 참고 시세 분리 (판매처·사이트명은 공개 화면 미노출)
  const marketOffers = useMemo(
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

  // 대표 판매 규격 기준 현재 구매 가능(in_stock) 일반 상품 시세 범위 산출 (다른 중량·선물세트 혼합 금지)
  const repInStockOffers = useMemo(() => {
    const active = marketOffers.filter(
      (o) =>
        o.current_status === "in_stock" &&
        o.effective_public_price_krw !== null &&
        !o.is_gift_set &&
        o.quality_tier !== "gift",
    );
    if (!representativeSpec) return active;
    return active.filter((o) => o.package_spec_key === representativeSpec.package_spec_key);
  }, [marketOffers, representativeSpec]);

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
      sampleCount: repInStockOffers.length,
    };
  }, [repInStockOffers]);

  // 포장 규격·등급별 익명 시세 요약 (판매처·사이트명·구매 링크 완전 배제)
  const anonSpecRows = useMemo<AnonSpecSummaryRow[]>(() => {
    const groups = new Map<string, PriceOfferView[]>();
    for (const o of marketOffers) {
      const specLabel = o.package_spec_label ?? o.raw_package_unit ?? "규격 미확인";
      const tier = o.is_gift_set ? "gift" : o.quality_tier;
      const key = `${specLabel}__${tier}__${o.current_status}`;
      const arr = groups.get(key) ?? [];
      arr.push(o);
      groups.set(key, arr);
    }

    const rows: AnonSpecSummaryRow[] = [];
    for (const [key, list] of groups.entries()) {
      const first = list[0];
      const specLabel = first.package_spec_label ?? first.raw_package_unit ?? "규격 미확인";
      const tier = first.is_gift_set ? "gift" : first.quality_tier;
      const prices = list
        .map((x) => x.effective_public_price_krw)
        .filter((n): n is number => n !== null && n >= 100);
      const ships = list
        .filter((x) => x.shipping_known && x.total_price_with_shipping_krw !== null)
        .map((x) => x.total_price_with_shipping_krw!);
      const per100s = list
        .map((x) => x.price_per_100g_krw)
        .filter((n): n is number => n !== null && n > 0);
      const latestDate =
        list
          .map((x) => x.observed_date_kst)
          .filter((d): d is string => Boolean(d))
          .sort()
          .at(-1) ?? null;

      rows.push({
        key,
        specLabel,
        qualityTier: tier,
        status: first.current_status,
        sampleCount: list.length,
        minPrice: prices.length > 0 ? Math.min(...prices) : null,
        maxPrice: prices.length > 0 ? Math.max(...prices) : null,
        minWithShip: ships.length > 0 ? Math.min(...ships) : null,
        maxWithShip: ships.length > 0 ? Math.max(...ships) : null,
        minPer100g: per100s.length > 0 ? Math.min(...per100s) : null,
        maxPer100g: per100s.length > 0 ? Math.max(...per100s) : null,
        latestDate,
      });
    }

    // 대표 규격 & 판매 중 우선 정렬
    return rows.sort((a, b) => {
      const aRep = a.specLabel === representativeSpec?.package_spec_label ? 1 : 0;
      const bRep = b.specLabel === representativeSpec?.package_spec_label ? 1 : 0;
      if (bRep !== aRep) return bRep - aRep;
      const aIn = a.status === "in_stock" ? 1 : 0;
      const bIn = b.status === "in_stock" ? 1 : 0;
      if (bIn !== aIn) return bIn - aIn;
      return b.sampleCount - a.sampleCount;
    });
  }, [marketOffers, representativeSpec]);

  // 기타 확인된 포장 규격 목록 (그래프 단위 전환용)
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

  const hasPublicSeries = useMemo(
    () =>
      priceSeries.some(
        (p) =>
          p.retailer_group === "public_retail_avg" ||
          p.retailer_group === "wholesale_market",
      ),
    [priceSeries],
  );

  // 단위·기간·배송비 기준 필터 적용 후 익명 시장 중앙값 시계열 산출 (누락일 보간 및 기준 혼합 금지)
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
      if (priceBasis === "with_shipping") {
        if (!p.shipping_known || p.total_price_with_shipping_krw === null) return null;
        if (unitMode === "representative") {
          if (representativeSpec && p.package_spec_key !== representativeSpec.package_spec_key) {
            return null;
          }
          return p.total_price_with_shipping_krw;
        }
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

    const marketOnly = valid.filter(
      (p) => p.retailer_group !== "public_retail_avg" && p.retailer_group !== "wholesale_market",
    );
    const publicOnly = valid.filter(
      (p) => p.retailer_group === "public_retail_avg" || p.retailer_group === "wholesale_market",
    );

    if (marketOnly.length > 0) {
      const byDate = new Map<string, typeof marketOnly>();
      for (const p of marketOnly) {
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
          seriesLabel: "국내 유통 시장 중앙값",
          sampleCount: new Set(arr.map((x) => x.product_id)).size,
          hasDiscount: arr.some((x) => x.has_discount),
          basisLabel: activeBasisLabel,
        }));
      lines.push({
        id: "__market_median__",
        name: "국내 유통 시장 중앙값",
        color: "#2F5D46",
        dashed: false,
        points: pts,
      });
    }

    if (showPublicAux && publicOnly.length > 0) {
      const byDate = new Map<string, typeof publicOnly>();
      for (const p of publicOnly) {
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
          seriesLabel: "공공기관 조사 평균 소매가",
          sampleCount: new Set(arr.map((x) => x.product_id)).size,
          hasDiscount: false,
          basisLabel: activeBasisLabel,
        }));
      lines.push({
        id: "__public_aux__",
        name: "공공기관 평균 소매가",
        color: "#7D857E",
        dashed: true,
        points: pts,
      });
    }

    const statSource = marketOnly.length > 0 ? marketOnly : showPublicAux ? publicOnly : [];
    const statSourceLabel =
      marketOnly.length > 0 ? "국내 유통 시장 중앙값 기준" : "공공기관 평균 소매가 기준 (aT/KAMIS)";
    const dates = Array.from(new Set(statSource.map((p) => p.observed_date_kst))).sort();
    const dailyValues = dates.map((d) => {
      const vals = statSource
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

    const allVals = statSource.map((p) => ({ date: p.observed_date_kst, val: p.metricValue }));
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
        statSourceLabel,
        latestValue: latest?.value ?? null,
        latestDate: latest?.date ?? null,
        changePct,
        avg30d: v30.length > 0 ? Math.round(v30.reduce((a, b) => a + b, 0) / v30.length) : null,
        avg90d: v90.length > 0 ? Math.round(v90.reduce((a, b) => a + b, 0) / v90.length) : null,
        minValue: minEntry?.val ?? null,
        minDate: minEntry?.date ?? null,
        maxValue: maxEntry?.val ?? null,
        surveyCount: dates.length,
        activeSampleCount: marketOffers.filter(
          (o) => o.current_status === "in_stock" && o.effective_public_price_krw !== null,
        ).length,
      },
    };
  }, [
    priceSeries,
    period,
    unitMode,
    priceBasis,
    representativeSpec,
    otherSpecs,
    showPublicAux,
    marketOffers,
  ]);

  // SVG 좌표 계산
  const chartDims = { width: 720, height: 240, padL: 66, padR: 24, padT: 22, padB: 32 };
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
      {/* 1. 대표 판매 규격 시장 시세 히어로 (판매처·구매 링크 미노출) */}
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
                  {formatRange(repPriceRange.min, repPriceRange.max)}
                </div>
                <div style={{ fontSize: 14, color: "var(--ink-secondary)" }}>
                  {repPriceRange.min100g !== null && repPriceRange.max100g !== null
                    ? `보조 비교 · 100g당 ${formatRange(repPriceRange.min100g, repPriceRange.max100g)}`
                    : "중량 미표기 표본은 100g당 환산가를 임의 계산하지 않습니다."}
                </div>
                {repPriceRange.minWithShip !== null && repPriceRange.maxWithShip !== null && (
                  <div style={{ fontSize: 13, color: "var(--accent-botanical)", marginTop: 4 }}>
                    배송비 확인 표본 총 구매가:{" "}
                    <strong>{formatRange(repPriceRange.minWithShip, repPriceRange.maxWithShip)}</strong>
                  </div>
                )}
              </>
            ) : publicAuxOffers.length > 0 && publicAuxOffers[0].effective_public_price_krw ? (
              <>
                <div className="pill-row" style={{ marginTop: 6, marginBottom: 4 }}>
                  <span className="pill">공공기관 조사 평균 소매가 (aT/KAMIS)</span>
                  {publicAuxOffers[0].package_spec_label && (
                    <span className="pill">조사 기준: {publicAuxOffers[0].package_spec_label}</span>
                  )}
                </div>
                <div
                  className="serif"
                  style={{ fontSize: 34, fontWeight: 700, letterSpacing: "-0.02em", margin: "4px 0 4px" }}
                >
                  {formatKrw(publicAuxOffers[0].effective_public_price_krw)}
                </div>
                <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                  {publicAuxOffers[0].price_per_100g_krw
                    ? `100g당 ${formatKrw(publicAuxOffers[0].price_per_100g_krw)} · `
                    : publicAuxOffers[0].price_per_unit_krw
                      ? `1개당 약 ${formatKrw(publicAuxOffers[0].price_per_unit_krw)} · `
                      : ""}
                  전국 소매 조사 평균가이며 개별 상품 실판매가와 분리 관리합니다.
                </div>
              </>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div className="serif" style={{ fontSize: 22, fontWeight: 700, color: "var(--ink-secondary)" }}>
                  현재 확인된 시세 없음
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
                  비시즌·출하 종료 또는 가격 수집 대기 중이며, 과거 가격이나 품절 상품의 0원 가격을 현재 시세로 표시하지 않습니다.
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
              현재 확인 표본:{" "}
              <strong style={{ color: "var(--accent-botanical)" }}>
                {stats.activeSampleCount}건
              </strong>
            </div>
            <div style={{ marginTop: 4, fontSize: 12 }}>가격 수집 주기: 3일</div>
          </div>
        </div>

        {specHistory.length > 0 && (
          <div style={{ marginTop: 12, fontSize: 12, color: "var(--ink-muted)" }}>
            대표 규격 이력: {specHistory[0].new_spec_label} ({specHistory[0].reason} ·{" "}
            {specHistory[0].changed_at.slice(0, 10)})
          </div>
        )}
      </div>

      {/* 2. 포장 규격별 확인 시세 요약 (익명 집계 · 사이트/채널명 비노출) */}
      {anonSpecRows.length > 0 && (
        <div style={{ marginBottom: 22 }}>
          <h3 className="serif" style={{ fontSize: 19, margin: "0 0 10px" }}>
            포장 규격별 확인 시세 ({anonSpecRows.length}개 규격 · 표본 {marketOffers.length}건)
          </h3>
          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>실제 포장 규격</th>
                  <th>등급 · 구분</th>
                  <th>유통 상태</th>
                  <th style={{ textAlign: "right" }}>확인 시세 범위</th>
                  <th style={{ textAlign: "right" }}>배송비 포함 범위</th>
                  <th style={{ textAlign: "right" }}>100g당</th>
                  <th style={{ textAlign: "right" }}>표본</th>
                  <th>최근 확인일</th>
                </tr>
              </thead>
              <tbody>
                {anonSpecRows.map((row) => (
                  <tr key={row.key}>
                    <td>
                      <strong>{row.specLabel}</strong>
                      {row.specLabel === representativeSpec?.package_spec_label && (
                        <span className="pill pill-season" style={{ marginLeft: 8 }}>
                          대표 규격
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={row.qualityTier === "standard" ? "pill" : "pill pill-accent"}>
                        {qualityTierLabel(row.qualityTier)}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          row.status === "in_stock"
                            ? "pill pill-season"
                            : row.status === "discontinued" || row.status === "sold_out"
                              ? "pill"
                              : "pill pill-accent"
                        }
                      >
                        {availabilityLabel(row.status)}
                      </span>
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap", fontWeight: 700 }}>
                      {row.status === "discontinued"
                        ? "판매 종료"
                        : formatRange(row.minPrice, row.maxPrice)}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {row.status === "discontinued"
                        ? "-"
                        : row.minWithShip !== null
                          ? formatRange(row.minWithShip, row.maxWithShip)
                          : "배송비 미확인"}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      {formatRange(row.minPer100g, row.maxPer100g)}
                    </td>
                    <td style={{ textAlign: "right", color: "var(--ink-secondary)" }}>
                      {row.sampleCount}건
                    </td>
                    <td style={{ whiteSpace: "nowrap", fontSize: 13, color: "var(--ink-muted)" }}>
                      {row.latestDate ?? "미확인"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {publicAuxOffers.length > 0 && (
        <div className="empty-box" style={{ marginBottom: 22 }}>
          <strong>공공기관 참고 평균 소매가 (시장 표본과 분리):</strong>{" "}
          {publicAuxOffers
            .map(
              (o) =>
                `${o.package_spec_label ?? "기준 규격"} ${formatKrw(o.effective_public_price_krw)} (${o.observed_date_kst ?? ""})`,
            )
            .join(" · ")}
        </div>
      )}

      {/* 3. 시장 시세 변동 그래프 */}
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
              {varietyNameKo} 시세 변동 추이
            </h3>
            <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
              기준: <strong style={{ color: "var(--ink-primary)" }}>{unitLabel}</strong> ·{" "}
              <strong style={{ color: "var(--accent-botanical)" }}>{stats.statSourceLabel}</strong> ·{" "}
              {basisLabel} · 누락 보간 없음
            </div>
          </div>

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

        {/* 상품가 기준 vs 배송비 포함가 기준 분리 토글 */}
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
            배송비 포함 총액 기준 (배송비 확인 표본만)
          </button>
          {hasPublicSeries && (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                marginLeft: "auto",
                fontSize: 12,
                color: "var(--ink-secondary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={showPublicAux}
                onChange={(e) => setShowPublicAux(e.target.checked)}
              />
              공공기관 평균 소매가 참고선 표시
            </label>
          )}
        </div>

        {/* 표시 단위 전환 */}
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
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

        {/* 요약 가격 통계 */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
            gap: 10,
            marginBottom: 18,
          }}
        >
          {[
            ["최근 확인 중앙값", formatKrw(stats.latestValue)],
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
              ? " 배송비가 확인되지 않은 표본은 배송비 포함 통계에 혼합하지 않습니다."
              : " 중량·개수 정보가 없는 표본은 환산 그래프에서 제외되며, 누락 가격을 임의로 생성하지 않습니다."}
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
                aria-label={`${varietyNameKo} ${unitLabel} 시세 변동 그래프`}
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
                          strokeWidth={2.6}
                          strokeDasharray={line.dashed ? "5 4" : undefined}
                        />
                      )}
                      {line.points.map((pt) => (
                        <circle
                          key={`${line.id}-${pt.date}`}
                          cx={xPos(pt.date)}
                          cy={yPos(pt.value)}
                          r={5.5}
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
                  <strong>구분:</strong> {hoveredPoint.seriesLabel}
                </span>
                <span>
                  <strong>집계 표본:</strong> {hoveredPoint.sampleCount}건
                </span>
                <span>
                  <strong>할인 여부:</strong> {hoveredPoint.hasDiscount ? "할인 포함" : "정상가"}
                </span>
              </div>
            ) : (
              <p style={{ marginTop: 10, marginBottom: 0, fontSize: 12, color: "var(--ink-muted)" }}>
                그래프의 데이터 지점에 마우스를 올리거나 터치하면 확인 날짜, 중앙값 시세, 포장 규격, 집계 표본 수와 할인 여부를 확인할 수 있습니다.
              </p>
            )}
          </div>
        )}

        <p
          style={{
            marginTop: 14,
            marginBottom: 0,
            paddingTop: 12,
            borderTop: "1px solid #F1EBDF",
            fontSize: 12,
            color: "var(--ink-muted)",
          }}
        >
          개별 판매처·사이트 정보 및 상품 링크는 가격 검증과 중복 방지 목적으로 내부 데이터베이스에만 보관하며, 공개 화면에는 비광고성 시장 시세 집계만 제공합니다.
        </p>
      </div>
    </div>
  );
}
