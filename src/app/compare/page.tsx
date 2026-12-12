import { CompareClient } from "@/components/CompareClient";
import { getCatalogData } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

export default async function ComparePage() {
  const { connected, categories, varieties } = await getCatalogData();
  if (!connected) throw new Error("도감 조회 실패");

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">VARIETY COMPARISON</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          품종 비교
        </h1>
        <p className="hero-desc">
          같은 과일 종류에 속하는 세부 품종들의 당도, 식감, 향, 육종 계보와 국내 판매 시즌을 나란히 비교합니다.
        </p>

        <CompareClient categories={categories} varieties={varieties} />
      </div>
    </main>
  );
}
