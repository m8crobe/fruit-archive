// 검수한 파일명과 이용 조건을 함께 관리한다. 교체 전 경로에는 새 출처를 붙이지 않는다.
const licenseUrls = {
  "공공누리 제1유형": "https://www.rda.go.kr/datacprprot.do",
  "CC BY-SA 3.0": "https://creativecommons.org/licenses/by-sa/3.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "CC BY-SA 2.5": "https://creativecommons.org/licenses/by-sa/2.5/",
  "CC BY-SA 3.0 DE": "https://creativecommons.org/licenses/by-sa/3.0/de/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
  "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
} as const;

const photos = new Map<string, { license: keyof typeof licenseUrls; author?: string }>([
  ["sweetgold-kiwi.jpg", { license: "공공누리 제1유형" }],
  ["supergold-pear.jpg", { license: "공공누리 제1유형" }],
  ["harye-wase-mandarin.jpg", { license: "공공누리 제1유형" }],
  ["daebong-hachiya-persimmon.jpg", { license: "CC BY-SA 3.0" }],
  ["redhyang-kanpei.jpg", { license: "CC BY-SA 4.0" }],
  ["hayward-green-kiwi.jpg", { license: "CC BY-SA 2.5", author: "Luc Viatour / https://Lucnix.be" }],
  ["melogold-grapefruit.jpg", { license: "CC BY-SA 4.0" }],
  ["fuyu-persimmon.jpg", { license: "CC BY-SA 4.0" }],
  ["jonathan-hongok-apple.jpg", { license: "CC BY-SA 3.0 DE", author: "Sven Teschke" }],
  ["cripps-pink-apple.jpg", { license: "CC BY-SA 4.0" }],
  ["kyoho-geobong-grape.jpg", { license: "CC BY-SA 4.0" }],
  ["nam-dok-mai-mango.jpg", { license: "CC BY-SA 4.0" }],
  ["lapins-cherry.jpg", { license: "CC BY 4.0" }],
  ["sungold-zesy002-kiwi.jpg", { license: "CC BY 4.0" }],
  ["hongyang-red-kiwi.png", { license: "CC BY 4.0" }],
  ["eureka-lemon.jpg", { license: "CC BY-SA 3.0 DE" }],
  ["tarocco-blood-orange.jpg", { license: "CC BY-SA 4.0" }],
  ["valencia-orange.jpg", { license: "CC BY 3.0" }],
  ["red-lady-solo-papaya.jpg", { license: "CC BY-SA 4.0" }],
  ["wonderful-pomegranate.jpg", { license: "CC BY-SA 4.0" }],
  ["rongrien-rambutan.jpg", { license: "CC0 1.0" }],
  ["ruby-red-grapefruit.jpg", { license: "CC BY-SA 4.0" }],
]);

export const photoDirectory = "/images/varieties/051000/";

export function verifiedPhoto(slug: string, path: string | null) {
  if (!path?.startsWith(photoDirectory)) return null;
  const file = path.slice(photoDirectory.length);
  const photo = photos.get(file);
  if (!photo || file.split(".")[0] !== slug) return null;
  return { ...photo, licenseUrl: licenseUrls[photo.license] };
}
