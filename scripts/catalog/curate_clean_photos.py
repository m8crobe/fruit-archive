"""전수 검수에서 적발된 ~18개 품종의 깔끔한 스튜디오/단면 실물 사진 후보를 Wikimedia Commons에서 정밀 조회·교체한다."""

from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "catalog"))
from build_wave_migration import (  # noqa: E402
    IMAGES_DIR,
    MIGRATIONS_DIR,
    USER_AGENT,
    batch_fetch_commons_imageinfo,
    download_verified_image,
    http_get_json,
    is_good_photo_filename,
    score_candidate_photo,
    sql_str,
)

# 명확히 오매칭·비식용·타품종으로 적발되어 제거할 기존 파일들
REMOVE_SLUGS = [
    "tsugaru-apple",
    "banane-green-fig",
    "cheongdo-bansi-persimmon",
    "queen-mini-pineapple",
    "green-papaya",
]

# 깔끔하고 먹음직스러운 실물 사진으로 교체/신규 확보할 대상 (정밀 검색어 지정)
REPLACE_QUERIES: dict[str, tuple[str, list[str], list[str]]] = {
    # slug: (commons_query, must_have_any_in_title, forbid_in_title)
    "shine-muscat": ("Shine Muscat grapes fruit", ["shine", "muscat"], ["leave", "leaf", "tree", "vine", "label", "box"]),
    "cheongil-mulberry": ("Morus alba mulberry fruit", ["mulberry", "morus"], ["bassanus", "bird", "gannet", "leaf", "tree", "blossom"]),
    "pomelo-citrus": ("Citrus maxima pomelo fruit", ["pomelo", "maxima", "pummelo"], ["paradisi", "grapefruit", "tree", "flower"]),
    "sambok-honey-watermelon": ("Watermelon cross section slice", ["watermelon", "citrullus"], ["salad", "yellow", "black", "painting", "carv"]),
    "md2-gold-pineapple": ("Pineapple fruit cross section white", ["pineapple", "ananas"], ["roma", "mixed", "salad", "pizza", "cake", "field", "plant"]),
    "white-dragonfruit": ("Pitaya white flesh cross section", ["pitaya", "dragon", "hylocereus", "selenicereus"], ["yellow", "red flesh", "flower", "花", "cactus", "plant"]),
    "red-dragonfruit": ("Red dragon fruit pitaya cut half", ["pitaya", "dragon", "hylocereus", "selenicereus"], ["yellow", "white", "flower", "花", "cactus", "plant"]),
    "red-lady-solo-papaya": ("Papaya fruit cross section", ["papaya", "carica"], ["köhler", "kohler", "medizinal", "drawing", "green", "tree", "leaf"]),
    "nam-hom-young-coconut": ("Young green coconut opened", ["coconut", "cocos"], ["stephanie", "drink", "girl", "woman", "man", "beach", "palm", "tree"]),
    "irwin-apple-mango": ("Ripe mango fruit cut white", ["mango", "mangifera"], ["20110726", "nam dok", "carabao", "kent", "tommy", "ataulfo", "tree", "leaf", "pickle", "chutney"]),
    "eureka-lemon": ("Lemon fruit halved white", ["lemon", "citrus"], ["meyer", "lime", "tree", "flower", "juice", "drink", "pie"]),
    "wonderful-pomegranate": ("Pomegranate opened arils white", ["pomegranate", "punica"], ["tree", "flower", "painting", "juice", "syrup"]),
    "earls-musk-melon": ("Muskmelon netted melon halved", ["melon", "muskmelon"], ["watermelon", "cantaloupe", "honeydew", "hami", "bitter", "flower", "bloem"]),
    "cantaloupe-melon": ("Cantaloupe melon halved", ["cantaloupe"], ["flower", "bloem", "plant", "field", "soup", "ham", "prosciutto"]),
    "persian-lime": ("Lime citrus fruit halved white", ["lime", "latifolia"], ["lemon", "tree", "flower", "cocktail", "mojito", "pie"]),
    "cheonhong-nectarine": ("Nectarine fruit halved", ["nectarine"], ["development", "tree", "flower", "blossom", "leaf"]),
    "bokjo-jujube": ("Fresh jujube fruit Ziziphus", ["jujube", "ziziphus"], ["mhnt", "dried", "seed", "tree", "leaf", "flower"]),
    "namgo-maesil": ("Prunus mume green ume fruit", ["mume", "ume", "maesil"], ["mhnt", "blossom", "flower", "tree", "branch", "umeboshi", "liquor"]),
}


def search_strict(query: str, must_any: list[str], forbid: list[str]) -> list[str]:
    params = urllib.parse.urlencode(
        {
            "action": "query",
            "format": "json",
            "list": "search",
            "srnamespace": "6",
            "srlimit": "12",
            "srsearch": query,
        }
    )
    data = http_get_json(f"https://commons.wikimedia.org/w/api.php?{params}", timeout=20)
    hits = []
    for h in data.get("query", {}).get("search", []):
        title = str(h.get("title", ""))
        low = title.lower()
        if not is_good_photo_filename(title):
            continue
        if any(f in low for f in forbid):
            continue
        if not any(m in low for m in must_any):
            continue
        hits.append(title)
    return hits[:6]


