# -*- coding: utf-8 -*-
"""
전수 육안 감사를 통과한
1) 엔비사과 실물 사진 교체(흰 접시 + 단면, Wikimedia Commons CC BY 3.0 us)
2) 다국어 Wikimedia Commons 오픈 라이선스 실물 사진 10종
3) 농촌진흥청·대한민국 정책브리핑 공공누리 제1유형(출처표시) 공식 실물 사진 15종
을 public/images/varieties/에 최적화 저장하고,
기존 잠금 마이그레이션을 건드리지 않는 신규 마이그레이션
migrations/20261212050700_add_kogl_and_multilingual_photos.sql 을 생성한다.
"""

from __future__ import annotations

import json
import pathlib
import shutil
from datetime import datetime, timezone

ROOT = pathlib.Path(r"C:\Users\82103\.gemini\antigravity\scratch\fruit-archive")
SCRATCH = pathlib.Path(r"C:\Users\82103\.gemini\antigravity\brain\e0cb42c5-ebb0-4c1e-84cf-1da4669a3db9\scratch")
IMG_DIR = ROOT / "public" / "images" / "varieties"
MIG_PATH = ROOT / "migrations" / "20261212050700_add_kogl_and_multilingual_photos.sql"
USED_PATH = ROOT / "scripts" / "catalog" / "used_commons_files.json"

try:
    from PIL import Image, ImageOps  # type: ignore
    HAS_PIL = True
except Exception:
    HAS_PIL = False


def save_optimized_jpg(src: pathlib.Path, dst: pathlib.Path, max_width: int = 960) -> tuple[int, int, int]:
    """웹 로딩 속도와 선명도를 동시에 유지하도록 최대 폭 960px JPEG(quality=86)로 저장한다."""
    if not src.exists():
        raise FileNotFoundError(f"원본 사진이 없습니다: {src}")
    if HAS_PIL:
        with Image.open(src) as im:
            im = ImageOps.exif_transpose(im)
            if im.mode != "RGB":
                bg = Image.new("RGB", im.size, (255, 255, 255))
                if im.mode in ("RGBA", "LA"):
                    bg.paste(im, mask=im.split()[-1])
                else:
                    bg.paste(im)
                im = bg
            w, h = im.size
            if w > max_width:
                nh = max(1, round(h * (max_width / w)))
                im = im.resize((max_width, nh), Image.Resampling.LANCZOS)
                w, h = im.size
            im.save(dst, format="JPEG", quality=86, optimize=True, progressive=True)
            return w, h, dst.stat().st_size
    shutil.copy2(src, dst)
    return 0, 0, dst.stat().st_size


