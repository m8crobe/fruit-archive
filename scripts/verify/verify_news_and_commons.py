"""
뉴스 기사 원본 페이지(HTTP 200·제목·발행일 메타) 및 Wikimedia Commons 공식 MediaWiki API
(CC 라이선스·저작자·실제 이미지 URL) 검증 스크립트
"""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

UA = "FruitArchiveVerifier/0.1 (+https://github.com/m8crobe/fruit-archive)"

NEWS_CANDIDATES = [
    {
        "slugs": ["envy-apple"],
        "article_type": "seasonal_release",
        "url": "https://www.news1.kr/articles/5582352",
        "publisher_hint": "뉴스1",
    },
    {
        "slugs": ["envy-apple"],
        "article_type": "seasonal_release",
        "url": "https://www.donga.com/news/Economy/article/all/20241024/130283597/1",
        "publisher_hint": "동아일보",
    },
    {
        "slugs": ["geumsil-strawberry", "mannyeonseol-strawberry", "kingsberry-strawberry"],
        "article_type": "new_variety_development",
        "url": "https://www.foodnuri.go.kr/portal/bbs/view/B0000305/33420.do",
        "publisher_hint": "농식품정보누리",
    },
    {
        "slugs": ["geumsil-strawberry", "mannyeonseol-strawberry", "kingsberry-strawberry"],
        "article_type": "general_fruit_news",
        "url": "http://www.ikpnews.net/news/articleView.html?idxno=47672",
        "publisher_hint": "한국농정신문",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "url": "https://health.chosun.com/site/data/html_dir/2024/04/12/2024041201886.html",
        "publisher_hint": "헬스조선",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "url": "https://www.seoulfn.com/news/articleView.html?idxno=521833",
        "publisher_hint": "서울파이낸스",
    },
    {
        "slugs": ["rubyred-kiwi"],
        "article_type": "korea_first_launch",
        "url": "https://www.zespri.com/ko-KR/rubyred",
        "publisher_hint": "제스프리 코리아",
    },
]

COMMONS_FILES = [
    {"variety_slug": "rubyred-kiwi", "title": "File:Zespri RubyRed 20250410 193135.jpg"},
    {"variety_slug": "envy-apple", "title": "File:Envy Apple.jpg"},
    {"variety_slug": "mannyeonseol-strawberry", "title": "File:Single pineberry.jpg"},
]


def fetch_html_meta(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            raw = resp.read(200_000).decode("utf-8", errors="replace")
            title_m = re.search(r"<meta[^>]+property=[\"']og:title[\"'][^>]+content=[\"']([^\"']+)[\"']", raw, re.I)
            if not title_m:
                title_m = re.search(r"<title[^>]*>(.*?)</title>", raw, re.I | re.S)
            desc_m = re.search(r"<meta[^>]+(?:property=[\"']og:description[\"']|name=[\"']description[\"'])[^>]+content=[\"']([^\"']+)[\"']", raw, re.I)
            date_m = re.search(
                r"(?:article:published_time|datePublished)[\"'][^0-9]*(\d{4}-\d{2}-\d{2})",
                raw,
                re.I,
            )
            if not date_m:
                date_m = re.search(r"(\d{4}[.-]\d{2}[.-]\d{2})", raw)
            return {
                "ok": True,
                "status": resp.status,
                "final_url": resp.geturl(),
                "title": re.sub(r"\s+", " ", title_m.group(1)).strip() if title_m else None,
                "description": re.sub(r"\s+", " ", desc_m.group(1)).strip()[:300] if desc_m else None,
                "published_date": date_m.group(1).replace(".", "-") if date_m else None,
            }
    except urllib.error.HTTPError as e:
        return {"ok": False, "status": e.code, "error": f"HTTP {e.code}"}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "status": None, "error": f"{type(e).__name__}: {e}"}


def check_commons_file(title: str) -> dict:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "titles": title,
            "prop": "imageinfo",
            "iiprop": "url|extmetadata|mime|size",
            "format": "json",
        }
    )
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8", errors="replace"))
            pages = data.get("query", {}).get("pages", {})
            page = next(iter(pages.values()), {})
            if "missing" in page or not page.get("imageinfo"):
                return {"ok": False, "title": title, "error": "missing_on_commons"}
            info = page["imageinfo"][0]
            meta = info.get("extmetadata", {})
            return {
                "ok": True,
                "title": title,
                "image_url": info.get("url"),
                "description_url": info.get("descriptionurl"),
                "mime": info.get("mime"),
                "width": info.get("width"),
                "height": info.get("height"),
                "license_short": meta.get("LicenseShortName", {}).get("value"),
                "license_url": meta.get("LicenseUrl", {}).get("value"),
                "artist": re.sub(r"<[^>]+>", "", meta.get("Artist", {}).get("value", "")).strip()[:120],
            }
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "title": title, "error": f"{type(e).__name__}: {e}"}


def main() -> int:
    news_results = []
    for item in NEWS_CANDIDATES:
        res = fetch_html_meta(item["url"])
        news_results.append({**item, **res})
        print(f"[NEWS] {item['publisher_hint']} -> ok={res.get('ok')} status={res.get('status')} date={res.get('published_date')} title={str(res.get('title'))[:50]}")

    commons_results = []
    for f in COMMONS_FILES:
        res = check_commons_file(f["title"])
        commons_results.append({"variety_slug": f["variety_slug"], **res})
        print(f"[COMMONS] {f['variety_slug']} ({f['title']}) -> ok={res.get('ok')} license={res.get('license_short')} url={res.get('image_url')}")

    out = Path(__file__).resolve().parent / "verified_news_and_commons.json"
    out.write_text(json.dumps({"news": news_results, "commons": commons_results}, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
