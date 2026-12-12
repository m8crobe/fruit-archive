import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div
        className="container"
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        <div>
          <strong style={{ color: "var(--ink-primary)" }}>Fruit Archive — 과일 아카이브</strong>
          <div style={{ marginTop: 4 }}>
            세상에는 아직 맛보지 못한 과일이 많다. · 공식 출처 기반 검증 데이터만 기록하며 가상 데이터를 실제 수집 데이터로 표기하지 않습니다.
          </div>
        </div>
        <div style={{ display: "flex", gap: 16 }}>
          <Link href="/fruits">과일 도감</Link>
          <Link href="/calendar">과일 캘린더</Link>
          <Link href="/data-lab">Data Lab (기술·운영 현황)</Link>
        </div>
      </div>
    </footer>
  );
}
