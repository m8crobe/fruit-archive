/**
 * Fruit Archive — 상품 포장 단위 정규화, 품질등급 분류, 배송비 포함 총구매가 환산, 대표 판매 규격 선정 모듈
 *
 * 원칙:
 * - 환산 가격(배송비 포함가, 100g당, 1kg당, 개당)은 AI가 암산하지 않고 일반 코드로 정확히 계산한다.
 * - 배송비·중량·개수가 확인되지 않으면 절대 임의 추정하지 않고 null을 유지한다.
 * - 품절/판매종료를 가격 0원으로 저장하지 않는다(100원 미만은 null 처리).
 * - 가정용·못난이·흠과, 선물용, 프리미엄 상품을 일반 상품과 구분하여 비교 왜곡을 방지한다.
 */

export const STANDARD_PACKAGE_UNITS = [
  "팩",
  "박스",
  "소쿠리",
  "봉",
  "송이",
  "통",
  "개",
  "세트",
  "트레이",
  "바구니",
] as const;

export type StandardPackageUnit = (typeof STANDARD_PACKAGE_UNITS)[number];

export type QualityTier = "standard" | "home_ugly" | "gift" | "premium";

export interface NormalizedPackage {
  raw_package_unit: string | null;
  standard_package_unit: StandardPackageUnit | null;
  package_count: number | null;
  total_weight_grams: number | null;
  unit_weight_grams: number | null;
  fruit_count: number | null;
  size_grade: string | null;
  quality_tier: QualityTier;
  package_spec_key: string;
  package_spec_label: string;
  is_gift_set: boolean;
}

const GIFT_SET_KEYWORDS = ["선물세트", "기프트", "선물용", "명절세트", "보자기", "프리미엄 세트"];
const HOME_UGLY_KEYWORDS = ["못난이", "맛난이", "흠과", "가정용", "실속", "파과", "보조개", "B급"];
const PREMIUM_KEYWORDS = ["프리미엄", "백화점", "특선", "최상급", "명품", "로얄", "위대한 생산자"];

export function detectIsGiftSet(productName: string, rawUnit?: string | null): boolean {
  const text = `${productName} ${rawUnit ?? ""}`.toLowerCase();
  return GIFT_SET_KEYWORDS.some((kw) => text.includes(kw.toLowerCase()));
}

export function detectQualityTier(
  productName: string,
  explicit?: string | null,
  rawUnit?: string | null,
): QualityTier {
  if (explicit === "standard" || explicit === "home_ugly" || explicit === "gift" || explicit === "premium") {
    return explicit;
  }
  if (detectIsGiftSet(productName, rawUnit)) return "gift";
  const text = productName.toLowerCase();
  if (HOME_UGLY_KEYWORDS.some((kw) => text.includes(kw.toLowerCase()))) return "home_ugly";
  if (PREMIUM_KEYWORDS.some((kw) => text.includes(kw.toLowerCase()))) return "premium";
  return "standard";
}

export function standardizePackageUnit(
  productName: string,
  rawUnit?: string | null,
): StandardPackageUnit | null {
  const source = `${rawUnit ?? ""} ${productName}`;
  if (/선물세트|세트/.test(source)) return "세트";
  if (/소쿠리/.test(source)) return "소쿠리";
  if (/바구니/.test(source)) return "바구니";
  if (/트레이/.test(source)) return "트레이";
  if (/박스|상자|box/i.test(source)) return "박스";
  if (/송이/.test(source)) return "송이";
  if (/봉지|\(봉\)|\d+봉|(?<![가-힣])봉(?![가-힣])/.test(source)) return "봉";
  if (/팩|pack/i.test(source)) return "팩";
  if (/통(?![가-힣])/.test(source)) return "통";
  if (/\d+\s*개(?![가-힣])/.test(source)) return "개";
  return null;
}

export function extractSizeGrade(productName: string): string | null {
  const m = productName.match(/(특과|대과|중과|소과|특\/한단|특등급|상등급|팬시|로얄과)/);
  return m ? m[1] : null;
}

