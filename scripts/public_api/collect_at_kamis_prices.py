"""
Fruit Archive — 한국농수산식품유통공사(aT/KAMIS) 공공 도·소매 가격정보 자동 수집 모듈 (일반 코드 전담)

역할:
- 공공데이터포털(apis.data.go.kr)의 aT 최근일자 도·소매 가격조회(B552845/recent/price)와
  일별 도·소매 가격조회(B552845/perDay/price)를 호출해 품종 단위 공식 평균 소매가 및
  최근 90일 실제 조사 시계열 데이터를 수집한다.
- 품종명이 명확히 일치하는 항목만 매핑하며(냉동·가공품 및 다품종 혼재 일반 품목 제외),
  개수 단위(10개·5개·1개) 품목의 중량을 임의로 추정하지 않는다.
- 수집 결과는 제한된 쓰기 API(/api/ingest) 규격 JSON으로 생성해 멱등성 적재할 수 있다.
"""

from __future__ import annotations

import argparse
import json
import os
import statistics
import sys
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_ENV_PATH = REPO_ROOT / ".secrets" / "api_keys.env"
DEFAULT_OUT_PATH = REPO_ROOT / "scripts" / "public_api" / "at_kamis_ingest_payload.json"
KST = timezone(timedelta(hours=9))

RECENT_URL = "https://apis.data.go.kr/B552845/recent/price"
PERDAY_URL = "https://apis.data.go.kr/B552845/perDay/price"
MAFRA_KSVS_BASE = "http://211.237.50.150:7080/openapi"

# 세부 품종명이 확인된 조사 항목만 포함한다. 수입·노지·색상 표기는 품종을 특정할 수 없다.
STRICT_CULTIVAR_MAP: dict[tuple[str, str], tuple[str, str, str, str]] = {
    ("딸기", "설향"): (
        "seolhyang-strawberry",
        "설향 딸기",
        "대한민국",
        "aT/KAMIS 공식 품종명 '딸기 / 설향' 1:1 정확 일치",
    ),
    ("사과", "후지"): (
        "fuji-apple",
        "부사 (후지 사과)",
        "대한민국",
        "aT/KAMIS 공식 품종명 '사과 / 후지' 1:1 정확 일치",
    ),
    ("사과", "홍로"): (
        "hongro-apple",
        "홍로 사과",
        "대한민국",
        "aT/KAMIS 공식 품종명 '사과 / 홍로' 1:1 정확 일치",
    ),
    ("사과", "시나노골드"): (
        "sinano-gold-apple",
        "시나노골드 사과",
        "대한민국",
        "aT/KAMIS 공식 품종명 '사과 / 시나노골드' 1:1 정확 일치",
    ),
    ("사과", "쓰가루(아오리)"): (
        "tsugaru-apple",
        "쓰가루 (아오리 사과)",
        "대한민국",
        "aT/KAMIS 공식 품종명 '사과 / 쓰가루(아오리)' 1:1 정확 일치",
    ),
    ("배", "신고"): (
        "singo-pear",
        "신고 배",
        "대한민국",
        "aT/KAMIS 공식 품종명 '배 / 신고' 1:1 정확 일치",
    ),
    ("배", "원황"): (
        "wonhwang-pear",
        "원황 배",
        "대한민국",
        "aT/KAMIS 공식 품종명 '배 / 원황' 1:1 정확 일치",
    ),
    ("단감", "부유"): (
        "fuyu-persimmon",
        "부유 단감",
        "대한민국",
        "aT/KAMIS 공식 품종명 '단감 / 부유' 1:1 정확 일치",
    ),
    ("포도", "샤인머스켓"): (
        "shine-muscat",
        "샤인머스캣",
        "대한민국",
        "aT/KAMIS 공식 품종명 '포도 / 샤인머스켓' 1:1 정확 일치",
    ),
    ("포도", "캠벨얼리"): (
        "campbell-early-grape",
        "캠벨얼리 포도",
        "대한민국",
        "aT/KAMIS 공식 품종명 '포도 / 캠벨얼리' 1:1 정확 일치",
    ),
    ("포도", "거봉"): (
        "kyoho-geobong-grape",
        "거봉 포도",
        "대한민국",
        "aT/KAMIS 공식 품종명 '포도 / 거봉' 1:1 정확 일치",
    ),
    ("포도", "MBA"): (
        "mba-meoru-grape",
        "머루포도 (MBA)",
        "대한민국",
        "aT/KAMIS 공식 품종명 '포도 / MBA' 1:1 정확 일치",
    ),
    ("오렌지", "네이블 미국"): (
        "navel-orange",
        "네이블 오렌지 (미국산)",
        "미국",
        "aT/KAMIS 공식 품종명 '오렌지 / 네이블 미국' 정확 일치",
    ),
    ("오렌지", "네이블 호주"): (
        "navel-orange",
        "네이블 오렌지 (호주산)",
        "호주",
        "aT/KAMIS 공식 품종명 '오렌지 / 네이블 호주' 정확 일치",
    ),
}


