"""
Fruit Archive — 규칙 기반 데이터 정제·환산·품종 매칭 경계 및 AI JSON Schema 검증 스크립트

목적:
- 일반 코드(규칙 기반)로 정확히 처리해야 할 영역(가공품 제외, 중량/수량 파싱,
  100g당/개당 환산가 계산, 명시적 별칭 매칭)과 AI로 위임해야 할 영역(모호한 표현,
  신규 품종 후보 탐지)을 분리하여 실제 샘플로 검증한다.
- 중량이 확인되지 않은 상품은 100g당 가격을 절대 임의 계산하지 않는 제약사항을 검증한다.
- AI Structured Output(JSON Schema) 검증 구조를 확인한다.
"""

from __future__ import annotations

import json
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

# 가공품 제외 키워드 (단독 부분문자열 매칭이 안전한 명확한 가공품 용어)
PROCESSED_KEYWORDS = (
    "주스",
    "쥬스",
    "에이드",
    "잼",
    "젤리",
    "스무디",
    "시럽",
    "퓨레",
    "건조",
    "말랭이",
    "동결건조",
    "아이스크림",
    "요거트",
    "캔디",
    "사탕",
    "타르트",
    "케이크",
    "음료",
)

# 문맥/접미사 기반 가공품 정규식 (지명 '산청', 과일 '청포도', 품종 '레드향' 등 오탐 방지)
PROCESSED_REGEX_PATTERNS = (
    re.compile(r"(?:딸기|키위|사과|복숭아|포도|감귤|레드향|과일|수제)청(?![가-힣])"),
    re.compile(r"(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)맛(?![가-힣])"),
    re.compile(r"(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)향(?![가-힣])"),
    re.compile(r"(?:사과|딸기|키위|과일)칩(?![가-힣])"),
)

# 주의: 품종명 자체에 '향' 등이 포함된 예외 보호
VARIETY_PROTECTED_TERMS = ("레드향", "천혜향", "황금향", "매향", "설향", "죽향", "아리향")

# 초기 10개 검증 품종의 명시적 별칭 사전 (규칙 기반 1차 매칭용)
# "레드키위"처럼 모호한 표기는 의도적으로 제외하여 오매칭을 방지하고 AI/검토로 넘긴다.
EXACT_ALIAS_MAP: dict[str, list[str]] = {
    "ZES008": ["루비레드키위", "루비레드 키위", "rubyred", "zes008"],
    "SCILATE": ["엔비사과", "엔비 사과", "envy사과", "scilate"],
    "GEUMSIL": ["금실딸기", "금실 딸기"],
    "MANNYEONSEOL": ["만년설딸기", "만년설 딸기", "만년설"],
    "KINGSBERRY": ["킹스베리", "kingsberry"],
    "SINBI": ["신비복숭아", "신비 복숭아", "신비경복2호"],
    "HAEGEUM": ["해금키위", "해금 키위", "해금골드키위", "해금 골드키위"],
    "GAMHWANG": ["감황키위", "감황 키위", "감황골드키위", "감황 골드키위"],
    "KANPEI": ["레드향", "감평"],
    "SHINE_MUSCAT": ["샤인머스캣", "샤인머스켓", "shinemuscat"],
}

# AI 정형 응답(Structured Output)용 JSON Schema 예시 (Draft 2020-12 호환)
AI_EXTRACTION_JSON_SCHEMA: dict[str, Any] = {
    "type": "object",
    "additionalProperties": False,
    "required": [
        "is_fresh_fruit",
        "fruit_category",
        "extracted_variety_name",
        "matched_variety_code",
        "match_status",
        "is_new_variety_candidate",
        "brand_name",
        "origin_country",
        "evidence_quotes",
    ],
    "properties": {
        "is_fresh_fruit": {"type": "boolean"},
        "fruit_category": {"type": ["string", "null"]},
        "extracted_variety_name": {"type": ["string", "null"]},
        "matched_variety_code": {"type": ["string", "null"]},
        "match_status": {
            "type": "string",
            "enum": [
                "auto_matched",
                "needs_review",
                "conflict",
                "insufficient_evidence",
                "new_candidate",
            ],
        },
        "is_new_variety_candidate": {"type": "boolean"},
        "brand_name": {"type": ["string", "null"]},
        "origin_country": {"type": ["string", "null"]},
        "evidence_quotes": {
            "type": "array",
            "items": {"type": "string"},
        },
    },
}