export function formatWeightHuman(grams: number): string {
  if (grams >= 1000) {
    const kg = grams / 1000;
    return Number.isInteger(kg) ? `${kg}kg` : `${Number(kg.toFixed(2))}kg`;
  }
  return `${grams}g`;
}

export function normalizePackageSpec(input: {
  product_name: string;
  raw_package_unit?: string | null;
  standard_package_unit?: string | null;
  package_count?: number | null;
  total_weight_grams?: number | null;
  unit_weight_grams?: number | null;
  fruit_count?: number | null;
  size_grade?: string | null;
  quality_tier?: string | null;
  is_gift_set?: boolean;
}): NormalizedPackage {
  const qualityTier = detectQualityTier(
    input.product_name,
    input.quality_tier,
    input.raw_package_unit,
  );
  const isGift =
    Boolean(input.is_gift_set) || qualityTier === "gift";

  const stdUnit =
    (STANDARD_PACKAGE_UNITS.includes(input.standard_package_unit as StandardPackageUnit)
      ? (input.standard_package_unit as StandardPackageUnit)
      : standardizePackageUnit(input.product_name, input.raw_package_unit)) ?? null;

  const pkgCount =
    input.package_count && input.package_count > 0 ? Math.round(input.package_count) : stdUnit ? 1 : null;
  const totalW =
    input.total_weight_grams && input.total_weight_grams > 0
      ? Math.round(input.total_weight_grams)
      : null;
  const unitW =
    input.unit_weight_grams && input.unit_weight_grams > 0
      ? Math.round(input.unit_weight_grams)
      : totalW && pkgCount === 1
        ? totalW
        : null;
  const fruitCnt =
    input.fruit_count && input.fruit_count > 0 ? Math.round(input.fruit_count) : null;
  const grade = input.size_grade ?? extractSizeGrade(input.product_name);

  const countRangeMatch = input.product_name.match(/(\d+\s*[~-]\s*\d+)\s*(?:입|과|개)/);
  const countRangeLabel = countRangeMatch ? `${countRangeMatch[1].replace(/\s+/g, "")}입` : null;

  const unitKeyMap: Record<StandardPackageUnit, string> = {
    팩: "pack",
    박스: "box",
    소쿠리: "basket_small",
    봉: "bag",
    송이: "bunch",
    통: "whole",
    개: "piece",
    세트: "set",
    트레이: "tray",
    바구니: "basket",
  };

  const unitKey = stdUnit ? unitKeyMap[stdUnit] : "unit";
  const countPrefix = pkgCount && stdUnit ? `${pkgCount}${stdUnit}` : stdUnit ?? "단품";

  let specKey = `${unitKey}`;
  let specLabel = countPrefix;

  if (totalW !== null) {
    specKey = `${unitKey}_${totalW}g`;
    specLabel = `${countPrefix} · ${formatWeightHuman(totalW)}`;
  } else if (fruitCnt !== null) {
    specKey = `${unitKey}_${fruitCnt}ea`;
    specLabel = stdUnit === "개" ? `${fruitCnt}개` : `${countPrefix} · ${fruitCnt}입`;
  } else if (countRangeLabel) {
    specKey = `${unitKey}_${countRangeLabel.replace(/[^0-9]/g, "_")}`;
    specLabel = `${countPrefix} · ${countRangeLabel}`;
  } else if (input.raw_package_unit) {
    specKey = `${unitKey}_raw`;
    specLabel = input.raw_package_unit;
  }

  if (isGift) {
    specKey = `gift_${specKey}`;
  }

  return {
    raw_package_unit: input.raw_package_unit ?? (stdUnit ? `${pkgCount ?? 1}${stdUnit}` : null),
    standard_package_unit: stdUnit,
    package_count: pkgCount,
    total_weight_grams: totalW,
    unit_weight_grams: unitW,
    fruit_count: fruitCnt,
    size_grade: grade,
    quality_tier: qualityTier,
    package_spec_key: specKey,
    package_spec_label: specLabel,
    is_gift_set: isGift,
  };
}

/**
 * 결정론적 가격 환산 + 배송비 포함 총 구매가 계산기
 * - 배송비가 확인되지 않으면 total_price_with_shipping_krw는 반드시 null 유지
 * - 중량/개수가 확인되지 않으면 해당 환산가는 반드시 null 유지
 * - 품절/판매종료/수집실패 상태는 가격 0원 저장 금지
 */
