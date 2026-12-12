import type { SearchVolumeSnapshotRecord } from "./fruit-data";

export type PeriodKey = "30d" | "90d" | "6m" | "1y" | "all";
export const periodLabels = { "30d": "30일", "90d": "90일", "6m": "6개월", "1y": "1년", all: "전체" };

export function kstDate(ms = Date.now()) {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
}

// 양 끝 날짜 포함. 월말·윤일은 대상 월의 마지막 날로 맞춘다.
export function periodStart(period: PeriodKey, today: string) {
  if (period === "all") return "";
  const d = new Date(today);
  if (period === "30d" || period === "90d") {
    d.setUTCDate(d.getUTCDate() - (period === "30d" ? 29 : 89));
  } else {
    const day = d.getUTCDate();
    d.setUTCMonth(d.getUTCMonth() - (period === "6m" ? 6 : 12), 1);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0));
    d.setUTCDate(Math.min(day, last.getUTCDate()) + 1);
  }
  return d.toISOString().slice(0, 10);
}

// 과거 수집기가 한쪽 기기의 '<10'을 0으로 보낸 행도 원본 변경 없이 복원한다.
export function normalizeVolume(row: SearchVolumeSnapshotRecord): SearchVolumeSnapshotRecord {
  const below = row.is_below_threshold || row.collection_status === "below_threshold";
  const usable = !below && row.collection_status === "success";
  const pc = usable && !/PC\s*<\s*10/i.test(row.target_period_label) ? row.pc_monthly_volume : null;
  const mobile =
    usable && !/MO\s*<\s*10/i.test(row.target_period_label) ? row.mobile_monthly_volume : null;
  const total = pc != null && mobile != null ? pc + mobile : null;
  return {
    ...row,
    pc_monthly_volume: pc,
    mobile_monthly_volume: mobile,
    total_monthly_volume: total,
    is_below_threshold: below,
    overall_rank: null,
    category_rank: null,
    change_rate_pct: total === null ? null : row.change_rate_pct,
  };
}

export function rankVolumes(rows: SearchVolumeSnapshotRecord[], categories: Map<number, number>) {
  const latest = new Map<number, SearchVolumeSnapshotRecord>();
  for (const row of rows) {
    if (categories.has(row.variety_id) && !latest.has(row.variety_id)) {
      latest.set(row.variety_id, normalizeVolume(row));
    }
  }
  const ranked = [...latest.values()]
    .filter((s) => s.total_monthly_volume !== null)
    .sort((a, b) => b.total_monthly_volume! - a.total_monthly_volume! || a.variety_id - b.variety_id);
  const counts = new Map<number, number>();
  ranked.forEach((row, index) => {
    const category = categories.get(row.variety_id)!;
    row.overall_rank = index + 1;
    row.category_rank = (counts.get(category) ?? 0) + 1;
    counts.set(category, row.category_rank);
  });
  return latest;
}
