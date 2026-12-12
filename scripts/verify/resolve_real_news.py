"""
search_web Sources에 반환된 실제 Grounding Redirect URL을 해석하여
100% 실존하는 원본 기사 URL, 정확한 <title>, 발행일, 본문 설명을 검증한다.
(검색 요약 텍스트가 생성한 추정 URL을 신뢰하지 않고 실제 HTTP 원본만 채택)
"""

from __future__ import annotations

import html
import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

GROUNDED_CANDIDATES = [
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "publisher_hint": "헬스조선",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEeDd7PxfEC1LSOi0Fvg058zIKtrLXj4DtQPSy8h-6jKpJCchmu4FqEqJiZTvo1jhuXwHhu3uk1kyRud56zXp_kwwt3O230b43uGt_f9V77kEDZOlgSdd37-is_T4lxHEL0Xb2VQ-94bMved4ahnyRwzigNskptgoTslg1mPqyc",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "publisher_hint": "뉴데일리 경제",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHhasC1-5E2kCVnxty69p5xPfmgh8rMThoNepnbfFM_7Qpt6CSUuopo5CrS3bkFBdv2yBJ6I0Vx4HNYrrbMrMqed3sjgACSMFruYzPKfm3ZM_tViiyQu3h8RCWfeoVkrj0bFsmFtYXl-UsZlwPfynB54SabUYCc97z7s3lG",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "seasonal_release",
        "publisher_hint": "헬스조선",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGocR4-ZPB9ib2j1jiIy22UzWvX6ar8Fm6eEuB2o3DF87gAdAoHbB57DZrgJBrSNgW47HnbMOb60jhpbPnhKK5MZq-UjbvJK2kSa3hZ5onuJh78qCObwGln4To1J9plthNb9PWkuiQuH42vE2n6QvZoI4_M2EX0jqqUcNKlvGNX",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "publisher_hint": "서울파이낸스",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF-4UNpfmwCT-A7J5JloCjkzeNPB0UWRM-F21EdJaEFFpJWKPb4mXKgJkBKaS9_AfYzVmz4Sjba152dMHG72iFOgoD9q2wIHJEqKrkwVTyDzRrG5vZPJ-n8sboziR0-kAW1XF8tQp6wV1jPNPmqXMeZ",
    },
    {
        "slugs": ["envy-apple"],
        "article_type": "seasonal_release",
        "publisher_hint": "뉴스1",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFr5sVzvgOXcg-GVVuhKmNwarAPafpXBpr7f1yBOg3KLBsks-8jlynkoLzEIDl6EAYJ-I4SLRlFKJAYoUA5hV1X8rPBQSt6xPskgDAQF3_yzdUMjFb1n7hCjZFyTDF3lpCPnktPt37Xir27QjQ=",
    },
    {
        "slugs": ["envy-apple"],
        "article_type": "seasonal_release",
        "publisher_hint": "이데일리",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG5l9Cnlp6vgZnwQpkCF7eGB9ThYzn_sxw4VFM9-cc-dTz4ijnTz8hCWWxE7AFCbXzni4p9atiB66DdocFmKO-6HXhlOXI5tY-kpsjDyh0Od1YE_ZFcOphZ02cuLvZAmp-nI90XxK4Rf0zUZ75pcoUT2jdk05Xh0vJxZve5F0hz8yI=",
    },
    {
        "slugs": ["envy-apple"],
        "article_type": "seasonal_release",
        "publisher_hint": "동아일보",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGwHKRf18gtGA7xU3DwAfyvTjXlsC2ZaFDVMwK0RhqXPlXV-k3qFYgVTt0Rb2U-R2aCVeuNhP_sxPeNIoWOWANL6B2NflzVxMwbG2XbXhlEeMoLV-5HW5sc1jOCreQAL524MNXZBEdPSW0ISN6_REoiCqoOWiAiHVka",
    },
    {
        "slugs": ["geumsil-strawberry", "mannyeonseol-strawberry", "kingsberry-strawberry"],
        "article_type": "general_fruit_news",
        "publisher_hint": "이투데이",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGJ_gs5c3s2206le1EHEcWP9ugklP-nqfFrnrAla9vJqJXx8jfcYS5_98OvVsgc_2CKpbGiAlSCYxfwOQPSF8X0LjyvzLNMUJ0MgSEJrNCzGB33tqyUQcotKc5Yj0EZN5g=",
    },
    {
        "slugs": ["geumsil-strawberry", "mannyeonseol-strawberry", "kingsberry-strawberry"],
        "article_type": "general_fruit_news",
        "publisher_hint": "한국농정신문",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHLN_5GOhyGSaGA5N6trfRaWeOwLcZetBleHq-558C5bDAr5Sf4redWp_CRzupwePISpws3U83E0eKGMJvbIYVpTcgw_629N-HyrYSehe5lmFG9VEBZRiyTRD-6WE7dkEEpiRa0k51peIgqIewEcQ==",
    },
    {
        "slugs": ["geumsil-strawberry"],
        "article_type": "distribution_expansion",
        "publisher_hint": "중앙일보",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH7FXX6-g8tVzFs2dOhgM3ny9mBC9aIZCCi3ofVyOnTeCXcuOgKTh6yXmdMzM1JJekBNoL6ECcXRIKN_0LNmEU6jLCmTOjQHWhxUnMqT04tTwz4byvFGw6fOl-d_dmoswZe9aSsm_0nL4w=",
    },
    {
        "slugs": ["mannyeonseol-strawberry"],
        "article_type": "new_variety_development",
        "publisher_hint": "경남미디어",
        "redirect_url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHORt6eecup44OMifh6W4aZp0IEdfeRQw4gAsBt9vSHzVEH2OJ_UQ4tDSTN3WMGp1JUS3opPZaO_aeqJeFhGfXr2VJa9yrpim2g0e_niEDyNdmFqe_6Ra3b93n3hl_-3W82eSpTiCPcRNfUcz26MB38PA==",
    },
]