export function computeUnitPrices(params: {
  regular_price_krw?: number | null;
  sale_price_krw?: number | null;
  is_member_only_price?: boolean;
  base_shipping_fee_krw?: number | null;
  free_shipping_threshold_krw?: number | null;
  shipping_fee_included?: boolean | null;
  min_order_quantity?: number | null;
  total_weight_grams?: number | null;
  fruit_count?: number | null;
  availability_status: string;
}) {
  const cleanPrice = (v: number | null | undefined): number | null => {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 100) return null;
    return Math.round(v);
  };

  const reg = cleanPrice(params.regular_price_krw);
  const sale = cleanPrice(params.sale_price_krw);

  const isPriceUsable = params.availability_status === "in_stock";

  const effective = !isPriceUsable
    ? null
    : params.is_member_only_price
      ? reg
      : (sale ?? reg);

  const minQty =
    params.min_order_quantity && params.min_order_quantity >= 1
      ? Math.round(params.min_order_quantity)
      : 1;

  // 배송비 포함 총 구매가 계산 (배송비 확인된 경우에만 산출, 미확인 시 절대 임의 계산 금지)
  let shippingKnown = false;
  let totalWithShipping: number | null = null;
  let cleanBaseShip: number | null = null;
  const cleanFreeThreshold =
    typeof params.free_shipping_threshold_krw === "number" &&
    params.free_shipping_threshold_krw >= 0
      ? Math.round(params.free_shipping_threshold_krw)
      : null;

  if (params.shipping_fee_included === true) {
    shippingKnown = true;
    cleanBaseShip = 0;
    if (effective !== null) {
      totalWithShipping = effective * minQty;
    }
  } else if (
    typeof params.base_shipping_fee_krw === "number" &&
    Number.isFinite(params.base_shipping_fee_krw) &&
    params.base_shipping_fee_krw >= 0
  ) {
    shippingKnown = true;
    cleanBaseShip = Math.round(params.base_shipping_fee_krw);
    if (effective !== null) {
      const subtotal = effective * minQty;
      const appliedShip =
        cleanFreeThreshold !== null && subtotal >= cleanFreeThreshold ? 0 : cleanBaseShip;
      totalWithShipping = subtotal + appliedShip;
    }
  }

  const w =
    params.total_weight_grams && params.total_weight_grams > 0
      ? params.total_weight_grams
      : null;
  const c = params.fruit_count && params.fruit_count > 0 ? params.fruit_count : null;

  return {
    regular_price_krw: reg,
    sale_price_krw: sale,
    effective_public_price_krw: effective,
    base_shipping_fee_krw: cleanBaseShip,
    free_shipping_threshold_krw: cleanFreeThreshold,
    shipping_known: shippingKnown,
    total_price_with_shipping_krw: totalWithShipping,
    price_per_100g_krw: effective !== null && w !== null ? Math.round((effective * 100) / w) : null,
    price_per_1kg_krw: effective !== null && w !== null ? Math.round((effective * 1000) / w) : null,
    price_per_unit_krw: effective !== null && c !== null ? Math.round(effective / c) : null,
  };
}

export interface ProductSpecCandidate {
  product_id: number;
  retailer_id: number;
  retailer_group: string;
  package_spec_key: string | null;
  package_spec_label: string | null;
  standard_package_unit: string | null;
  total_weight_grams: number | null;
  fruit_count: number | null;
  quality_tier: string;
  is_gift_set: boolean;
  current_status: string;
  last_checked_at: string;
}

export interface SelectedRepresentativeSpec {
  package_spec_key: string;
  package_spec_label: string;
  standard_package_unit: string | null;
  total_weight_grams: number | null;
  fruit_count: number | null;
  distinct_retailer_count: number;
  distinct_product_count: number;
  basis_label: string;
  selection_score: number;
}

/**
 * 품종별 대표 판매 규격 자동 선정 알고리즘
 * - 공공 소매평균·도매시장 제외, 일반 소비자 상품(standard/premium) 우선 (선물세트·못난이 편중 방지)
 * - product_id 단위 중복 제거 + 판매처 수 높은 가중치 + 판매처당 최대 2개 상품 상한
 */
