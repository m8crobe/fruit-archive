"""대표 과일 9종(샤인머스캣·수박·석류·레몬·라임·칸탈로프·머스크멜론·천도복숭아·매실)의 깔끔한 대표 사진을 15개 후보에서 정밀 선별해 추가한다."""

from __future__ import annotations

import json
import sys
import time
import urllib.parse
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "catalog"))
from build_wave_migration import (  # noqa: E402
    IMAGES_DIR,
    MIGRATIONS_DIR,
    batch_fetch_commons_imageinfo,
    download_verified_image,
    http_get_json,
    is_good_photo_filename,
    score_candidate_photo,
    sql_str,
)

TARGETS = {
    "shine-muscat": ("Shine Muscat", ["shine", "muscat"], ["leave", "leaf", "vine", "tree", "label", "pack", "box"]),
    "sambok-honey-watermelon": ("Watermelon cross section", ["watermelon", "citrullus"], ["salad", "yellow", "black", "carv", "painting", "seedling"]),
    "wonderful-pomegranate": ("Pomegranate", ["pomegranate", "punica"], ["tree", "flower", "painting", "juice", "syrup", "coin", "coat", "ceramic"]),
    "eureka-lemon": ("Lemon", ["lemon"], ["meyer", "lime", "tree", "flower", "juice", "drink", "pie", "cake", "soap", "car"]),
    "persian-lime": ("Lime fruit", ["lime"], ["lemon", "tree", "flower", "cocktail", "mojito", "pie", "stone", "kiln"]),
    "cantaloupe-melon": ("Cantaloupe", ["cantaloupe"], ["flower", "bloem", "plant", "field", "soup", "ham", "prosciutto", "salad"]),
    "earls-musk-melon": ("Japanese muskmelon", ["melon", "muskmelon"], ["watermelon", "cantaloupe", "honeydew", "hami", "bitter", "flower"]),
    "cheonhong-nectarine": ("Nectarine", ["nectarine"], ["development", "tree", "flower", "blossom", "leaf", "pie", "tart"]),
    "namgo-maesil": ("Ume fruit", ["ume", "mume", "maesil"], ["mhnt", "blossom", "flower", "tree", "umeboshi", "wine", "liquor", "bottle"]),
}


def main() -> int:
    cands_by_slug: dict[str, list[str]] = {}
    all_files: list[str] = []
    for slug, (q, must_any, forbid) in TARGETS.items():
        params = urllib.parse.urlencode(
            {"action": "query", "format": "json", "list": "search", "srnamespace": "6", "srlimit": "18", "srsearch": q}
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
        cands_by_slug[slug] = hits[:8]
        all_files.extend(hits[:8])
        time.sleep(0.15)

    meta = batch_fetch_commons_imageinfo(all_files)
    used: set[str] = set()
    picked: dict[str, dict] = {}
    for slug, hits in cands_by_slug.items():
        scored = []
        for fn in hits:
            info = meta.get(fn) or meta.get(fn.removeprefix("File:"))
            if not info or info["title"] in used:
                continue
            scored.append((score_candidate_photo(info, TARGETS[slug][1]), info))
        scored.sort(key=lambda x: x[0], reverse=True)
        for sc, info in scored:
            ext = ".png" if info["mime"] == "image/png" else ".jpg"
            dest = IMAGES_DIR / f"{slug}{ext}"
            if download_verified_image(info["thumburl"], dest, force_overwrite=True):
                used.add(info["title"])
                picked[slug] = {
                    "public_path": f"/images/varieties/{slug}{ext}",
                    "file": info["title"],
                    "commons_url": info["descriptionurl"],
                    "author": info["author"],
                    "license": info["license"],
                    "score": sc,
                    "candidates_evaluated": len(scored),
                }
                break

    # 기존 20261212050600_curate_verified_photos.sql 뒤에 추가 업데이트 append
    mig_path = MIGRATIONS_DIR / "20261212050600_curate_verified_photos.sql"
    extra = ["\n-- 대표 과일 9종 고화질 실물 사진 추가 반영"]
    for slug, info in picked.items():
        extra.append(
            f"update public.fruit_varieties set hero_image_path = {sql_str(info['public_path'])}, "
            f"hero_image_is_ai_generated = false, updated_at = now() where slug = {sql_str(slug)};"
        )
        extra.append(
            "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
            f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
        )
        quote = f"실물 이미지 출처: Wikimedia Commons (Author: {info['author']}, License: {info['license']})"
        extra.append(
            "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status) "
            f"select 'fruit_variety', fv.id, 'hero_image_path', "
            "(select id from public.data_sources where source_code = 'wikimedia_commons' limit 1), "
            f"{sql_str(info['commons_url'])}, {sql_str(quote[:300])}, 'verified' "
            f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)};"
        )
    mig_path.write_text(mig_path.read_text(encoding="utf-8") + "\n".join(extra) + "\n", encoding="utf-8")
    print(json.dumps({k: v["file"] for k, v in picked.items()}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