@dataclass
class RuleResult:
    sample_id: str
    is_fresh_fruit: bool
    route: str
    matched_variety_code: str | None
    weight_g: int | None
    quantity: int | None
    price_per_100g: int | None
    price_per_unit: int | None


def normalize_text(text: str) -> str:
    """공백 및 특수문자를 정규화한다."""
    cleaned = re.sub(r"\s+", " ", text).strip()
    return cleaned


def is_processed_food(title: str) -> bool:
    """과일 가공품 여부를 규칙 기반으로 판별한다."""
    compact = re.sub(r"[\s\u200b-\u200d\ufeff]+", "", title)
    if re.search(r"(사과|배|포도|귤|복숭아|딸기|레드향)즙|레드향청|농축액|분말|통조림|냉동|착즙|과일청|과일칩", compact):
        return True
    masked = compact
    for protected in VARIETY_PROTECTED_TERMS:
        masked = masked.replace(protected, "")
    if any(kw in masked for kw in PROCESSED_KEYWORDS):
        return True
    return any(pattern.search(masked) for pattern in PROCESSED_REGEX_PATTERNS)


def extract_weight_grams(title: str) -> int | None:
    """상품명에서 명확한 단일 중량(kg, g)을 그램(g) 단위로 추출한다. 불명확하면 None 반환."""
    kg_match = re.search(r"(\d+(?:\.\d+)?)\s*kg", title, flags=re.IGNORECASE)
    if kg_match:
        return round(float(kg_match.group(1)) * 1000)

    g_match = re.search(r"(?<![a-zA-Z0-9])(\d+(?:\.\d+)?)\s*g(?![a-zA-Z])", title, flags=re.IGNORECASE)
    if g_match:
        return round(float(g_match.group(1)))

    return None


def extract_exact_quantity(title: str) -> int | None:
    """상품명에서 명확한 단일 수량(입, 과, 송이, 팩 등)을 추출한다. 범위(4~5입)는 None 반환."""
    if re.search(r"\d+\s*~\s*\d+\s*(?:입|과|개|송이|수)", title):
        return None
    qty_match = re.search(r"(?<!\d)(\d+)\s*(?:입|과|개|송이|팩)", title)
    if qty_match:
        return int(qty_match.group(1))
    return None


def match_by_exact_alias(title: str) -> str | None:
    """명시적 별칭 사전에 정확히 일치하는 품종 코드를 반환한다. 복수 매칭 시 None(AI 위임)."""
    lowered = title.lower()
    compact = re.sub(r"\s+", "", lowered)
    hits: set[str] = set()
    for code, aliases in EXACT_ALIAS_MAP.items():
        for alias in aliases:
            alias_l = alias.lower()
            if alias_l in lowered or alias_l.replace(" ", "") in compact:
                hits.add(code)
                break
    if len(hits) == 1:
        return next(iter(hits))
    return None


def evaluate_sample(sample: dict[str, Any]) -> RuleResult:
    title = normalize_text(sample["raw_title"])
    price = sample.get("price_krw")
    weight_g = extract_weight_grams(title)
    quantity = extract_exact_quantity(title)

    if is_processed_food(title):
        return RuleResult(
            sample_id=sample["id"],
            is_fresh_fruit=False,
            route="excluded_processed",
            matched_variety_code=None,
            weight_g=weight_g,
            quantity=quantity,
            price_per_100g=None,
            price_per_unit=None,
        )

    matched_code = match_by_exact_alias(title)
    route = "rule_matched" if matched_code else "ai_required"

    # 중량이 확인된 경우에만 100g당 가격 계산 (임의 추정 금지)
    price_per_100g = round(price * 100 / weight_g) if (price and weight_g and weight_g > 0) else None
    price_per_unit = round(price / quantity) if (price and quantity and quantity > 0) else None

    return RuleResult(
        sample_id=sample["id"],
        is_fresh_fruit=True,
        route=route,
        matched_variety_code=matched_code,
        weight_g=weight_g,
        quantity=quantity,
        price_per_100g=price_per_100g,
        price_per_unit=price_per_unit,
    )


