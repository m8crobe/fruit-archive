import { CalendarClient } from "@/components/CalendarClient";
import { getCatalogData } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const { connected, varieties, currentMonthKst } = await getCatalogData();
  if (!connected) throw new Error("도감 조회 실패");

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">SEASONAL FRUIT CALENDAR</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          과일 캘린더
        </h1>
        <p className="hero-desc">
          수입 과일의 산지 수확 시기와 국내 실제 판매 시즌(예: 저온 저장·한정 출하)을 구분하여 월별로 탐색합니다.
        </p>

        <CalendarClient varieties={varieties} initialMonth={currentMonthKst} />
      </div>
    </main>
  );
}
