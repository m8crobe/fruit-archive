import { FruitCatalogClient } from "@/components/FruitCatalogClient";
import { getCatalogData } from "@/lib/fruit-data";

export const dynamic = "force-dynamic";

export default async function FruitsPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const { categories, varieties } = await getCatalogData();

  return (
    <main className="page-shell">
      <div className="container">
        <p className="eyebrow">FRUIT CATALOG</p>
        <h1 className="hero-title serif" style={{ fontSize: 36 }}>
          과일 도감
        </h1>
        <p className="hero-desc">
          실제 품종명, 브랜드, 국내 유통 상태를 구분하여 기록한 과일 아카이브입니다.
        </p>

        <FruitCatalogClient
          categories={categories}
          varieties={varieties}
          initialCategory={params.category ?? "all"}
        />
      </div>
    </main>
  );
}
