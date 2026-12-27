import { photoDirectory, verifiedPhoto } from "./verified-photos";

// 예전 DB에서도 보류한 사진이 다시 노출되지 않도록 원래 목록을 유지한다.
const heldPhotos = new Set([
  // 트레이, 판매 라벨·가격표, 다른 과일 혼입
  "arihyang-strawberry",
  "vitaberry-strawberry",
  "highberry-strawberry",
  "kyoho-geobong-grape",
  "fuerte-avocado",
  "melogold-grapefruit",
  "karahyang-mandarin",
  // 파일과 캡션만으로 세부 품종을 특정하기 어렵거나 다른 품종·가공 과정이 나타난 사진
  "harmony-plumcot",
  "lapins-cherry",
  "sambok-honey-watermelon",
  "apple-jujube-cheonhwang",
  "sunfre-nectarine",
  "cheonhong-nectarine",
  "black-mango-watermelon",
  "daebong-hachiya-persimmon",
  "fuyu-persimmon",
  "jonathan-hongok-apple",
  "sungold-zesy002-kiwi",
  "hayward-green-kiwi",
  "formosa-plum",
  "harcot-apricot",
  "duke-blueberry",
  "heritage-raspberry",
  "chester-blackberry",
  "hongyang-red-kiwi",
  "black-sapphire-grape",
  "masui-dauphine-fig",
  "miyagawa-wase-mandarin",
  "tarocco-blood-orange",
  "ruby-red-grapefruit",
  "valencia-orange",
  "ningpo-kumquat",
  "nero-aronia",
  "rongrien-rambutan",
  "monthong-durian",
  "nam-hom-young-coconut",
  "cheongil-mulberry",
  "md2-gold-pineapple",
  "red-lady-solo-papaya",
  "irwin-apple-mango",
  "wonderful-pomegranate",
  "eureka-lemon",
  "bokjo-jujube",
  "earls-musk-melon",
  // 파일별 라이선스·저자 확인 전까지 분류 페이지 링크만 있는 사진 보류
  "nam-dok-mai-mango",
  "redhyang-kanpei",
  // 원문 라이선스 표기가 기존 출처 기록과 달라 이용 조건 재확인 필요
  "cripps-pink-apple",
]);

export function visibleImage(slug: string, path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return null;
  if (path.startsWith(photoDirectory)) return verifiedPhoto(slug, path) ? path : null;
  return !heldPhotos.has(slug) ? path : null;
}

// 상품 설명과 수집 로그는 공개 문구로 신뢰하지 않는다.
export function mentionsSeller(value: string) {
  return /(?<!스)마트|백화점|컬리|홈플러스|코스트코|쿠팡|롯데온|신세계|SSG\b|트레이더스|현대닷컴|오아시스마켓|지마켓|11번가|쇼핑|온라인|오프라인|매장|직송|직영|직거래|직판|판매처|유통채널|편의점|팝업|몰|과일 코너|오픈마켓/i.test(
    value,
  );
}

export function publicNote(value: string | null) {
  return value && !mentionsSeller(value) ? value : null;
}

export function isReferenceUrl(value: string) {
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !/(^|\.)(ssg|kurly|coupang|lotteon|gmarket|11st|emart|homeplus|costco|smartstore\.naver|shopping\.naver|thehyundai)\./i.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
}

// 공공 조사의 중량은 판매 포장을 뜻하지 않는다. 이전에 거봉의 '봉'을 포장으로 인식한 키도 통일한다.
export function observedSpecKey(key: string | null, isPublic: boolean) {
  return isPublic && key ? key.replace(/^(bag|pack)_(\d+g)$/, "unit_$2") : key;
}

export function publicSpecLabel(label: string | null, isPublic = false) {
  if (isPublic && label) label = label.replace(/^(단품|1봉|1팩) · (\d+(?:\.\d+)?k?g)$/, "$2");
  return publicNote(label)?.replace(/^1개 · (\d+)입$/, "$1개") ?? null;
}

// 초기 수집분 중 품목·색상·산지로만 분류된 조사는 품종 고유 시세로 해석할 수 없다.
const commodityLabels = new Map([
  ["sungold-zesy002-kiwi", "골드키위"],
  ["hayward-green-kiwi", "뉴질랜드 그린키위"],
  ["miyagawa-wase-mandarin", "노지감귤"],
  ["cavendish-banana", "수입 바나나"],
  ["hass-avocado", "수입 아보카도"],
  ["md2-gold-pineapple", "수입 파인애플"],
  ["eureka-lemon", "수입 레몬"],
]);

export function commodityLabel(slug: string) {
  return commodityLabels.get(slug);
}
