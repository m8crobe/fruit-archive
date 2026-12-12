"use client";

import { useMemo, useState } from "react";
import type {
  SearchKeywordRecord,
  SearchTrendPointRecord,
  SearchVolumeSnapshotRecord,
} from "@/lib/fruit-data";
import { type PeriodKey, periodStart } from "@/lib/observations";

interface Props {
  today: string;
  varietyNameKo: string;
  categoryNameKo: string | null;
  keywords: SearchKeywordRecord[];
  volumeHistory: SearchVolumeSnapshotRecord[];
  trendSeries: SearchTrendPointRecord[];
  period: PeriodKey;
  onPeriodChange: (next: PeriodKey) => void;
}

export function SearchTrendSection({
  today,
  varietyNameKo,
  categoryNameKo,
  keywords,
  volumeHistory,
  trendSeries,
  period,
  onPeriodChange,
}: Props) {
  const [graphTab, setGraphTab] = useState<"trend_index" | "monthly_volume">(
    trendSeries.length > 0 ? "trend_index" : "monthly_volume",
  );

  const latestVolume = volumeHistory.length > 0 ? volumeHistory[volumeHistory.length - 1] : null;
  const activeKeywords = keywords.filter((k) => k.is_active_for_volume);
  const excludedHomonyms = keywords.filter((k) => k.keyword_role === "exclude_homonym");

  const { filteredTrend, filteredVolumes, peakMonth } = useMemo(() => {
    const cutoffIso = periodStart(period, today);
    const fTrend = trendSeries.filter((pt) => pt.period_date >= cutoffIso && pt.period_date <= today);
    const fVols = volumeHistory.filter(
      (v) =>
        v.collected_date_kst >= cutoffIso &&
        v.collected_date_kst <= today &&
        v.total_monthly_volume !== null &&
        !v.is_below_threshold,
    );

    const peak =
      fTrend.length > 0
        ? fTrend.reduce((best, cur) =>
            Number(cur.anchor_normalized_index ?? cur.raw_relative_index) >
            Number(best.anchor_normalized_index ?? best.raw_relative_index)
              ? cur
              : best,
          )
        : null;

    return { filteredTrend: fTrend, filteredVolumes: fVols, peakMonth: peak };
  }, [trendSeries, volumeHistory, period, today]);

  // SVG 차트 좌표 계산 (상대 지수 vs 월간 검색량 스냅샷 단위 엄격 분리)
  const dims = { width: 500, height: 185, padL: 58, padR: 22, padT: 20, padB: 30 };
  const activePoints =
    graphTab === "trend_index"
      ? filteredTrend.map((pt) => ({
          date: pt.period_date,
          val: Number(pt.anchor_normalized_index ?? pt.raw_relative_index),
        }))
      : filteredVolumes.map((v) => ({
          date: v.collected_date_kst,
          val: Number(v.total_monthly_volume ?? 0),
        }));

  const maxV = Math.max(graphTab === "trend_index" ? 100 : 1, ...activePoints.map((p) => p.val));
  const xPos = (idx: number) =>
    activePoints.length <= 1
      ? (dims.padL + dims.width - dims.padR) / 2
      : dims.padL + (idx / (activePoints.length - 1)) * (dims.width - dims.padL - dims.padR);
  const yPos = (val: number) =>
    dims.height - dims.padB - (val / Math.max(1, maxV)) * (dims.height - dims.padT - dims.padB);

  return (
    <div className="surface-card" style={{ padding: 24 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-end",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 16,
        }}
      >
        <div>
          <h3 className="serif" style={{ fontSize: 21, margin: "0 0 4px" }}>
            {varietyNameKo} 외부 검색 인기도 및 검색 트렌드
          </h3>
          <div style={{ fontSize: 13, color: "var(--ink-muted)" }}>
            출처: 네이버 검색광고 API (월간 검색수) · 네이버 데이터랩 검색어 트렌드 (상대 관심도)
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
              onClick={() => onPeriodChange(key)}
              className={period === key ? "btn-primary" : "btn-secondary"}
              style={{ padding: "5px 11px", fontSize: 12 }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* 핵심 검색량 지표 요약 */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
          gap: 10,
          marginBottom: 18,
        }}
      >
        {[
          [
            "최근 월간 검색량 (합산)",
            latestVolume
              ? latestVolume.is_below_threshold
                ? "PC·모바일 각각 10회 미만"
                : latestVolume.total_monthly_volume !== null
                  ? `${latestVolume.total_monthly_volume.toLocaleString("ko-KR")}회`
                  : "검색량 미확인"
              : "검색량 미확인",
          ],
          [
            "PC / 모바일 월간 검색량",
            latestVolume
              ? (["PC", "MO"] as const)
                  .map((device) => {
                    const amount =
                      device === "PC"
                        ? latestVolume.pc_monthly_volume
                        : latestVolume.mobile_monthly_volume;
                    const below =
                      latestVolume.is_below_threshold ||
                      latestVolume.target_period_label.includes(device + " <10");
                    return (
                      (device === "PC" ? "PC " : "모바일 ") +
                      (amount?.toLocaleString("ko-KR") ?? (below ? "10회 미만" : "미확인"))
                    );
                  })
                  .join(" · ")
              : "미확인",
          ],
          [
            "전체 품종 인기 순위",
            latestVolume?.overall_rank ? `${latestVolume.overall_rank}위` : "집계 대기",
          ],
          [
            `${categoryNameKo ?? "동일 과일"} 내 순위`,
            latestVolume?.category_rank ? `${latestVolume.category_rank}위` : "집계 대기",
          ],
          [
            "이전 집계 대비 변화율",
            latestVolume?.change_rate_pct !== null && latestVolume?.change_rate_pct !== undefined
              ? `${latestVolume.change_rate_pct > 0 ? "+" : ""}${latestVolume.change_rate_pct}%`
              : "비교 축적 중",
          ],
          ["관심도 최고 시기 (선택 기간)", peakMonth ? peakMonth.period_date.slice(0, 7) : "집계 대기"],
          ["마지막 수집 일시", latestVolume ? latestVolume.collected_date_kst : "수집 이력 없음"],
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

      {/* 집계 키워드 및 동명이의어 오염 방지 규칙 투명 표시 */}
      <div
        style={{
          padding: "12px 14px",
          backgroundColor: "var(--bg-canvas)",
          borderRadius: 10,
          marginBottom: 16,
          fontSize: 12,
          display: "grid",
          gap: 6,
        }}
      >
        <div>
          <strong style={{ color: "var(--ink-secondary)" }}>검색 키워드 ·</strong>{" "}
          {latestVolume?.keywords_used.length
            ? latestVolume.keywords_used.join(" · ")
            : activeKeywords.length > 0
              ? activeKeywords.map((k) => (
                  <span key={k.id} className="pill pill-season" style={{ marginRight: 6 }}>
                    {k.keyword}
                  </span>
                ))
              : "등록 예정"}
        </div>
        {excludedHomonyms.length > 0 && (
          <div style={{ color: "var(--ink-muted)" }}>
            <strong>동명이의어·중복 오염 제외 키워드:</strong>{" "}
            {excludedHomonyms.map((k) => `${k.keyword} (${k.notes ?? "오염 차단"})`).join(" · ")}
          </div>
        )}
      </div>

      {/* 그래프 단위 분리 전환 (상대 검색 관심도 vs 월간 검색량 스냅샷) */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
        <button
          type="button"
          onClick={() => setGraphTab("trend_index")}
          className={graphTab === "trend_index" ? "btn-primary" : "btn-secondary"}
          style={{ padding: "6px 12px", fontSize: 12 }}
        >
          상대 검색 관심도 (데이터랩)
        </button>
        <button
          type="button"
          onClick={() => setGraphTab("monthly_volume")}
          className={graphTab === "monthly_volume" ? "btn-primary" : "btn-secondary"}
          style={{ padding: "6px 12px", fontSize: 12 }}
        >
          월간 검색량 스냅샷 추이 (검색광고 API · 회/월)
        </button>
      </div>

      {activePoints.length === 0 ? (
        <div className="empty-box">
          {graphTab === "trend_index"
            ? "선택 기간에 수집된 데이터랩 상대 지수가 없습니다."
            : "PC와 모바일 수치가 모두 확인된 달만 합계와 순위에 반영합니다. 10회 미만 구간은 추정하지 않습니다."}
        </div>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <svg
            viewBox={`0 0 ${dims.width} ${dims.height}`}
            style={{ width: "100%", height: "auto", display: "block" }}
            role="img"
            aria-label={`${varietyNameKo} 검색 트렌드 그래프`}
          >
            {[0, 0.5, 1].map((ratio) => {
              const val = Math.round(maxV * ratio);
              const y = yPos(val);
              return (
                <g key={ratio}>
                  <line x1={dims.padL} y1={y} x2={dims.width - dims.padR} y2={y} stroke="#EFE9DC" />
                  <text x={4} y={y + 4} fontSize="11" fill="#788078">
                    {val.toLocaleString("ko-KR")}
                  </text>
                </g>
              );
            })}
            {activePoints.length >= 2 && (
              <path
                d={activePoints
                  .map((p, idx) => `${idx === 0 ? "M" : "L"} ${xPos(idx)} ${yPos(p.val)}`)
                  .join(" ")}
                fill="none"
                stroke="#3B6E8C"
                strokeWidth={2.5}
              />
            )}
            {activePoints.map((p, idx) => (
              <g key={p.date}>
                <circle
                  cx={xPos(idx)}
                  cy={yPos(p.val)}
                  r={4.5}
                  fill="#3B6E8C"
                  stroke="#FFF"
                  strokeWidth={1.5}
                />
                {(activePoints.length <= 8 ||
                  idx === 0 ||
                  idx === activePoints.length - 1 ||
                  idx % Math.ceil(activePoints.length / 6) === 0) && (
                  <text
                    x={xPos(idx)}
                    y={dims.height - 8}
                    textAnchor="middle"
                    fontSize="10"
                    fill="#788078"
                  >
                    {p.date.slice(5)}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
      )}

      <div style={{ marginTop: 12, fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.6 }}>
        • <strong>단위 구분 안내:</strong> 네이버 검색광고 API 수치는 해당 시점 최근 30일{" "}
        <em>월간 검색량의 스냅샷</em>이며 주간 실제 검색 횟수가 아닙니다. 네이버 데이터랩 수치는 상대
        지수이며 서로 다른 요청 배치는 공통 앵커 품종 기준으로 정규화하여 비교합니다.
        <br />• <strong>해석 주의:</strong> 상단 가격 변동 그래프와 동일한 기간 기준으로 함께 탐색할 수
        있으나, 검색량과 가격이 함께 변동하더라도 인과관계를 단정하지 않습니다.
      </div>
    </div>
  );
}
