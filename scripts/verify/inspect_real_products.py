"""
마켓컬리·홈플러스·현대식품관 투홈 실제 상품 Grounding URL의 원본 페이지를 직접 조회하여
JSON-LD / Next.js __NEXT_DATA__ / 공개 HTML에서 실제 상품명, 가격, 할인, 중량, 판매상태를 검증한다.
또한 Wikimedia Commons에서 검증 완료된 오픈 라이선스 이미지 2장(CC BY 4.0, Public domain)을 내려받는다.
"""

from __future__ import annotations

import json
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

PRODUCT_TARGETS = [
    ("envy-apple", "kurly", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQE7gRNGik7DYQdMn8n-cteU27nRBMiZRZUqCkawJe45YJEpTLRdv_1OH2Bf1Ue4ES_PKNgOSnmODADyNBWjNy68qEAkM61g9BK78Mcx3TMabhZ7daBQqR0="),
    ("geumsil-strawberry", "kurly", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG9lm-w4peWdRknaRzYIUUkCyDbJrHh-yP0MAGASM7RCjG1wQvoaLWznZSrHvAAJJ0UvlHVxGFJmqCDne_rE30TQIpfz8CRDOml2zibFiDiXPWfgr1-m3g="),
    ("kingsberry-strawberry", "kurly", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFDdhC1nFBJXP9_awGH_HqblCy85DNlkclBrgzDUSXsu12Y3tfH2ILp-SgVRZ_c0SafAiHa557OjgXFwpA1Z99MVSpdSiB8DuyokDSMqsUdTNpYjo5RZ9R-nAKjl_gmoGD_2750T24Y0wn8_Z4s1DludAcuCno7GHpmup9O"),
    ("kingsberry-strawberry", "homeplus", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEhF4GK6AEsWed2PSSfaqf-vOTxttIi2bjg0K3VwX0Q6Pak106U8temuFlokuwxtxhxVsR4oVyC-3WsL0I0K8J0l0P5AC8HRrOJeY404JA81wiTG71ElFzrgHvX2PTl4xQncY6GLvmz15htL4mskpwa7HNosTMXgrxw"),
    ("geumsil-strawberry", "homeplus", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHd4riFfV0ay0QSBk2TSm49yn-IAl6lwR8V_sjZWFhLPnbW1VdTRzTs0UkmiUZxOtWcEnnwe_kBNDsl1Fm-fSYf9d4hA77po7gCpocO6LU20McQjbMu-cWeJIh6U6epPhV1PshcZq1X1kiaM7or54gt3t0lroGIFw0O"),
    ("envy-apple", "homeplus", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGaLJ_5_w_D458w08GP26mKamykhV7jaIj4IRFp93Mv2whG9H6C_-VO_QHiZeWX0Vbp32Rro3ubQAXxIfSMZBI1fX7XT1-o_QgK0qz_7yj_2VaqWcw0HouU3HsIAp5hDxz4c4JPZhiHQqFVk9Q7psq5D_IO-WAT6A=="),
    ("mannyeonseol-strawberry", "tohome", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH6x5ANsRIDBRPkbbMirXPdMGTRudS-YzVS8HUAM_YQZH60ShyBQzY5cvodYLOQdhQvVO8nRddmlsxdysNnbR4z4lQ8ySiJjTuvQ2uDYVsKqeOkkOmLxmV97xaCOg=="),
]

COMMONS_DOWNLOADS = [
    (
        "rubyred-kiwi.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1/Zespri_RubyRed_20250410_193135.jpg/960px-Zespri_RubyRed_20250410_193135.jpg",
    ),
    (
        "envy-apple.jpg",
        "https://upload.wikimedia.org/wikipedia/commons/c/cd/Envy_Apple.jpg",
    ),
]


def parse_kurly_next_data(text: str) -> dict | None:
    m = re.search(r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>', text, re.S)
    if not m:
        return None
    try:
        data = json.loads(m.group(1))
        product = data.get("props", {}).get("pageProps", {}).get("product")
        if not product:
            return None
        return {
            "no": product.get("no"),
            "name": product.get("name"),
            "shortDescription": product.get("shortDescription"),
            "basePrice": product.get("basePrice"),
            "discountedPrice": product.get("discountedPrice"),
            "discountRate": product.get("discountRate"),
            "isSoldOut": product.get("isSoldOut"),
            "isSalesEnded": product.get("isSalesEnded"),
            "volume": product.get("volume"),
            "salesUnit": product.get("salesUnit"),
            "origin": product.get("origin"),
            "deliveryTypeNames": product.get("deliveryTypeNames"),
        }
    except Exception:  # noqa: BLE001
        return None


def parse_json_ld(text: str) -> list[dict]:
    found = []
    for m in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', text, re.S | re.I):
        try:
            obj = json.loads(m.group(1).strip())
            if isinstance(obj, dict):
                found.append(obj)
            elif isinstance(obj, list):
                found.extend([x for x in obj if isinstance(x, dict)])
        except Exception:  # noqa: BLE001
            pass
    return found


def main() -> None:
    results = []
    for slug, retailer, url in PRODUCT_TARGETS:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                text = resp.read(500_000).decode("utf-8", errors="replace")
                final_url = resp.geturl()
                kurly_data = parse_kurly_next_data(text) if retailer == "kurly" else None
                json_lds = parse_json_ld(text)
                title_m = re.search(r"<title[^>]*>(.*?)</title>", text, re.I | re.S)
                og_t = re.search(r'<meta[^>]+property=["\']og:title["\'][^>]+content=["\']([^"\']+)["\']', text, re.I)
                item = {
                    "slug": slug,
                    "retailer": retailer,
                    "ok": True,
                    "status": resp.status,
                    "final_url": final_url,
                    "title": (og_t.group(1) if og_t else (title_m.group(1) if title_m else "")).strip(),
                    "kurly_product": kurly_data,
                    "json_ld_types": [x.get("@type") for x in json_lds],
                    "json_ld_product": next((x for x in json_lds if x.get("@type") == "Product"), None),
                }
                results.append(item)
                print(f"[OK] {slug} ({retailer}) -> {final_url}")
                if kurly_data:
                    print(f"     kurly: {kurly_data.get('name')} | base={kurly_data.get('basePrice')} | sale={kurly_data.get('discountedPrice')} | vol={kurly_data.get('volume')} | unit={kurly_data.get('salesUnit')} | soldOut={kurly_data.get('isSoldOut')}")
                else:
                    print(f"     title={item['title'][:70]} | json_ld={item['json_ld_types']}")
        except Exception as e:  # noqa: BLE001
            results.append({"slug": slug, "retailer": retailer, "ok": False, "error": str(e)})
            print(f"[ERR] {slug} ({retailer}): {e}")

    out_path = Path(__file__).resolve().parent / "inspected_real_products.json"
    out_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")

    # 검증된 Wikimedia Commons 실물 이미지 2장 내려받기
    img_dir = ROOT / "public" / "images" / "varieties"
    img_dir.mkdir(parents=True, exist_ok=True)
    for fname, img_url in COMMONS_DOWNLOADS:
        dest = img_dir / fname
        try:
            req = urllib.request.Request(img_url, headers={"User-Agent": "FruitArchiveVerifier/0.1 (https://github.com/m8crobe/fruit-archive)"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                raw = resp.read()
                dest.write_bytes(raw)
                print(f"[IMG OK] {fname}: {len(raw)} bytes -> {dest}")
        except Exception as e:  # noqa: BLE001
            print(f"[IMG ERR] {fname}: {e}")


if __name__ == "__main__":
    main()