def main() -> int:
    # 1. 오매칭 파일 로컬 삭제
    for slug in REMOVE_SLUGS:
        for ext in (".jpg", ".jpeg", ".png"):
            p = IMAGES_DIR / f"{slug}{ext}"
            if p.exists():
                p.unlink()

    # 2. 정밀 후보 수집
    cands_by_slug: dict[str, list[str]] = {}
    all_files: list[str] = []
    for slug, (q, must_any, forbid) in REPLACE_QUERIES.items():
        try:
            hits = search_strict(q, must_any, forbid)
        except Exception:
            hits = []
        cands_by_slug[slug] = hits
        all_files.extend(hits)
        time.sleep(0.15)

    meta = batch_fetch_commons_imageinfo(all_files)
    used_titles: set[str] = set()
    curated: dict[str, dict] = {}
    cleared: list[str] = list(REMOVE_SLUGS)

    for slug, hits in cands_by_slug.items():
        scored = []
        for fn in hits:
            info = meta.get(fn) or meta.get(fn.removeprefix("File:"))
            if not info or info["title"] in used_titles:
                continue
            sc = score_candidate_photo(info, REPLACE_QUERIES[slug][1])
            scored.append((sc, info))
        scored.sort(key=lambda x: x[0], reverse=True)
        chosen = None
        for sc, info in scored:
            ext = ".png" if info["mime"] == "image/png" else ".jpg"
            # 기존 다른 확장자 파일 정리
            for old_ext in (".jpg", ".jpeg", ".png"):
                old_p = IMAGES_DIR / f"{slug}{old_ext}"
                if old_p.exists():
                    old_p.unlink()
            dest = IMAGES_DIR / f"{slug}{ext}"
            if download_verified_image(info["thumburl"], dest, force_overwrite=True):
                used_titles.add(info["title"])
                chosen = {
                    "public_path": f"/images/varieties/{slug}{ext}",
                    "file": info["title"],
                    "commons_url": info["descriptionurl"],
                    "author": info["author"],
                    "license": info["license"],
                    "score": sc,
                    "candidates_evaluated": len(scored),
                }
                break
        if chosen:
            curated[slug] = chosen
        else:
            for old_ext in (".jpg", ".jpeg", ".png"):
                old_p = IMAGES_DIR / f"{slug}{old_ext}"
                if old_p.exists():
                    old_p.unlink()
            cleared.append(slug)

    # 3. 20261212050600_curate_verified_photos.sql 생성 (DB hero_image_path 및 source_evidence 정확 동기화)
    sql_lines = [
        "-- Fruit Archive 실물 사진 전수 검수·정밀 교체 마이그레이션",
        f"-- 정밀 교체 완료: {len(curated)}종 / 오매칭 제거(일러스트 복귀): {len(cleared)}종",
        "",
    ]
    for slug in sorted(set(cleared)):
        sql_lines.append(
            f"update public.fruit_varieties set hero_image_path = NULL, updated_at = now() where slug = {sql_str(slug)};"
        )
        sql_lines.append(
            "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
            f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
        )

    # rainier-cherry 역시 Wave 2 재선별 결과를 확실히 동기화
    wave2_rep = json.loads((ROOT_DIR / "scripts" / "catalog" / "reports" / "20261212050200_wave2_berry_grape_kiwi_fig_report.json").read_text(encoding="utf-8"))
    if "rainier-cherry" in wave2_rep.get("verified_images", {}):
        curated["rainier-cherry"] = wave2_rep["verified_images"]["rainier-cherry"]

    for slug, info in curated.items():
        sql_lines.append(
            f"update public.fruit_varieties set hero_image_path = {sql_str(info['public_path'])}, "
            f"hero_image_is_ai_generated = false, updated_at = now() where slug = {sql_str(slug)};"
        )
        sql_lines.append(
            "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
            f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
        )
        quote = f"실물 이미지 출처: Wikimedia Commons (Author: {info['author']}, License: {info['license']})"
        sql_lines.append(
            "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status) "
            f"select 'fruit_variety', fv.id, 'hero_image_path', "
            "(select id from public.data_sources where source_code = 'wikimedia_commons' limit 1), "
            f"{sql_str(info['commons_url'])}, {sql_str(quote[:300])}, 'verified' "
            f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)};"
        )

    mig_path = MIGRATIONS_DIR / "20261212050600_curate_verified_photos.sql"
    mig_path.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")

    out = {"curated_count": len(curated), "cleared_count": len(set(cleared)), "cleared": sorted(set(cleared)), "curated": curated}
    (ROOT_DIR / "scripts" / "catalog" / "reports" / "curated_photos_report.json").write_text(
        json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps({k: v["file"] for k, v in curated.items()}, ensure_ascii=False, indent=2))
    print("CLEARED:", sorted(set(cleared)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