def load_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        values[k.strip()] = v.strip()
    return values


def get_api_keys() -> tuple[str, str | None]:
    file_env = load_env_file(DEFAULT_ENV_PATH)
    key_enc = os.environ.get("DATA_GO_KR_API_KEY_ENCODED") or file_env.get("DATA_GO_KR_API_KEY_ENCODED")
    if not key_enc:
        raw_key = os.environ.get("DATA_GO_KR_API_KEY") or file_env.get("DATA_GO_KR_API_KEY")
        if raw_key:
            key_enc = raw_key if "%" in raw_key else urllib.parse.quote(raw_key, safe="")
    if not key_enc:
        raise RuntimeError("DATA_GO_KR_API_KEY가 설정되지 않았습니다.")
    mafra_key = os.environ.get("MAFRA_API_KEY") or file_env.get("MAFRA_API_KEY")
    return key_enc, mafra_key


def http_get_json(url: str, timeout: int = 25) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchivePublicCollector/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        result = json.loads(resp.read().decode("utf-8"))
        header = result.get("response", {}).get("header", {})
        if str(header.get("resultCode", "00")) not in ("00", "0", "0000", "03"):
            raise RuntimeError("공공 API 응답 오류")
        return result


def price_items(data: dict[str, Any]) -> tuple[list[dict[str, Any]], int]:
    """자료 없음과 잘못된 응답을 구분하고 단건 응답을 목록으로 통일한다."""
    response = data.get("response")
    if not isinstance(response, dict):
        raise RuntimeError("공공 API 응답 형식 오류")
    if str((response.get("header") or {}).get("resultCode")) == "03":
        return [], 0
    body = response.get("body")
    if not isinstance(body, dict):
        raise RuntimeError("공공 API 본문 누락")
    items = body.get("items") or {}
    rows = items.get("item") if isinstance(items, dict) else items
    rows = [rows] if isinstance(rows, dict) else (rows or [])
    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
        raise RuntimeError("공공 API 조사 목록 형식 오류")
    total = int(body.get("totalCount", len(rows)))
    if total and not rows:
        raise RuntimeError("공공 API 조사 목록 누락")
    return rows, total


def parse_unit(unit_sz: str, unit: str) -> tuple[str, str | None, int | None, int | None]:
    """aT unit_sz + unit을 표준 포장 규격과 중량(g)/개수로 정규화한다 (추정 금지)."""
    sz_clean = str(unit_sz).strip()
    unit_clean = str(unit).strip()
    raw = f"{sz_clean}{unit_clean}"
    try:
        sz_num = float(sz_clean)
    except ValueError:
        return raw, None, None, None

    if unit_clean == "g":
        return raw, None, int(round(sz_num)), None
    if unit_clean == "kg":
        return raw, None, int(round(sz_num * 1000)), None
    if unit_clean == "개":
        return raw, "개", None, int(sz_num) if sz_num.is_integer() else None
    return raw, None, None, None


def fmt_ymd(ymd: str) -> str:
    return f"{ymd[0:4]}-{ymd[4:6]}-{ymd[6:8]}"


