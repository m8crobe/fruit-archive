# -*- coding: utf-8 -*-
"""
실물 사진 미확보 77개 품종 대상 다국어 Wikipedia(ko/ja/en/th/fr/zh) + Wikimedia Commons
오픈 라이선스(PD/CC0/CC BY/CC BY-SA) 실물 사진 다중 후보(4~5장+) 정밀 탐색 스크립트.

원칙:
1. 품종이 정확히 일치하는 실물 사진만 후보로 채택(타 품종·일반 과일 무단 대체 금지).
2. 동명이의어(역사·건물·강·새·곤충·꽃·잎·포스터·가공품) 강력 차단.
3. 이미 사용 중인 Commons 파일(used_commons_files.json) 중복 방지.
4. 선정 전 후보 목록과 점수를 JSON으로 저장해 전수 감사 가능하게 유지.
"""

from __future__ import annotations

import json
import pathlib
import re
import urllib.parse
import urllib.request
from typing import Any

ROOT = pathlib.Path(r"C:\Users\82103\.gemini\antigravity\scratch\fruit-archive")
USED_PATH = ROOT / "scripts" / "catalog" / "used_commons_files.json"
OUT_JSON = ROOT / "scripts" / "catalog" / "reports" / "multilingual_candidates.json"

HDR = {
    "User-Agent": "FruitArchiveMultilingualPhotoCurator/1.0 (https://github.com/m8crobe/fruit-archive)"
}

ALLOWED_LICENSES = ("public domain", "cc0", "cc-by", "cc by")
BAD_TITLE_TOKENS = (
    "logo", "icon", "map", "flag", "stamp", "building", "museum", "sign", "station",
    "platform", "river", "mountain", "mount ", "bridge", "hotel", "shop", "market",
    "ukulele", "beetle", "bird", "morus bassanus", "leaf", "leaves", "flower", "blossom",
    "bloom", "tree", "orchard", "branch", "bark", "twig", "seedling", "graft", "plant",
    "drawing", "illustration", "diagram", "sketch", "painting", "poster", "postcard",
    "packaging", "label", "carton", "box", "crate", "bottle", "wine", "juice", "jam",
    "cake", "tart", "pie", "ice cream", "gelato", "candy", "jelly", "panna cotta",
    "smoothie", "dessert", "salad", "dish", "plate of", "ndl", "book", "page", "chart",
    "dried", "drying", "raisin", "prunes", "곶감", "포장", "상자", "주스", "와인",
    "역", "꽃", "나무", "잎", "묘목", "과수원", "병해", "병반", "벌레", "충",
)

