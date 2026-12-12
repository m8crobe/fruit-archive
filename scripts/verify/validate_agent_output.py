"""
Fruit Archive — Antigravity 에이전트 정형 출력(run_output.json) 검증·정규화·멱등성 테스트 모듈

역할 (AI와 일반 코드의 역할 분리 실증):
1. agents/OUTPUT_SCHEMA.json 기준 필수 키·타입·허용 Enum·URL 형식 검증
2. 가공품 2차 차단(생과 이외 상품 격리)
3. 가격 무결성(할인가 <= 정상가, 이상치 범위) 및 상태 일관성 검증
4. 중량이 확인된 경우에만 100g당 가격 환산 (중량 None 시 절대 임의 계산 금지)
5. 멱등성 키 생성 및 중복 레코드 제거
6. 신규 품종 후보(discovery_candidates)의 자동 공개(auto_ready) 차단 확인
7. 권한 제한 AWS 쓰기 API로 전송할 정규화 payload(dry-run) 산출
"""

from __future__ import annotations

import hashlib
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
    parsed = urlparse(url.strip())
    return parsed.scheme in ("http", "https") and bool(parsed.netloc)


def make_idempotency_key(*parts: str) -> str:
    raw = "|".join(p.strip().lower() for p in parts)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:24]


def validate_and_normalize(data: dict[str, Any], schema: dict[str, Any]) -> dict[str, Any]:
    """에이전트 출력 JSON을 검증·정규화하여 쓰기 전용 payload와 검증 리포트를 반환한다."""
    schema_errors: list[str] = []
    rejected_records: list[dict[str, Any]] = []

    # 1. 최상위 필수 키 및 추가 키 검사
    required_top = set(schema["required"])
    allowed_top = set(schema["properties"].keys())
    missing_top = required_top - set(data.keys())
    extra_top = set(data.keys()) - allowed_top
    if missing_top:
        schema_errors.append(f"최상위 필수 키 누락: {sorted(missing_top)}")
    if extra_top:
        schema_errors.append(f"허용되지 않은 최상위 키 포함: {sorted(extra_top)}")

    if data.get("schema_version") != "1.0.0":
        schema_errors.append(f"지원하지 않는 schema_version: {data.get('schema_version')}")

    run_meta = data.get("run_metadata", {})
    target_date = run_meta.get("target_date_kst", "")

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

    for idx, obs in enumerate(data.get("price_observations", [])):
        if obs.get("retailer_code") not in allowed_retailers:
            rejected_records.append({"type": "price", "index": idx, "reason": "미허용 retailer_code"})
            continue
        if obs.get("availability_status") not in allowed_statuses:
            rejected_records.append({"type": "price", "index": idx, "reason": "미허용 availability_status"})
            continue
        if not is_valid_http_url(obs.get("product_url")) or not is_valid_http_url(obs.get("evidence_url")):
            rejected_records.append({"type": "price", "index": idx, "reason": "유효하지 않은 URL"})
            continue

        # 가공품 2차 차단 필터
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

        reg_p = obs.get("regular_price_krw")
        sale_p = obs.get("sale_price_krw")
        weight_g = obs.get("weight_grams")
        qty = obs.get("quantity_count")

        # 가격 무결성 검사
        for label, val in (("regular_price_krw", reg_p), ("sale_price_krw", sale_p)):
            if val is not None and not (isinstance(val, int) and MIN_PRICE_KRW <= val <= MAX_PRICE_KRW):
                rejected_records.append({"type": "price", "index": idx, "reason": f"{label} 범위 이상치: {val}"})
                break
        else:
            if reg_p is not None and sale_p is not None and sale_p > reg_p:
                rejected_records.append(
                    {"type": "price", "index": idx, "reason": f"할인가({sale_p})가 정상가({reg_p})보다 높음"}
                )
                continue

            if weight_g is not None and not (isinstance(weight_g, int) and MIN_WEIGHT_G <= weight_g <= MAX_WEIGHT_G):
                rejected_records.append({"type": "price", "index": idx, "reason": f"중량 이상치: {weight_g}g"})
                continue

            # 동일 일자·동일 판매처·동일 상품 ID 중복 제거 (멱등성 보장)
            idem_key = make_idempotency_key(
                obs["retailer_code"], obs["external_product_id"], target_date
            )
            if idem_key in seen_price_keys:
                deduped_price_count += 1
                continue
            seen_price_keys.add(idem_key)

            # 환산가 계산: 중량이 확인된 경우에만 100g당 가격 계산 (임의 추정 금지)
            effective_price = sale_p if sale_p is not None else reg_p
            if obs.get("is_member_only_price"):
                effective_price = reg_p

            price_per_100g = (
                round(effective_price * 100 / weight_g)
                if (effective_price is not None and weight_g is not None)
                else None
            )
            price_per_unit = (
                round(effective_price / qty)
                if (effective_price is not None and qty is not None)
                else None
            )

            normalized_prices.append(
                {
                    **obs,
                    "idempotency_key": idem_key,
                    "effective_public_price_krw": effective_price,
                    "price_per_100g_krw": price_per_100g,
                    "price_per_unit_krw": price_per_unit,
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

    return {
        "schema_valid": len(schema_errors) == 0,
        "schema_errors": schema_errors,
        "stats": {
            "raw_price_count": len(data.get("price_observations", [])),
            "accepted_price_count": len(normalized_prices),
            "deduped_price_count": deduped_price_count,
            "accepted_news_count": len(normalized_news),
            "accepted_candidate_count": len(normalized_candidates),
            "rejected_count": len(rejected_records),
            "error_log_count": len(data.get("errors", [])),
        },
        "rejected_records": rejected_records,
        "normalized_payload_preview": {
            "run_metadata": run_meta,
            "search_queries": data.get("search_queries", []),
            "sources_visited": data.get("sources_visited", []),
            "price_observations": normalized_prices,
            "news_items": normalized_news,
            "discovery_candidates": normalized_candidates,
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
    print("차단/격리 레코드:", json.dumps(result["rejected_records"], ensure_ascii=False))
    for p in result["normalized_payload_preview"]["price_observations"]:
        print(
            f"  [적재대상] {p['retailer_code']}:{p['external_product_id']} | "
            f"status={p['availability_status']} | price={p['effective_public_price_krw']} | "
            f"weight={p['weight_grams']}g | /100g={p['price_per_100g_krw']} | /unit={p['price_per_unit_krw']} | "
            f"key={p['idempotency_key']}"
        )
    return 0 if result["schema_valid"] else 1


if __name__ == "__main__":
    sys.exit(main())
