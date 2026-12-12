"""
Fruit Archive — 외부 검색량(네이버 검색광고 API) 및 검색 트렌드(네이버 데이터랩 API) 수집 모듈

설계 원칙:
1. API 호출·서명·합산·앵커 교차 정규화는 100% 일반 코드로 처리한다. (AI가 검색량·인기도를 생성하지 않음)
2. 네이버 검색광고 API의 '< 10' 미만 표기는 임의의 정수로 치환하지 않고
   is_below_threshold=True 및 수치 None으로 저장한다.
3. 네이버 데이터랩 API는 요청 1회당 최대 5개 그룹 내에서만 0~100 상대 정규화되므로,
   모든 배치에 공통 앵커 품종(기본값: shine-muscat)을 포함해 교차 배치 정규화 지수(anchor_normalized_index)를 산출한다.
4. 인증키 환경변수가 미설정된 경우 임의 수치를 생성하지 않고 미설정 상태와 발급 가이드를 리포트한다.
5. 네이버 오픈API/검색광고 API 약관상 데이터랩 응답은 생성형 AI 프롬프트 입력에 사용하지 않는다.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

KST = timezone(timedelta(hours=9))
SEARCHAD_ENDPOINT = "https://api.searchad.naver.com/keywordstool"
DATALAB_ENDPOINT = "https://openapi.naver.com/v1/datalab/search"

# 초기 검증 10개 품종의 대표 검색어 (DB variety_search_keywords 와 동기화 기준)
DEFAULT_VARIETY_KEYWORDS: list[dict[str, Any]] = [
    {"variety_slug": "rubyred-kiwi", "keyword": "루비레드 키위", "normalized": "루비레드키위"},
    {"variety_slug": "envy-apple", "keyword": "엔비사과", "normalized": "엔비사과"},
    {"variety_slug": "geumsil-strawberry", "keyword": "금실딸기", "normalized": "금실딸기"},
    {"variety_slug": "mannyeonseol-strawberry", "keyword": "만년설 딸기", "normalized": "만년설딸기"},
    {"variety_slug": "kingsberry-strawberry", "keyword": "킹스베리", "normalized": "킹스베리"},
    {"variety_slug": "sinbi-peach", "keyword": "신비복숭아", "normalized": "신비복숭아"},
    {"variety_slug": "haegeum-gold-kiwi", "keyword": "해금 골드키위", "normalized": "해금골드키위"},
    {"variety_slug": "gamhwang-kiwi", "keyword": "감황 키위", "normalized": "감황키위"},
    {"variety_slug": "redhyang-kanpei", "keyword": "레드향", "normalized": "레드향"},
    {"variety_slug": "shine-muscat", "keyword": "샤인머스캣", "normalized": "샤인머스캣"},
]


def _parse_naver_qc(raw: Any) -> tuple[int | None, bool]:
    """네이버 검색광고 API의 '< 10' 표기를 임의 숫자로 변환하지 않고 명확히 분리한다."""
    text = str(raw).strip()
    if re.fullmatch(r"<\s*10", text):
        return None, True
    if not re.fullmatch(r"[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+", text):
        return None, False
    return int(text.replace(",", "")), False


def _searchad_signature(timestamp_ms: str, method: str, uri: str, secret_key: str) -> str:
    msg = f"{timestamp_ms}.{method}.{uri}".encode("utf-8")
    digest = hmac.new(secret_key.encode("utf-8"), msg, hashlib.sha256).digest()
    return base64.b64encode(digest).decode("utf-8")


def fetch_naver_searchad_volumes(
    targets: list[dict[str, Any]],
) -> dict[str, Any]:
    """네이버 검색광고 keywordstool API에서 월간 PC·모바일 검색수를 수집한다."""
    api_key = os.environ.get("NAVER_SEARCHAD_API_KEY", "").strip()
    secret_key = os.environ.get("NAVER_SEARCHAD_SECRET_KEY", "").strip()
    customer_id = os.environ.get("NAVER_SEARCHAD_CUSTOMER_ID", "").strip()

    if not (api_key and secret_key and customer_id):
        return {
            "status": "skipped_missing_keys",
            "required_env_vars": [
                "NAVER_SEARCHAD_API_KEY",
                "NAVER_SEARCHAD_SECRET_KEY",
                "NAVER_SEARCHAD_CUSTOMER_ID",
            ],
            "snapshots": [],
        }

    today_kst = datetime.now(KST).strftime("%Y-%m-%d")
    period_label = f"최근 30일 ({today_kst} 수집 스냅샷)"
    snapshots: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    # 네이버 keywordstool은 1회 최대 5개 hintKeywords 지원 (띄어쓰기 제거 기준 조회로 중복 합산 방지)
    for i in range(0, len(targets), 5):
        chunk = targets[i : i + 5]
        hint_csv = ",".join(item["normalized"] for item in chunk)
        ts = str(int(time.time() * 1000))
        sig = _searchad_signature(ts, "GET", "/keywordstool", secret_key)
        query = urllib.parse.urlencode({"hintKeywords": hint_csv, "showDetail": "1"})
        req = urllib.request.Request(
            f"{SEARCHAD_ENDPOINT}?{query}",
            headers={
                "X-Timestamp": ts,
                "X-API-KEY": api_key,
                "X-Customer": customer_id,
                "X-Signature": sig,
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            errors.append({"stage": "naver_searchad", "target": hint_csv, "message": type(exc).__name__})
            continue

        kw_map = {
            str(row.get("relKeyword", "")).replace(" ", ""): row
            for row in data.get("keywordList", [])
        }
        for item in chunk:
            row = kw_map.get(item["normalized"])
            if not row:
                snapshots.append(
                    {
                        "variety_slug": item["variety_slug"],
                        "collected_date_kst": today_kst,
                        "target_period_label": period_label,
                        "keywords_used": [item["keyword"]],
                        "pc_monthly_volume": None,
                        "mobile_monthly_volume": None,
                        "is_below_threshold": False,
                        "source_name": "naver_searchad_api",
                        "collection_status": "unverified",
                    }
                )
                continue

            pc_val, pc_below = _parse_naver_qc(row.get("monthlyPcQcCnt"))
            mob_val, mob_below = _parse_naver_qc(row.get("monthlyMobileQcCnt"))
            is_below = pc_below and mob_below
            valid = (pc_below or pc_val is not None) and (mob_below or mob_val is not None)
            suffix = "" if is_below else " (PC <10)" if pc_below else " (MO <10)" if mob_below else ""
            snapshots.append(
                {
                    "variety_slug": item["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": period_label + suffix,
                    "keywords_used": [item["keyword"]],
                    "pc_monthly_volume": None if pc_below else pc_val,
                    "mobile_monthly_volume": None if mob_below else mob_val,
                    "is_below_threshold": is_below,
                    "source_name": "naver_searchad_api",
                    "collection_status": "below_threshold" if is_below else ("success" if valid else "unverified"),
                }
            )
        time.sleep(0.35)

    return {"status": "partial" if errors else "ok", "snapshots": snapshots, "errors": errors}


def fetch_naver_datalab_trends(
    targets: list[dict[str, Any]],
    anchor_slug: str = "shine-muscat",
) -> dict[str, Any]:
    """네이버 데이터랩 검색어 트렌드 API에서 최근 12개월 월간 상대 지수를 앵커 기준 정규화해 수집한다."""
    client_id = os.environ.get("NAVER_CLIENT_ID", "").strip()
    client_secret = os.environ.get("NAVER_CLIENT_SECRET", "").strip()

    if not (client_id and client_secret):
        return {
            "status": "skipped_missing_keys",
            "required_env_vars": ["NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET"],
            "series": [],
        }

    anchor = next((t for t in targets if t["variety_slug"] == anchor_slug), targets[0])
    others = [t for t in targets if t["variety_slug"] != anchor["variety_slug"]]

    now_kst = datetime.now(KST)
    end_date = now_kst.strftime("%Y-%m-%d")
    start_date = (now_kst - timedelta(days=365)).strftime("%Y-%m-%d")
    batch_prefix = now_kst.strftime("%Y%m%d")

    series: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    anchor_recorded = False

    # 요청당 최대 5개 그룹 = 앵커 1개 + 대상 4개 (배치 간 교차 정규화 보장)
    for b_idx, i in enumerate(range(0, len(others), 4), start=1):
        chunk = [anchor, *others[i : i + 4]]
        batch_key = f"datalab-{batch_prefix}-b{b_idx}"
        payload = {
            "startDate": start_date,
            "endDate": end_date,
            "timeUnit": "month",
            "keywordGroups": [
                {
                    "groupName": item["variety_slug"],
                    "keywords": [item["keyword"], item["normalized"]],
                }
                for item in chunk
            ],
        }
        req = urllib.request.Request(
            DATALAB_ENDPOINT,
            data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
            headers={
                "X-Naver-Client-Id": client_id,
                "X-Naver-Client-Secret": client_secret,
                "Content-Type": "application/json",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            errors.append({"stage": "naver_datalab", "target": batch_key, "message": type(exc).__name__})
            continue

        results = data.get("results", [])
        anchor_result = next((r for r in results if r.get("title") == anchor["variety_slug"]), None)
        anchor_peak = (
            max((float(pt.get("ratio", 0)) for pt in (anchor_result or {}).get("data", [])), default=0.0)
        )

        for r in results:
            slug = str(r.get("title"))
            if slug == anchor["variety_slug"] and anchor_recorded:
                continue
            for pt in r.get("data", []):
                raw_ratio = float(pt.get("ratio", 0))
                norm_ratio = (
                    round((raw_ratio / anchor_peak) * 100.0, 2) if anchor_peak > 0 else raw_ratio
                )
                series.append(
                    {
                        "variety_slug": slug,
                        "period_date": str(pt.get("period")),
                        "time_unit": "month",
                        "raw_relative_index": round(raw_ratio, 2),
                        "anchor_variety_slug": anchor["variety_slug"],
                        "anchor_normalized_index": norm_ratio,
                        "batch_key": batch_key,
                        "source_name": "naver_datalab_search",
                    }
                )
            if slug == anchor["variety_slug"]:
                anchor_recorded = True
        time.sleep(0.35)

    return {"status": "partial" if errors else "ok", "series": series, "errors": errors}


def main() -> int:
    searchad_res = fetch_naver_searchad_volumes(DEFAULT_VARIETY_KEYWORDS)
    datalab_res = fetch_naver_datalab_trends(DEFAULT_VARIETY_KEYWORDS)
    report = {
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
        "naver_searchad": searchad_res,
        "naver_datalab": datalab_res,
    }
    out = Path(__file__).resolve().parent / "search_trends_result.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(
        json.dumps(
            {
                "searchad_status": searchad_res["status"],
                "searchad_count": len(searchad_res["snapshots"]),
                "datalab_status": datalab_res["status"],
                "datalab_count": len(datalab_res["series"]),
            },
            ensure_ascii=False,
        )
    )
    return 1 if searchad_res.get("errors") or datalab_res.get("errors") else 0


if __name__ == "__main__":
    sys.exit(main())