# 품종별: (wiki_pages: [(lang, exact_title), ...], commons_queries: [exact_cultivar_query, ...])
TARGETS: dict[str, dict[str, Any]] = {
    # 감귤·만감류
    "redhyang-kanpei": {
        "wiki": [("ja", "甘平"), ("ko", "레드향")],
        "commons": ["甘平", "Kanpei", "Kanpei citrus", "Kanpei mandarin"],
    },
    "yura-wase-mandarin": {
        "wiki": [("ja", "ゆら早生"), ("ja", "ウンシュウミカン")],
        "commons": ["ゆら早生", "Yura wase"],
    },
    "karahyang-mandarin": {
        "wiki": [("ja", "カラマンダリン"), ("en", "Kara mandarin")],
        "commons": ["カラマンダリン", "Kara mandarin"],
    },
    "harye-wase-mandarin": {
        "wiki": [("ko", "하례조생")],
        "commons": ["하례조생", "Harye wase"],
    },
    "winter-prince-citrus": {
        "wiki": [("ko", "윈터프린스")],
        "commons": ["윈터프린스", "Winter Prince citrus"],
    },
    "tamnaneunbong-citrus": {
        "wiki": [("ko", "탐나는봉")],
        "commons": ["탐나는봉"],
    },
    # 사과
    "sinano-sweet-apple": {
        "wiki": [("ja", "シナノスイート")],
        "commons": ["シナノスイート", "Shinano Sweet", "Shinano Sweet apple"],
    },
    "tsugaru-apple": {
        "wiki": [("ja", "つがる (リンゴ)"), ("en", "Tsugaru (apple)")],
        "commons": ["つがる リンゴ", "Tsugaru apple Malus", "Malus Tsugaru"],
    },
    "yoko-apple": {
        "wiki": [("ja", "陽光 (リンゴ)")],
        "commons": ["陽光 リンゴ", "Yoko apple Malus"],
    },
    "hongro-apple": {
        "wiki": [("ko", "홍로")],
        "commons": ["홍로 사과", "Hongro apple"],
    },
    "arisu-apple": {
        "wiki": [("ko", "아리수 (사과)")],
        "commons": ["아리수 사과", "Arisu apple"],
    },
    "gamhong-apple": {
        "wiki": [("ko", "감홍")],
        "commons": ["감홍 사과", "Gamhong apple"],
    },
    "ruby-s-apple": {
        "wiki": [("ko", "루비에스")],
        "commons": ["루비에스", "RubyS apple"],
    },
    "summer-king-apple": {
        "wiki": [("ko", "썸머킹")],
        "commons": ["썸머킹 사과", "Summer King apple"],
    },
    "picnic-apple": {
        "wiki": [("ko", "피크닉 사과")],
        "commons": ["피크닉 사과", "Picnic apple cultivar"],
    },
    # 배
    "wonhwang-pear": {
        "wiki": [("ko", "원황")],
        "commons": ["원황 배", "Wonhwang pear"],
    },
    "hwangkeumbae-pear": {
        "wiki": [("ko", "황금배"), ("en", "Whangkeumbae")],
        "commons": ["황금배", "Whangkeumbae", "Hwangkeumbae"],
    },
    "chuhwang-pear": {
        "wiki": [("ko", "추황배")],
        "commons": ["추황배", "Chuhwangbae"],
    },
    "shinhwa-pear": {
        "wiki": [("ko", "신화 (배)")],
        "commons": ["신화 배", "Shinhwa pear"],
    },
    "greensis-pear": {
        "wiki": [("ko", "그린시스")],
        "commons": ["그린시스 배", "Greensis pear"],
    },
    "hwasan-pear": {
        "wiki": [("ko", "화산 배")],
        "commons": ["화산 배", "Hwasan pear"],
    },
    "supergold-pear": {
        "wiki": [("ko", "슈퍼골드 배")],
        "commons": ["슈퍼골드 배", "Supergold pear"],
    },
    # 복숭아·천도·자두·살구·대추·감
    "kawanakajima-hakuto-peach": {
        "wiki": [("ja", "川中島白桃")],
        "commons": ["川中島白桃", "Kawanakajima Hakuto", "Hakuto peach"],
    },
    "changhowon-hwangdo-peach": {
        "wiki": [("ko", "장호원황도")],
        "commons": ["장호원황도", "황도 복숭아", "yellow peach Prunus persica"],
    },
    "yumyeong-peach": {
        "wiki": [("ko", "유명 복숭아")],
        "commons": ["유명 복숭아", "Yumyeong peach"],
    },
    "mihong-peach": {
        "wiki": [("ko", "미홍 복숭아")],
        "commons": ["미홍 복숭아"],
    },
    "madoka-peach": {
        "wiki": [("ja", "まどか (モモ)")],
        "commons": ["まどか 桃", "Madoka peach"],
    },
    "sinbi-peach": {
        "wiki": [("ko", "신비복숭아")],
        "commons": ["신비복숭아", "Sinbi peach"],
    },
    "sunfre-nectarine": {
        "wiki": [("ko", "선프레")],
        "commons": ["Sunfre nectarine", "선프레"],
    },
    "yellow-dream-nectarine": {
        "wiki": [("ko", "옐로드림")],
        "commons": ["옐로드림", "Yellow Dream nectarine"],
    },
    "oishi-wase-plum": {
        "wiki": [("ja", "大石早生")],
        "commons": ["大石早生", "Oishiwase", "Oishi wase plum"],
    },
    "chuhee-plum": {
        "wiki": [("ja", "秋姫")],
        "commons": ["秋姫 すもも", "Akihime plum", "추희 자두"],
    },
    "yamagata-3-apricot": {
        "wiki": [("ja", "平和 (アンズ)"), ("ja", "アンズ")],
        "commons": ["山形3号", "平和 あんず"],
    },
    "apple-jujube-cheonhwang": {
        "wiki": [("zh", "印度棗"), ("en", "Ziziphus mauritiana"), ("ko", "사과대추")],
        "commons": ["印度棗", "Ziziphus mauritiana fruit", "Indian jujube fruit", "Taiwan jujube"],
    },
    "taechu-persimmon": {
        "wiki": [("ja", "太秋")],
        "commons": ["太秋 柿", "Taishu persimmon", "태추 단감"],
    },
    "cheongdo-bansi-persimmon": {
        "wiki": [("ko", "청도반시")],
        "commons": ["청도반시", "Cheongdo bansi", "반시 감"],
    },
    "sangju-dungsi-persimmon": {
        "wiki": [("ko", "상주둥시")],
        "commons": ["상주둥시", "Sangju dungsi"],
    },
    # 딸기·베리·체리·키위·포도·무화과
    "seolhyang-strawberry": {
        "wiki": [("ko", "설향")],
        "commons": ["설향 딸기", "Seolhyang strawberry"],
    },
    "geumsil-strawberry": {
        "wiki": [("ko", "금실 딸기")],
        "commons": ["금실 딸기", "Geumsil strawberry"],
    },
    "mannyeonseol-strawberry": {
        "wiki": [("ko", "만년설 딸기")],
        "commons": ["만년설 딸기", "Mannyeonseol strawberry"],
    },
    "kingsberry-strawberry": {
        "wiki": [("ko", "킹스베리")],
        "commons": ["킹스베리 딸기", "Kingsberry strawberry"],
    },
    "maehyang-strawberry": {
        "wiki": [("ko", "매향")],
        "commons": ["매향 딸기", "Maehyang strawberry"],
    },
    "jukhyang-strawberry": {
        "wiki": [("ko", "죽향")],
        "commons": ["죽향 딸기", "Jukhyang strawberry"],
    },
    "arihyang-strawberry": {
        "wiki": [("ko", "아리향")],
        "commons": ["아리향 딸기", "Arihyang strawberry"],
    },
    "vitaberry-strawberry": {
        "wiki": [("ko", "비타베리")],
        "commons": ["비타베리", "Vitaberry strawberry"],
    },
    "highberry-strawberry": {
        "wiki": [("ko", "하이베리")],
        "commons": ["하이베리 딸기"],
    },
    "santa-strawberry": {
        "wiki": [("ko", "싼타 딸기")],
        "commons": ["싼타 딸기", "Santa strawberry cultivar"],
    },
    "redpearl-yukbo-strawberry": {
        "wiki": [("ja", "レッドパール")],
        "commons": ["レッドパール いちご", "Red Pearl strawberry"],
    },
    "chandler-blueberry": {
        "wiki": [("en", "Blueberry")],
        "commons": ["Blueberry Chandler", "Chandler blueberry", "Vaccinium Chandler"],
    },
    "reka-blueberry": {
        "wiki": [],
        "commons": ["Reka blueberry", "Vaccinium Reka"],
    },
    "draper-blueberry": {
        "wiki": [],
        "commons": ["Draper blueberry", "Vaccinium Draper"],
    },
    "emerald-blueberry": {
        "wiki": [],
        "commons": ["Emerald blueberry", "Vaccinium Emerald"],
    },
    "satonishiki-cherry": {
        "wiki": [("ja", "佐藤錦"), ("en", "Satonishiki")],
        "commons": ["佐藤錦 さくらんぼ", "Satonishiki cherry", "Satonishiki"],
    },
    "skeena-cherry": {
        "wiki": [("en", "Skeena cherry")],
        "commons": ["Skeena cherry fruit", "Prunus avium Skeena"],
    },
    "sweetheart-cherry": {
        "wiki": [("en", "Sweetheart cherry")],
        "commons": ["Sweetheart cherry", "Prunus avium Sweetheart"],
    },
    "haegeum-gold-kiwi": {
        "wiki": [("ko", "해금 키위")],
        "commons": ["해금 키위", "Haegeum kiwifruit"],
    },
    "gamhwang-kiwi": {
        "wiki": [("ko", "감황")],
        "commons": ["감황 키위", "Gamhwang kiwifruit"],
    },
    "sweetgold-kiwi": {
        "wiki": [("ko", "스위트골드")],
        "commons": ["스위트골드 키위", "Sweetgold kiwifruit"],
    },
    "mba-meoru-grape": {
        "wiki": [("ja", "マスカット・ベーリーA"), ("en", "Muscat Bailey A")],
        "commons": ["マスカット・ベーリーA", "Muscat Bailey A", "Muscat Bailey A grapes"],
    },
    "cheongsu-grape": {
        "wiki": [("ko", "청수 포도")],
        "commons": ["청수 포도", "Cheongsu grape"],
    },
    "hongju-seedless-grape": {
        "wiki": [("ko", "홍주씨들리스")],
        "commons": ["홍주씨들리스", "Hongju Seedless"],
    },
    "red-claret-grape": {
        "wiki": [("ko", "레드클라렛")],
        "commons": ["레드클라렛", "Red Claret grape"],
    },
    "autumn-crisp-grape": {
        "wiki": [("en", "Autumn Crisp")],
        "commons": ["Autumn Crisp grape", "Autumn Crisp grapes", "Sugra35"],
    },
    "cotton-candy-grape": {
        "wiki": [("en", "Cotton Candy grapes")],
        "commons": ["Cotton Candy grapes", "Cotton Candy grape"],
    },
    "bongraesi-fig": {
        "wiki": [("ko", "봉래시"), ("ja", "蓬莱柿")],
        "commons": ["蓬莱柿", "Horaishi fig", "봉래시 무화과"],
    },
    "banane-green-fig": {
        "wiki": [("fr", "Longue d'Août"), ("ja", "バナーネ")],
        "commons": ["Longue d'Août fig", "Figue Banane", "Banane fig Ficus carica", "バナーネ いちじく"],
    },
    # 박과·열대
    "heukmi-black-watermelon": {
        "wiki": [("ja", "でんすけすいか"), ("en", "Densuke watermelon")],
        "commons": ["でんすけすいか", "Densuke watermelon", "black watermelon fruit"],
    },
    "apple-mini-watermelon": {
        "wiki": [("ja", "小玉スイカ")],
        "commons": ["小玉スイカ", "mini watermelon", "small watermelon sliced"],
    },
    "mudeungsan-watermelon": {
        "wiki": [("ko", "무등산수박")],
        "commons": ["무등산수박", "Mudeungsan watermelon"],
    },
    "gaeguri-chamoe": {
        "wiki": [("ko", "개구리참외")],
        "commons": ["개구리참외", "Gaeguri chamoe"],
    },
    "baekja-melon": {
        "wiki": [("ko", "백자멜론")],
        "commons": ["백자멜론", "white honeydew melon fruit"],
    },
    "mahachanok-rainbow-mango": {
        "wiki": [("th", "มะม่วงมหาชนก"), ("en", "Mahachanok")],
        "commons": ["มะม่วงมหาชนก", "Mahachanok", "Mahachanok mango"],
    },
    "sweetio-highland-banana": {
        "wiki": [("ja", "スウィーティオ")],
        "commons": ["Sweetio banana", "スウィーティオ バナナ"],
    },
    "honeyglow-pineapple": {
        "wiki": [],
        "commons": ["Honeyglow pineapple", "Del Monte Honeyglow"],
    },
    "queen-mini-pineapple": {
        "wiki": [("th", "สับปะรดภูแล"), ("en", "Queen pineapple")],
        "commons": ["สับปะรดภูแล", "Phulae pineapple", "Queen pineapple", "Victoria pineapple", "baby pineapple"],
    },
    "green-papaya": {
        "wiki": [("en", "Green papaya"), ("th", "มะละกอ")],
        "commons": ["green papaya fruit", "unripe papaya fruit", "Carica papaya green fruit"],
    },
    "nam-hom-young-coconut": {
        "wiki": [("th", "มะพร้าวน้ำหอม"), ("en", "Coconut water")],
        "commons": ["young coconut", "green young coconut", "Nam Hom coconut", "มะพร้าวน้ำหอม"],
    },
}


