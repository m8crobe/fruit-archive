import { type PricePoint, formatKrw } from "@/lib/fruit-data";

/**
 * 실제 수집된 가격 이력(price_history)을 SVG 시계열 그래프로 렌더링한다.
 * 가상 데이터는 절대 그리지 않으며, 누적 이력이 2건 미만인 경우 현재 수집 상태를 정직하게 안내한다.
 */
export function PriceChart({ series }: { series: PricePoint[] }) {
  if (series.length < 2) {
    return (
      <div className="empty-box">
        {series.length === 0
          ? "아직 수집된 판매처 가격 이력이 없습니다. 매일 오전 6시(KST) 자동 수집 파이프라인이 실제 판매처 가격을 확인하면 시계열 그래프가 자동으로 그려집니다."
          : `현재 ${series[0].observed_date_kst} 기준 1건(${formatKrw(series[0].effective_public_price_krw)})이 기록되었습니다. 2일 이상 가격이 누적되면 추이 그래프가 표시됩니다.`}
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padX = 56;
  const padY = 24;
  const values = series.map((d) => d.effective_public_price_krw);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(1, maxVal - minVal);

  const coords = series.map((d, idx) => {
    const x =
      padX + (idx / Math.max(1, series.length - 1)) * (width - padX * 2);
    const y =
      height -
      padY -
      ((d.effective_public_price_krw - minVal) / span) * (height - padY * 2);
    return { x, y, ...d };
  });

  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

  return (
    <div
      style={{
        backgroundColor: "var(--bg-surface)",
        border: "1px solid var(--border-hairline)",
        borderRadius: "var(--radius-md)",
        padding: 18,
        overflowX: "auto",
      }}
    >
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: "100%", minWidth: 460, height: "auto", display: "block" }}
        role="img"
        aria-label="과거 가격 추이 그래프"
      >
        <line x1={padX} y1={padY} x2={width - padX} y2={padY} stroke="#EFE9DC" />
        <line x1={padX} y1={height - padY} x2={width - padX} y2={height - padY} stroke="#E2D9C6" />
        <text x={8} y={padY + 4} fontSize="11" fill="#788078">
          {formatKrw(maxVal)}
        </text>
        <text x={8} y={height - padY + 4} fontSize="11" fill="#788078">
          {formatKrw(minVal)}
        </text>
        <polyline
          fill="none"
          stroke="#2F5D46"
          strokeWidth="2.5"
          points={polylinePoints}
        />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4" fill="#2F5D46" />
            <title>{`${c.observed_date_kst} (${c.retailer_name}): ${formatKrw(c.effective_public_price_krw)}`}</title>
          </g>
        ))}
        <text x={padX} y={height - 4} fontSize="11" fill="#788078">
          {coords[0].observed_date_kst}
        </text>
        <text x={width - padX - 66} y={height - 4} fontSize="11" fill="#788078">
          {coords[coords.length - 1].observed_date_kst}
        </text>
      </svg>
    </div>
  );
}