export function selectRepresentativeSpec(
  products: ProductSpecCandidate[],
): SelectedRepresentativeSpec | null {
  const validProducts = products.filter(
    (p) =>
      p.package_spec_key &&
      p.package_spec_label &&
      p.retailer_group !== "public_retail_avg" &&
      p.retailer_group !== "wholesale_market",
  );
  if (validProducts.length === 0) return null;

  const standardConsumer = validProducts.filter(
    (p) => !p.is_gift_set && p.quality_tier !== "home_ugly",
  );
  const nonGift = validProducts.filter((p) => !p.is_gift_set);
  const pool =
    standardConsumer.length > 0
      ? standardConsumer
      : nonGift.length > 0
        ? nonGift
        : validProducts;

  const uniqueByProduct = new Map<number, ProductSpecCandidate>();
  for (const p of pool) {
    uniqueByProduct.set(p.product_id, p);
  }

  interface Bucket {
    key: string;
    label: string;
    unit: string | null;
    weight: number | null;
    count: number | null;
    retailers: Set<number>;
    productCountByRetailer: Map<number, number>;
    productIds: Set<number>;
    activeInStockCount: number;
    freshInStockCount: number;
    recentCount: number;
  }

  const nowMs = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
  const buckets = new Map<string, Bucket>();

  for (const p of uniqueByProduct.values()) {
    const key = p.package_spec_key!;
    let b = buckets.get(key);
    if (!b) {
      b = {
        key,
        label: p.package_spec_label!,
        unit: p.standard_package_unit,
        weight: p.total_weight_grams,
        count: p.fruit_count,
        retailers: new Set<number>(),
        productCountByRetailer: new Map<number, number>(),
        productIds: new Set<number>(),
        activeInStockCount: 0,
        freshInStockCount: 0,
        recentCount: 0,
      };
      buckets.set(key, b);
    }
    b.retailers.add(p.retailer_id);
    b.productIds.add(p.product_id);
    b.productCountByRetailer.set(
      p.retailer_id,
      (b.productCountByRetailer.get(p.retailer_id) ?? 0) + 1,
    );
    const checkedMs = Date.parse(p.last_checked_at);
    const isFresh7d = !Number.isNaN(checkedMs) && nowMs - checkedMs <= sevenDaysMs;
    if (p.current_status === "in_stock") {
      b.activeInStockCount += 1;
      if (isFresh7d) {
        b.freshInStockCount += 1;
      }
    }
    if (!Number.isNaN(checkedMs) && nowMs - checkedMs <= thirtyDaysMs) {
      b.recentCount += 1;
    }
  }

  let best: SelectedRepresentativeSpec | null = null;
  for (const b of buckets.values()) {
    let cappedProductScore = 0;
    for (const cnt of b.productCountByRetailer.values()) {
      cappedProductScore += Math.min(cnt, 2);
    }
    const retailerCount = b.retailers.size;
    const productCount = b.productIds.size;
    const hasWeightBonus = b.weight !== null ? 1.0 : 0;
    const score = Number(
      (
        retailerCount * 3.0 +
        cappedProductScore * 1.2 +
        Math.min(b.activeInStockCount, 3) * 0.8 +
        Math.min(b.freshInStockCount, 3) * 1.5 +
        Math.min(b.recentCount, 3) * 0.5 +
        hasWeightBonus
      ).toFixed(2),
    );

    const basisLabel =
      retailerCount >= 2 && productCount >= 2
        ? "수집 상품 중 가장 흔한 규격"
        : "수집 상품 중 확인된 규격";

    if (
      !best ||
      score > best.selection_score ||
      (score === best.selection_score && retailerCount > best.distinct_retailer_count)
    ) {
      best = {
        package_spec_key: b.key,
        package_spec_label: b.label,
        standard_package_unit: b.unit,
        total_weight_grams: b.weight,
        fruit_count: b.count,
        distinct_retailer_count: retailerCount,
        distinct_product_count: productCount,
        basis_label: basisLabel,
        selection_score: score,
      };
    }
  }

  return best;
}