def main() -> int:
    dataset_path = Path(__file__).resolve().parent / "sample_eval_dataset.json"
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    samples = dataset["samples"]

    total = len(samples)
    route_correct = 0
    weight_correct = 0
    qty_correct = 0
    variety_rule_correct = 0
    rule_handled_count = 0
    ai_routed_count = 0
    excluded_count = 0

    report_rows = []
    for sample in samples:
        res = evaluate_sample(sample)
        if res.route == "rule_matched":
            rule_handled_count += 1
        elif res.route == "ai_required":
            ai_routed_count += 1
        elif res.route == "excluded_processed":
            excluded_count += 1

        is_route_ok = res.route == sample["expected_route"]
        is_weight_ok = res.weight_g == sample["expected_weight_g"]
        is_qty_ok = res.quantity == sample["expected_quantity"]
        is_var_ok = (
            res.matched_variety_code == sample["expected_variety_code"]
            if res.route == "rule_matched"
            else True
        )

        route_correct += int(is_route_ok)
        weight_correct += int(is_weight_ok)
        qty_correct += int(is_qty_ok)
        variety_rule_correct += int(is_var_ok)

        report_rows.append(
            {
                "id": sample["id"],
                "raw_title": sample["raw_title"],
                "route": res.route,
                "expected_route": sample["expected_route"],
                "matched_variety_code": res.matched_variety_code,
                "weight_g": res.weight_g,
                "quantity": res.quantity,
                "price_per_100g": res.price_per_100g,
                "price_per_unit": res.price_per_unit,
                "ok": is_route_ok and is_weight_ok and is_qty_ok and is_var_ok,
            }
        )

    summary = {
        "total_samples": total,
        "rule_matched_count": rule_handled_count,
        "excluded_processed_count": excluded_count,
        "ai_routed_count": ai_routed_count,
        "rule_coverage_ratio": round((rule_handled_count + excluded_count) / total, 4),
        "route_accuracy": round(route_correct / total, 4),
        "weight_parse_accuracy": round(weight_correct / total, 4),
        "quantity_parse_accuracy": round(qty_correct / total, 4),
        "rule_variety_precision": round(variety_rule_correct / total, 4),
        "ai_schema_required_fields": AI_EXTRACTION_JSON_SCHEMA["required"],
        "details": report_rows,
    }

    out_path = Path(__file__).resolve().parent / "verify_parser_result.json"
    out_path.write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")

    print(f"총 샘플: {total}건")
    print(f"  - 규칙 기반 매칭: {rule_handled_count}건")
    print(f"  - 가공품 자동 제외: {excluded_count}건")
    print(f"  - AI 위임(모호/신규후보): {ai_routed_count}건")
    print(f"  - 규칙 처리율(AI 호출 절감율): {summary['rule_coverage_ratio']*100:.1f}%")
    print(f"  - 분기 정확도: {route_correct}/{total}")
    print(f"  - 중량 파싱 정확도: {weight_correct}/{total}")
    print(f"  - 수량 파싱 정확도: {qty_correct}/{total}")
    for row in report_rows:
        mark = "OK" if row["ok"] else "MISMATCH"
        print(
            f"  [{mark}] {row['id']} | {row['route']:18s} | var={str(row['matched_variety_code']):12s} | "
            f"w={row['weight_g']}g | q={row['quantity']} | /100g={row['price_per_100g']} | {row['raw_title']}"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
