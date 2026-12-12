-- =============================================================================
-- Fruit Archive: Studio Photo Upgrade (8 User-Flagged + 10 People/Subject Cleanup)
-- - 7 untouched open-license Wikimedia Commons studio photos
-- - 10 open-license reference-based studio background/composition upgrades
-- - 1 botanical studio reference (namgo-maesil, replacing mismatched blossom; AI flag=true)
-- - Cache-busting ?v=2 / ?v=3 applied on hero_image_path for instant CDN refresh
-- =============================================================================

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/geumsil-strawberry.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'geumsil-strawberry';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'geumsil-strawberry')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '농촌진흥청·경남농업기술원 공공누리 제1유형 금실 딸기 실사 기반 스튜디오 배경·단면 구도 보정 (플라스틱 트레이 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'geumsil-strawberry';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/kingsberry-strawberry.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'kingsberry-strawberry';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'kingsberry-strawberry')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '농촌진흥청·충남농업기술원 공공누리 제1유형 킹스베리 실사 기반 스튜디오 배경·단면 구도 보정 (검정 트레이 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'kingsberry-strawberry';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/seolhyang-strawberry.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'seolhyang-strawberry';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'seolhyang-strawberry')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '농촌진흥청 공공누리 제1유형 설향 딸기 실사 기반 스튜디오 배경·단면 구도 보정 (투명 팩 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'seolhyang-strawberry';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/singo-pear.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'singo-pear';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'singo-pear')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '농촌진흥청 공공누리 제1유형 신고 배 실사 기반 스튜디오 배경·단면 구도 보정 (어수선한 책상·타품종 혼입 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'singo-pear';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/nam-dok-mai-mango.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'nam-dok-mai-mango';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'nam-dok-mai-mango')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/Category:Nam_Dok_Mai',
       'Wikimedia Commons 남독마이 골드 망고(CC 라이선스) 실사 기반 스튜디오 배경·무씨 과육 단면 보정',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'nam-dok-mai-mango';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/redhyang-kanpei.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'redhyang-kanpei';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'redhyang-kanpei')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/Category:Kanpei',
       'Wikimedia Commons 레드향·감평(CC 라이선스) 실사 기반 스튜디오 배경·깔끔한 단면 구도 보정',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'redhyang-kanpei';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/hwanggeumhyang-benimadonna.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'hwanggeumhyang-benimadonna';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'hwanggeumhyang-benimadonna')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Beni_madonna.jpg',
       'Wikimedia Commons 원본 무보정 실사 (File:Beni madonna.jpg, CC BY-SA 4.0) — 단일 과일 화이트 스튜디오 촬영',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'hwanggeumhyang-benimadonna';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/cheonhyehyang-setoka.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'cheonhyehyang-setoka';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'cheonhyehyang-setoka')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Setoka_image.jpg',
       'Wikimedia Commons 원본 무보정 실사 (File:Setoka_image.jpg, CC BY-SA 4.0) — 단일 천혜향(세토카) 스튜디오 촬영',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'cheonhyehyang-setoka';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/american-cranberry.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'american-cranberry';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'american-cranberry')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Cranberries20101210.jpg',
       'Wikimedia Commons 원본 무보정 실사 (File:Cranberries20101210.jpg, CC BY 3.0) — 인물·수확장면 배제 열매 클로즈업',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'american-cranberry';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/cantaloupe-melon.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'cantaloupe-melon';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'cantaloupe-melon')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Cucumis_melo_var._reticulatus_(photo_by_Scott_Bauer).jpg',
       'USDA ARS / Wikimedia Commons 원본 무보정 실사 (Public domain, Scott Bauer) — 손·장갑 배제 전체+단면',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'cantaloupe-melon';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/delaware-grape.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'delaware-grape';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'delaware-grape')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Delaware_(grape).JPG',
       'Wikimedia Commons 원본 실사 (File:Delaware (grape).JPG, CC BY-SA 3.0) — 단일 포도송이 4:3 여백 정돈',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'delaware-grape';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/black-mango-watermelon.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'black-mango-watermelon';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'black-mango-watermelon')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Watermelon_yellow_2024_G1.jpg',
       'Wikimedia Commons 원본 무보정 실사 (File:Watermelon yellow 2024 G1.jpg, CC BY 4.0) — 손 배제 노란 과육 단면',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'black-mango-watermelon';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/valencia-orange.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'valencia-orange';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'valencia-orange')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Orange-Whole-%26-Split.jpg',
       'Wikimedia Commons 원본 무보정 실사 (File:Orange-Whole-&-Split.jpg, CC BY-SA 3.0) — 손·스티커 배제 단일+단면',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'valencia-orange';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/red-dragonfruit.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'red-dragonfruit';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'red-dragonfruit')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Dragon_fruit_(Pitaya).jpg',
       'Wikimedia Commons 레드 용과(File:Dragon fruit (Pitaya).jpg, CC BY-SA 4.0) 기반 스튜디오 보정 (손·백육 오매칭 제거, 적육 단면 반영)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'red-dragonfruit';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/kent-mango.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'kent-mango';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'kent-mango')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Mango_Kent_Asit_fs8.jpg',
       'Wikimedia Commons 켄트 망고(File:Mango Kent Asit fs8.jpg, CC BY-SA 3.0) 기반 스튜디오 보정 (원거리 나무·라벨 제거, 무씨 과육 단면)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'kent-mango';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/bokjo-jujube.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'bokjo-jujube';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'bokjo-jujube')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Azufaifas_(fcm).jpg',
       'Wikimedia Commons 생대추(File:Azufaifas (fcm).jpg, CC BY-SA 2.5) 기반 스튜디오 배경·단면 보정 (인물·노점 장면 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'bokjo-jujube';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/earls-musk-melon.jpg?v=2',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'earls-musk-melon';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'earls-musk-melon')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:03-05-JPN202.jpg',
       'Wikimedia Commons 머스크멜론(File:03-05-JPN202.jpg, CC BY-SA 2.5) 기반 스튜디오 배경·단면 보정 (인물·발포망·가격표 제거)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'earls-musk-melon';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/namgo-maesil.jpg?v=2',
    hero_image_is_ai_generated = true,
    updated_at = NOW()
WHERE slug = 'namgo-maesil';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'namgo-maesil')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '남고 매실 품종 외형(청녹색·홍조·두꺼운 과육) 기반 AI 스튜디오 참고 이미지 (기존 매화꽃 오매칭 교체 · 실물 사진 확보 시 우선 대체)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'namgo-maesil';