def fetch_daily_history(
    key_enc: str,
    ctgry_cd: str,
    item_cd: str,
    vrty_cd: str,
    grd_cd: str,
    end_ymd: str,
    lookback_days: int = 90,
) -> dict[str, int]:
    """지정 품종의 최근 N일 일별 전국 소매 조사 중앙값 가격 시계열을 조회한다."""
    end_dt = datetime.strptime(end_ymd, "%Y%m%d")
    start_dt = end_dt - timedelta(days=lookback_days - 1)
    by_date: dict[str, list[int]] = defaultdict(list)

    # 30일 단위로 분할 호출해 페이지네이션 부담과 누락을 방지
    cur_start = start_dt
    while cur_start <= end_dt:
        cur_end = min(end_dt, cur_start + timedelta(days=29))
        s_str = cur_start.strftime("%Y%m%d")
        e_str = cur_end.strftime("%Y%m%d")
        page = 1
        while page <= 5:
            url = (
                f"{PERDAY_URL}?serviceKey={key_enc}&returnType=json"
                f"&pageNo={page}&numOfRows=500"
                f"&cond[exmn_ymd::GTE]={s_str}&cond[exmn_ymd::LTE]={e_str}"
                f"&cond[se_cd::EQ]=01"
                f"&cond[ctgry_cd::EQ]={ctgry_cd}"
                f"&cond[item_cd::EQ]={item_cd}"
                f"&cond[vrty_cd::EQ]={vrty_cd}"
                f"&cond[grd_cd::EQ]={grd_cd}"
            )
            try:
                data = http_get_json(url)
                items, total = price_items(data)
                if total > 2500:
                    raise RuntimeError("조회 한도를 초과해 일별 통계 계산 중단")
            except (OSError, ValueError, TypeError, AttributeError) as exc:
                raise RuntimeError("일별 가격 조회 실패") from exc

            for row in items:
                ymd = str(row.get("exmn_ymd") or "").strip()
                prc_raw = row.get("exmn_dd_prc")
                if len(ymd) == 8 and s_str <= ymd <= e_str and prc_raw is not None:
                    try:
                        prc = int(round(float(str(prc_raw).replace(",", ""))))
                        if prc >= 100:
                            by_date[ymd].append(prc)
                    except ValueError:
                        pass

            if page * 500 >= total or not items:
                break
            page += 1
            time.sleep(0.15)
        cur_start = cur_end + timedelta(days=1)
        time.sleep(0.15)

    # 일자별 전국 조사 시장 중앙값 집계 (이상치 왜곡 완화)
    return {ymd: int(round(statistics.median(vals))) for ymd, vals in sorted(by_date.items()) if vals}


def verify_mafra_ksvs(mafra_key: str) -> dict[str, Any]:
    """농림축산식품 공공데이터 포털(국립종자원 품종코드) 실응답 건전성을 1회 확인한다."""
    if not MAFRA_KSVS_BASE.startswith("https://"):
        return {"ok": False, "reason": "https_required"}
    url = f"{MAFRA_KSVS_BASE}/{mafra_key}/json/Grid_20200114000000000604_1/1/5"
    try:
        data = http_get_json(url, timeout=20)
        grid = data.get("Grid_20200114000000000604_1", {})
        return {
            "ok": grid.get("result", {}).get("code") == "INFO-000",
            "total_registered_cultivars": int(grid.get("totalCnt") or 0),
            "sample_rows": grid.get("row", [])[:3],
        }
    except Exception as exc:
        return {"ok": False, "error": type(exc).__name__}


