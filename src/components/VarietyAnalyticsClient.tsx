"use client";

import { useState } from "react";
import { InteractivePriceSection } from "@/components/InteractivePriceSection";
import { type PeriodKey, periodLabels } from "@/lib/observations";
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
  commodity?: string;
  today: string;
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
  today,
  commodity,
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
  const [sharedPeriod, setSharedPeriod] = useState<PeriodKey>("90d");

  return (
    <>
      <section className="section-block">
        <div className="section-head">
          <div>
            <h2 className="section-title serif">시장 시세 및 가격 변동 아카이브</h2>
            <p className="section-subtitle">
              국내 실제 유통 시장에서 확인된 대표 포장 규격 기준 시세와 가격 변동 추이입니다. 개별 판매처
              및 사이트 정보는 정합성 검증을 위해 내부 DB에만 보관합니다.
            </p>
          </div>
        </div>

        <InteractivePriceSection
          commodity={commodity}
          today={today}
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
            <h2 className="section-title serif">외부 검색 인기도 및 추이</h2>
            <p className="section-subtitle">
              가격 변동 그래프와 동일한 조회 기간({periodLabels[sharedPeriod]})으로 동기화되어 함께
              비교할 수 있습니다.
            </p>
          </div>
        </div>

        <SearchTrendSection
          today={today}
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