def inspect_article(item: dict) -> dict:
    req = urllib.request.Request(
        item["redirect_url"],
        headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"},
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw_bytes = resp.read(250_000)
            charset = resp.headers.get_content_charset() or "utf-8"
            try:
                text = raw_bytes.decode(charset, errors="replace")
            except LookupError:
                text = raw_bytes.decode("utf-8", errors="replace")

            og_title = re.search(r"<meta[^>]+property=[\"']og:title[\"'][^>]+content=[\"']([^\"']+)[\"']", text, re.I)
            if not og_title:
                og_title = re.search(r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+property=[\"']og:title[\"']", text, re.I)
            title_tag = re.search(r"<title[^>]*>(.*?)</title>", text, re.I | re.S)
            og_desc = re.search(r"<meta[^>]+(?:property=[\"']og:description[\"']|name=[\"']description[\"'])[^>]+content=[\"']([^\"']+)[\"']", text, re.I)
            if not og_desc:
                og_desc = re.search(r"<meta[^>]+content=[\"']([^\"']+)[\"'][^>]+(?:property=[\"']og:description[\"']|name=[\"']description[\"'])", text, re.I)

            date_m = re.search(
                r"(?:article:published_time|datePublished|regdate|published_time)[\"']?[^0-9]{0,20}(\d{4}[-.]\d{2}[-.]\d{2})",
                text,
                re.I,
            )
            if not date_m:
                date_m = re.search(r"/(\d{4})/(\d{2})/(\d{2})/", resp.geturl())
                pub_date = f"{date_m.group(1)}-{date_m.group(2)}-{date_m.group(3)}" if date_m else None
            else:
                pub_date = date_m.group(1).replace(".", "-")

            raw_title = (og_title.group(1) if og_title else (title_tag.group(1) if title_tag else ""))
            clean_title = html.unescape(re.sub(r"\s+", " ", raw_title)).strip()
            clean_desc = html.unescape(re.sub(r"\s+", " ", og_desc.group(1))).strip()[:320] if og_desc else ""

            return {
                "ok": True,
                "status": resp.status,
                "final_url": resp.geturl(),
                "publisher": item["publisher_hint"],
                "slugs": item["slugs"],
                "article_type": item["article_type"],
                "title": clean_title,
                "published_at": pub_date,
                "description": clean_desc,
            }
    except Exception as e:  # noqa: BLE001
        return {
            "ok": False,
            "publisher": item["publisher_hint"],
            "slugs": item["slugs"],
            "error": f"{type(e).__name__}: {e}",
        }


def main() -> int:
    results = []
    for item in GROUNDED_CANDIDATES:
        r = inspect_article(item)
        results.append(r)
        if r.get("ok"):
            print(f"[OK] {r['publisher']} | {r['published_at']} | {r['title'][:60]}")
            print(f"     URL: {r['final_url']}")
        else:
            print(f"[ERR] {r['publisher']}: {r.get('error')}")

    out = Path(__file__).resolve().parent / "resolved_real_news.json"
    out.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
