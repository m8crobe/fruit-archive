"""
Fruit Archive — 전체 등록 품종 네이버 검색광고 API 월간 검색량 수집 모듈 (일반 코드 전담)

설계 원칙:
1. 100% 일반 코드로 네이버 검색광고 keywordstool API(PC·모바일 월간 검색수)를 호출한다.
2. 띄어쓰기 제거 기준 품종당 대표 검색어 1개만 집계해 중복 합산을 차단한다.
3. 동명이의어('금실', '만년설', '해금', '엔비', '신비', '아리수', '홍로' 등 단독어) 오염을 차단하고
   과일명이 결합된 정확한 품종 검색어를 사용한다.
4. '< 10' 미만 값은 임의 숫자로 추정하지 않고 None 및 is_below_threshold로 정직하게 기록한다.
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

REPO_ROOT = Path(__file__).resolve().parents[2]
ENV_PATH = REPO_ROOT / ".secrets" / "api_keys.env"
OUT_PAYLOAD = REPO_ROOT / "scripts" / "public_api" / "naver_searchad_ingest_payload.json"
OUT_REPORT = REPO_ROOT / "scripts" / "public_api" / "naver_searchad_report.json"
API_BASE = os.environ.get("FRUIT_ARCHIVE_BASE_URL", "https://fruit-archive.amplify.app")
SEARCHAD_ENDPOINT = "https://api.searchad.naver.com/keywordstool"
KST = timezone(timedelta(hours=9))

# 동명이의어·표기 흔들림 방지를 위한 명시적 대표 검색어 매핑 (공백 제거가 네이버 API 쿼리키)
EXPLICIT_KEYWORDS: dict[str, str] = {
    "rubyred-kiwi": "루비레드 키위",
    "envy-apple": "엔비사과",
    "geumsil-strawberry": "금실딸기",
    "mannyeonseol-strawberry": "만년설 딸기",
    "kingsberry-strawberry": "킹스베리",
    "sinbi-peach": "신비복숭아",
    "haegeum-gold-kiwi": "해금 골드키위",
    "gamhwang-kiwi": "감황 키위",
    "redhyang-kanpei": "레드향",
    "shine-muscat": "샤인머스캣",
    "fuji-apple": "부사사과",
    "hongro-apple": "홍로사과",
    "arisu-apple": "아리수사과",
    "sinano-gold-apple": "시나노골드",
    "sinano-sweet-apple": "시나노스위트",
    "gamhong-apple": "감홍사과",
    "pink-lady-apple": "핑크레이디사과",
    "jazz-apple": "재즈사과",
    "granny-smith-apple": "그래니스미스",
    "tsugaru-apple": "아오리사과",
    "jonathan-hongok-apple": "홍옥사과",
    "picnic-apple": "피크닉사과",
    "summer-king-apple": "썸머킹사과",
    "ruby-s-apple": "루비에스사과",
    "singo-pear": "신고배",
    "wonhwang-pear": "원황배",
    "chuhwang-pear": "추황배",
    "hwangkeumbae-pear": "황금배",
    "shinhwa-pear": "신화배",
    "changjo-pear": "창조배",
    "greensis-pear": "그린시스배",
    "supergold-pear": "슈퍼골드배",
    "bartlett-pear": "바틀렛배",
    "seolhyang-strawberry": "설향딸기",
    "jukhyang-strawberry": "죽향딸기",
    "vitaberry-strawberry": "비타베리",
    "arihyang-strawberry": "아리향딸기",
    "maehyang-strawberry": "매향딸기",
    "altaking-strawberry": "알타킹딸기",
    "highberry-strawberry": "하이베리딸기",
    "kuemsil-snow-berry": "설화딸기",
    "hwanggeumhyang-benimadonna": "황금향",
    "cheonhyehyang-setoka": "천혜향",
    "hallabong-shiranui": "한라봉",
    "karahyang-mandarin": "카라향",
    "winter-prince-mandarin": "윈터프린스",
    "miyagawa-wase-mandarin": "제주노지감귤",
    "campbell-early-grape": "캠벨포도",
    "kyoho-geobong-grape": "거봉포도",
    "mba-meoru-grape": "머루포도",
    "hongju-seedless-grape": "홍주씨들리스",
    "black-sapphire-grape": "블랙사파이어포도",
    "ruby-roman-grape": "루비로망",
    "delaware-grape": "델라웨어포도",
    "thompson-seedless-grape": "톰슨청포도",
    "sungold-zesy002-kiwi": "썬골드키위",
    "hayward-green-kiwi": "그린키위",
    "sweetgold-kiwi": "스위트골드키위",
    "hongyang-red-kiwi": "홍양키위",
    "kawanakajima-hakuto-peach": "천중도백도",
    "changhowon-hwangdo-peach": "장호원황도",
    "hard-peach-gyeongbong": "경봉복숭아",
    "yellow-dream-nectarine": "옐로드림복숭아",
    "sunfre-nectarine": "썬프레천도복숭아",
    "donuts-flat-peach": "납작복숭아",
    "daeseok-josaeng-plum": "대석자두",
    "formosa-plum": "포모사자두",
    "chuhi-plum": "추희자두",
    "fuyu-persimmon": "부유단감",
    "daebong-persimmon": "대봉감",
    "taechu-persimmon": "태추단감",
    "bokjo-jujube": "복조대추",
    "apple-jujube": "사과대추",
    "namgo-maesil": "남고매실",
    "cheongmae-maesil": "청매실",
    "black-mango-watermelon": "블랙망고수박",
    "apple-watermelon": "애플수박",
    "seongju-ggul-chamoe": "성주참외",
    "gaeguri-chamoe": "개구리참외",
    "earls-musk-melon": "머스크멜론",
    "cantaloupe-melon": "캔탈로프멜론",
    "baekja-melon": "백자멜론",
    "navel-orange": "네이블오렌지",
    "valencia-orange": "발렌시아오렌지",
    "blood-orange-tarocco": "블러드오렌지",
    "cara-cara-orange": "카라카라오렌지",
    "eureka-lemon": "유레카레몬",
    "meyer-lemon": "메이어레몬",
    "ruby-red-grapefruit": "루비레드자몽",
    "oroblanco-sweety-grapefruit": "스위티자몽",
    "melogold-grapefruit": "메로골드자몽",
    "nam-dok-mai-mango": "남독마이망고",
    "irwin-apple-mango": "애플망고",
    "kent-mango": "켄트망고",
    "ataulfo-honey-mango": "허니망고",
    "cavendish-banana": "캐번디시바나나",
    "md2-gold-pineapple": "골드파인애플",
    "honeyglow-pineapple": "허니글로우파인애플",
    "queen-mini-pineapple": "미니파인애플",
    "hass-avocado": "하스아보카도",
    "red-dragonfruit": "레드용과",
    "white-dragonfruit": "백육용과",
    "yellow-dragonfruit": "노란용과",
    "musang-king-durian": "무상킹두리안",
    "monthong-durian": "몬통두리안",
    "bing-cherry": "빙체리",
    "rainier-cherry": "레이니어체리",
    "lapins-cherry": "라핀체리",
    "satonishiki-cherry": "좌등금체리",
    "sweetheart-cherry": "스위트하트체리",
    "duke-blueberry": "듀크블루베리",
    "chandler-blueberry": "챈들러블루베리",
    "emerald-blueberry": "에메랄드블루베리",
    "american-cranberry": "생크랜베리",
    "heritage-raspberry": "헤리티지라즈베리",
    "chester-blackberry": "체스터블랙베리",
    "pomelo-citrus": "포멜로과일",
}


def load_env() -> None:
    if ENV_PATH.exists():
        for raw in ENV_PATH.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if "=" in line and not line.startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip())


def sign(ts: str, method: str, uri: str, secret: str) -> str:
    msg = f"{ts}.{method}.{uri}".encode("utf-8")
    return base64.b64encode(hmac.new(secret.encode("utf-8"), msg, hashlib.sha256).digest()).decode("utf-8")


def parse_qc(raw: Any) -> tuple[int | None, bool]:
    text = str(raw).strip()
    if re.fullmatch(r"<\s*10", text):
        return None, True
    if not re.fullmatch(r"[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+", text):
        return None, False
    return int(text.replace(",", "")), False


def derive_keyword(slug: str, name_ko: str) -> str:
    if slug in EXPLICIT_KEYWORDS:
        return EXPLICIT_KEYWORDS[slug]
    # 괄호 보조설명 제거 후 깔끔한 한글/영문 키워드 추출
    clean = re.sub(r"\([^)]*\)", "", name_ko).strip()
    clean = re.sub(r"\s+", " ", clean)
    return clean or name_ko


def normalize_for_naver(kw: str) -> str:
    # 네이버 keywordstool은 공백 및 일부 특수문자(·, /, -) 미지원
    s = re.sub(r"[\s·/\-,\.\(\)\[\]'\"]+", "", kw)
    return s


def main() -> int:
    load_env()
    api_key = os.environ["NAVER_SEARCHAD_API_KEY"].strip()
    secret_key = os.environ["NAVER_SEARCHAD_SECRET_KEY"].strip()
    customer_id = os.environ["NAVER_SEARCHAD_CUSTOMER_ID"].strip()

    started_at = datetime.now(KST).isoformat(timespec="seconds")
    today_kst = datetime.now(KST).strftime("%Y-%m-%d")
    period_label = f"최근 30일 ({today_kst} 수집 스냅샷)"

    # 1. 현재 공개된 전체 품종 조회
    with urllib.request.urlopen(f"{API_BASE.rstrip('/')}/api/public/context", timeout=25) as r:
        ctx = json.loads(r.read().decode("utf-8"))
    varieties = ctx.get("registered_varieties", [])
    if not varieties:
        raise RuntimeError("공개 품종 목록 누락")
    print(f"공개 품종 {len(varieties)}개 확인")

    targets = []
    for v in varieties:
        slug = v["slug"]
        kw = derive_keyword(slug, v["name_ko"])
        norm = normalize_for_naver(kw)
        if not norm:
            continue
        targets.append({
            "variety_slug": slug,
            "name_ko": v["name_ko"],
            "keyword": kw,
            "normalized": norm,
        })

    snapshots: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []
    stats_counts = {"success": 0, "below_threshold": 0, "partial_device": 0, "unverified": 0}

    for i in range(0, len(targets), 5):
        chunk = targets[i : i + 5]
        hint_csv = ",".join(t["normalized"] for t in chunk)
        ts = str(int(time.time() * 1000))
        sig = sign(ts, "GET", "/keywordstool", secret_key)
        qs = urllib.parse.urlencode({"hintKeywords": hint_csv, "showDetail": "1"})
        req = urllib.request.Request(
            f"{SEARCHAD_ENDPOINT}?{qs}",
            headers={
                "X-Timestamp": ts,
                "X-API-KEY": api_key,
                "X-Customer": customer_id,
                "X-Signature": sig,
            },
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code != 400:
                raise RuntimeError("검색량 조회 중단") from exc
            # 5개 묶음 중 1개 키워드가 특수문자/비허용으로 400일 경우 1개씩 폴백 조회
            data = {"keywordList": []}
            for single in chunk:
                try:
                    time.sleep(0.25)
                    ts2 = str(int(time.time() * 1000))
                    sig2 = sign(ts2, "GET", "/keywordstool", secret_key)
                    qs2 = urllib.parse.urlencode({"hintKeywords": single["normalized"], "showDetail": "1"})
                    req2 = urllib.request.Request(
                        f"{SEARCHAD_ENDPOINT}?{qs2}",
                        headers={
                            "X-Timestamp": ts2,
                            "X-API-KEY": api_key,
                            "X-Customer": customer_id,
                            "X-Signature": sig2,
                        },
                        method="GET",
                    )
                    with urllib.request.urlopen(req2, timeout=20) as r2:
                        d2 = json.loads(r2.read().decode("utf-8"))
                        data["keywordList"].extend(d2.get("keywordList", []))
                except Exception as exc2:
                    errors.append({
                        "stage": "search_trend",
                        "target": f"{single['variety_slug']}:{single['normalized']}",
                        "error_code": "SEARCHAD_HTTP_ERROR",
                        "message": "검색량 호출 실패",
                    })

        kw_map = {
            normalize_for_naver(str(row.get("relKeyword", ""))).lower(): row
            for row in data.get("keywordList", [])
        }
        for t in chunk:
            row = kw_map.get(t["normalized"].lower())
            if not row:
                stats_counts["unverified"] += 1
                snapshots.append({
                    "variety_slug": t["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": period_label,
                    "keywords_used": [t["keyword"]],
                    "pc_monthly_volume": None,
                    "mobile_monthly_volume": None,
                    "is_below_threshold": False,
                    "source_name": "naver_searchad_api",
                    "collection_status": "unverified",
                })
                continue

            pc_val, pc_below = parse_qc(row.get("monthlyPcQcCnt"))
            mob_val, mob_below = parse_qc(row.get("monthlyMobileQcCnt"))
            is_below = pc_below and mob_below

            if is_below:
                stats_counts["below_threshold"] += 1
                snapshots.append({
                    "variety_slug": t["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": period_label,
                    "keywords_used": [t["keyword"]],
                    "pc_monthly_volume": None,
                    "mobile_monthly_volume": None,
                    "is_below_threshold": True,
                    "source_name": "naver_searchad_api",
                    "collection_status": "below_threshold",
                })
            elif pc_below and mob_val is not None:
                # PC는 미확인으로 남기고 모바일만 보존한다.
                stats_counts["partial_device"] += 1
                snapshots.append({
                    "variety_slug": t["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": f"{period_label} (PC <10)",
                    "keywords_used": [t["keyword"]],
                    "pc_monthly_volume": None,
                    "mobile_monthly_volume": mob_val,
                    "is_below_threshold": False,
                    "source_name": "naver_searchad_api",
                    "collection_status": "success",
                })
            elif mob_below and pc_val is not None:
                stats_counts["partial_device"] += 1
                snapshots.append({
                    "variety_slug": t["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": f"{period_label} (MO <10)",
                    "keywords_used": [t["keyword"]],
                    "pc_monthly_volume": pc_val,
                    "mobile_monthly_volume": None,
                    "is_below_threshold": False,
                    "source_name": "naver_searchad_api",
                    "collection_status": "success",
                })
            else:
                status = "success" if pc_val is not None and mob_val is not None else "unverified"
                stats_counts[status] += 1
                snapshots.append({
                    "variety_slug": t["variety_slug"],
                    "collected_date_kst": today_kst,
                    "target_period_label": period_label,
                    "keywords_used": [t["keyword"]],
                    "pc_monthly_volume": pc_val,
                    "mobile_monthly_volume": mob_val,
                    "is_below_threshold": False,
                    "source_name": "naver_searchad_api",
                    "collection_status": status,
                })

        time.sleep(0.32)

    # 상위 TOP 20 요약 출력
    ranked = sorted(
        [
            (
                s["pc_monthly_volume"] + s["mobile_monthly_volume"],
                s["variety_slug"],
                s["keywords_used"][0],
                s["pc_monthly_volume"],
                s["mobile_monthly_volume"],
            )
            for s in snapshots
            if not s["is_below_threshold"]
            and s["pc_monthly_volume"] is not None
            and s["mobile_monthly_volume"] is not None
        ],
        reverse=True,
    )

    print("\nSTATS:", stats_counts, "ERRORS:", len(errors))
    print("네이버 월간 검색량 상위 20개 품종")
    for idx, (tot, slug, kw, pc, mob) in enumerate(ranked[:20], 1):
        print(f"  {idx:2d}. {slug:28s} ({kw:12s}) = {tot:8,d}/mo (PC {pc:,d} + MO {mob:,d})")

    finished_at = datetime.now(KST).isoformat(timespec="seconds")
    payload = {
        "schema_version": "1.0.0",
        "run_metadata": {
            "run_key": f"public-api-naver-searchad-{today_kst}-kst",
            "job_code": "fruit_discovery",
            "execution_mode": "manual_remote_run",
            "started_at": started_at,
            "finished_at": finished_at,
            "timezone": "Asia/Seoul",
            "budget_limits": {"max_price_targets": 100, "max_news_queries": 0, "max_discovery_queries": 0},
            "target_date_kst": today_kst,
            "agent_model": "Deterministic Python Collector (Naver Search Ad API)",
        },
        "sources_visited": [
            {
                "source_name": "네이버 검색광고 API (keywordstool)",
                "domain": "api.searchad.naver.com",
                "access_method": "public_api",
                "status": "success",
            }
        ],
        "search_queries": [],
        "price_observations": [],
        "news_items": [],
        "variety_updates": [],
        "discovery_candidates": [],
        "search_volume_snapshots": snapshots,
        "search_trend_series": [],
        "errors": errors,
    }
    if not snapshots or len(snapshots) != len(varieties) or errors or stats_counts["unverified"]:
        raise RuntimeError("검색량 누락 또는 호출 오류")
    OUT_PAYLOAD.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    report = {
        "collected_at": finished_at,
        "total_varieties_queried": len(targets),
        "stats": stats_counts,
        "errors_count": len(errors),
        "top_20": [
            {"rank": i, "slug": sl, "keyword": kw, "total": tot, "pc": pc, "mobile": mob}
            for i, (tot, sl, kw, pc, mob) in enumerate(ranked[:20], 1)
        ],
    }
    OUT_REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (KeyError, OSError, RuntimeError, TypeError, ValueError, AttributeError):
        print("수집을 완료하지 못했습니다. 인증 설정과 응답 형식을 확인하세요.", file=sys.stderr)
        raise SystemExit(2)