def main() -> int:
    parser = argparse.ArgumentParser(description="aT/KAMIS 소매 조사 시세 수집")
    parser.add_argument("--lookback-days", type=int, default=90, help="품종별 최근 조사일 기준 조회 일수")
    parser.add_argument("--max-points-per-variety", type=int, default=90, help="품종별 최대 조사일 수")
    parser.add_argument("--out", default=str(DEFAULT_OUT_PATH), help="적재용 파일 경로")
    args = parser.parse_args()
    if args.lookback_days < 1 or args.max_points_per_variety < 2:
        parser.error("조회 기간은 1일 이상, 표본 상한은 2개 이상이어야 합니다.")

    key_enc, mafra_key = get_api_keys()
    started_at = datetime.now(KST).isoformat(timespec="seconds")
    today_kst = datetime.now(KST).strftime("%Y-%m-%d")

    # 1. aT 최근일자 소매 가격 전체 조회
    recent_url = f"{RECENT_URL}?serviceKey={key_enc}&returnType=json&pageNo=1&numOfRows=500&cond[se_cd::EQ]=01"
    recent_data = http_get_json(recent_url)
    recent_items, total = price_items(recent_data)
    if total > len(recent_items):
        raise RuntimeError("최근일자 조회가 불완전해 수집 중단")

    observations: list[dict[str, Any]] = []
    summary_varieties: list[dict[str, Any]] = []
    skipped_unmapped: list[str] = []

    for row in recent_items:
        item_nm = str(row.get("item_nm") or "").strip()
        vrty_nm = str(row.get("vrty_nm") or "").strip()
        ctgry_cd = str(row.get("ctgry_cd") or "").strip()
        if ctgry_cd != "400" and item_nm not in {"딸기", "수박", "참외", "멜론"}:
            continue

        key = (item_nm, vrty_nm)
        if key not in STRICT_CULTIVAR_MAP:
            skipped_unmapped.append(f"{item_nm}/{vrty_nm}")
            continue

        exmn_ymd = str(row.get("exmn_ymd") or "").strip()
        if len(exmn_ymd) != 8 or exmn_ymd < "20250101":
            # 2025년 이전 구 조사 중단 항목(1997·2011·2018년 등) 제외
            skipped_unmapped.append(f"{item_nm}/{vrty_nm}(stale:{exmn_ymd})")
            continue

        slug, display_label, origin_country, basis = STRICT_CULTIVAR_MAP[key]
        item_cd = str(row.get("item_cd") or "").strip()
        vrty_cd = str(row.get("vrty_cd") or "").strip()
        grd_cd = str(row.get("grd_cd") or "").strip()
        grd_nm = str(row.get("grd_nm") or "").strip()
        unit_sz = str(row.get("unit_sz") or "").strip()
        unit = str(row.get("unit") or "").strip()

        raw_pkg, std_pkg, weight_g, qty_cnt = parse_unit(unit_sz, unit)
        ext_id = f"at-kamis-retail-{ctgry_cd}-{item_cd}-{vrty_cd}-{grd_cd}"

        # 최근일자 공식 평균가 확보
        latest_prc_raw = row.get("exmn_dd_prc")
        daily_series = fetch_daily_history(
            key_enc=key_enc,
            ctgry_cd=ctgry_cd,
            item_cd=item_cd,
            vrty_cd=vrty_cd,
            grd_cd=grd_cd,
            end_ymd=exmn_ymd,
            lookback_days=args.lookback_days,
        )
        if latest_prc_raw is not None:
            try:
                latest_prc = int(round(float(str(latest_prc_raw).replace(",", ""))))
                if latest_prc >= 100:
                    # 최근일자 엔드포인트 공식 평균가로 최신 날짜 확정
                    daily_series[exmn_ymd] = latest_prc
            except ValueError:
                pass

        # 최근 90일 시계열 중 일정 간격으로 대표 조사일 샘플링 (최초일·최신일 반드시 포함)
        all_ymds = sorted(daily_series.keys())
        if len(all_ymds) > args.max_points_per_variety:
            limit = args.max_points_per_variety
            sampled = [all_ymds[round(i * (len(all_ymds) - 1) / (limit - 1))] for i in range(limit)]
        else:
            sampled = all_ymds

        for ymd in sampled:
            prc = daily_series[ymd]
            iso_date = fmt_ymd(ymd)
            observations.append(
                {
                    "retailer_code": "kamis_retail",
                    "external_product_id": ext_id,
                    "product_name": f"[aT/KAMIS 공공 소매조사] {display_label} ({grd_nm}, {raw_pkg})",
                    "product_url": "https://www.kamis.or.kr/customer/price/retail/catalogue.do",
                    "channel_type": "offline",
                    "origin_country": origin_country,
                    "raw_package_unit": raw_pkg,
                    "standard_package_unit": std_pkg,
                    "package_count": 1,
                    "weight_grams": weight_g,
                    "quantity_count": qty_cnt,
                    "size_grade": grd_nm or None,
                    "quality_tier": "standard",
                    "is_gift_set": False,
                    "regular_price_krw": prc,
                    "sale_price_krw": None,
                    "is_member_only_price": False,
                    "has_card_or_coupon_discount": False,
                    "shipping_fee_included": None,
                    "min_order_quantity": 1,
                    "availability_status": "in_stock",
                    "observed_date_kst": iso_date,
                    "observed_at": f"{iso_date}T09:00:00+09:00",
                    "collection_method": "public_api",
                    "match_decision": {
                        "matched_variety_slug": slug,
                        "match_method": "rule_exact",
                        "validation_state": "auto_ready",
                        "basis": basis,
                    },
                    "evidence_url": "https://www.data.go.kr/data/15149257/openapi.do",
                }
            )

        summary_varieties.append(
            {
                "slug": slug,
                "at_label": f"{item_nm}/{vrty_nm} ({grd_nm}, {raw_pkg})",
                "latest_date": fmt_ymd(exmn_ymd),
                "latest_price_krw": daily_series.get(exmn_ymd),
                "history_points": len(sampled),
                "date_span": f"{fmt_ymd(sampled[0])} ~ {fmt_ymd(sampled[-1])}" if sampled else "-",
            }
        )
        print(
            f"  [OK] {slug:26s} | {item_nm}/{vrty_nm:12s} | {raw_pkg:5s} | "
            f"최근={fmt_ymd(exmn_ymd)} {daily_series.get(exmn_ymd)}원 | 조사일={len(sampled)}"
        )

    mafra_check = verify_mafra_ksvs(mafra_key) if mafra_key else {"ok": False, "reason": "no_key"}
    finished_at = datetime.now(KST).isoformat(timespec="seconds")

    payload = {
        "schema_version": "1.0.0",
        "run_metadata": {
            "run_key": f"public-api-at-kamis-{today_kst}-kst",
            "job_code": "fruit_price_tracker",
            "execution_mode": "manual_remote_run",
            "started_at": started_at,
            "finished_at": finished_at,
            "timezone": "Asia/Seoul",
            "budget_limits": {"max_price_targets": 100, "max_news_queries": 0, "max_discovery_queries": 0},
            "target_date_kst": today_kst,
            "agent_model": "Deterministic Python Collector (aT/KAMIS Open API)",
        },
        "sources_visited": [
            {
                "source_name": "한국농수산식품유통공사 최근일자 도·소매 가격정보 조회",
                "domain": "apis.data.go.kr",
                "access_method": "public_api",
                "status": "success",
            },
            {
                "source_name": "한국농수산식품유통공사 일별 도·소매 가격정보 조회",
                "domain": "apis.data.go.kr",
                "access_method": "public_api",
                "status": "success",
            },
            {
                "source_name": "농림축산식품 공공데이터 포털 국립종자원 품종코드",
                "domain": "211.237.50.150:7080",
                "access_method": "public_api",
                "status": "success" if mafra_check.get("ok") else "skipped",
            },
        ],
        "search_queries": [],
        "price_observations": observations,
        "news_items": [],
        "variety_updates": [],
        "discovery_candidates": [],
        "errors": [],
    }

    out_path = Path(args.out)
    if not observations:
        raise RuntimeError("확인된 시세 없음")
    # 이전 실행에서 남은 구형 배치 파일이 재전송되지 않도록 먼저 정리한다.
    for old_file in [out_path, *out_path.parent.glob(f"{out_path.stem}-b*{out_path.suffix}")]:
        if old_file.exists():
            old_file.unlink()
    # 실행 키와 산출물을 배치별로 분리해 전송 한도를 지킨다.
    for i in range(0, len(observations), 100):
        part = i // 100 + 1
        batch = {**payload, "price_observations": observations[i:i+100]}
        batch["run_metadata"] = {**payload["run_metadata"], "run_key": f"public-api-at-kamis-{today_kst}-kst-b{part}"}
        target = out_path if len(observations) <= 100 else out_path.with_name(f"{out_path.stem}-b{part}{out_path.suffix}")
        target.write_text(json.dumps(batch, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"검증할 배치 파일 {target}")

    report = {
        "collected_at": finished_at,
        "mapped_series_count": len(summary_varieties),
        "unique_varieties_count": len({s["slug"] for s in summary_varieties}),
        "total_price_observations": len(observations),
        "skipped_generic_or_stale": skipped_unmapped,
        "mafra_ksvs_check": mafra_check,
        "varieties": summary_varieties,
    }
    report_path = out_path.with_name("at_kamis_collection_report.json")
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"수집 완료 · {report['unique_varieties_count']}품종 · {len(observations)}건")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (KeyError, OSError, RuntimeError, TypeError, ValueError, AttributeError, OverflowError):
        print("수집을 완료하지 못했습니다. 인증 설정과 응답 형식을 확인하세요.", file=sys.stderr)
        raise SystemExit(2)