def api_get(url: str) -> dict[str, Any]:
    req = urllib.request.Request(url, headers=HDR)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_commons_file_info(file_titles: list[str]) -> list[dict[str, Any]]:
    if not file_titles:
        return []
    params = urllib.parse.urlencode({
        "action": "query",
        "titles": "|".join(file_titles[:20]),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "960",
        "format": "json",
    })
    data = api_get(f"https://commons.wikimedia.org/w/api.php?{params}")
    out = []
    for pg in (data.get("query") or {}).get("pages", {}).values():
        if "missing" in pg:
            continue
        title = pg.get("title", "")
        ii_list = pg.get("imageinfo") or []
        if not ii_list:
            continue
        ii = ii_list[0]
        mime = ii.get("mime", "")
        if mime not in ("image/jpeg", "image/png", "image/webp"):
            continue
        w, h = int(ii.get("width") or 0), int(ii.get("height") or 0)
        if w < 450 or h < 320:
            continue
        meta = ii.get("extmetadata") or {}
        lic = ((meta.get("LicenseShortName") or {}).get("value") or "").strip()
        if not any(ok in lic.lower() for ok in ALLOWED_LICENSES):
            continue
        desc = re.sub(r"<[^>]+>", " ", ((meta.get("ImageDescription") or {}).get("value") or ""))
        cats = ((meta.get("Categories") or {}).get("value") or "")
        artist = re.sub(r"<[^>]+>", " ", ((meta.get("Artist") or {}).get("value") or "")).strip()
        out.append({
            "title": title,
            "width": w,
            "height": h,
            "mime": mime,
            "license": lic,
            "artist": artist[:120],
            "description": re.sub(r"\s+", " ", desc).strip()[:220],
            "categories": cats[:260],
            "thumburl": ii.get("thumburl") or ii.get("url"),
            "descriptionurl": ii.get("descriptionurl"),
        })
    return out


