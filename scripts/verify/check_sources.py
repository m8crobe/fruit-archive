"""
Fruit Archive — 외부 데이터 출처 및 판매처 robots.txt 최소 접근성 검증 스크립트

목적:
- 판매처 10곳의 공식 robots.txt 파일에 1회 표준 HTTP GET 요청을 보내
  실제 크롤링 허용/제한 정책과 접근 가능 여부를 실측한다.
- 공개 RSS 피드(농림축산식품부 보도자료, FreshPlaza 등)의 응답 상태와 XML 유효성을 확인한다.

주의:
- CAPTCHA 우회, 차단 회피, 상품 페이지 대량 크롤링은 일절 수행하지 않는다.
- 각 도메인당 1회의 비침입적 조회만 수행한다.
"""

from __future__ import annotations

import json
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

USER_AGENT = "FruitArchiveFeasibilityBot/0.1 (+https://github.com/fruit-archive; research-only)"
TIMEOUT_SEC = 10

RETAILER_ROBOTS_URLS: list[dict[str, str]] = [
    {"name": "SSG.COM (이마트·신세계·트레이더스 통합)", "url": "https://www.ssg.com/robots.txt"},
    {"name": "이마트몰 (SSG)", "url": "https://emart.ssg.com/robots.txt"},
    {"name": "트레이더스 (SSG)", "url": "https://traders.ssg.com/robots.txt"},
    {"name": "신세계백화점 (SSG)", "url": "https://shinsegaemall.ssg.com/robots.txt"},
    {"name": "롯데온 (롯데마트·롯데백화점)", "url": "https://www.lotteon.com/robots.txt"},
    {"name": "홈플러스 온라인", "url": "https://mfront.homeplus.co.kr/robots.txt"},
    {"name": "현대식품관 투홈", "url": "https://tohome.thehyundai.com/robots.txt"},
    {"name": "더현대닷컴", "url": "https://www.thehyundai.com/robots.txt"},
    {"name": "코스트코 코리아", "url": "https://www.costco.co.kr/robots.txt"},
    {"name": "마켓컬리 (컬리)", "url": "https://www.kurly.com/robots.txt"},
]

PUBLIC_FEED_URLS: list[dict[str, str]] = [
    {"name": "농림축산식품부 보도자료 RSS", "url": "https://www.mafra.go.kr/bbs/mafra/68/rssList.do?row=10"},
    {"name": "정책브리핑 농림축산식품부 RSS", "url": "https://www.korea.kr/rss/dept_mafra.xml"},
    {"name": "FreshPlaza 글로벌 RSS", "url": "https://www.freshplaza.com/rss/"},
    {"name": "국립종자원 메인 (접속 확인)", "url": "https://www.seed.go.kr/robots.txt"},
    {"name": "농사로 robots.txt", "url": "https://www.nongsaro.go.kr/robots.txt"},
]


def fetch_url(url: str) -> dict:
    """단일 URL에 표준 GET 요청을 보내 상태 코드와 요약 본문을 반환한다."""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/plain, application/xml, text/xml, */*;q=0.8",
        },
        method="GET",
    )
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
            raw = resp.read(32768)
            elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
            text = raw.decode("utf-8", errors="replace")
            return {
                "ok": True,
                "status": resp.status,
                "final_url": resp.geturl(),
                "content_type": resp.headers.get("Content-Type", ""),
                "elapsed_ms": elapsed_ms,
                "size_bytes": len(raw),
                "preview": text[:1200],
            }
    except urllib.error.HTTPError as e:
        elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
        return {
            "ok": False,
            "status": e.code,
            "error": f"HTTP {e.code}: {e.reason}",
            "elapsed_ms": elapsed_ms,
        }
    except Exception as e:  # noqa: BLE001
        elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
        return {
            "ok": False,
            "status": None,
            "error": f"{type(e).__name__}: {e}",
            "elapsed_ms": elapsed_ms,
        }


def summarize_robots(text: str) -> dict:
    """robots.txt에서 주요 User-agent 및 Disallow 규칙 수를 요약한다."""
    lines = [line.strip() for line in text.splitlines() if line.strip() and not line.strip().startswith("#")]
    user_agents = [line for line in lines if line.lower().startswith("user-agent:")]
    disallows = [line for line in lines if line.lower().startswith("disallow:")]
    allows = [line for line in lines if line.lower().startswith("allow:")]
    sitemaps = [line for line in lines if line.lower().startswith("sitemap:")]
    disallow_all = any(line.lower().replace(" ", "") == "disallow:/" for line in disallows)
    return {
        "user_agent_count": len(user_agents),
        "disallow_count": len(disallows),
        "allow_count": len(allows),
        "has_disallow_root": disallow_all,
        "sitemaps": sitemaps[:5],
        "sample_rules": lines[:20],
    }


def summarize_rss(text: str) -> dict:
    """RSS XML에서 item 개수와 최신 제목 3건을 추출한다."""
    try:
        root = ET.fromstring(text.strip())
        items = root.findall(".//item")
        titles = []
        for item in items[:3]:
            title_el = item.find("title")
            pub_el = item.find("pubDate")
            titles.append(
                {
                    "title": (title_el.text or "").strip() if title_el is not None else "",
                    "pubDate": (pub_el.text or "").strip() if pub_el is not None else "",
                }
            )
        return {"valid_xml": True, "item_count": len(items), "sample_items": titles}
    except ET.ParseError as e:
        return {"valid_xml": False, "parse_error": str(e)}


def main() -> int:
    results = {
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
        "retailers": [],
        "public_feeds": [],
    }

    for target in RETAILER_ROBOTS_URLS:
        res = fetch_url(target["url"])
        entry = {"name": target["name"], "url": target["url"], **res}
        if res.get("ok") and "preview" in res:
            entry["robots_summary"] = summarize_robots(res["preview"])
            del entry["preview"]
        results["retailers"].append(entry)
        time.sleep(0.3)

    for target in PUBLIC_FEED_URLS:
        res = fetch_url(target["url"])
        entry = {"name": target["name"], "url": target["url"], **res}
        if res.get("ok") and "preview" in res:
            if target["url"].endswith("robots.txt"):
                entry["robots_summary"] = summarize_robots(res["preview"])
            else:
                entry["rss_summary"] = summarize_rss(res["preview"])
            del entry["preview"]
        results["public_feeds"].append(entry)
        time.sleep(0.3)

    out_path = Path(__file__).resolve().parent / "check_sources_result.json"
    out_path.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"검증 완료: {out_path}")
    for r in results["retailers"]:
        status = r.get("status")
        root_block = r.get("robots_summary", {}).get("has_disallow_root")
        err = r.get("error", "")
        print(f"  [판매처] {r['name']}: status={status}, disallow_root={root_block} {err}")
    for f in results["public_feeds"]:
        status = f.get("status")
        err = f.get("error", "")
        extra = ""
        if "rss_summary" in f:
            extra = f"valid_xml={f['rss_summary'].get('valid_xml')}, items={f['rss_summary'].get('item_count')}"
        print(f"  [공공/RSS] {f['name']}: status={status} {extra} {err}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
