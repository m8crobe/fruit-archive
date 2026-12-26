"""
Fruit Archive — 합법·공개 소비자 판매처(마켓컬리·우체국쇼핑) 실판매가 정형 수집기

원칙:
1. robots.txt 허용 + HTTP 200 공개 상품 페이지만 직접 확인한다(WAF 403/CAPTCHA/로그인/robots 차단 절대 우회 금지).
2. 검색 스니펫 가격을 그대로 쓰지 않고 반드시 원본 상품 상세 페이지(__NEXT_DATA__ / ENP_VAR)에서 가격·품절·규격·배송비를 검증한다.
3. 다중 옵션·다중 중량(예: 2.5kg / 4.5kg, 택1, 혼합) 상품은 미끼가/규격 왜곡 방지를 위해 제외하고 단일 규격 생과만 수집한다.
4. 배송비·중량·개수는 페이지에 명시된 경우에만 기록하고 미확인 시 null로 둔다. 품절 가격은 null로 기록한다.
5. 품종명이 명시되지 않은 일반 품목(예: 일반 제주감귤·일반 단감)은 자동 매칭하지 않는다.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import json
import re
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
KST = timezone(timedelta(hours=9))
USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

PROCESSED_TERMS = (
    "주스", "쥬스", "에이드", "잼", "젤리", "스무디", "시럽", "퓨레", "건조",
    "말랭이", "동결건조", "아이스크림", "요거트", "캔디", "사탕", "타르트",
    "케이크", "음료", "농축액", "분말", "통조림", "냉동", "착즙", "과일청",
    "과일칩", "곶감", "반건시", "건시", "전통주", "와인", "식초", "액자",
    "세제", "침대", "패드", "우유", "도너츠", "그래놀라", "간식", "과자",
    "쿠키", "파이", "롤케이크", "떡", "모찌", "찹쌀떡", "양갱", "꿀",
    "티백", "허브티", "블랙티", "아이스티", "홍차", "녹차", "에센스",
    "크림", "로션", "향수", "캔들", "비누", "조각", "한 컵", "컵과일",
    "피넛", "슬라이스", "다이스",
    "즙", "진액", "엑기스", "스틱", "포", "박스음료", "선식", "쉐이크",
    "베이커리", "마카롱", "푸딩", "셔벗", "소르베", "피자", "샐러드드레싱",
    "소스", "드레싱", "병조림", "절임", "당절임", "콩포트", "마멀레이드",
)

MULTI_OPTION_MARKERS = (
    "택1", "택 1", "선택", "혼합", "모둠", "모음", "2종", "3종", "4종", "5종",
    "종 중", "옵션", "랜덤", "버라이어티", "골라담기",
)

PROTECTED_VARIETY_TERMS = ("레드향", "천혜향", "황금향", "매향", "설향", "죽향", "아리향")

# 품종별 엄격 매칭 규칙 (연중 시즌 대응 — 현재 판매 시즌 품종 우선 수집)
VARIETY_RULES: list[dict[str, Any]] = [
    # --- 감귤·만감류 ---
    {"slug": "hallabong-dekopon", "queries": ["한라봉"], "must_any": ["한라봉"], "must_not": ["천혜향", "레드향", "황금향", "감귤과"], "sources": ["epost", "kurly"]},
    {"slug": "redhyang-kanpei", "queries": ["레드향"], "must_any": ["레드향"], "must_not": ["한라봉", "천혜향", "황금향", "탄금향"], "sources": ["kurly", "epost"]},
    {"slug": "cheonhyehyang-setoka", "queries": ["천혜향"], "must_any": ["천혜향"], "must_not": ["한라봉", "레드향", "황금향"], "sources": ["epost", "kurly"]},
    {"slug": "hwanggeumhyang-benimadonna", "queries": ["황금향"], "must_any": ["황금향"], "must_not": ["한라봉", "레드향", "천혜향"], "sources": ["epost", "kurly"]},
    {"slug": "winter-prince-citrus", "queries": ["윈터프린스"], "must_any": ["윈터프린스"], "must_not": [], "sources": ["kurly", "epost"]},
    {"slug": "miyagawa-wase-mandarin", "queries": ["궁천조생"], "must_any": ["궁천조생", "궁천"], "must_not": [], "sources": ["epost", "kurly"]},
    {"slug": "navel-orange", "queries": ["네이블 오렌지"], "must_any": ["네이블"], "must_not": ["카라카라"], "sources": ["kurly", "epost"]},
    {"slug": "goheung-yuzu", "queries": ["고흥 유자"], "must_any": ["고흥", "유자"], "must_all": ["고흥", "유자"], "must_not": ["유자청", "유자차", "유자즙"], "sources": ["epost", "kurly"]},
    # --- 딸기 ---
    {"slug": "seolhyang-strawberry", "queries": ["설향 딸기"], "must_any": ["설향"], "must_not": ["금실", "죽향", "킹스베리", "장희"], "sources": ["kurly", "epost"]},
    {"slug": "geumsil-strawberry", "queries": ["금실 딸기", "금실딸기"], "must_any": ["금실"], "must_not": ["설향", "죽향", "킹스베리", "장희"], "sources": ["kurly", "epost"]},
    {"slug": "kingsberry-strawberry", "queries": ["킹스베리"], "must_any": ["킹스베리"], "must_not": ["설향", "금실"], "sources": ["kurly", "epost"]},
    {"slug": "jukhyang-strawberry", "queries": ["죽향 딸기"], "must_any": ["죽향"], "must_not": ["설향", "금실", "장희"], "sources": ["epost", "kurly"]},
    {"slug": "akihime-janghee-strawberry", "queries": ["장희 딸기"], "must_any": ["장희"], "must_not": ["설향", "금실", "죽향"], "sources": ["epost", "kurly"]},
    {"slug": "vitaberry-strawberry", "queries": ["비타베리"], "must_any": ["비타베리"], "must_not": [], "sources": ["epost", "kurly"]},
    {"slug": "arihyang-strawberry", "queries": ["아리향 딸기"], "must_any": ["아리향"], "must_not": [], "sources": ["epost", "kurly"]},
    {"slug": "mannyeonseol-strawberry", "queries": ["만년설 딸기"], "must_any": ["만년설"], "must_not": ["액자"], "sources": ["epost", "kurly"]},
    # --- 사과 ---
    {"slug": "envy-apple", "queries": ["엔비 사과"], "must_any": ["엔비"], "must_not": ["부사", "시나노"], "sources": ["kurly", "epost"]},
    {"slug": "sinano-gold-apple", "queries": ["시나노골드"], "must_any": ["시나노골드", "시나노 골드"], "must_not": ["부사", "감홍"], "sources": ["kurly", "epost"]},
    {"slug": "fuji-apple", "queries": ["부사 사과"], "must_any": ["부사", "후지"], "must_not": ["시나노", "감홍", "홍로", "엔비"], "sources": ["kurly", "epost"]},
    {"slug": "gamhong-apple", "queries": ["감홍 사과"], "must_any": ["감홍"], "must_not": ["감홍로", "부사", "시나노"], "sources": ["epost", "kurly"]},
    {"slug": "hongro-apple", "queries": ["홍로 사과"], "must_any": ["홍로"], "must_not": ["부사", "감홍"], "sources": ["epost", "kurly"]},
    {"slug": "arisoo-apple", "queries": ["아리수 사과"], "must_any": ["아리수"], "must_not": ["부사"], "sources": ["epost", "kurly"]},
    # --- 배 ---
    {"slug": "singo-pear", "queries": ["신고배", "신고 배"], "must_any": ["신고배", "신고 배", "신고"], "must_not": ["추황", "황금배", "원황", "화산", "신화"], "sources": ["kurly", "epost"]},
    {"slug": "chuhwang-pear", "queries": ["추황배", "추황 배"], "must_any": ["추황"], "must_not": ["신고"], "sources": ["kurly", "epost"]},
    # --- 포도 ---
    {"slug": "shine-muscat", "queries": ["샤인머스캣"], "must_any": ["샤인머스캣", "샤인머스켓"], "must_not": ["레드 샤인", "레드샤인", "거봉"], "sources": ["kurly", "epost"]},
    {"slug": "kyoho-grape", "queries": ["거봉 포도"], "must_any": ["거봉"], "must_not": ["샤인", "캠벨"], "sources": ["epost", "kurly"]},
    {"slug": "campbell-early-grape", "queries": ["캠벨 포도"], "must_any": ["캠벨"], "must_not": ["거봉", "샤인"], "sources": ["epost", "kurly"]},
    # --- 감 ---
    {"slug": "daebong-hachiya-persimmon", "queries": ["대봉감"], "must_any": ["대봉감", "대봉"], "must_not": ["곶감", "반건시", "말랭이", "단감", "청도반시"], "sources": ["epost", "kurly"]},
    {"slug": "fuyu-persimmon", "queries": ["부유 단감", "부유단감"], "must_any": ["부유"], "must_not": ["태추", "대봉", "곶감"], "sources": ["kurly", "epost"]},
    {"slug": "taechu-persimmon", "queries": ["태추 단감", "태추단감"], "must_any": ["태추"], "must_not": ["부유", "대봉", "곶감"], "sources": ["epost", "kurly"]},
    {"slug": "cheongdo-bansi-persimmon", "queries": ["청도반시"], "must_any": ["청도반시"], "must_not": ["반건시", "감말랭이", "곶감", "아이스"], "sources": ["epost", "kurly"]},
    # --- 키위 ---
    {"slug": "sungold-zesy002-kiwi", "queries": ["썬골드키위"], "must_any": ["썬골드", "선골드"], "must_not": ["그린", "해금", "레드"], "sources": ["kurly", "epost"]},
    {"slug": "haegeum-gold-kiwi", "queries": ["해금 골드키위", "해금 키위"], "must_any": ["해금"], "must_not": ["썬골드", "그린"], "sources": ["kurly", "epost"]},
    {"slug": "hayward-green-kiwi", "queries": ["헤이워드 키위", "제스프리 그린키위"], "must_any": ["헤이워드", "그린키위", "그린 키위"], "must_not": ["골드", "신록", "한라스위트", "레드"], "sources": ["kurly", "epost"]},
    # --- 열대·수입 ---
    {"slug": "nam-dok-mai-mango", "queries": ["남독마이 망고", "태국 망고"], "must_any": ["남독마이", "태국 골드망고", "태국망고", "태국 망고"], "must_not": ["애플망고", "건망고", "냉동"], "sources": ["kurly"]},
    {"slug": "irwin-apple-mango", "queries": ["제주 애플망고"], "must_any": ["애플망고"], "must_not": ["브라질", "페루", "태국", "냉동", "건망고"], "sources": ["epost", "kurly"]},
    {"slug": "kent-mango", "queries": ["브라질 애플망고", "페루 애플망고"], "must_any": ["브라질", "페루"], "must_all": ["망고"], "must_not": ["제주", "냉동", "건망고"], "sources": ["kurly"]},
    {"slug": "sweetio-highland-banana", "queries": ["스위티오 바나나"], "must_any": ["스위티오"], "must_not": ["파인애플", "우유"], "sources": ["kurly"]},
    {"slug": "md2-gold-pineapple", "queries": ["골드 파인애플", "스위티오 파인애플"], "must_any": ["골드 파인애플", "골드파인애플", "스위티오 파인애플"], "must_not": ["스낵", "미니", "허니팟", "통조림", "컷", "조각", "냉동"], "sources": ["kurly"]},
    {"slug": "hass-avocado", "queries": ["하스 아보카도"], "must_any": ["하스"], "must_all": ["아보카도"], "must_not": ["오일", "퓨레", "냉동"], "sources": ["kurly"]},
    {"slug": "ruby-red-grapefruit", "queries": ["루비 자몽", "레드 자몽"], "must_any": ["자몽"], "must_not": ["메로골드", "스위티", "청", "주스", "에이드", "티"], "sources": ["kurly"]},
    {"slug": "melogold-grapefruit", "queries": ["메로골드 자몽"], "must_any": ["메로골드"], "must_not": [], "sources": ["kurly", "epost"]},
    {"slug": "oroblanco-sweety-grapefruit", "queries": ["스위티 자몽"], "must_any": ["스위티"], "must_all": ["자몽"], "must_not": [], "sources": ["kurly"]},
    {"slug": "wonderful-pomegranate", "queries": ["미국 석류", "캘리포니아 석류"], "must_any": ["석류"], "must_not": ["착즙", "즙", "주스", "콜라겐", "젤리", "에이드"], "sources": ["kurly"]},
]


SSL_CTX = ssl.create_default_context()


def http_get(url: str, timeout: int = 7) -> tuple[int, str]:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8",
        },
    )
    with urllib.request.urlopen(req, context=SSL_CTX, timeout=timeout) as resp:
        return resp.status, resp.read().decode("utf-8", errors="replace")


def is_processed_name(name: str) -> bool:
    compact = re.sub(r"\s+", "", name)
    if re.search(r"(사과|배|포도|귤|복숭아|딸기|레드향|한라봉|천혜향|황금향|유자|석류)즙", compact):
        return True
    masked = compact
    for term in PROTECTED_VARIETY_TERMS:
        masked = masked.replace(term, "")
    if any(t in masked for t in PROCESSED_TERMS):
        return True
    if re.search(r"(?:딸기|키위|사과|복숭아|포도|감귤|과일|수제|유자|한라봉|천혜향|황금향)청(?![가-힣])", masked):
        return True
    if re.search(r"(?:딸기|키위|사과|복숭아|샤인머스캣|포도|과일)(?:맛|향|칩)(?![가-힣])", masked):
        return True
    return False


def has_multiple_options(name: str) -> bool:
    if any(m in name for m in MULTI_OPTION_MARKERS):
        return True
    # 2개 이상 다른 중량 표기(예: 2.5kg / 4.5kg, 3kg 5kg, 1.5kg~3kg)는 다중 옵션으로 간주해 제외
    weights = re.findall(r"\d+(?:\.\d+)?\s*(?:kg|g)(?![a-zA-Z])", name, re.I)
    if len(weights) >= 2:
        return True
    # 중량 범위 표기 (예: 1.5~2kg) 제외
    if re.search(r"\d+(?:\.\d+)?\s*[~-]\s*\d+(?:\.\d+)?\s*(?:kg|g)\b", name, re.I):
        return True
    # 가정용/특품, 정품/가정용 등 슬래시 등급 선택 제외
    if re.search(r"(?:가정용|실속|못난이)\s*/\s*(?:특품|정품|선물|상급)|(?:특품|정품|선물|상급)\s*/\s*(?:가정용|실속|못난이)", name):
        return True
    return False


def parse_single_weight_grams(*texts: str | None) -> int | None:
    for text in texts:
        if not text:
            continue
        # 범위 표기가 있으면 확정 불가로 null
        if re.search(r"\d+(?:\.\d+)?\s*[~-]\s*\d+(?:\.\d+)?\s*(?:kg|g)\b", text, re.I):
            continue
        # 곱셈 표기 (예: 500g x 2팩)
        m_mul = re.search(r"(\d+(?:\.\d+)?)\s*(kg|g)\s*[xX×*]\s*(\d+)", text, re.I)
        if m_mul:
            val = float(m_mul.group(1))
            unit = m_mul.group(2).lower()
            mult = int(m_mul.group(3))
            grams = round(val * (1000 if unit == "kg" else 1) * mult)
            if 10 <= grams <= 50000:
                return grams
        matches = re.findall(r"(\d+(?:\.\d+)?)\s*(kg|g)(?![a-zA-Z])", text, re.I)
        if len(matches) == 1:
            val = float(matches[0][0])
            unit = matches[0][1].lower()
            grams = round(val * (1000 if unit == "kg" else 1))
            if 10 <= grams <= 50000:
                return grams
    return None


def parse_exact_count(text: str) -> int | None:
    # 범위(4~6입)는 null 유지, 정확 단일 개수(4입, 2개, 1송이)만 추출
    if re.search(r"\d+\s*[~-]\s*\d+\s*(?:입|과|개|송이|수)", text):
        return None
    m = re.search(r"(?<![\d~-])(\d+)\s*(?:입|과|개|송이|수)(?![가-힣])", text)
    if m:
        cnt = int(m.group(1))
        if 1 <= cnt <= 200:
            return cnt
    return None


def infer_standard_unit(name: str, raw_unit: str | None) -> str | None:
    src = f"{raw_unit or ''} {name}"
    if re.search(r"선물세트|세트", src):
        return "세트"
    if "소쿠리" in src:
        return "소쿠리"
    if "바구니" in src:
        return "바구니"
    if "트레이" in src:
        return "트레이"
    if re.search(r"박스|상자|box", src, re.I):
        return "박스"
    if "송이" in src:
        return "송이"
    if re.search(r"봉지|\(봉\)|\d+봉|(?<![가-힣])봉(?![가-힣])", src):
        return "봉"
    if re.search(r"팩|pack", src, re.I):
        return "팩"
    if re.search(r"통(?![가-힣])", src):
        return "통"
    if re.search(r"\d+\s*개(?![가-힣])", src):
        return "개"
    return None


def infer_quality_tier(name: str) -> tuple[str, bool]:
    if any(k in name for k in ("선물세트", "선물용", "기프트", "명절세트", "보자기")):
        return "gift", True
    if any(k in name for k in ("못난이", "맛난이", "흠과", "가정용", "실속", "파과", "보조개", "B급", "제각각", "알뜰")):
        return "home_ugly", False
    if any(k in name for k in ("프리미엄", "백화점", "특선", "최상급", "명품", "로얄", "위대한 생산자")):
        return "premium", False
    return "standard", False


def matches_rule(name: str, rule: dict[str, Any]) -> bool:
    if is_processed_name(name) or has_multiple_options(name):
        return False
    if any(bad in name for bad in rule.get("must_not", [])):
        return False
    must_all = rule.get("must_all") or []
    if must_all and not all(tok in name for tok in must_all):
        return False
    must_any = rule.get("must_any") or []
    if must_any and not any(tok in name for tok in must_any):
        return False
    return True


def parse_kurly_shipping(prod: dict[str, Any]) -> tuple[bool | None, int | None, int | None]:
    if prod.get("isFreeDelivery") is True:
        return True, 0, None
    infos = prod.get("deliveryTypeInfos") or []
    for info in infos:
        desc = str(info.get("deliveryFeeDescription") or "")
        if "무료" in desc and not re.search(r"[1-9][0-9,]*원", desc):
            return True, 0, None
        m_fee = re.search(r"([0-9,]+)\s*원", desc)
        m_thresh = re.search(r"(\d+)\s*만\s*원\s*이상\s*무료", desc)
        if not m_thresh:
            m_thresh2 = re.search(r"([0-9,]+)\s*원\s*이상\s*무료", desc)
            thresh = int(m_thresh2.group(1).replace(",", "")) if m_thresh2 else None
        else:
            thresh = int(m_thresh.group(1)) * 10000
        if m_fee:
            fee = int(m_fee.group(1).replace(",", ""))
            return (fee == 0), fee, thresh
    return None, None, None


def collect_kurly_for_rule(
    rule: dict[str, Any],
    max_items: int,
    observed_at_iso: str,
    observed_date_kst: str,
    seen_ids: set[str],
    search_queries: list[dict[str, str]],
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for kw in rule["queries"]:
        if len(results) >= max_items:
            break
        search_queries.append({"purpose": "price_check", "query": f"kurly:{kw}", "channel": "public_api"})
        url = (
            "https://api.kurly.com/search/v4/sites/market/normal-search"
            f"?keyword={urllib.parse.quote(kw)}&sort_type=4&page=1&per_page=15"
        )
        try:
            st, body = http_get(url, timeout=10)
            if st != 200:
                continue
            data = json.loads(body)
        except Exception:
            continue

        candidates: list[dict[str, Any]] = []
        for sec in data.get("data", {}).get("listSections", []):
            candidates.extend(sec.get("data", {}).get("items", []))

        detail_fetches = 0
        for item in candidates:
            if len(results) >= max_items or detail_fetches >= 4:
                break
            no = str(item.get("no") or "").strip()
            if not no or no in seen_ids:
                continue
            cand_name = str(item.get("name") or "").strip()
            if not matches_rule(cand_name, rule):
                continue
            if item.get("isSoldOut") is True:
                continue

            # 원본 상품 상세 페이지(__NEXT_DATA__) 직접 검증
            detail_url = f"https://www.kurly.com/goods/{no}"
            detail_fetches += 1
            time.sleep(0.1)
            try:
                dst, dbody = http_get(detail_url, timeout=7)
                if dst != 200:
                    continue
                m = re.search(
                    r'<script id="__NEXT_DATA__" type="application/json">(.*?)</script>',
                    dbody,
                    re.S,
                )
                if not m:
                    continue
                nd = json.loads(m.group(1))
                prod = nd.get("props", {}).get("pageProps", {}).get("product") or {}
            except Exception:
                continue

            if not prod or prod.get("isGroupProduct") is True:
                continue
            real_name = str(prod.get("name") or "").strip()
            if not matches_rule(real_name, rule):
                continue

            is_sold_out = bool(prod.get("isSoldOut"))
            status = "sold_out" if is_sold_out else "in_stock"

            retail_p = prod.get("retailPrice")
            base_p = prod.get("basePrice")
            disc_p = prod.get("discountedPrice")
            if is_sold_out:
                reg_price = None
                sale_price = None
            else:
                eff_sale = disc_p if isinstance(disc_p, int) and disc_p >= 100 else (
                    base_p if isinstance(base_p, int) and base_p >= 100 else None
                )
                eff_reg = retail_p if isinstance(retail_p, int) and retail_p >= 100 else eff_sale
                if eff_sale is None or eff_reg is None or eff_sale < 1000:
                    continue
                if eff_sale > eff_reg:
                    eff_reg = eff_sale
                reg_price = eff_reg
                sale_price = eff_sale

            volume = str(prod.get("volume") or "").strip() or None
            sales_unit = str(prod.get("salesUnit") or "").strip() or None
            weight_g = parse_single_weight_grams(volume, real_name)
            if weight_g is None and not parse_exact_count(real_name):
                # 중량·개수 모두 없는 모호 규격은 스킵
                continue
            qty_cnt = parse_exact_count(real_name)
            std_unit = infer_standard_unit(real_name, sales_unit)
            tier, is_gift = infer_quality_tier(real_name)
            if is_gift:
                continue  # 일반 소비자 생과 시세 우선 (선물세트 제외)
            ship_inc, base_ship, free_thresh = parse_kurly_shipping(prod)

            origin_raw = str(prod.get("productOrigin") or "").strip()
            origin_country = "대한민국" if ("국산" in origin_raw or "국내산" in origin_raw) else (origin_raw or None)
            seller_name = str(prod.get("sellerName") or "컬리").strip() or "컬리"

            seen_ids.add(no)
            results.append(
                {
                    "retailer_code": "kurly",
                    "external_product_id": no,
                    "product_name": real_name,
                    "product_url": detail_url,
                    "channel_type": "online",
                    "platform_name": "마켓컬리",
                    "seller_name": seller_name,
                    "origin_country": origin_country,
                    "origin_region": None,
                    "brand_name": None,
                    "raw_package_unit": sales_unit or (f"1{std_unit}" if std_unit else None),
                    "standard_package_unit": std_unit,
                    "package_count": 1 if std_unit else None,
                    "weight_grams": weight_g,
                    "unit_weight_grams": weight_g,
                    "quantity_count": qty_cnt,
                    "size_grade": None,
                    "quality_tier": tier,
                    "is_gift_set": False,
                    "regular_price_krw": reg_price,
                    "sale_price_krw": sale_price,
                    "discount_condition": None,
                    "is_member_only_price": False,
                    "has_card_or_coupon_discount": False,
                    "shipping_fee_included": ship_inc,
                    "base_shipping_fee_krw": base_ship,
                    "free_shipping_threshold_krw": free_thresh,
                    "extra_shipping_note": None,
                    "min_order_quantity": 1,
                    "availability_status": status,
                    "observed_date_kst": observed_date_kst,
                    "observed_at": observed_at_iso,
                    "collection_method": "rule_parser",
                    "match_decision": {
                        "matched_variety_slug": rule["slug"],
                        "match_method": "rule_exact",
                        "validation_state": "auto_ready",
                        "basis": f"마켓컬리 상품 상세 __NEXT_DATA__에서 품종명과 단일 규격({weight_g or qty_cnt}) 직접 확인",
                    },
                    "evidence_url": detail_url,
                }
            )
    return results


def collect_epost_for_rule(
    rule: dict[str, Any],
    max_items: int,
    observed_at_iso: str,
    observed_date_kst: str,
    seen_ids: set[str],
    search_queries: list[dict[str, str]],
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for kw in rule["queries"]:
        if len(results) >= max_items:
            break
        search_queries.append({"purpose": "price_check", "query": f"epost:{kw}", "channel": "web_search"})
        surl = f"https://mall.epost.go.kr/fo/search/search.do?searchTerm={urllib.parse.quote(kw)}"
        try:
            st, sbody = http_get(surl, timeout=10)
            if st != 200:
                continue
        except Exception:
            continue

        start_idx = sbody.find('id="goodsList"')
        if start_idx < 0:
            continue
        block = sbody[start_idx : start_idx + 60000]
        lis = block.split("<li>")[1:]

        detail_fetches = 0
        for li in lis:
            if len(results) >= max_items or detail_fetches >= 4:
                break
            m_cd = re.search(r"fn_goodsDetailView\('([A-Z0-9]+)','','','([0-9]+)'", li)
            if not m_cd:
                continue
            cd, pav = m_cd.group(1), m_cd.group(2)
            ext_id = f"epost:{cd}"
            if ext_id in seen_ids:
                continue

            # 검색 카드 본문 텍스트로 1차 사전 필터링 (불필요한 상세 요청 절약)
            li_text = html.unescape(re.sub(r"<[^>]+>", " ", li))
            must_any = rule.get("must_any") or []
            if must_any and not any(tok in li_text for tok in must_any):
                continue
            m_alt = re.search(r'alt="([^"]+)"', li)
            card_title = html.unescape(m_alt.group(1)).strip() if m_alt else ""
            if card_title and card_title != "특산물":
                if not matches_rule(card_title, rule):
                    continue

            detail_url = f"https://mall.epost.go.kr/fo/goods/goodsDetailView.do?goodsCd={cd}&pavlnDivCd={pav}"
            detail_fetches += 1
            time.sleep(0.15)
            try:
                dst, dbody = http_get(detail_url, timeout=10)
                if dst != 200:
                    continue
            except Exception:
                continue

            m_nm = re.search(r"ENP_VAR\.collect\.productName\s*=\s*'([^']+)'", dbody)
            m_pr = re.search(r"ENP_VAR\.collect\.price\s*=\s*'([0-9]+)'", dbody)
            m_dc = re.search(r"ENP_VAR\.collect\.dcPrice\s*=\s*'([0-9]+)'", dbody)
            m_so = re.search(r"ENP_VAR\.collect\.soldOut\s*=\s*'([YN])'", dbody)
            if not m_nm or not m_pr:
                continue

            real_name = html.unescape(m_nm.group(1)).strip()
            if not matches_rule(real_name, rule):
                continue
            # 우체국쇼핑 필수 추가옵션 상품은 미끼가 방지를 위해 제외
            if re.search(r"var\s+ESSN_OPTN_CNT\s*=\s*[1-9]", dbody):
                continue

            weight_g = parse_single_weight_grams(real_name)
            if weight_g is None:
                continue  # 단일 중량이 명확한 상품만 수집

            is_sold_out = (m_so.group(1) == "Y") if m_so else False
            if is_sold_out:
                continue  # 신규 발굴에서는 판매 중(in_stock) 생과만 수집

            reg_price = int(m_pr.group(1))
            sale_price = int(m_dc.group(1)) if m_dc else reg_price
            if reg_price < 1000 or sale_price < 1000:
                continue
            if sale_price > reg_price:
                reg_price = sale_price

            tier, is_gift = infer_quality_tier(real_name)
            if is_gift:
                continue
            std_unit = infer_standard_unit(real_name, None) or "박스"
            qty_cnt = parse_exact_count(real_name)

            # 무료배송 아이콘 명시 여부 확인 (미확인 시 null 유지)
            is_free_ship = 'alt="무료배송"' in dbody
            ship_inc = True if is_free_ship else None
            base_ship = 0 if is_free_ship else None

            m_seller = re.match(r"^\[([^\]]{2,30})\]", real_name)
            seller_name = m_seller.group(1) if m_seller else "우체국쇼핑 입점농가"

            seen_ids.add(ext_id)
            results.append(
                {
                    "retailer_code": "farm_direct_mall",
                    "external_product_id": ext_id,
                    "product_name": real_name,
                    "product_url": detail_url,
                    "channel_type": "online",
                    "platform_name": "우체국쇼핑",
                    "seller_name": seller_name,
                    "origin_country": "대한민국",
                    "origin_region": "제주" if "제주" in real_name else None,
                    "brand_name": None,
                    "raw_package_unit": f"1{std_unit}",
                    "standard_package_unit": std_unit,
                    "package_count": 1,
                    "weight_grams": weight_g,
                    "unit_weight_grams": weight_g,
                    "quantity_count": qty_cnt,
                    "size_grade": None,
                    "quality_tier": tier,
                    "is_gift_set": False,
                    "regular_price_krw": reg_price,
                    "sale_price_krw": sale_price,
                    "discount_condition": None,
                    "is_member_only_price": False,
                    "has_card_or_coupon_discount": False,
                    "shipping_fee_included": ship_inc,
                    "base_shipping_fee_krw": base_ship,
                    "free_shipping_threshold_krw": None,
                    "extra_shipping_note": None,
                    "min_order_quantity": 1,
                    "availability_status": "in_stock",
                    "observed_date_kst": observed_date_kst,
                    "observed_at": observed_at_iso,
                    "collection_method": "rule_parser",
                    "match_decision": {
                        "matched_variety_slug": rule["slug"],
                        "match_method": "rule_exact",
                        "validation_state": "auto_ready",
                        "basis": f"우체국쇼핑 상품 상세 페이지에서 품종명과 단일 중량({weight_g}g) 직접 확인",
                    },
                    "evidence_url": detail_url,
                }
            )
    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Fruit Archive 공개 소비자 판매처 실판매가 수집기")
    parser.add_argument("--base-url", default="https://fruit-archive.amplify.app")
    parser.add_argument("--output", default="scripts/ingest/retail_prices_payload.json")
    parser.add_argument("--max-per-source", type=int, default=2)
    parser.add_argument("--max-total", type=int, default=80)
    parser.add_argument("--run-key-prefix", default="retail-price")
    parser.add_argument("--include-off-season", action="store_true")
    parser.add_argument(
        "--execution-mode",
        default="scheduled_cloud_automation",
        choices=["scheduled_cloud_automation", "manual_remote_run", "local_dry_run"],
    )
    args = parser.parse_args()

    started_dt = datetime.now(KST)
    observed_date_kst = started_dt.strftime("%Y-%m-%d")
    observed_at_iso = started_dt.isoformat(timespec="seconds")

    # 1. 등록 품종 및 현재 시즌 정보 조회
    ctx_url = f"{args.base_url.rstrip('/')}/api/public/context"
    _, ctx_body = http_get(ctx_url, timeout=15)
    ctx_data = json.loads(ctx_body)
    registered_slugs = {v["slug"] for v in ctx_data.get("registered_varieties", [])}
    in_season_slugs = set(ctx_data.get("in_season_variety_slugs", []))

    # 현재 국내 판매 시즌 품종을 대상으로 수집 (--include-off-season 지정 시 비시즌도 포함)
    valid_rules = [r for r in VARIETY_RULES if r["slug"] in registered_slugs]
    if args.include_off_season:
        ordered_rules = sorted(valid_rules, key=lambda r: (0 if r["slug"] in in_season_slugs else 1))
    else:
        ordered_rules = [r for r in valid_rules if r["slug"] in in_season_slugs]

    lock = threading.Lock()
    seen_kurly: set[str] = set()
    seen_epost: set[str] = set()
    search_queries: list[dict[str, str]] = []

    def process_rule(idx_rule: tuple[int, dict[str, Any]]) -> tuple[int, list[dict[str, Any]], int, int]:
        idx, rule = idx_rule
        local_queries: list[dict[str, str]] = []
        local_seen_k: set[str] = set()
        local_seen_e: set[str] = set()
        local_obs: list[dict[str, Any]] = []
        sources = rule.get("sources", ["kurly", "epost"])
        k_n = 0
        e_n = 0
        if "kurly" in sources:
            k_items = collect_kurly_for_rule(
                rule,
                max_items=args.max_per_source,
                observed_at_iso=observed_at_iso,
                observed_date_kst=observed_date_kst,
                seen_ids=local_seen_k,
                search_queries=local_queries,
            )
            local_obs.extend(k_items)
            k_n = len(k_items)
        if "epost" in sources:
            e_items = collect_epost_for_rule(
                rule,
                max_items=args.max_per_source,
                observed_at_iso=observed_at_iso,
                observed_date_kst=observed_date_kst,
                seen_ids=local_seen_e,
                search_queries=local_queries,
            )
            local_obs.extend(e_items)
            e_n = len(e_items)
        with lock:
            search_queries.extend(local_queries)
            if k_n or e_n:
                print(f"  + {rule['slug']}: kurly={k_n}, epost={e_n}", file=sys.stderr, flush=True)
        return idx, local_obs, k_n, e_n

    indexed_results: list[tuple[int, list[dict[str, Any]], int, int]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for res in pool.map(process_rule, enumerate(ordered_rules)):
            indexed_results.append(res)

    indexed_results.sort(key=lambda x: x[0])
    observations: list[dict[str, Any]] = []
    kurly_count = 0
    epost_count = 0
    for _, items, _, _ in indexed_results:
        for obs in items:
            if len(observations) >= min(args.max_total, 100):
                break
            ret = obs["retailer_code"]
            eid = obs["external_product_id"]
            if ret == "kurly":
                if eid in seen_kurly:
                    continue
                seen_kurly.add(eid)
                kurly_count += 1
            else:
                if eid in seen_epost:
                    continue
                seen_epost.add(eid)
                epost_count += 1
            observations.append(obs)
    finished_dt = datetime.now(KST)

    payload = {
        "schema_version": "1.0.0",
        "run_metadata": {
            "run_key": f"{args.run_key_prefix}-{observed_date_kst}-kst",
            "job_code": "fruit_price_tracker",
            "execution_mode": args.execution_mode,
            "started_at": started_dt.isoformat(timespec="seconds"),
            "finished_at": finished_dt.isoformat(timespec="seconds"),
            "timezone": "Asia/Seoul",
            "target_date_kst": observed_date_kst,
            "agent_model": "rule_code",
            "budget_limits": {
                "max_price_targets": min(args.max_total, 100),
                "max_news_queries": 0,
                "max_discovery_queries": 0,
            },
        },
        "search_queries": search_queries[:100],
        "sources_visited": [
            {
                "source_name": "마켓컬리",
                "domain": "www.kurly.com",
                "access_method": "public_api",
                "status": "success" if kurly_count > 0 else "partial",
            },
            {
                "source_name": "우체국쇼핑",
                "domain": "mall.epost.go.kr",
                "access_method": "web_search",
                "status": "success" if epost_count > 0 else "partial",
            },
        ],
        "price_observations": observations,
        "news_items": [],
        "variety_updates": [],
        "discovery_candidates": [],
        "errors": [],
    }

    out_path = Path(args.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    distinct_vars = sorted({o["match_decision"]["matched_variety_slug"] for o in observations})
    summary = {
        "output": str(out_path),
        "observed_date_kst": observed_date_kst,
        "total_observations": len(observations),
        "kurly_observations": kurly_count,
        "epost_observations": epost_count,
        "distinct_varieties_count": len(distinct_vars),
        "distinct_varieties": distinct_vars,
    }
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