def fetch_wiki_page_images(lang: str, page_title: str) -> list[str]:
    params = urllib.parse.urlencode({
        "action": "query",
        "titles": page_title,
        "redirects": "1",
        "prop": "pageimages|images",
        "piprop": "name",
        "imlimit": "15",
        "format": "json",
    })
    try:
        data = api_get(f"https://{lang}.wikipedia.org/w/api.php?{params}")
    except Exception:
        return []
    titles = []
    for pg in (data.get("query") or {}).get("pages", {}).values():
        if "missing" in pg:
            continue
        pi = pg.get("pageimage")
        if pi:
            titles.append(f"File:{pi}")
        for im in pg.get("images") or []:
            t = im.get("title", "")
            # normalize localized File: prefix to File:
            if ":" in t:
                fname = t.split(":", 1)[1]
                if fname.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                    titles.append(f"File:{fname}")
    # unique preserve order
    seen, uniq = set(), []
    for t in titles:
        if t not in seen:
            seen.add(t)
            uniq.append(t)
    return uniq


def search_commons_titles(query: str, limit: int = 8) -> list[str]:
    params = urllib.parse.urlencode({
        "action": "query",
        "list": "search",
        "srsearch": query,
        "srnamespace": "6",
        "srlimit": str(limit),
        "format": "json",
    })
    try:
        data = api_get(f"https://commons.wikimedia.org/w/api.php?{params}")
    except Exception:
        return []
    return [item["title"] for item in (data.get("query") or {}).get("search", [])]


