# -*- coding: utf-8 -*-
"""
대량 초기 구축용 신규 품종 관련 기사 URL 리다이렉트 해석 및 HTTP 200 검증 스크립트.
실제 응답 코드(200), 최종 URL, 기사 제목, 발행일을 원문 HTML 메타태그에서 직접 추출한다.
"""

from __future__ import annotations

import json
import re
import ssl
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

# 검색으로 확보된 리다이렉트 URL 및 연결 대상 품종 슬러그 후보
CANDIDATE_NEWS = [
    {
        "label": "sedaily_korean_apple_pear",
        "variety_slugs": ["arisoo-apple", "gamhong-apple", "ruby-s-apple", "shinhwa-pear"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGd1dOspjpewGLbL0uybWC-eMZ8efALyZeIq_H_nsp2TEqADU5eUY2xa18q49zyc8B_ieizvtCaYoRzgsuw0iLo6NGOPs8ZTNvcdy-LSjWbo7jZ_YJaCbw3dRJN7n43",
    },
    {
        "label": "korea_kr_rda_varieties",
        "variety_slugs": ["arisoo-apple", "gamhong-apple", "ruby-s-apple", "shinhwa-pear", "greensis-pear"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEl3UWTgtYibX9w119JImNL7Tmee6CRKnCUUlmZnGsQETYkmTgrEN_Hg_1efRbhN8zHxXgLbSqPBnuwWEZF5WsSMOgpGrzrLfkHlAWDlV33zZRoW9IUJ6QCVAnnHMYsOeocUR70Ober8b0mbFgUe2Wpl44Zt4QJRKXA2_HPaP0weooA-oh_JUeNTs_vQl2ftcSK16sl8Mqm_wkrJg1i61Hha2fnti2bSfrKPeX_2Q7EZpqjYOtoXh42cn6-GpS3b3XxHTuSCs8QxR5EqzmgTAo=",
    },
    {
        "label": "nongupin_apple_pear",
        "variety_slugs": ["arisoo-apple", "ruby-s-apple", "shinhwa-pear", "greensis-pear"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF2YG-JR7dkPpXdCJjqQybxWOzCrZU6S1MmGagqQzpINWQv_ScZyBP9ftrRPcH4SF1UdVqvg45x6vhQDyPjtBBZKJSzljmPPnnHBROZfpuG_1moHuK9cnzvKOcoCQwiNShz3xjDw9hlXL6AQdRPbBqJKFk8",
    },
    {
        "label": "nongupin_citrus_winterprince",
        "variety_slugs": ["winter-prince-citrus", "red-claret-grape", "hongju-seedless-grape"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQG3RQzjSf4cjX668K2NHJuf_eVjO0jc3ipZ1IRWYXoskARGa46yOt14fMuM8gHcXUBDcsA9wnHAzdqFzIGsGgyColwDheVKX5lTElNjPrpY3nhKK8s9CSSRrwVGl4HtHtHehLhRWpN_XoqzeDT7wGQXoUM=",
    },
    {
        "label": "ikpnews_vitaberry",
        "variety_slugs": ["vitaberry-strawberry"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFVkiTkP0P7ah_V_IzgkgVAnEhGNUzigLxz72dkvIvtr5LZwX_cGrZ9Tcki1SA3ymOKjBKspoGSQpYtWR-G22YRXVxpfwxXXC1Y6fOmM7LKElc2rQfRlNgL4CIb1_ma7SK-G2LLni3pNwRSzjQN9w==",
    },
    {
        "label": "mk_musang_king",
        "variety_slugs": ["musang-king-durian"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFFzc0WbuAYrzt6KL1yCR6H7_TwGQgBTY1zmanLmr-qzy9xNoKre1xkFgGwcdN222f7K6ZBY2jj0aGcpcLa3IGWW3nG3cT-QhQjjWEMTcF5UUQudyfIFKomi_kHWux9Kdk=",
    },
    {
        "label": "queen_jeju_apple_mango",
        "variety_slugs": ["irwin-apple-mango"],
        "url": "https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFzZXBW8sQaa0Z2qzxc5iAGGHtpIe81nOLMesVV5seMxBBkedXAI5HFkFqmOdwrChWCKkyEMJCWKZYSbYp_xa93cLwg2285zMnQwYX1_OmixNY10wmGmZ9DBKtaL_10ZSJqwRv8o0Y-Sjkqs6RErP8=",
    },
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8",
}


def decode_html(raw: bytes, content_type: str) -> str:
    """응답 헤더 및 메타 charset을 고려해 안전하게 HTML 문자열로 디코딩한다."""
    charset_match = re.search(r"charset=([a-zA-Z0-9_-]+)", content_type or "", re.I)
    encodings = []
    if charset_match:
        encodings.append(charset_match.group(1))
    encodings.extend(["utf-8", "cp949", "euc-kr", "latin1"])
    for enc in encodings:
        try:
            return raw.decode(enc)
        except Exception:
            continue
    return raw.decode("utf-8", errors="replace")


def extract_meta(html: str, keys: list[str]) -> str | None:
    """meta property/name 또는 title 태그에서 첫 번째 비어있지 않은 값을 추출한다."""
    for key in keys:
        pat1 = re.compile(
            rf'<meta[^>]+(?:property|name)=["\']{re.escape(key)}["\'][^>]+content=["\']([^"\']+)["\']',
            re.I,
        )
        m = pat1.search(html)
        if m and m.group(1).strip():
            return m.group(1).strip()
        pat2 = re.compile(
            rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]+(?:property|name)=["\']{re.escape(key)}["\']',
            re.I,
        )
        m2 = pat2.search(html)
        if m2 and m2.group(1).strip():
            return m2.group(1).strip()
    return None


def clean_text(text: str | None) -> str | None:
    if not text:
        return None
    text = re.sub(r"&quot;", '"', text)
    text = re.sub(r"&amp;", "&", text)
    text = re.sub(r"&lt;", "<", text)
    text = re.sub(r"&gt;", ">", text)
    text = re.sub(r"&#39;|&apos;", "'", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def probe_url(item: dict[str, Any]) -> dict[str, Any]:
    req = urllib.request.Request(item["url"], headers=HEADERS)
    ctx = ssl.create_default_context()
    try:
        with urllib.request.urlopen(req, timeout=20, context=ctx) as resp:
            status = resp.getcode()
            final_url = resp.geturl()
            raw = resp.read(250_000)
            html = decode_html(raw, resp.headers.get("Content-Type", ""))
            title = extract_meta(html, ["og:title", "twitter:title", "title"])
            if not title:
                m_t = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
                title = m_t.group(1) if m_t else None
            desc = extract_meta(html, ["og:description", "description", "twitter:description"])
            pub = extract_meta(
                html,
                [
                    "article:published_time",
                    "og:regDate",
                    "dd:published_time",
                    "datePublished",
                    "publishdate",
                    "pubdate",
                    "date",
                ],
            )
            if not pub:
                # JSON-LD datePublished 확인
                m_ld = re.search(r'"datePublished"\s*:\s*"([^"]+)"', html)
                if m_ld:
                    pub = m_ld.group(1)
                else:
                    # 본문 상단 날짜 패턴(YYYY-MM-DD 또는 YYYY.MM.DD) 보조 탐색
                    m_dt = re.search(r"(202[0-6])[.\-/](0[1-9]|1[0-2])[.\-/](0[1-9]|[12]\d|3[01])", html)
                    if m_dt:
                        pub = f"{m_dt.group(1)}-{m_dt.group(2)}-{m_dt.group(3)}"
            site_name = extract_meta(html, ["og:site_name", "publisher"])
            return {
                "label": item["label"],
                "variety_slugs": item["variety_slugs"],
                "status": status,
                "final_url": final_url,
                "site_name": clean_text(site_name),
                "title": clean_text(title),
                "description": clean_text(desc),
                "published_at": clean_text(pub),
            }
    except urllib.error.HTTPError as exc:
        return {
            "label": item["label"],
            "status": exc.code,
            "final_url": exc.geturl(),
            "error": str(exc),
        }
    except Exception as exc:
        return {
            "label": item["label"],
            "status": None,
            "error": f"{type(exc).__name__}: {exc}",
        }


def main() -> None:
    results = [probe_url(item) for item in CANDIDATE_NEWS]
    out_path = Path("scripts/verify/resolved_bulk_news.json")
    out_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    for r in results:
        print(
            f"[{r.get('status')}] {r['label']} | pub={r.get('published_at')} | "
            f"site={r.get('site_name')} | title={str(r.get('title'))[:70]}"
        )
        if r.get("final_url"):
            print(f"    URL: {r['final_url']}")
        if r.get("error"):
            print(f"    ERR: {r['error']}")


if __name__ == "__main__":
    main()
