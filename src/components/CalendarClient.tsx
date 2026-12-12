"use client";

import { useState } from "react";
import Link from "next/link";
import {
  type EnrichedVariety,
  formatMonthRange,
  isMonthInRange,
} from "@/lib/fruit-data";

const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

export function CalendarClient({
  varieties,
  initialMonth,
}: {
  varieties: EnrichedVariety[];
  initialMonth: number;
}) {
  const [month, setMonth] = useState(initialMonth);

  const retailInMonth = varieties.filter((v) =>
    v.seasons.some(
      (s) =>
        s.season_type === "korea_retail_sale" &&
        isMonthInRange(month, s.start_month, s.end_month),
    ),
  );

  const harvestInMonth = varieties.filter((v) =>
    v.seasons.some(
      (s) =>
        s.season_type === "harvest" &&
        isMonthInRange(month, s.start_month, s.end_month),
    ),
  );

  return (
    <div>
      <div className="filter-bar" style={{ justifyContent: "space-between" }}>
        {MONTHS.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={m === month}
            onClick={() => setMonth(m)}
            className={m === month ? "btn-primary" : "btn-secondary"}
            style={{ padding: "8px 12px", minWidth: 64, fontSize: 13 }}
          >
            {m}월{m === initialMonth ? " · 지금" : ""}
          </button>
        ))}
      </div>

      <div className="card-grid-2">
        <div className="surface-card" style={{ padding: 24 }}>
          <div className="pill-row">
            <span className="pill pill-season">국내 소매 판매 시즌</span>
          </div>
          <h2 className="serif" style={{ fontSize: 22, margin: "0 0 14px" }}>
            {month}월에 국내에서 만날 수 있는 과일 ({retailInMonth.length}종)
          </h2>
          {retailInMonth.length === 0 ? (
            <p style={{ color: "var(--ink-secondary)", fontSize: 14 }}>
              등록된 품종 중 {month}월 국내 판매 시즌에 해당하는 과일이 없습니다.
            </p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
              {retailInMonth.map((v) => {
                const s = v.seasons.find((x) => x.season_type === "korea_retail_sale" && isMonthInRange(month, x.start_month, x.end_month));
                return (
                  <li
                    key={v.id}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 10,
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-hairline)",
                    }}
                  >
                    <Link href={`/fruits/${v.slug}`} style={{ fontWeight: 700, fontSize: 15 }}>
                      {v.name_ko}
                    </Link>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                      {v.category?.name_ko} · 판매 기간{" "}
                      {s ? formatMonthRange(s.start_month, s.end_month) : "미확인"}
                      {s?.notes ? ` · ${s.notes}` : ""}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="surface-card" style={{ padding: 24 }}>
          <div className="pill-row">
            <span className="pill">산지 수확 시기</span>
          </div>
          <h2 className="serif" style={{ fontSize: 22, margin: "0 0 14px" }}>
            {month}월에 수확이 진행되는 과일 ({harvestInMonth.length}종)
          </h2>
          {harvestInMonth.length === 0 ? (
            <p style={{ color: "var(--ink-secondary)", fontSize: 14 }}>
              등록된 품종 중 {month}월 수확 시기에 해당하는 과일이 없습니다.
            </p>
          ) : (
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "grid", gap: 12 }}>
              {harvestInMonth.map((v) => {
                const s = v.seasons.find((x) => x.season_type === "harvest" && isMonthInRange(month, x.start_month, x.end_month));
                return (
                  <li
                    key={v.id}
                    style={{
                      padding: "12px 14px",
                      borderRadius: 10,
                      backgroundColor: "var(--bg-canvas)",
                      border: "1px solid var(--border-hairline)",
                    }}
                  >
                    <Link href={`/fruits/${v.slug}`} style={{ fontWeight: 700, fontSize: 15 }}>
                      {v.name_ko}
                    </Link>
                    <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 4 }}>
                      수확국 {s?.country_code ?? "KR"} · 수확 기간{" "}
                      {s ? formatMonthRange(s.start_month, s.end_month) : "미확인"}
                      {s?.notes ? ` · ${s.notes}` : ""}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
