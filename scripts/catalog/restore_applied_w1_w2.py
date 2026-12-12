"""
이미 AWS preview에 적용된 Wave 1(mjief8jl9m) 및 Wave 2(76sahlnezx) 마이그레이션 SQL의
원본 바이트 체크섬을 복원한다 (이미지 파일은 덮어쓰지 않고 --skip-download 모드).
모든 사진 교체/제거 내역은 새 마이그레이션 20261212050600_curate_verified_photos.sql 에서 반영한다.
"""

from __future__ import annotations

import json
import sys
import urllib.parse
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "catalog"))
import build_wave_migration as bwm  # noqa: E402

# task-654 / task-686 당시 적용되었던 원본 BAD_IMAGE_TITLE_TERMS (산·과일메타 필터 추가 전)
ORIG_BAD_TERMS = (
    "flag", "map", "logo", "icon", "diagram", "chart", "stamp", "coat of arms",
    "painting", "drawing", "illustration", "sketch", "herbarium", "blossom", "flower",
    "leaf", "leaves", "seedling", "label", "distribution", "wiki", "portrait",
    "building", "person", "statue", "bottle", "juice", "jam", "cake", "pie",
    "cocktail", "ice cream", "candy", "tree", "orchard", "bark", "trunk",
    "supermarket", "grocery", "shelf", "crate", "box", "plastic", "package",
    "price", "stall", "vendor", "truck", "sign", "rotten", "disease", "pest",
    "insect", "mold", "damaged", "dried", "powder", "syrup", "wine", "cider",
)


def orig_is_good_photo_filename(filename: str) -> bool:
    low = filename.lower()
    if not (low.endswith(".jpg") or low.endswith(".jpeg") or low.endswith(".png")):
        return False
    return not any(term in low for term in ORIG_BAD_TERMS)


def orig_batch_fetch_commons_imageinfo(file_names: list[str]) -> dict[str, dict]:
    out: dict[str, dict] = {}
    clean_files = [f if f.startswith("File:") else f"File:{f}" for f in file_names if f]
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
        data = bwm.http_get_json(f"https://commons.wikimedia.org/w/api.php?{params}")
        norm_map = {n["from"]: n["to"] for n in data.get("query", {}).get("normalized", [])}
        redir_map = {r["from"]: r["to"] for r in data.get("query", {}).get("redirects", [])}
        info_by_title: dict[str, dict] = {}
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
            lic = bwm.strip_html((meta.get("LicenseShortName") or {}).get("value", ""))
            usage = bwm.strip_html((meta.get("UsageTerms") or {}).get("value", ""))
            artist = bwm.strip_html((meta.get("Artist") or {}).get("value", ""))[:120] or "Wikimedia Commons contributor"
            desc = bwm.strip_html((meta.get("ImageDescription") or {}).get("value", ""))[:220]
            cats = bwm.strip_html((meta.get("Categories") or {}).get("value", ""))[:300]
            if not bwm.is_license_allowed(lic, usage):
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
            cur = redir_map.get(norm_map.get(orig, orig), norm_map.get(orig, orig))
            if cur in info_by_title:
                out[orig] = info_by_title[cur]
                out[orig.removeprefix("File:")] = info_by_title[cur]
    return out


def main() -> int:
    # 임시로 원본 필터 복구 후 Wave 1 & Wave 2 SQL만 --skip-download 로 재생성
    bwm.is_good_photo_filename = orig_is_good_photo_filename
    bwm.batch_fetch_commons_imageinfo = orig_batch_fetch_commons_imageinfo
    # used_commons_files.json 백업 후 임시 초기화
    backup = bwm.USED_IMAGES_FILE.read_text(encoding="utf-8") if bwm.USED_IMAGES_FILE.exists() else "{}"
    bwm.USED_IMAGES_FILE.write_text("{}", encoding="utf-8")
    try:
        r1 = bwm.verify_and_build(
            ROOT_DIR / "scripts" / "catalog" / "waves" / "wave1_pome_stone.json",
            "20261212050100_wave1_pome_stone",
            skip_download=True,
            refresh_images=True,
        )
        r2 = bwm.verify_and_build(
            ROOT_DIR / "scripts" / "catalog" / "waves" / "wave2_berry_grape_kiwi_fig.json",
            "20261212050200_wave2_berry_grape_kiwi_fig",
            skip_download=True,
            refresh_images=False,
        )
        print("W1 restored images:", r1["verified_images_count"])
        print("W2 restored images:", r2["verified_images_count"])
    finally:
        bwm.USED_IMAGES_FILE.write_text(backup, encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