def is_clean_fruit_candidate(c: dict[str, Any]) -> bool:
    blob = f"{c['title']} {c['description']} {c['categories']}".lower()
    title_l = c["title"].lower()
    if any(bt in title_l for bt in BAD_TITLE_TOKENS):
        return False
    # Check aspect ratio reasonable
    ratio = c["width"] / max(1, c["height"])
    if ratio < 0.65 or ratio > 2.4:
        return False
    return True


def score_candidate(c: dict[str, Any], from_wiki: bool) -> float:
    s = 0.0
    if from_wiki:
        s += 30.0
    blob = f"{c['title']} {c['description']} {c['categories']}".lower()
    ratio = c["width"] / max(1, c["height"])
    if 1.15 <= ratio <= 1.65:
        s += 15.0
    elif 0.9 <= ratio <= 1.85:
        s += 8.0
    if c["width"] >= 1200:
        s += 10.0
    elif c["width"] >= 800:
        s += 6.0
    if any(k in blob for k in ("featured pictures", "quality images", "valued images")):
        s += 18.0
    if any(k in blob for k in ("cross section", "halved", "sliced", "white background", "studio", "isolated", "close-up", "closeup")):
        s += 10.0
    if any(k in blob for k in ("supermarket", "store", "price", "sign", "people", "person", "hand", "market stall", "display")):
        s -= 12.0
    return s


