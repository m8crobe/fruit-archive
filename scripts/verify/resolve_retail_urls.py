"""
search_web에서 반환된 실제 판매처 Grounding Redirect URL을 해석하여
실제 상품 페이지 URL과 접근 상태(200/403/동적렌더링 여부)를 확인한다.
"""
import json
import re
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

URLS = [
    ("envy-apple", "ssg", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFfkbDIFArLZGlCKRMHTysAU_vhgXC39LB1oRo-dto_ULiZjWIuZ6ZjCVzoEhR3GzV7yK-rXzrIhQHtAf1oxeY3hUPRTOVUk_KX50gWa56lk9AfGn4CvOReAtGPHovGclXPJHN6nDE7PF4WeXlF_Zg="),
    ("geumsil-strawberry", "kurly", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEFjyBj3Z_9nc6ZyGPPocD8ZKwEv0Iwn46md3N5Jy2HaioOyosSQxDS3UmeScIJvDsM68wpZCmhz4SJDc6jJQyce4RJneQRL6T8TS77OGffUJ7FrDucty7F-g=="),
    ("kingsberry-strawberry", "ssg", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGM5CkEBPvelgHEVuBfZSo3qDYbhsfe4rWk6zHTMtzcLmuzIeKhs_WBI7mzJOZZSyhdhzGJewN-D5hUQwAvufcXjs38mNCcTZCSBBUXH2UUfYqA2flMRy5vqCItzEXTkRlakEouUrMadzrKxeVjRWQc"),
    ("geumsil-strawberry", "ssg", "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEootzILfH1BvhYP0jytKE80NoahoXNiF6203mkvE2_hJnHgXEnQqG55owhAUGepNijQR0RCekiSmu5ccrxBoUz6ERaEKYBF4qQJKpWbSxGEWrmWWTOQ0_CUiHu5TmDjNaXOhs7jOy5i6cXUWlD7DY="),
]

rows = []
for slug, retailer, u in URLS:
    req = urllib.request.Request(u, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            text = resp.read(250_000).decode("utf-8", errors="replace")
            og_t = re.search(r"<meta[^>]+property=[\"']og:title[\"'][^>]+content=[\"']([^\"']+)[\"']", text, re.I)
            og_p = re.search(r"(?:product:price:amount|price)[\"'][^>]*content=[\"']([^\"']+)[\"']", text, re.I)
            title_t = re.search(r"<title[^>]*>(.*?)</title>", text, re.I | re.S)
            row = {
                "slug": slug,
                "retailer": retailer,
                "ok": True,
                "status": resp.status,
                "final_url": resp.geturl(),
                "og_title": og_t.group(1).strip() if og_t else None,
                "title": re.sub(r"\s+", " ", title_t.group(1)).strip() if title_t else None,
                "meta_price": og_p.group(1) if og_p else None,
            }
            rows.append(row)
            print(f"[OK] {slug} ({retailer}): {row['final_url']}")
            print(f"     title={row['og_title'] or row['title']} | price={row['meta_price']}")
    except Exception as e:
        rows.append({"slug": slug, "retailer": retailer, "ok": False, "error": str(e)})
        print(f"[ERR] {slug} ({retailer}): {e}")

out = Path(__file__).resolve().parent / "resolved_retail_urls.json"
out.write_text(json.dumps(rows, ensure_ascii=False, indent=2), encoding="utf-8")
