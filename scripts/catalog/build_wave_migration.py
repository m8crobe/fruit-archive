"""
Fruit Archive — 단계별(Wave) 과일 카탈로그 검증·다중 후보 사진 선별(5~8장 중 최적 1장)·멱등성 SQL 마이그레이션 생성기

원칙:
1. 모든 품종은 실제 검증된 출처(Wikipedia/Wikidata API, 농사로/농진청, NARO, USDA GRIN, 공식 브랜드)를 보유해야 한다.
2. 실물 이미지는 품종당 5~8장의 Wikimedia Commons 오픈 라이선스 후보를 조회한 뒤,
   - 저작권 검증(Public domain, CC0, CC BY, CC BY-SA) + JPEG/PNG 검증 + 전역 중복 방지
   - 먹음직스러운 스튜디오·단면·깨끗한 배경·고해상도·가로 구도 점수화
   - 마트 진열대·비닐포장·나뭇가지·꽃·손·흐린 사진 감점
   기준으로 가장 예쁘고 심플한 1장을 자동 선별해 640px 썸네일로 저장하고 저작자·라이선스를 source_evidence에 기록한다.
3. 생성되는 SQL 마이그레이션은 100% 멱등성을 보장한다.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[2]
IMAGES_DIR = ROOT_DIR / "public" / "images" / "varieties"
MIGRATIONS_DIR = ROOT_DIR / "migrations"
REPORTS_DIR = ROOT_DIR / "scripts" / "catalog" / "reports"
USED_IMAGES_FILE = ROOT_DIR / "scripts" / "catalog" / "used_commons_files.json"

USER_AGENT = "FruitArchiveCatalogVerifier/1.1 (https://github.com/m8crobe/fruit-archive; educational-portfolio)"

ALLOWED_LICENSES = (
    "public domain",
    "pd-",
    "pd ",
    "cc0",
    "cc by",
    "cc-by",
    "attribution",
    "gfdl",
)

BLOCKED_LICENSE_TERMS = (
    "non-free",
    "fair use",
    "all rights reserved",
    "nc",
    "nd",
    "copyrighted",
    "unknown",
)

BAD_IMAGE_TITLE_TERMS = (
    "flag", "map", "logo", "icon", "diagram", "chart", "stamp", "coat of arms",
    "painting", "drawing", "illustration", "sketch", "herbarium", "blossom", "flower",
    "leaf", "leaves", "seedling", "label", "distribution", "wiki", "portrait",
    "building", "person", "statue", "bottle", "juice", "jam", "cake", "pie",
    "cocktail", "ice cream", "candy", "tree", "orchard", "bark", "trunk",
    "supermarket", "grocery", "shelf", "crate", "box", "plastic", "package",
    "price", "stall", "vendor", "truck", "sign", "rotten", "disease", "pest",
    "insect", "mold", "damaged", "dried", "powder", "syrup", "wine", "cider",
    "mountain", "mount ", "mt ", "volcano", "glacier", "national park", "aerial",
    "landscape", "sky", "cloud", "river", "lake", "bridge", "church", "station",
    "street", "city", "town", "ship", "boat", "train", "car ", "aircraft",
    "bird", "butterfly", "moth", "cat ", "dog ", "horse", "coin", "medal",
    "book", "album", "singer", "actor", "concert", "castle", "palace", "flag",
    "person", "man ", "woman ", "people", "crowd", "school", "university", "hotel",
)

REQUIRED_FRUIT_METADATA_TERMS = (
    "fruit", "apple", "malus", "pear", "pyrus", "peach", "nectarine", "plum",
    "apricot", "prunus", "jujube", "ziziphus", "persimmon", "diospyros", "quince",
    "pseudocydonia", "strawberry", "fragaria", "blueberry", "vaccinium", "cherry",
    "raspberry", "blackberry", "rubus", "kiwi", "actinidia", "grape", "vitis",
    "fig", "ficus", "mulberry", "morus", "citrus", "mandarin", "tangerine",
    "satsuma", "dekopon", "setoka", "orange", "lemon", "grapefruit", "pomelo",
    "lime", "yuzu", "kumquat", "watermelon", "citrullus", "melon", "cucumis",
    "cantaloupe", "honeydew", "pomegranate", "punica", "aronia", "cranberry",
    "loquat", "eriobotrya", "mango", "mangifera", "banana", "musa", "pineapple",
    "ananas", "avocado", "persea", "dragon", "pitaya", "selenicereus", "hylocereus",
    "lychee", "litchi", "rambutan", "nephelium", "mangosteen", "garcinia", "durian",
    "durio", "passion", "passiflora", "guava", "psidium", "papaya", "carica",
    "coconut", "cocos", "carambola", "starfruit", "averrhoa", "jackfruit", "artocarpus",
    "berry", "cultivar", "pomology", "makuwa", "chamoe", "kaki", "persica",
)

GOOD_AESTHETIC_TERMS = (
    "white", "isolated", "cross section", "cross-section", "halved", "half",
    "cut", "slice", "sliced", "studio", "fresh", "ripe", "macro", "close",
    "closeup", "still life", "bowl", "plate", "clean", "fruit", "whole",
)

PENALTY_AESTHETIC_TERMS = (
    "market", "shop", "store", "stand", "display", "pile", "heap", "basket",
    "bag", "hand", "holding", "branch", "twig", "garden", "farm", "field",
    "harvest", "unripe", "greenhouse", "museum", "exhibition", "festival",
    "old", "vintage", "190", "189", "191", "192", "plate ", "fig.", "figure",
)


def http_get_json(url: str, timeout: int = 20) -> dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def strip_html(text: str) -> str:
    clean = re.sub(r"<[^>]+>", "", text or "")
    return re.sub(r"\s+", " ", html.unescape(clean)).strip()


def is_license_allowed(license_name: str, usage_terms: str = "") -> bool:
    combined = f"{license_name} {usage_terms}".lower().strip()
    if not combined:
        return False
    if any(b in combined for b in BLOCKED_LICENSE_TERMS):
        return False
    return any(a in combined for a in ALLOWED_LICENSES)


def is_good_photo_filename(filename: str) -> bool:
    low = filename.lower()
    if not (low.endswith(".jpg") or low.endswith(".jpeg") or low.endswith(".png")):
        return False
    return not any(term in low for term in BAD_IMAGE_TITLE_TERMS)


def score_candidate_photo(info: dict[str, Any], preferred_tokens: list[str]) -> float:
    """후보 사진의 심미성·배경 깔끔함·해상도·가로 비율·품종 일치도를 점수화한다."""
    title_low = info.get("title", "").lower()
    desc_low = info.get("description", "").lower()
    cats_low = info.get("categories", "").lower()
    combined = f"{title_low} {desc_low} {cats_low}"

    score = 50.0
    w = int(info.get("width") or 0)
    h = int(info.get("height") or 0)

    # 1. 가로 구도 & 카드 비율 적합성 (height=192~240 카드에 가장 예쁘게 들어가는 4:3 ~ 16:10 선호)
    if w > 0 and h > 0:
        ratio = w / h
        if 1.2 <= ratio <= 1.75:
            score += 18.0
        elif 1.0 <= ratio < 1.2 or 1.75 < ratio <= 2.1:
            score += 8.0
        elif ratio < 0.8:
            score -= 14.0  # 지나치게 세로로 긴 사진 감점

    # 2. 해상도 (선명한 사진 우대, 저해상도 감점)
    if w >= 1200 and h >= 800:
        score += 14.0
    elif w >= 800 and h >= 550:
        score += 8.0
    elif w < 500 or h < 350:
        score -= 22.0

    # 3. 심플한 배경·단면·스튜디오 먹음직스러운 구도 가점
    for term in GOOD_AESTHETIC_TERMS:
        if term in combined:
            if term in ("white", "isolated", "cross section", "cross-section", "halved", "studio"):
                score += 12.0
            else:
                score += 4.5

    # 4. Wikimedia Commons Featured / Quality Image 배지 보유 시 대폭 가점
    if "featured pictures" in cats_low or "quality images" in cats_low:
        score += 22.0

    # 5. 어수선한 시장·가지·손·옛날 그림 감점
    for term in PENALTY_AESTHETIC_TERMS:
        if term in combined:
            score -= 10.0

    # 6. 품종명 키워드 직접 일치 가점
    for tok in preferred_tokens:
        if tok and tok.lower() in title_low:
            score += 10.0

    return round(score, 1)


def batch_fetch_wiki_pages(lang: str, titles: list[str]) -> dict[str, dict[str, Any]]:
    results: dict[str, dict[str, Any]] = {}
    unique_titles = list(dict.fromkeys(t for t in titles if t))
    for i in range(0, len(unique_titles), 35):
        chunk = unique_titles[i : i + 35]
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "format": "json",
                "redirects": "1",
                "titles": "|".join(chunk),
                "prop": "info|pageimages",
                "inprop": "url",
                "piprop": "name|original",
                "pilicense": "free",
            }
        )
        url = f"https://{lang}.wikipedia.org/w/api.php?{params}"
        try:
            data = http_get_json(url)
        except Exception as exc:
            print(f"[WARN] {lang}.wikipedia 배치 조회 오류: {exc}", file=sys.stderr)
            continue

        norm_map = {n["from"]: n["to"] for n in data.get("query", {}).get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in data.get("query", {}).get("redirects", [])}
        pages_by_title: dict[str, dict[str, Any]] = {}
        for p in data.get("query", {}).get("pages", {}).values():
            if "missing" in p:
                continue
            pages_by_title[p.get("title", "")] = {
                "title": p.get("title"),
                "fullurl": p.get("fullurl"),
                "pageimage": p.get("pageimage"),
            }

        for orig in chunk:
            cur = norm_map.get(orig, orig)
            cur = redir_map.get(cur, cur)
            if cur in pages_by_title:
                results[orig] = pages_by_title[cur]
        time.sleep(0.2)
    return results


def search_commons_candidates(query: str, limit: int = 6) -> list[str]:
    """Wikimedia Commons에서 품종별 5~8개 후보 사진 파일명을 검색한다."""
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "list": "search",
            "srnamespace": "6",
            "srlimit": str(limit),
            "srsearch": query,
        }
    )
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    try:
        data = http_get_json(url, timeout=15)
    except Exception:
        return []
    hits = []
    for hit in data.get("query", {}).get("search", []):
        title = str(hit.get("title", ""))
        if is_good_photo_filename(title):
            hits.append(title)
    return hits


def batch_fetch_commons_imageinfo(file_names: list[str]) -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    clean_files = []
    for f in file_names:
        if not f:
            continue
        clean_files.append(f if f.startswith("File:") else f"File:{f}")
    unique_files = list(dict.fromkeys(clean_files))

    for i in range(0, len(unique_files), 28):
        chunk = unique_files[i : i + 28]
        params = urllib.parse.urlencode(
            {
                "action": "query",
                "format": "json",
                "redirects": "1",
                "titles": "|".join(chunk),
                "prop": "imageinfo",
                "iiprop": "url|extmetadata|mime|size",
                "iiurlwidth": "640",
            }
        )
        url = f"https://commons.wikimedia.org/w/api.php?{params}"
        try:
            data = http_get_json(url)
        except Exception as exc:
            print(f"[WARN] Commons imageinfo 오류: {exc}", file=sys.stderr)
            continue

        norm_map = {n["from"]: n["to"] for n in data.get("query", {}).get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in data.get("query", {}).get("redirects", [])}
        info_by_title: dict[str, dict[str, Any]] = {}

        for p in data.get("query", {}).get("pages", {}).values():
            if "missing" in p:
                continue
            ii_list = p.get("imageinfo") or []
            if not ii_list:
                continue
            ii = ii_list[0]
            mime = ii.get("mime", "")
            if mime not in ("image/jpeg", "image/png"):
                continue
            meta = ii.get("extmetadata") or {}
            lic = strip_html((meta.get("LicenseShortName") or {}).get("value", ""))
            usage = strip_html((meta.get("UsageTerms") or {}).get("value", ""))
            artist = strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or "Wikimedia Commons contributor"
            desc = strip_html((meta.get("ImageDescription") or {}).get("value", ""))[:220]
            cats = strip_html((meta.get("Categories") or {}).get("value", ""))[:300]
            if not is_license_allowed(lic, usage):
                continue
            # 비과일 동명이의어 사진(예: Mount Rainier 산 풍경 등) 원천 차단
            meta_blob = f"{p.get('title', '')} {desc} {cats}".lower()
            if any(b in meta_blob for b in ("mountain", "mount rainier", "volcano", "glacier", "national park", "aerial view", "skyline", "locomotive", "warship", "portrait of", "coat of arms")):
                continue
            if not any(ft in meta_blob for ft in REQUIRED_FRUIT_METADATA_TERMS):
                continue
            info_by_title[p.get("title", "")] = {
                "title": p.get("title"),
                "descriptionurl": ii.get("descriptionurl"),
                "thumburl": ii.get("thumburl") or ii.get("url"),
                "mime": mime,
                "license": lic or usage,
                "author": artist,
                "description": desc,
                "categories": cats,
                "width": ii.get("width", 0),
                "height": ii.get("height", 0),
            }

        for orig in chunk:
            cur = norm_map.get(orig, orig)
            cur = redir_map.get(cur, cur)
            if cur in info_by_title:
                out[orig] = info_by_title[cur]
                out[orig.removeprefix("File:")] = info_by_title[cur]
        time.sleep(0.22)
    return out


def download_verified_image(thumb_url: str, dest: Path, force_overwrite: bool = False) -> bool:
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    if not force_overwrite and dest.exists() and dest.stat().st_size > 4000:
        return True
    req = urllib.request.Request(thumb_url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            blob = resp.read()
    except Exception as exc:
        print(f"[WARN] 이미지 다운로드 실패 {dest.name}: {exc}", file=sys.stderr)
        return False

    if len(blob) < 3500:
        return False
    is_jpg = blob[:3] == b"\xff\xd8\xff"
    is_png = blob[:8] == b"\x89PNG\r\n\x1a\n"
    if not (is_jpg or is_png):
        return False
    dest.write_bytes(blob)
    return True


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + str(val).replace("'", "''") + "'"


def sql_num(val: int | float | None) -> str:
    return "NULL" if val is None else str(val)


def sql_bool(val: bool | None) -> str:
    if val is None:
        return "NULL"
    return "true" if val else "false"


def sql_text_array(items: list[str] | None) -> str:
    if not items:
        return "'{}'::text[]"
    return f"ARRAY[{', '.join(sql_str(x) for x in items)}]::text[]"


def sql_int_array(items: list[int] | None) -> str:
    if not items:
        return "'{}'::smallint[]"
    return f"ARRAY[{', '.join(str(int(x)) for x in items)}]::smallint[]"


def verify_and_build(
    wave_path: Path,
    migration_name: str,
    skip_download: bool = False,
    refresh_images: bool = False,
) -> dict[str, Any]:
    wave = json.loads(wave_path.read_text(encoding="utf-8"))
    categories: list[dict[str, Any]] = wave.get("categories", [])
    brands: list[dict[str, Any]] = wave.get("brands", [])
    varieties: list[dict[str, Any]] = wave.get("varieties", [])

    # 1. Wikipedia 배치 검증 (en_wiki, ko_wiki)
    en_titles = [v.get("en_wiki") for v in varieties if v.get("en_wiki")]
    ko_titles = [v.get("ko_wiki") for v in varieties if v.get("ko_wiki")]
    en_pages = batch_fetch_wiki_pages("en", en_titles)
    ko_pages = batch_fetch_wiki_pages("ko", ko_titles)

    # 2. 품종당 4~8개 다중 이미지 후보 수집 (품종 일치 검색어 + 품종 고유 Wikipedia pageimage)
    candidate_lists: dict[str, list[str]] = {}
    all_candidate_files: list[str] = []

    for v in varieties:
        slug = v["slug"]
        if v.get("skip_image"):
            continue
        cands: list[str] = []

        if v.get("commons_file"):
            cands.append(v["commons_file"])

        # 품종 고유 Wikipedia 문서인 경우 pageimage 후보 포함 + 해당 품종명으로 5개 추가 검색
        if v.get("use_wiki_image", True):
            en_info = en_pages.get(v.get("en_wiki") or "")
            if en_info and en_info.get("pageimage") and is_good_photo_filename(en_info["pageimage"]):
                cands.append(f"File:{en_info['pageimage']}")
            ko_info = ko_pages.get(v.get("ko_wiki") or "")
            if ko_info and ko_info.get("pageimage") and is_good_photo_filename(ko_info["pageimage"]):
                cands.append(f"File:{ko_info['pageimage']}")

            # 품종 고유 영문명으로 5장 이상 후보 검색해 더 깔끔하고 먹음직스러운 사진 탐색
            auto_q = v.get("commons_query") or (
                v.get("en_wiki").replace(" (apple)", " apple").replace(" (grape)", " grape").replace(" (kiwifruit)", " kiwi")
                if v.get("en_wiki")
                else None
            )
            if auto_q:
                cands.extend(search_commons_candidates(auto_q, limit=6))
                time.sleep(0.12)
        elif v.get("commons_query"):
            cands.extend(search_commons_candidates(v["commons_query"], limit=6))
            time.sleep(0.12)

        deduped = list(dict.fromkeys(cands))
        if deduped:
            candidate_lists[slug] = deduped
            all_candidate_files.extend(deduped)

    # 3. 모든 후보의 라이선스·해상도·비율·배경 설명 일괄 검증 및 최상위 1장 선별
    commons_meta = batch_fetch_commons_imageinfo(all_candidate_files)
    used_global: dict[str, str] = (
        json.loads(USED_IMAGES_FILE.read_text(encoding="utf-8"))
        if USED_IMAGES_FILE.exists()
        else {}
    )
    if refresh_images:
        # 현재 Wave 품종들의 기존 배정만 해제하고 최상위 사진으로 재선별
        wave_slugs = {v["slug"] for v in varieties}
        used_global = {k: owner for k, owner in used_global.items() if owner not in wave_slugs}

    verified_images: dict[str, dict[str, Any]] = {}
    image_failures: list[dict[str, Any]] = []

    for v in varieties:
        slug = v["slug"]
        cands = candidate_lists.get(slug, [])
        if not cands:
            continue

        pref_tokens = [
            t
            for t in re.split(r"[\s/(),-]+", f"{v.get('official_cultivar_name') or ''} {v.get('name_en') or ''}")
            if len(t) >= 3
        ]

        scored: list[tuple[float, dict[str, Any]]] = []
        for fname in cands:
            info = commons_meta.get(fname) or commons_meta.get(fname.removeprefix("File:"))
            if not info:
                continue
            canonical_title = info["title"]
            prev_owner = used_global.get(canonical_title)
            if prev_owner and prev_owner != slug:
                continue
            sc = score_candidate_photo(info, pref_tokens)
            scored.append((sc, info))

        scored.sort(key=lambda pair: pair[0], reverse=True)
        chosen = None
        for sc, info in scored:
            ext = ".png" if info["mime"] == "image/png" else ".jpg"
            dest = IMAGES_DIR / f"{slug}{ext}"
            ok = True if skip_download else download_verified_image(info["thumburl"], dest, force_overwrite=refresh_images)
            if ok:
                used_global[info["title"]] = slug
                chosen = {
                    "public_path": f"/images/varieties/{slug}{ext}",
                    "commons_url": info["descriptionurl"],
                    "author": info["author"],
                    "license": info["license"],
                    "file": info["title"],
                    "score": sc,
                    "candidates_evaluated": len(scored),
                }
                break
            time.sleep(0.1)

        if chosen:
            verified_images[slug] = chosen
        else:
            image_failures.append({"slug": slug, "tried": len(cands), "reason": "no_valid_open_photo"})

    USED_IMAGES_FILE.parent.mkdir(parents=True, exist_ok=True)
    USED_IMAGES_FILE.write_text(json.dumps(used_global, ensure_ascii=False, indent=2), encoding="utf-8")

    # 4. 멱등성 SQL 마이그레이션 생성
    lines: list[str] = [
        f"-- Fruit Archive 초기 대량 구축 마이그레이션: {wave.get('wave_title', migration_name)}",
        f"-- 생성 기준: {wave_path.name} (카테고리 {len(categories)}종, 브랜드 {len(brands)}종, 품종 {len(varieties)}종, 다중후보 선별 실사 {len(verified_images)}종)",
        "",
        "insert into public.data_sources (source_code, name, source_type, base_url, license_type, robots_policy_note, is_active) values",
        "  ('wikipedia_ko_en', 'Wikipedia / Wikidata (오픈 백과·품종 데이터베이스)', 'overseas_db', 'https://www.wikipedia.org', 'CC BY-SA 4.0 / CC0', 'MediaWiki 공식 API 기반 사실·교배·원산지 교차 검증', true),",
        "  ('usda_grin', 'USDA ARS GRIN-Global (미국 농무부 유전자원 DB)', 'overseas_db', 'https://npgsweb.ars-grin.gov', 'US Public Domain', '미국 연방 농무부 공개 품종·육종 데이터베이스', true),",
        "  ('naro_jp', '일본 NARO 농연기구 품종 데이터베이스', 'overseas_db', 'https://www.naro.go.jp', '공식 공공 자료', '일본 육성 국내 유통 품종 공식 출처', true),",
        "  ('nihhs_rda', '농촌진흥청 국립원예특작과학원 품종 정보', 'gov_api', 'https://www.nihhs.go.kr', '공공누리 / 공공 자료', '국산 과수 신품종 육종기관 공식 자료', true)",
        "on conflict (source_code) do nothing;",
        "",
    ]

    if categories:
        lines.append("-- 1. 과일 종류(fruit_categories) 확장")
        lines.append("insert into public.fruit_categories (slug, name_ko, name_en, scientific_genus, description_ko) values")
        lines.append(
            ",\n".join(
                f"  ({sql_str(c['slug'])}, {sql_str(c['name_ko'])}, {sql_str(c.get('name_en'))}, "
                f"{sql_str(c.get('scientific_genus'))}, {sql_str(c.get('description_ko'))})"
                for c in categories
            )
        )
        lines.append("on conflict (slug) do nothing;")
        lines.append("")

    if brands:
        lines.append("-- 2. 공식 유통 브랜드(brands) 확장")
        lines.append("insert into public.brands (slug, name_ko, name_en, owner_company, country, official_url) values")
        lines.append(
            ",\n".join(
                f"  ({sql_str(b['slug'])}, {sql_str(b['name_ko'])}, {sql_str(b.get('name_en'))}, "
                f"{sql_str(b.get('owner_company'))}, {sql_str(b.get('country'))}, {sql_str(b.get('official_url'))})"
                for b in brands
            )
        )
        lines.append("on conflict (slug) do nothing;")
        lines.append("")

    lines.append("-- 3. 검증 품종(fruit_varieties) 멱등성 적재")
    missing_sources: list[str] = []
    for v in varieties:
        slug = v["slug"]
        img = verified_images.get(slug)
        hero_path = img["public_path"] if img else None
        brand_sub = (
            f"(select id from public.brands where slug = {sql_str(v['brand_slug'])})"
            if v.get("brand_slug")
            else "NULL"
        )
        lines.append(
            "insert into public.fruit_varieties ("
            "category_id, brand_id, slug, official_cultivar_name, name_ko, name_en, "
            "developer_country, breeder_org, cultivation_countries, developed_year, "
            "is_korea_distributed, korea_launch_status, korea_first_release_date, "
            "appearance_color, avg_weight_g, brix_min, brix_max, acidity_note, aroma_note, texture_note, "
            "ripening_required, storage_guide, diff_from_common, hero_image_path, hero_image_is_ai_generated, publish_status"
            ") values ("
            f"(select id from public.fruit_categories where slug = {sql_str(v['category_slug'])}), "
            f"{brand_sub}, {sql_str(slug)}, {sql_str(v.get('official_cultivar_name'))}, "
            f"{sql_str(v['name_ko'])}, {sql_str(v.get('name_en'))}, "
            f"{sql_str(v.get('developer_country'))}, {sql_str(v.get('breeder_org'))}, "
            f"{sql_text_array(v.get('cultivation_countries'))}, {sql_num(v.get('developed_year'))}, "
            f"true, {sql_str(v.get('korea_launch_status', 'confirmed_selling'))}, {sql_str(v.get('korea_first_release_date'))}, "
            f"{sql_str(v.get('appearance_color'))}, {sql_num(v.get('avg_weight_g'))}, "
            f"{sql_num(v.get('brix_min'))}, {sql_num(v.get('brix_max'))}, "
            f"{sql_str(v.get('acidity_note'))}, {sql_str(v.get('aroma_note'))}, {sql_str(v.get('texture_note'))}, "
            f"{sql_bool(v.get('ripening_required'))}, {sql_str(v.get('storage_guide'))}, "
            f"{sql_str(v.get('diff_from_common'))}, {sql_str(hero_path)}, false, 'published') "
            "on conflict (slug) do update set "
            "hero_image_path = coalesce(excluded.hero_image_path, public.fruit_varieties.hero_image_path), "
            "updated_at = now();"
        )

        for al in v.get("aliases", []):
            if isinstance(al, str):
                al_name, al_type, is_amb = al, "common", False
            else:
                al_name = al["name"]
                al_type = al.get("type", "common")
                is_amb = bool(al.get("is_ambiguous", False))
            lines.append(
                "insert into public.variety_aliases (variety_id, alias_name, alias_type, is_ambiguous) "
                f"select id, {sql_str(al_name)}, {sql_str(al_type)}, {sql_bool(is_amb)} "
                f"from public.fruit_varieties where slug = {sql_str(slug)} "
                "on conflict (variety_id, alias_name) do nothing;"
            )

        for rel in v.get("relationships", []):
            lines.append(
                "insert into public.variety_relationships (variety_id, related_name_text, relation_type, notes) "
                f"select fv.id, {sql_str(rel['name'])}, {sql_str(rel['type'])}, {sql_str(rel.get('notes'))} "
                f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)} "
                "and not exists (select 1 from public.variety_relationships vr "
                f"where vr.variety_id = fv.id and vr.related_name_text = {sql_str(rel['name'])} and vr.relation_type = {sql_str(rel['type'])});"
            )

        for s in v.get("seasons", []):
            lines.append(
                "insert into public.seasonality (variety_id, country_code, season_type, start_month, end_month, peak_months, notes) "
                f"select fv.id, {sql_str(s.get('country_code', 'KR'))}, {sql_str(s['season_type'])}, "
                f"{int(s['start_month'])}, {int(s['end_month'])}, {sql_int_array(s.get('peak_months'))}, {sql_str(s.get('notes'))} "
                f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)} "
                "and not exists (select 1 from public.seasonality se "
                f"where se.variety_id = fv.id and se.country_code = {sql_str(s.get('country_code', 'KR'))} and se.season_type = {sql_str(s['season_type'])});"
            )

        primary_kw = v.get("search_keyword") or v["name_ko"]
        norm_kw = re.sub(r"\s+", "", primary_kw)
        lines.append(
            "insert into public.variety_search_keywords (variety_id, keyword, normalized_keyword, keyword_role, is_ambiguous, is_active_for_volume, notes) "
            f"select id, {sql_str(primary_kw)}, {sql_str(norm_kw)}, 'primary', false, true, '대표 품종 검색어 (띄어쓰기 중복 합산 방지)' "
            f"from public.fruit_varieties where slug = {sql_str(slug)} "
            "on conflict (variety_id, normalized_keyword) do nothing;"
        )
        for ex_kw in v.get("exclude_homonyms", []):
            ex_norm = re.sub(r"\s+", "", ex_kw)
            lines.append(
                "insert into public.variety_search_keywords (variety_id, keyword, normalized_keyword, keyword_role, is_ambiguous, is_active_for_volume, notes) "
                f"select id, {sql_str(ex_kw)}, {sql_str(ex_norm)}, 'exclude_homonym', true, false, '동명이의어·포괄어 오염 차단' "
                f"from public.fruit_varieties where slug = {sql_str(slug)} "
                "on conflict (variety_id, normalized_keyword) do nothing;"
            )

        ev_entries: list[tuple[str, str, str, str]] = []
        en_info = en_pages.get(v.get("en_wiki") or "")
        ko_info = ko_pages.get(v.get("ko_wiki") or "")
        if ko_info and ko_info.get("fullurl"):
            ev_entries.append(("cultivar_profile", "wikipedia_ko_en", ko_info["fullurl"], f"한국어 위키백과 공식 항목: {ko_info['title']}"))
        if en_info and en_info.get("fullurl"):
            ev_entries.append(("cultivar_profile", "wikipedia_ko_en", en_info["fullurl"], f"영문 Wikipedia 공식 항목: {en_info['title']}"))
        for extra_ev in v.get("evidence", []):
            ev_entries.append((
                extra_ev.get("field", "cultivar_profile"),
                extra_ev.get("source_code", "nihhs_rda"),
                extra_ev["url"],
                extra_ev.get("quote", f"{v['name_ko']} 공식 품종·유통 자료"),
            ))
        if img:
            ev_entries.append((
                "hero_image_path",
                "wikimedia_commons",
                img["commons_url"],
                f"실물 이미지 출처: Wikimedia Commons (Author: {img['author']}, License: {img['license']})",
            ))

        if not ev_entries:
            missing_sources.append(slug)

        for field_name, src_code, ev_url, ev_quote in ev_entries:
            lines.append(
                "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status) "
                f"select 'fruit_variety', fv.id, {sql_str(field_name)}, "
                f"(select id from public.data_sources where source_code = {sql_str(src_code)} limit 1), "
                f"{sql_str(ev_url)}, {sql_str(ev_quote[:300])}, 'verified' "
                f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)} "
                "and not exists (select 1 from public.source_evidence se "
                f"where se.entity_type = 'fruit_variety' and se.entity_id = fv.id and se.evidence_url = {sql_str(ev_url)});"
            )
        lines.append("")

    mig_path = MIGRATIONS_DIR / f"{migration_name}.sql"
    mig_path.write_text("\n".join(lines), encoding="utf-8")

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    report = {
        "wave": migration_name,
        "categories_count": len(categories),
        "brands_count": len(brands),
        "varieties_count": len(varieties),
        "en_wiki_verified": len(en_pages),
        "ko_wiki_verified": len(ko_pages),
        "verified_images_count": len(verified_images),
        "verified_images_ratio_pct": round(len(verified_images) / max(1, len(varieties)) * 100, 1),
        "avg_candidates_per_photo": round(
            sum(v["candidates_evaluated"] for v in verified_images.values()) / max(1, len(verified_images)), 1
        ),
        "image_failures": image_failures,
        "missing_sources": missing_sources,
        "migration_file": str(mig_path.relative_to(ROOT_DIR)),
        "verified_images": verified_images,
    }
    report_path = REPORTS_DIR / f"{migration_name}_report.json"
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


def main() -> int:
    parser = argparse.ArgumentParser(description="Fruit Archive Wave 검증·다중후보 사진선별·마이그레이션 생성기")
    parser.add_argument("--wave", required=True)
    parser.add_argument("--migration", required=True)
    parser.add_argument("--skip-download", action="store_true")
    parser.add_argument("--refresh-images", action="store_true")
    args = parser.parse_args()

    report = verify_and_build(
        Path(args.wave),
        args.migration,
        skip_download=args.skip_download,
        refresh_images=args.refresh_images,
    )
    summary = {k: v for k, v in report.items() if k != "verified_images"}
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    if report["missing_sources"]:
        print(f"[ERROR] 출처 미검증 품종 존재: {report['missing_sources']}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
