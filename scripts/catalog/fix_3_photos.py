import sys
import urllib.parse
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "catalog"))
from build_wave_migration import (
    IMAGES_DIR,
    MIGRATIONS_DIR,
    batch_fetch_commons_imageinfo,
    download_verified_image,
    http_get_json,
    sql_str,
)

wiki_hits: dict[str, str] = {}
for slug, (lang, title) in [
    ("sambok-honey-watermelon", ("en", "Watermelon")),
    ("shine-muscat", ("ja", "シャインマスカット")),
    ("namgo-maesil", ("ja", "ウメ")),
]:
    u = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(
        {"action": "query", "format": "json", "redirects": "1", "titles": title, "prop": "pageimages", "piprop": "name", "pilicense": "free"}
    )
    d = http_get_json(u)
    for p in d.get("query", {}).get("pages", {}).values():
        if p.get("pageimage"):
            wiki_hits[slug] = "File:" + p["pageimage"]

print("WIKI_HITS:", wiki_hits)
meta = batch_fetch_commons_imageinfo(list(wiki_hits.values()))
mig = MIGRATIONS_DIR / "20261212050600_curate_verified_photos.sql"
lines = [mig.read_text(encoding="utf-8"), "\n-- 우쿨렐레/건물 오매칭 제거 및 공식 대표 실사 확정"]

for slug in ("sambok-honey-watermelon", "shine-muscat", "namgo-maesil"):
    for ext in (".jpg", ".jpeg", ".png"):
        p = IMAGES_DIR / f"{slug}{ext}"
        if p.exists():
            p.unlink()
    fn = wiki_hits.get(slug)
    info = meta.get(fn) if fn else None
    if info and not any(b in info["title"].lower() for b in ("ukulele", "kaikan", "blossom", "flower", "leaf", "leave")):
        ext = ".png" if info["mime"] == "image/png" else ".jpg"
        if download_verified_image(info["thumburl"], IMAGES_DIR / f"{slug}{ext}", force_overwrite=True):
            pub_path = f"/images/varieties/{slug}{ext}"
            lines.append(
                f"update public.fruit_varieties set hero_image_path = {sql_str(pub_path)}, "
                f"hero_image_is_ai_generated = false, updated_at = now() where slug = {sql_str(slug)};"
            )
            lines.append(
                "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
                f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
            )
            q = f"실물 이미지 출처: Wikimedia Commons (Author: {info['author']}, License: {info['license']})"
            lines.append(
                "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status) "
                f"select 'fruit_variety', fv.id, 'hero_image_path', "
                "(select id from public.data_sources where source_code = 'wikimedia_commons' limit 1), "
                f"{sql_str(info['descriptionurl'])}, {sql_str(q[:300])}, 'verified' "
                f"from public.fruit_varieties fv where fv.slug = {sql_str(slug)};"
            )
            print("APPLIED:", slug, info["title"])
            continue
    lines.append(f"update public.fruit_varieties set hero_image_path = NULL, updated_at = now() where slug = {sql_str(slug)};")
    lines.append(
        "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
        f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
    )
    print("CLEARED:", slug)

mig.write_text("\n".join(lines) + "\n", encoding="utf-8")
