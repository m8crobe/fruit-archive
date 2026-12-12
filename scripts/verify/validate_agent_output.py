"""
Fruit Archive — Antigravity 에이전트 정형 출력(run_output.json) 검증·정규화·멱등성 테스트 모듈

역할 (AI와 일반 코드의 역할 분리 실증):
1. agents/OUTPUT_SCHEMA.json 기준 필수 키·타입·허용 Enum·URL 형식 검증
2. 가공품 2차 차단(생과 이외 상품 격리)
3. 가격 무결성(할인가 <= 정상가, 이상치 범위, 품절·판매종료 0원 저장 금지) 검증
4. 중량·개수가 확인된 경우에만 100g당·1kg당·개당 가격 계산 (미확인 시 절대 추정 금지)
5. 배송비가 확인된 경우에만 배송비 포함 총구매가 계산 (배송비 미확인 시 None 유지)
6. 멱등성 키 생성 및 중복 레코드 제거
7. 신규 품종 후보(discovery_candidates)의 자동 공개(auto_ready) 차단 확인
8. 검색량 스냅샷의 '< 10' 미만 임의 숫자 차단 확인
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from jsonschema import Draft202012Validator, FormatChecker
import hashlib
import re
import json
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from verify_parser_and_ai_boundary import is_processed_food

MIN_PRICE_KRW = 100
MAX_PRICE_KRW = 5_000_000
MIN_WEIGHT_G = 10
MAX_WEIGHT_G = 50_000


def is_valid_http_url(url: Any) -> bool:
    if not isinstance(url, str) or not url.strip():
        return False
    try:
        parsed = urlparse(url.strip())
        return (parsed.scheme in ("http", "https") and bool(parsed.hostname)
                and parsed.username is None and parsed.password is None)
    except ValueError:
        return False


def make_idempotency_key(*parts: str) -> str:
    raw = "|".join(p.strip().lower() for p in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def validate_and_normalize(data: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
    """에이전트 출력 JSON을 검증·정규화하여 쓰기 전용 payload와 검증 리포트를 반환한다."""
    schema_errors: list[str] = []
    rejected_records: list[dict[str, Any]] = []

    validator = Draft202012Validator(schema, format_checker=FormatChecker())
    for error in validator.iter_errors(data):
        schema_errors.append(f"{error.json_path} 항목의 {error.validator} 조건 위반")
    if schema_errors:
        return {"schema_valid": False, "schema_errors": schema_errors, "stats": {}, "rejected_records": []}
    run_meta = data["run_metadata"]
    kst = timezone(timedelta(hours=9))
    if datetime.fromisoformat(run_meta["finished_at"]) < datetime.fromisoformat(run_meta["started_at"]):
        schema_errors.append("실행 종료일이 시작일보다 빠릅니다.")

    # 2. 가격 관측치 검증·정규화·중복 제거
    normalized_prices: list[dict[str, Any]] = []
    seen_price_keys: set[str] = set()
    deduped_price_count = 0

    allowed_retailers = set(
        schema["properties"]["price_observations"]["items"]["properties"]["retailer_code"]["enum"]
    )
    allowed_statuses = set(
        schema["properties"]["price_observations"]["items"]["properties"]["availability_status"]["enum"]
    )

    observations = sorted(enumerate(data["price_observations"]),
                          key=lambda pair: datetime.fromisoformat(pair[1]["observed_at"]), reverse=True)
    for idx, obs in observations:
        target_date = datetime.fromisoformat(obs["observed_at"]).astimezone(kst).date().isoformat()
        if obs.get("observed_date_kst", target_date) != target_date:
            schema_errors.append(f"관측일 불일치 (가격 {idx})")
            continue
        if obs.get("retailer_code") not in allowed_retailers:
            rejected_records.append({"type": "price", "index": idx, "reason": "미허용 retailer_code"})
            continue
        if obs.get("availability_status") not in allowed_statuses:
            rejected_records.append({"type": "price", "index": idx, "reason": "미허용 availability_status"})
            continue
        if not is_valid_http_url(obs.get("product_url")) or not is_valid_http_url(obs.get("evidence_url")):
            rejected_records.append({"type": "price", "index": idx, "reason": "유효하지 않은 URL"})
            continue

        if is_processed_food(obs.get("product_name", "")):
            rejected_records.append(
                {
                    "type": "price",
                    "index": idx,
                    "product_name": obs.get("product_name"),
                    "reason": "가공품 2차 필터 차단",
                }
            )
            continue

        status = obs["availability_status"]
        reg_p = obs.get("regular_price_krw")
        sale_p = obs.get("sale_price_krw")
        weight_g = obs.get("weight_grams")
        qty = obs.get("quantity_count")

        # 품절·판매종료·수집실패 상태에서는 0원 또는 비유효 가격을 강제 None 처리
        if status != "in_stock":
            if reg_p == 0:
                reg_p = None
            if sale_p == 0:
                sale_p = None

        bad_price = False
        for label, val in (("regular_price_krw", reg_p), ("sale_price_krw", sale_p)):
            if val is not None and not (isinstance(val, int) and MIN_PRICE_KRW <= val <= MAX_PRICE_KRW):
                rejected_records.append({"type": "price", "index": idx, "reason": f"{label} 범위 이상치: {val}"})
                bad_price = True
                break
        if bad_price:
            continue

        if reg_p is not None and sale_p is not None and sale_p > reg_p:
            rejected_records.append(
                {"type": "price", "index": idx, "reason": f"할인가({sale_p})가 정상가({reg_p})보다 높음"}
            )
            continue

        if weight_g is not None and not (isinstance(weight_g, int) and MIN_WEIGHT_G <= weight_g <= MAX_WEIGHT_G):
            rejected_records.append({"type": "price", "index": idx, "reason": f"중량 이상치: {weight_g}g"})
            continue

        idem_key = make_idempotency_key(obs["retailer_code"], obs["external_product_id"], target_date)
        if idem_key in seen_price_keys:
            deduped_price_count += 1
            continue
        seen_price_keys.add(idem_key)

        if status != "in_stock":
            effective_price = None
        else:
            effective_price = reg_p if obs.get("is_member_only_price") else (sale_p if sale_p is not None else reg_p)

        price_per_100g = (
            (effective_price * 200 + weight_g) // (2 * weight_g)
            if (effective_price is not None and weight_g is not None)
            else None
        )
        price_per_1kg = (
            (effective_price * 2000 + weight_g) // (2 * weight_g)
            if (effective_price is not None and weight_g is not None)
            else None
        )
        price_per_unit = (
            (effective_price * 2 + qty) // (2 * qty)
            if (effective_price is not None and qty is not None)
            else None
        )

        # 배송비 포함 총구매가: 배송비 정보가 실제 확인된 경우에만 계산 (임의 추정 금지)
        base_ship = obs.get("base_shipping_fee_krw")
        free_thresh = obs.get("free_shipping_threshold_krw")
        ship_included = obs.get("shipping_fee_included")
        min_qty = obs.get("min_order_quantity") or 1
        shipping_known = False
        total_with_ship = None
        if effective_price is not None:
            if ship_included is True:
                shipping_known = True
                total_with_ship = effective_price * min_qty
            elif isinstance(base_ship, int) and base_ship >= 0:
                shipping_known = True
                sub_total = effective_price * min_qty
                applied_ship = 0 if (isinstance(free_thresh, int) and sub_total >= free_thresh) else base_ship
                total_with_ship = sub_total + applied_ship

        normalized_prices.append(
            {
                **obs,
                "regular_price_krw": reg_p,
                "sale_price_krw": sale_p,
                "idempotency_key": idem_key,
                "effective_public_price_krw": effective_price,
                "price_per_100g_krw": price_per_100g,
                "price_per_1kg_krw": price_per_1kg,
                "price_per_unit_krw": price_per_unit,
                "shipping_known": shipping_known,
                "total_price_with_shipping_krw": total_with_ship,
            }
        )

    # 3. 뉴스 항목 검증 및 URL 중복 제거
    normalized_news: list[dict[str, Any]] = []
    seen_news_urls: set[str] = set()
    for idx, item in enumerate(data.get("news_items", [])):
        url = item.get("source_url", "")
        if not is_valid_http_url(url):
            rejected_records.append({"type": "news", "index": idx, "reason": "유효하지 않은 source_url"})
            continue
        if len(item.get("summary_ko", "")) > 400:
            rejected_records.append({"type": "news", "index": idx, "reason": "요약 400자 초과(저작권 정책 위반 우려)"})
            continue
        if url in seen_news_urls:
            continue
        seen_news_urls.add(url)
        normalized_news.append({**item, "idempotency_key": make_idempotency_key("news", url)})

    # 4. 신규 품종 후보 검증 (자동 공개 금지 강제)
    normalized_candidates: list[dict[str, Any]] = []
    for idx, cand in enumerate(data.get("discovery_candidates", [])):
        if cand.get("validation_state") not in ("needs_review", "conflict", "rejected"):
            rejected_records.append(
                {"type": "candidate", "index": idx, "reason": "신규 후보는 auto_ready 불가 (검토 대기열 강제)"}
            )
            continue
        ev_urls = cand.get("evidence_urls", [])
        if not ev_urls or not all(is_valid_http_url(u) for u in ev_urls):
            rejected_records.append({"type": "candidate", "index": idx, "reason": "유효한 근거 URL 누락"})
            continue
        normalized_candidates.append(
            {
                **cand,
                "idempotency_key": make_idempotency_key(
                    "candidate", cand["fruit_category_name"], cand["candidate_name_ko"]
                ),
            }
        )

    # 5. 검색량 스냅샷 및 트렌드 검증 (<10 임의 수치 방지)
    normalized_volumes: list[dict[str, Any]] = []
    for sv in data.get("search_volume_snapshots", []):
        is_below = bool(sv.get("is_below_threshold")) or sv.get("collection_status") == "below_threshold"
        unknown = is_below or sv.get("collection_status") in ("failed", "unverified")
        normalized_volumes.append(
            {
                **sv,
                "pc_monthly_volume": None if unknown or re.search(r"PC\s*<\s*10", sv["target_period_label"], re.I) else sv.get("pc_monthly_volume"),
                "mobile_monthly_volume": None if unknown or re.search(r"MO\s*<\s*10", sv["target_period_label"], re.I) else sv.get("mobile_monthly_volume"),
                "is_below_threshold": is_below,
            }
        )

    normalized_trends = list(data.get("search_trend_series", []))

    return {
        "schema_valid": len(schema_errors) == 0,
        "schema_errors": schema_errors,
        "stats": {
            "raw_price_count": len(data.get("price_observations", [])),
            "accepted_price_count": len(normalized_prices),
            "deduped_price_count": deduped_price_count,
            "accepted_news_count": len(normalized_news),
            "accepted_candidate_count": len(normalized_candidates),
            "accepted_search_volume_count": len(normalized_volumes),
            "accepted_search_trend_count": len(normalized_trends),
            "rejected_count": len(rejected_records),
            "error_log_count": len(data.get("errors", [])),
        },
        "rejected_records": rejected_records,
        "normalized_payload_preview": {
            "run_metadata": run_meta,
            "variety_updates": data.get("variety_updates", []),
            "search_queries": data.get("search_queries", []),
            "sources_visited": data.get("sources_visited", []),
            "price_observations": normalized_prices,
            "news_items": normalized_news,
            "discovery_candidates": normalized_candidates,
            "search_volume_snapshots": normalized_volumes,
            "search_trend_series": normalized_trends,
            "errors": data.get("errors", []),
        },
    }


def main() -> int:
    root = Path(__file__).resolve().parents[2]
    schema_path = root / "agents" / "OUTPUT_SCHEMA.json"
    sample_path = Path(__file__).resolve().parent / "sample_agent_output.json"

    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    sample = json.loads(sample_path.read_text(encoding="utf-8"))

    result = validate_and_normalize(sample, schema)
    out_path = Path(__file__).resolve().parent / "validate_agent_output_result.json"
    out_path.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"스키마 유효성: {result['schema_valid']}")
    print("검증 통계:", json.dumps(result["stats"], ensure_ascii=False))
    print("차단/격리 건수:", len(result["rejected_records"]))
    return 0 if result["schema_valid"] else 1


if __name__ == "__main__":
    sys.exit(main())
