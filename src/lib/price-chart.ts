import type { PriceHistoryPoint } from "./fruit-data";
import { periodStart, type PeriodKey } from "./observations";

export type PriceBasis = "product_price" | "with_shipping";
export interface ChartPoint {
  date: string;
  value: number;
  specLabel: string;
  seriesLabel: string;
  sampleCount: number;
  hasDiscount: boolean;
  basisLabel: string;
}

function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function priceChart(
  history: PriceHistoryPoint[],
  today: string,
  period: PeriodKey,
  unit: string,
  label: string,
  basis: PriceBasis,
  showPublic: boolean,
) {
  const start = periodStart(period, today);
  const shipping = basis === "with_shipping";
  const basisLabel = shipping ? "배송비 포함 총액" : "배송비 제외";
  const normalized = ["per_100g", "per_1kg", "per_unit"].includes(unit);
  const groups = new Map<string, Map<string, { row: PriceHistoryPoint; value: number }[]>>();
  for (const row of history) {
    if (row.observed_date_kst > today || (row.is_public && (!showPublic || shipping))) continue;
    if (normalized && (shipping || row.is_gift_set || row.quality_tier === "gift")) continue;
    if (!normalized && (!unit || row.package_spec_key !== unit)) continue;
    const value = shipping
      ? row.shipping_known
        ? row.total_price_with_shipping_krw
        : null
      : unit === "per_100g"
        ? row.price_per_100g_krw
        : unit === "per_1kg"
          ? row.price_per_1kg_krw
          : unit === "per_unit"
            ? row.price_per_unit_krw
            : row.effective_public_price_krw;
    if (value === null || value <= 0 || !Number.isFinite(value)) continue;
    // 공공 조사 규격·산지가 다르면 같은 날이라도 별도 계열로 유지한다.
    const key = row.is_public ? String(row.product_id) : "market";
    const dates = groups.get(key) ?? new Map();
    const samples = dates.get(row.observed_date_kst) ?? [];
    samples.push({ row, value });
    dates.set(row.observed_date_kst, samples);
    groups.set(key, dates);
  }

  const publicIds = [...groups.keys()].filter((id) => id !== "market").sort((a,b) => Number(a) - Number(b));
  const lines = Array.from(groups, ([id, dates]) => {
    const market = id === "market";
    const index = publicIds.indexOf(id);
    const suffix = publicIds.length > 1 ? ` ${index + 1}` : "";
    const name = market ? "소비자 실판매가 중앙값" : `aT/KAMIS 공공 소매 조사값${suffix}`;
    const all: ChartPoint[] = [...dates]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, rows]) => {
        const regular = rows.filter((s) => s.row.quality_tier !== "home_ugly");
        const samples = market && normalized && regular.length ? regular : rows;
        return {
          date,
          value: median(samples.map((s) => s.value)),
          specLabel: label,
          seriesLabel: name,
          sampleCount: samples.length,
          hasDiscount: market && samples.some((s) => s.row.has_discount),
          basisLabel: market ? basisLabel : "공공 조사값",
        };
      });
    return {
      id,
      name,
      color: market ? "#2F5D46" : ["#996039", "#4F5394", "#8F395B"][index % 3],
      dashed: !market,
      all,
      points: all.filter((p) => p.date >= start),
    };
  })
    .filter((line) => line.points.length)
    .sort(
      (a, b) =>
        Number(a.dashed) - Number(b.dashed) ||
        b.points.at(-1)!.date.localeCompare(a.points.at(-1)!.date) ||
        Number(a.id) - Number(b.id),
    );

  const primary = lines[0];
  const points = primary?.points ?? [];
  const latest = points.at(-1);
  const previous = points.at(-2);
  function average(window: "30d" | "90d") {
    const since = periodStart(window, today);
    const days = primary?.all.filter((p) => p.date >= since);
    return days?.length ? Math.round(days.reduce((sum, p) => sum + p.value, 0) / days.length) : null;
  }
  const min = points.length ? points.reduce((a, b) => (a.value < b.value ? a : b)) : null;
  return {
    seriesLines: lines,
    unitLabel: label,
    basisLabel,
    stats: {
      statSourceLabel: primary ? primary.name + " 기준" : "해당 관측값 없음",
      latestDate: latest?.date,
      latestValue: latest?.value,
      changePct:
        latest && previous ? Number(((latest.value / previous.value - 1) * 100).toFixed(1)) : null,
      avg30d: average("30d"),
      avg90d: average("90d"),
      minValue: min?.value ?? null,
      minDate: min?.date,
      surveyCount: points.length,
      maxValue: points.length ? Math.max(...points.map((p) => p.value)) : null,
    },
  };
}