# 1. 엔비사과 교체 + 다국어 Wikimedia Commons 10종 (총 11건)
COMMONS_ITEMS = [
    {
        "slug": "envy-apple",
        "src": SCRATCH / "envy_preview" / "envy_10.jpg",
        "commons_title": "File:Starr-131226-3101-Malus pumila-Envy fruit from Foodland-Hawea Pl Olinda-Maui (25229302735).jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Starr-131226-3101-Malus_pumila-Envy_fruit_from_Foodland-Hawea_Pl_Olinda-Maui_(25229302735).jpg",
        "license": "CC BY 3.0 us",
        "note": "Wikimedia Commons 검증 실물 사진 교체(흰 접시 위 엔비사과 외관·과육 단면, Forest & Kim Starr, CC BY 3.0 us)",
        "is_replacement": True,
    },
    {
        "slug": "redhyang-kanpei",
        "src": SCRATCH / "mc_preview" / "redhyang-kanpei_3.jpg",
        "commons_title": "File:Kanpei1.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Kanpei1.jpg",
        "license": "CC BY-SA 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(레드향/감평 甘平 단면, CC BY-SA 4.0)",
    },
    {
        "slug": "karahyang-mandarin",
        "src": SCRATCH / "mc_preview" / "karahyang-mandarin.jpg",
        "commons_title": "File:Kara Mandarin producted in Nanki, Mie.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Kara_Mandarin_producted_in_Nanki,_Mie.jpg",
        "license": "CC BY-SA 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(카라향/카라만다린, CC BY-SA 4.0)",
    },
    {
        "slug": "apple-jujube-cheonhwang",
        "src": SCRATCH / "mc_preview" / "apple-jujube-cheonhwang.jpg",
        "commons_title": "File:TaoTa ZiziphusMauritiana.JPG",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:TaoTa_ZiziphusMauritiana.JPG",
        "license": "Public domain",
        "note": "Wikimedia Commons 검증 실물 사진(사과대추/인도대추 외관·단면, Public domain)",
    },
    {
        "slug": "satonishiki-cherry",
        "src": SCRATCH / "mc_preview" / "satonishiki-cherry.jpg",
        "commons_title": "File:品種佐藤錦.JPG",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:%E5%93%81%E7%A8%AE%E4%BD%90%E8%97%A4%E9%8C%A6.JPG",
        "license": "CC BY-SA 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(좌등금 체리 佐藤錦, CC BY-SA 4.0)",
    },
    {
        "slug": "sweetheart-cherry",
        "src": SCRATCH / "mc_preview" / "sweetheart-cherry.jpg",
        "commons_title": "File:Sweetheart Cherries 7839.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Sweetheart_Cherries_7839.jpg",
        "license": "CC BY-SA 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(스위트하트 체리, CC BY-SA 4.0)",
    },
    {
        "slug": "chandler-blueberry",
        "src": SCRATCH / "mc_preview" / "chandler-blueberry.jpg",
        "commons_title": "File:Blueberry Chandler.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Blueberry_Chandler.jpg",
        "license": "CC BY-SA 3.0",
        "note": "Wikimedia Commons 검증 실물 사진(챈들러 블루베리, CC BY-SA 3.0)",
    },
    {
        "slug": "emerald-blueberry",
        "src": SCRATCH / "mc_preview" / "emerald-blueberry.jpg",
        "commons_title": "File:Starr-170720-0229-Vaccinium hybrid-CV Emerald fruit-Hawea Pl Olinda-Maui (36060507220).jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Starr-170720-0229-Vaccinium_hybrid-CV_Emerald_fruit-Hawea_Pl_Olinda-Maui_(36060507220).jpg",
        "license": "CC BY 3.0 us",
        "note": "Wikimedia Commons 검증 실물 사진(에메랄드 블루베리, Forest & Kim Starr, CC BY 3.0 us)",
    },
    {
        "slug": "gaeguri-chamoe",
        "src": SCRATCH / "mc_preview" / "gaeguri-chamoe.jpg",
        "commons_title": "File:개구리참외.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:%EA%B0%9C%EA%B5%AC%EB%A6%AC%EC%B0%B8%EC%99%B8.jpg",
        "license": "CC BY 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(한국 전통 개구리참외, CC BY 4.0)",
    },
    {
        "slug": "queen-mini-pineapple",
        "src": SCRATCH / "mc_preview" / "queen-mini-pineapple.jpg",
        "commons_title": "File:Ananas comosus Victoria P1190440.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Ananas_comosus_Victoria_P1190440.jpg",
        "license": "CC BY-SA 3.0",
        "note": "Wikimedia Commons 검증 실물 사진(퀸·빅토리아 계열 미니 파인애플, CC BY-SA 3.0)",
    },
    {
        "slug": "nam-hom-young-coconut",
        "src": SCRATCH / "mc_preview" / "nam-hom-young-coconut.jpg",
        "commons_title": "File:Young Coconut Drink.jpg",
        "evidence_url": "https://commons.wikimedia.org/wiki/File:Young_Coconut_Drink.jpg",
        "license": "CC BY-SA 4.0",
        "note": "Wikimedia Commons 검증 실물 사진(영코코넛, CC BY-SA 4.0)",
    },
]

