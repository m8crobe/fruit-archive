"""
홈플러스 온라인 실제 상품 페이지 4건(킹스베리, 금실딸기, 엔비사과, 루비레드키위)의
원본 HTML/JSON-LD 및 공개 메타데이터에서 가격·판매상태를 추출한다.
"""
import json
import re
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

TARGETS = [
    ("kingsberry-strawberry", "https://mfront.homeplus.co.kr/item?itemNo=112490235&storeType=HYPER"),
    ("geumsil-strawberry", "https://mfront.homeplus.co.kr/item?itemNo=119814714&storeType=HYPER"),
    ("envy-apple", "https://mfront.homeplus.co.kr/item?itemNo=128032429&storeType=EXP"),
    ("rubyred-kiwi", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH9KpDeivDzlcLhBKS1m455bWKjFUdoq2T18xyuz7FluLR5txd_PUOjeIohQbA62ncAUL-2zbJRd2_xzlCTyotxL8pimlqRuQwsEVaNDQwanW_LwunXhXaG95epgL7mhsMux8HW4UFFgaOebP4L2aAnhpHVg9HbrA=="),
]

out = []
for slug, url in TARGETS:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            text = resp.read(500_000).decode("utf-8", errors="replace")
            final_url = resp.geturl()
            lds = []
            for m in re.finditer(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', text, re.S | re.I):
                try:
                    lds.append(json.loads(m.group(1).strip()))
                except Exception:
                    pass
            # 메타 태그에서 가격/재고 탐색
            metas = dict(re.findall(r'<meta[^>]+(?:property|name)=["\']([^"\']+)["\'][^>]+content=["\']([^"\']*)["\']', text, re.I))
            item_no_m = re.search(r"itemNo=(\d+)", final_url)
            entry = {
                "slug": slug,
                "final_url": final_url,
                "item_no": item_no_m.group(1) if item_no_m else None,
                "og_title": metas.get("og:title"),
                "og_description": metas.get("og:description"),
                "json_ld": lds,
            }
            out.append(entry)
            print(f"[HP] {slug} | itemNo={entry['item_no']} | title={entry['og_title']}")
            print(f"     json_ld={json.dumps(lds, ensure_ascii=False)[:300]}")
    except Exception as e:
        out.append({"slug": slug, "error": str(e)})
        print(f"[HP ERR] {slug}: {e}")

Path(__file__).resolve().parent.joinpath("homeplus_inspected.json").write_text(
    json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8"
)
