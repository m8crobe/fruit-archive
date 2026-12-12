"use client";

import { useState } from "react";
import {
  InteractivePriceSection,
  type PeriodKey,
} from "@/components/InteractivePriceSection";
import { SearchTrendSection } from "@/components/SearchTrendSection";
import type {
  PriceHistoryPoint,
  PriceOfferView,
  RepresentativeSpecRecord,
  SearchKeywordRecord,
  SearchTrendPointRecord,
  SearchVolumeSnapshotRecord,
  SpecHistoryRecord,
} from "@/lib/fruit-data";

interface Props {
  varietyNameKo: string;
  categoryNameKo: string | null;
  representativeSpec: RepresentativeSpecRecord | null;
  specHistory: SpecHistoryRecord[];
  offers: PriceOfferView[];
  priceSeries: PriceHistoryPoint[];
  searchKeywords: SearchKeywordRecord[];
  searchVolumeHistory: SearchVolumeSnapshotRecord[];
  searchTrendSeries: SearchTrendPointRecord[];
}

export function VarietyAnalyticsClient({
  varietyNameKo,
  categoryNameKo,
  representativeSpec,
  specHistory,
  offers,
  priceSeries,
  searchKeywords,
  searchVolumeHistory,
  searchTrendSeries,
}: Props) {
  const [sharedPeriod, setSharedPeriod] = useState<PeriodKey>("all");

  return (
    <>
      <section className="section-block">
        <div className="section-head">
          <div>
            <h2 className="section-title serif">소비자 판매 가격 및 변동 아카이브</h2>
            <p className="section-subtitle">
              백화점·대형마트·온라인 전문몰·산지 직송 등 판매 채널별 실제 포장 규격 가격과 배송비 포함 총액을 구분 표시합니다.
            </p>
          </div>
        </div>

        <InteractivePriceSection
          varietyNameKo={varietyNameKo}
          representativeSpec={representativeSpec}
          specHistory={specHistory}
          offers={offers}
          priceSeries={priceSeries}
          period={sharedPeriod}
          onPeriodChange={setSharedPeriod}
        />
      </section>

      <section className="section-block">
        <div className="section-head">
          <div>
            <h2 className="section-title serif">외부 검색 인기도 및 12개월 트렌드</h2>
            <p className="section-subtitle">
              가격 변동 그래프와 동일한 조회 기간({sharedPeriod === "all" ? "전체" : sharedPeriod})으로 동기화되어 함께 비교할 수 있습니다.
            </p>
          </div>
        </div>

        <SearchTrendSection
          varietyNameKo={varietyNameKo}
          categoryNameKo={categoryNameKo}
          keywords={searchKeywords}
          volumeHistory={searchVolumeHistory}
          trendSeries={searchTrendSeries}
          period={sharedPeriod}
          onPeriodChange={setSharedPeriod}
        />
      </section>
    </>
  );
}