# 2. 농촌진흥청·대한민국 정책브리핑 공공누리 제1유형(출처표시) 공식 보도자료 실물 사진 15종
KOGL_DIR = SCRATCH / "kogl1_extracted"
KOGL_ITEMS = [
    {
        "slug": "seolhyang-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image3.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(설향, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "geumsil-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image5.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(금실, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "kingsberry-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image6.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(킹스베리, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "vitaberry-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image7.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(비타베리, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "arihyang-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image4.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(아리향, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "highberry-strawberry",
        "src": KOGL_DIR / "rda_strawberries" / "image8.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000785453",
        "note": "농촌진흥청 보도자료 '생김새는 비슷해도 매력 제각각 국산 딸기' 첨부 공식 실물 사진(하이베리, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "arisu-apple",
        "src": KOGL_DIR / "rda_arisu" / "image4.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000758150",
        "note": "농촌진흥청 보도자료 '이른 추석에도 맛 좋은 사과 아리수 본격 유통' 첨부 공식 스튜디오 실물 사진(아리수, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "hongro-apple",
        "src": KOGL_DIR / "rda_arisu" / "image9.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000758150",
        "note": "농촌진흥청 보도자료 첨부 공식 실물 사진(홍로 사과, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "picnic-apple",
        "src": KOGL_DIR / "rda_picnic_apple" / "image4.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000796281",
        "note": "농촌진흥청 보도자료 '사과 묘목, 소비 경향 맞춰 골라 심으세요' 첨부 공식 스튜디오 실물 사진(피크닉 사과, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "summer-king-apple",
        "src": KOGL_DIR / "rda_picnic_apple" / "image10.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000796281",
        "note": "농촌진흥청 보도자료 첨부 공식 실물 사진(썸머킹 사과, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "wonhwang-pear",
        "src": KOGL_DIR / "rda_chuseok_fruits" / "image13.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000798381",
        "note": "농촌진흥청 보도자료 '추석 과일, 앞으로 해마다 맛있어집니다' 첨부 공식 실물 사진(원황 배, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "greensis-pear",
        "src": KOGL_DIR / "rda_greensis_2" / "image3.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000780736",
        "note": "농촌진흥청 보도자료 '달콤함은 기본, 톡톡 튀는 색이 매력 초록색 배' 첨부 공식 스튜디오 실물 사진(그린시스 배, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "hongju-seedless-grape",
        "src": KOGL_DIR / "rda_grapes" / "image5.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000805702",
        "note": "농촌진흥청 보도자료 '개성 만점 포도 품종' 첨부 공식 스튜디오 실물 사진(홍주씨들리스, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "yellow-dream-nectarine",
        "src": KOGL_DIR / "rda_yellowdream" / "image9.jpg",
        "evidence_url": "https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000791345",
        "note": "농촌진흥청 보도자료 '달콤한 천도 시장 안착 위해 평가회 열어' 첨부 공식 스튜디오 실물 사진(옐로드림, 공공누리 제1유형: 출처표시)",
    },
    {
        "slug": "winter-prince-citrus",
        "src": KOGL_DIR / "korea_winterprince" / "image7.jpg",
        "evidence_url": "https://www.korea.kr/briefing/pressReleaseView.do?newsId=156540860",
        "note": "대한민국 정책브리핑·농촌진흥청 보도자료 '수확기 빠른 국산 만감류' 첨부 공식 스튜디오 실물 사진(윈터프린스, 공공누리 제1유형: 출처표시)",
    },
]

# 정확한 rda_picnic_apple / rda_greensis_2 / rda_yellowdream source_url을 hwpx_extracted.json에서 자동 동기화
hwpx_meta = json.loads((KOGL_DIR / "hwpx_extracted.json").read_text(encoding="utf-8"))
label_to_url = {row["label"]: row["source_url"] for row in hwpx_meta}
for it in KOGL_ITEMS:
    parent_label = it["src"].parent.name
    if parent_label in label_to_url:
        it["evidence_url"] = label_to_url[parent_label]


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main() -> None:
    print(f"Pillow available: {HAS_PIL}")
    used = json.loads(USED_PATH.read_text(encoding="utf-8")) if USED_PATH.exists() else {}
    if not isinstance(used, dict):
        used = {}

    sql_lines = [
        "-- ============================================================================",
        "-- Fruit Archive — 신규 검증 실물 사진 25종 추가 + 엔비사과 실사 교체",
        "-- - Wikimedia Commons 오픈 라이선스(PD/CC0/CC BY/CC BY-SA) 11건 (교체 1 + 신규 10)",
        "-- - 농촌진흥청·대한민국 정책브리핑 공공누리 제1유형(출처표시) 공식 실사 15건",
        "-- - AI 생성 이미지 0건, 전수 육안 감사 통과",
        "-- ============================================================================",
        "",
        "insert into public.data_sources (source_code, name, source_type, base_url, license_type, robots_policy_note, is_active)",
        "values (",
        "  'rda_kogl1_press',",
        "  '농촌진흥청·대한민국 정책브리핑 보도자료 (공공누리 제1유형)',",
        "  'gov_api',",
        "  'https://www.rda.go.kr',",
        "  'KOGL Type 1 (출처표시)',",
        "  '공공누리 제1유형(출처표시): 출처 표시 조건으로 상업적 이용 및 변형·재배포 허용',",
        "  true",
        ") on conflict (source_code) do nothing;",
        "",
    ]

    processed = 0
    for item in COMMONS_ITEMS:
        slug = item["slug"]
        dst = IMG_DIR / f"{slug}.jpg"
        w, h, sz = save_optimized_jpg(item["src"], dst)
        used[slug] = item["commons_title"]
        processed += 1
        print(f"[COMMONS] {slug:26s} -> {w}x{h} ({sz//1024:3d} KB) | {item['license']}")
        img_url = f"/images/varieties/{slug}.jpg?v=2" if item.get("is_replacement") else f"/images/varieties/{slug}.jpg"
        sql_lines.append(
            f"update public.fruit_varieties set hero_image_path = {sql_str(img_url)}, "
            f"hero_image_is_ai_generated = false, updated_at = now() where slug = {sql_str(slug)};"
        )
        sql_lines.append(
            "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
            f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
        )
        sql_lines.append(
            "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at) "
            f"select 'fruit_variety', v.id, 'hero_image_path', ds.id, {sql_str(item['evidence_url'])}, {sql_str(item['note'])}, 'verified', now() "
            f"from public.fruit_varieties v join public.data_sources ds on ds.source_code = 'wikimedia_commons' "
            f"where v.slug = {sql_str(slug)};"
        )

    for item in KOGL_ITEMS:
        slug = item["slug"]
        dst = IMG_DIR / f"{slug}.jpg"
        w, h, sz = save_optimized_jpg(item["src"], dst)
        processed += 1
        print(f"[KOGL-1]  {slug:26s} -> {w}x{h} ({sz//1024:3d} KB) | {item['evidence_url'][:65]}")
        sql_lines.append(
            f"update public.fruit_varieties set hero_image_path = {sql_str('/images/varieties/' + slug + '.jpg')}, "
            f"hero_image_is_ai_generated = false, updated_at = now() where slug = {sql_str(slug)};"
        )
        sql_lines.append(
            "delete from public.source_evidence where entity_type = 'fruit_variety' and field_name = 'hero_image_path' "
            f"and entity_id = (select id from public.fruit_varieties where slug = {sql_str(slug)});"
        )
        sql_lines.append(
            "insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at) "
            f"select 'fruit_variety', v.id, 'hero_image_path', ds.id, {sql_str(item['evidence_url'])}, {sql_str(item['note'])}, 'verified', now() "
            f"from public.fruit_varieties v join public.data_sources ds on ds.source_code = 'rda_kogl1_press' "
            f"where v.slug = {sql_str(slug)};"
        )

    MIG_PATH.write_text("\n".join(sql_lines) + "\n", encoding="utf-8")
    USED_PATH.write_text(json.dumps(used, ensure_ascii=False, indent=2), encoding="utf-8")

    all_files = [f for f in IMG_DIR.iterdir() if f.is_file()]
    total_mb = sum(f.stat().st_size for f in all_files) / (1024 * 1024)
    print(f"\nProcessed: {processed} (1 replacement + 25 new)")
    print(f"Total public/images/varieties files: {len(all_files)} ({total_mb:.2f} MB)")
    print(f"Generated migration: {MIG_PATH}")


if __name__ == "__main__":
    main()
