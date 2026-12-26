"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  type PriceHistoryPoint,
  type PriceOfferView,
  type RepresentativeSpecRecord,
  type SpecHistoryRecord,
  availabilityLabel,
  formatKrw,
  qualityTierLabel,
} from "@/lib/fruit-data";

import { selectRecentOffers, type PeriodKey } from "@/lib/observations";
import { priceChart, type ChartPoint, type PriceBasis } from "@/lib/price-chart";

interface Props {
  commodity?: string;
  today: string;
  varietyNameKo: string;
  representativeSpec: RepresentativeSpecRecord | null;
  specHistory: SpecHistoryRecord[];
  offers: PriceOfferView[];
  priceSeries: PriceHistoryPoint[];
  period?: PeriodKey;
  onPeriodChange?: (next: PeriodKey) => void;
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

function formatRange(min: number | null, max: number | null): string {
  if (min === null || max === null) return "-";
  return min === max
    ? formatKrw(min)
    : `${min.toLocaleString("ko-KR")} ~ ${max.toLocaleString("ko-KR")}원`;
}

export function InteractivePriceSection({
  today,
  commodity,
  varietyNameKo,
  representativeSpec,
  specHistory,
  offers,
  priceSeries,
  period: controlledPeriod,
  onPeriodChange,
}: Props) {
  const publicAuxOffers = useMemo(
    () =>
      offers
        .filter((o) => o.is_public && o.effective_public_price_krw !== null)
        .sort(
          (a, b) =>
            (b.observed_date_kst ?? "").localeCompare(a.observed_date_kst ?? "") ||
            a.product_id - b.product_id,
        ),
    [offers],
  );
  const marketOffers = useMemo(() => offers.filter((o) => !o.is_public), [offers]);
  const reference =
    representativeSpec ?? publicAuxOffers[0] ?? marketOffers.find((o) => o.package_spec_key);
  const [unitMode, setUnitMode] = useState("representative");
  const [internalPeriod, setInternalPeriod] = useState<PeriodKey>("90d");
  const [priceBasis, setPriceBasis] = useState<PriceBasis>("product_price");
  const [showPublicAux, setShowPublicAux] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<ChartPoint | null>(null);

  const period = controlledPeriod ?? internalPeriod;
  const setPeriod = (next: PeriodKey) => {
    setInternalPeriod(next);
    onPeriodChange?.(next);
  };

  // 대표 판매 규격 기준 현재 구매 가능(in_stock) 일반 상품 시세 범위 산출 (다른 중량·선물세트 혼합 금지)
  const repInStockOffers = useMemo(() => {
    const active = marketOffers.filter(
      (o) =>
        o.current_status === "in_stock" &&
        o.effective_public_price_krw !== null &&
        !o.is_gift_set &&
        o.quality_tier !== "home_ugly" &&
        o.quality_tier !== "gift",
    );
    if (!representativeSpec) return [];
    return selectRecentOffers(
      active.filter((o) => o.package_spec_key === representativeSpec.package_spec_key),
      7,
    );
  }, [marketOffers, representativeSpec]);

  const repPriceRange = useMemo(() => {
    const prices = repInStockOffers.map((o) => o.effective_public_price_krw!).filter((n) => n >= 100);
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
        p.package_spec_key !== reference?.package_spec_key
      ) {
        map.set(p.package_spec_key, p.package_spec_label);
      }
    }
    return Array.from(map.entries());
  }, [priceSeries, reference]);

  const hasPublicSeries = priceSeries.some((p) => p.is_public);
  const selectedUnit = unitMode === "representative" ? (reference?.package_spec_key ?? "") : unitMode;
  const label =
    unitMode === "per_100g"
      ? "100g당 환산가"
      : unitMode === "per_1kg"
        ? "1kg당 환산가"
        : unitMode === "per_unit"
          ? "개당 환산가"
          : unitMode === "representative"
            ? (reference?.package_spec_label ?? "규격 미확인")
            : (otherSpecs.find(([key]) => key === unitMode)?.[1] ?? "규격 미확인");
  const { seriesLines, stats, unitLabel, basisLabel } = useMemo(
    () => priceChart(priceSeries, today, period, selectedUnit, label, priceBasis, showPublicAux),
    [priceSeries, today, period, selectedUnit, label, priceBasis, showPublicAux],
  );
  const activePoint = seriesLines.some((line) => hoveredPoint && line.points.includes(hoveredPoint))
    ? hoveredPoint
    : null;
  const hasShipping = priceSeries.some(
    (p) => !p.is_public && p.shipping_known && p.total_price_with_shipping_krw !== null,
  );

  // SVG 좌표 계산
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  useEffect(() => {
    if (!container.current) return;
    const observer = new ResizeObserver(([entry]) => {
      setWidth(Math.max(320, Math.min(720, Math.round(entry.contentRect.width))));
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const chartDims = { width, height: 240, padL: 66, padR: 38, padT: 22, padB: 32 };
  const allChartDates = Array.from(
    new Set(seriesLines.flatMap((l) => l.points.map((p) => p.date))),
  ).sort();
  const allChartVals = seriesLines.flatMap((l) => l.points.map((p) => p.value));
  const minY = allChartVals.length > 0 ? Math.min(...allChartVals) : 0;
  const maxY = allChartVals.length > 0 ? Math.max(...allChartVals) : 10000;
  const padSpan = Math.max(1, Math.round(maxY * 0.04), Math.round((maxY - minY) * 0.15));
  const yLow = Math.max(0, minY - padSpan);
  const yHigh = maxY + padSpan;

  const xPos = (date: string) => {
    if (allChartDates.length <= 1) return (chartDims.padL + chartDims.width - chartDims.padR) / 2;
    const start = Date.parse(allChartDates[0]);
    const fraction = (Date.parse(date) - start) / (Date.parse(allChartDates.at(-1)!) - start);
    return chartDims.padL + fraction * (chartDims.width - chartDims.padL - chartDims.padR);
  };
  const ticks = allChartDates.filter(
    (date, i) =>
      i === 0 ||
      i === allChartDates.length - 1 ||
      (xPos(date) - chartDims.padL >= 80 &&
        xPos(allChartDates.at(-1)!) - xPos(date) >= 80 &&
        i % Math.ceil(allChartDates.length / 5) === 0),
  );
  const yPos = (val: number) =>
    chartDims.height -
    chartDims.padB -
    ((val - yLow) / Math.max(1, yHigh - yLow)) * (chartDims.height - chartDims.padT - chartDims.padB);

  return (
    <div ref={container}>
      {commodity && hasPublicSeries && (
        <p className="empty-box" style={{ marginBottom: 14 }}>
          공공 시세는 {commodity} 전체를 조사한 참고값입니다. 공공 조사에서 세부 품종은 구분하지 않습니다.
        </p>
      )}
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
                {representativeSpec
                  ? "대표 판매 규격"
                  : publicAuxOffers.length
                    ? "공공 조사 규격"
                    : "대표 규격"}{" "}
                · {reference?.package_spec_label ?? "미확인"}
              </span>
              {representativeSpec && <span className="pill">{representativeSpec.basis_label}</span>}
            </div>

            {repPriceRange ? (
              <>
                <div
                  className="serif"
                  style={{
                    fontSize: 34,
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    margin: "6px 0 4px",
                  }}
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
                  <span className="pill">공공기관 소매 조사값 (aT/KAMIS)</span>
                  {representativeSpec && publicAuxOffers[0].package_spec_label && (
                    <span className="pill">조사 기준: {publicAuxOffers[0].package_spec_label}</span>
                  )}
                </div>
                <div
                  className="serif"
                  style={{
                    fontSize: 34,
                    fontWeight: 700,
                    letterSpacing: "-0.02em",
                    margin: "4px 0 4px",
                  }}
                >
                  {formatKrw(publicAuxOffers[0].effective_public_price_krw)}
                </div>
                <div style={{ fontSize: 13, color: "var(--ink-secondary)" }}>
                  {publicAuxOffers[0].price_per_100g_krw
                    ? `100g당 ${formatKrw(publicAuxOffers[0].price_per_100g_krw)} · `
                    : publicAuxOffers[0].price_per_unit_krw
                      ? `1개당 약 ${formatKrw(publicAuxOffers[0].price_per_unit_krw)} · `
                      : ""}
                  최근 조사일 평균가와 일별 조사 중앙값을 사용합니다.
                </div>
              </>
            ) : (
              <div style={{ marginTop: 8 }}>
                <div
                  className="serif"
                  style={{ fontSize: 22, fontWeight: 700, color: "var(--ink-secondary)" }}
                >
                  {marketOffers.some(
                    (o) => o.current_status === "in_stock" && o.effective_public_price_krw,
                  )
                    ? "대표 규격 시세 미확인"
                    : "현재 확인된 시세 없음"}
                </div>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--ink-muted)" }}>
                  확인한 규격의 판매 중 가격만 표시합니다. 품절·미조사 가격은 추정하지 않습니다.
                </p>
              </div>
            )}
          </div>

          <div style={{ fontSize: 13, color: "var(--ink-muted)", textAlign: "right" }}>
            <div>
              최근 가격 확인:{" "}
              <strong style={{ color: "var(--ink-primary)" }}>
                {repPriceRange?.latestDate ??
                  publicAuxOffers[0]?.observed_date_kst ??
                  marketOffers
                    .map((o) => o.observed_date_kst ?? "")
                    .sort()
                    .at(-1) ??
                  "미확인"}
              </strong>
            </div>
            {repPriceRange && (
              <div style={{ marginTop: 4 }}>
                대표 규격 판매 표본 ·{" "}
                <strong style={{ color: "var(--accent-botanical)" }}>{repInStockOffers.length}건</strong>
              </div>
            )}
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

      {(publicAuxOffers.length > 1 || (marketOffers.length > 0 && publicAuxOffers.length > 0)) && (
        <div className="empty-box" style={{ marginBottom: 22 }}>
          <strong>aT/KAMIS 소매 조사값 ·</strong>{" "}
          {publicAuxOffers
            .map(
              (o) =>
                `${o.package_spec_label ?? "기준 규격"} ${formatKrw(o.effective_public_price_krw)} (${o.observed_date_kst ?? ""})`,
            )
            .join(" · ")}
        </div>
      )}

      {priceSeries.length > 0 && (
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
                  aria-pressed={period === key}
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
              hidden={!hasShipping}
              disabled={!hasShipping}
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
            {hasPublicSeries && priceBasis === "product_price" && (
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
                공공 소매 조사값 표시
              </label>
            )}
          </div>

          {/* 표시 단위 전환 */}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 }}>
            {(
              [
                ["representative", `대표 규격 (${reference?.package_spec_label ?? "미확인"})`],
                ["per_100g", "100g당 가격"],
                ["per_1kg", "1kg당 가격"],
                ["per_unit", "개당 가격"],
              ] as const
            ).map(([key, label]) => {
              const disabledForShip = priceBasis === "with_shipping" && key !== "representative";
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={unitMode === key}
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

          {seriesLines.length > 0 && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(135px, 1fr))",
                gap: 10,
                marginBottom: 18,
              }}
            >
              {[
                [`최근 확인값 · ${stats.latestDate}`, formatKrw(stats.latestValue)],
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
                  stats.minValue !== null ? (
                    <>
                      {formatKrw(stats.minValue)}{" "}
                      <small style={{ whiteSpace: "nowrap" }}>({stats.minDate})</small>
                    </>
                  ) : (
                    "미확인"
                  ),
                ],
                ["기간 최고가", formatKrw(stats.maxValue)],
                ["가격 조사일", `${stats.surveyCount}일`],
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
          )}
          {seriesLines.length === 0 ? (
            <div className="empty-box">
              {!showPublicAux && hasPublicSeries && "공공 조사값 표시가 꺼져 있습니다. "}선택하신 기준(
              <strong>
                {unitLabel} · {basisLabel}
              </strong>
              )에 해당하는 실제 수집 가격 데이터가 아직 없습니다.
              {priceBasis === "with_shipping"
                ? " 배송비가 확인되지 않은 표본은 배송비 포함 통계에 혼합하지 않습니다."
                : " 중량·개수 정보가 없는 표본은 환산 그래프에서 제외되며, 누락 가격을 임의로 생성하지 않습니다."}
            </div>
          ) : (
            <div>
              {allChartDates.length === 1 && (
                <p style={{ fontSize: 13, color: "var(--ink-muted)", margin: "0 0 10px" }}>
                  이 기간에 확인된 가격은 {allChartDates[0]} 하루입니다.
                </p>
              )}

              <div style={{ fontSize: 13, marginBottom: 8 }}>
                {seriesLines.map((line, i) => (
                  <span key={line.id} style={{ color: line.color, marginRight: 12 }}>
                    ● {line.name}
                    {i === 0 ? " (통계 기준)" : ""} · {line.points.length}일
                  </span>
                ))}
              </div>
              <div style={{ overflowX: "auto" }}>
                <svg
                  viewBox={`0 0 ${chartDims.width} ${chartDims.height}`}
                  style={{ width: "100%", height: "auto", display: "block" }}
                  role="group"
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

                  {ticks.map((d, idx) => {
                    if (idx > 0 && idx < ticks.length - 1 && xPos(d) - xPos(ticks[idx - 1]) < 80)
                      return null;
                    return (
                      <text
                        key={d}
                        x={xPos(d)}
                        y={chartDims.height - 8}
                        textAnchor="middle"
                        fontSize="11"
                        fill="#788078"
                      >
                        {allChartDates[0].slice(0, 4) === allChartDates.at(-1)?.slice(0, 4)
                          ? d.slice(5)
                          : d}
                      </text>
                    );
                  })}

                  {seriesLines.map((line) => {
                    const pathD = line.points
                      .map(
                        (p, idx) =>
                          `${idx === 0 || Date.parse(p.date) - Date.parse(line.points[idx - 1].date) > 86400000 ? "M" : "L"} ${xPos(p.date)} ${yPos(p.value)}`,
                      )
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
                            r={width < 480 && line.points.length > 10 ? 3.5 : 5.5}
                            fill={line.color}
                            stroke="#FFFFFF"
                            strokeWidth={1.8}
                            style={{ cursor: "pointer" }}
                            tabIndex={0}
                            aria-label={`${pt.date} ${pt.seriesLabel} ${formatKrw(pt.value)}`}
                            onFocus={() => setHoveredPoint(pt)}
                            onMouseEnter={() => setHoveredPoint(pt)}
                            onClick={() => setHoveredPoint(pt)}
                          />
                        ))}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {activePoint ? (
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
                    <strong>확인일</strong> {activePoint.date}
                  </span>
                  <span>
                    <strong>{activePoint.basisLabel}:</strong> {formatKrw(activePoint.value)}
                  </span>
                  <span>
                    <strong>표시 단위</strong> {activePoint.specLabel}
                  </span>
                  <span>
                    <strong>구분:</strong> {activePoint.seriesLabel}
                  </span>
                  <span>
                    <strong>집계 표본:</strong> {activePoint.sampleCount}건
                  </span>
                  <span>
                    <strong>할인 표기</strong> {activePoint.hasDiscount ? "할인 포함" : "없음"}
                  </span>
                </div>
              ) : (
                <p style={{ marginTop: 10, marginBottom: 0, fontSize: 12, color: "var(--ink-muted)" }}>
                  그래프의 데이터 지점에 마우스를 올리거나 터치하면 확인 날짜, 관측 시세, 포장 규격, 집계
                  표본 수와 할인 여부를 확인할 수 있습니다.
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
            기간 최저·최고는 그래프에 표시된 일별 값입니다. 30일·90일 평균은 오늘(한국 시간) 기준으로
            조사일만 계산합니다. 환산가는 선물용을 제외하고 일반·프리미엄 시세를 우선합니다.
          </p>
        </div>
      )}
    </div>
  );
}