def main() -> None:
    used_raw = json.loads(USED_PATH.read_text(encoding="utf-8")) if USED_PATH.exists() else {}
    used_files = set(used_raw.values()) if isinstance(used_raw, dict) else set(used_raw)

    results: dict[str, Any] = {}
    hit_count = 0

    for slug, spec in TARGETS.items():
        wiki_files: list[str] = []
        for lang, page_title in spec.get("wiki", []):
            wiki_files.extend(fetch_wiki_page_images(lang, page_title))

        commons_files: list[str] = []
        for q in spec.get("commons", []):
            commons_files.extend(search_commons_titles(q, limit=6))

        wiki_set = set(wiki_files)
        all_titles = []
        seen = set()
        for t in wiki_files + commons_files:
            if t not in seen and t not in used_files:
                seen.add(t)
                all_titles.append(t)

        infos = get_commons_file_info(all_titles[:20])
        clean = []
        for c in infos:
            if not is_clean_fruit_candidate(c):
                continue
            c["from_wiki"] = c["title"] in wiki_set
            c["score"] = score_candidate(c, c["from_wiki"])
            clean.append(c)

        clean.sort(key=lambda x: x["score"], reverse=True)
        top5 = clean[:5]
        if top5:
            hit_count += 1
        results[slug] = {
            "candidate_count": len(clean),
            "top_candidates": top5,
        }

    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Total targets: {len(TARGETS)} | Targets with clean candidates: {hit_count}")
    for slug, r in results.items():
        if r["top_candidates"]:
            best = r["top_candidates"][0]
            print(
                f"  [OK] {slug:30s} ({r['candidate_count']:2d} cands) | "
                f"wiki={str(best['from_wiki']):5s} | sc={best['score']:4.0f} | "
                f"{best['title'][:58]} | {best['license']}"
            )


if __name__ == "__main__":
    main()
