import type { SearchVolumeSnapshotRecord } from "./fruit-data";

export type PeriodKey = "30d" | "90d" | "6m" | "1y" | "all";
export const periodLabels = { "30d": "30일", "90d": "90일", "6m": "6개월", "1y": "1년", all: "전체" };

export function kstDate(ms = Date.now()) {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
}

// 동일 규격 내 최근 관측(기본 7일 이내) 표본이 있으면, 장기간 재확인되지 않은 과거 최저가가 현재가를 고정시키지 않도록 우선 사용한다.
export function selectRecentOffers<T extends { observed_date_kst: string | null }>(
  offers: T[],
  windowDays = 7,
): T[] {
  let latestDate: string | null = null;
  for (const offer of offers) {
    if (offer.observed_date_kst && (!latestDate || offer.observed_date_kst > latestDate)) {
      latestDate = offer.observed_date_kst;
    }
  }
  if (!latestDate) return offers;
  const latestMs = Date.parse(`${latestDate}T00:00:00Z`);
  if (Number.isNaN(latestMs)) return offers;
  const cutoffDate = new Date(latestMs - windowDays * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const recent = offers.filter((offer) => Boolean(offer.observed_date_kst && offer.observed_date_kst >= cutoffDate));
  return recent.length > 0 ? recent : offers;
}

const CRON_GRACE_MS = 2 * 60 * 60 * 1000;

// 1일 주기는 전날 저녁 수동 실행 뒤 다음 날 아침 정기 크론이 밀리지 않도록 KST 날짜 변경 기준으로 판정한다.
export function computeJobDueStatus(
  lastSuccessAt: string | null | undefined,
  intervalDays: number,
  nowMs = Date.now(),
): { is_due: boolean; next_due_at: string } {
  const lastSuccessMs = lastSuccessAt ? Date.parse(String(lastSuccessAt)) : NaN;
  if (Number.isNaN(lastSuccessMs)) {
    return { is_due: true, next_due_at: new Date(nowMs).toISOString() };
  }
  const days = Math.max(1, Number(intervalDays || 1));
  if (days === 1) {
    const lastDateKst = kstDate(lastSuccessMs);
    const todayKst = kstDate(nowMs);
    const nextKstMidnightMs = Date.parse(`${lastDateKst}T00:00:00+09:00`) + 24 * 60 * 60 * 1000;
    return {
      is_due: lastDateKst < todayKst,
      next_due_at: new Date(nextKstMidnightMs).toISOString(),
    };
  }
  const computedNextDueMs = lastSuccessMs + days * 24 * 60 * 60 * 1000;
  return {
    is_due: nowMs + CRON_GRACE_MS >= computedNextDueMs,
    next_due_at: new Date(computedNextDueMs).toISOString(),
  };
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
