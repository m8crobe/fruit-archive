-- =============================================================================
-- Fruit Archive: Add 14 Verified Popular & Missing Variety Photos
-- - 13 verified open-license real photos (9 RDA/korea.kr KOGL-1, 3 Wikimedia Commons
--   CC BY-SA 4.0 / UK NFC OGL 2, 1 Openverse Flickr CC BY 2.0)
-- - 1 transparently flagged AI studio reference (jukhyang-strawberry, is_ai=true)
-- - Strictly idempotent: inserts openverse_cc source safely + replaces hero evidence
-- =============================================================================

INSERT INTO public.data_sources (source_code, name, source_type, base_url, license_type, robots_policy_note, is_active)
VALUES (
  'openverse_cc',
  'Openverse / Flickr Creative Commons (오픈 라이선스 실물 사진)',
  'overseas_db',
  'https://openverse.org',
  'CC0 / CC BY 2.0 / CC BY 4.0 / CC BY-SA',
  '상업·재배포 허용(NC/ND 제외) CC 라이선스 원본만 출처 표기와 함께 로컬 자산화',
  true
)
ON CONFLICT (source_code) DO NOTHING;

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/gamhong-apple.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'gamhong-apple';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'gamhong-apple')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&dataNo=100000783037&mode=view',
       '농촌진흥청 보도자료(dataNo=100000783037, 공공누리 제1유형) 첨부 감홍 사과 공식 실사(감홍사과.png · 둥근 모서리 여백만 절제 정리)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'gamhong-apple';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/jukhyang-strawberry.jpg',
    hero_image_is_ai_generated = true,
    updated_at = NOW()
WHERE slug = 'jukhyang-strawberry';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'jukhyang-strawberry')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/',
       '담양군농업기술센터 육성 죽향 딸기 품종 외형(광택 있는 진홍색 원추형·단단한 적홍색 과육 단면) 기반 AI 스튜디오 참고 이미지 (실물 오픈라이선스 사진 확보 시 우선 대체)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'jukhyang-strawberry';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/tsugaru-apple.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'tsugaru-apple';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'tsugaru-apple')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Cross_section_of_Tsugaru,_National_Fruit_Collection_(acc._1981-115).jpg',
       '영국 National Fruit Collection 공식 쓰가루 사과 표본·단면 실사 (Wikimedia Commons, Open Government Licence v2.0 · 하단 눈금자 영역만 제외 크롭)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'tsugaru-apple';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/ruby-s-apple.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'ruby-s-apple';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'ruby-s-apple')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000752474',
       '농촌진흥청 보도자료 「작고 맛있는 사과, 새 품종 심으세요」(dataNo=100000752474, 공공누리 제1유형) <사과 루비에스> 공식 스튜디오 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'ruby-s-apple';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/green-papaya.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'green-papaya';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'green-papaya')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Carica_papaya_19zz.jpg',
       'Wikimedia Commons 미숙 청파파야 실사 (File:Carica papaya 19zz.jpg, CC BY-SA 4.0 · 원본 무보정)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'green-papaya';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/hwangkeumbae-pear.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'hwangkeumbae-pear';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'hwangkeumbae-pear')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000608638',
       '농촌진흥청 보도자료 「우리 배 품종 우수성, 맛보고 확인하세요」(dataNo=100000608638, 공공누리 제1유형) 황금배 공식 실사(IMG_0026_황금배_보정.jpg)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'hwangkeumbae-pear';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/chuhee-plum.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'chuhee-plum';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'chuhee-plum')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000804680',
       '농촌진흥청 보도자료 「만생종 자두, 폭염으로 생리장해 우려…관리 철저」(dataNo=100000804680, 공공누리 제1유형) 추희 자두 공식 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'chuhee-plum';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/sinano-sweet-apple.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'sinano-sweet-apple';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'sinano-sweet-apple')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.flickr.com/photos/31694680@N00/51567035827',
       'Openverse / Flickr Keiichiro Shikano 시나노스위트 사과 실사 (SDIM0017, CC BY 2.0 · 상단 배경 여백 정리)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'openverse_cc'
WHERE fv.slug = 'sinano-sweet-apple';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/gamhwang-kiwi.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'gamhwang-kiwi';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'gamhwang-kiwi')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&mode=updateCnt&dataNo=100000790854',
       '농촌진흥청 보도자료 「달콤한 골드키위 감황 제주산 첫 수확」(dataNo=100000790854, 공공누리 제1유형) 감황 골드키위 단면 공식 스튜디오 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'gamhwang-kiwi';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/hwasan-pear.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'hwasan-pear';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'hwasan-pear')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000608638',
       '농촌진흥청 보도자료 「우리 배 품종 우수성, 맛보고 확인하세요」(dataNo=100000608638, 공공누리 제1유형) 화산 배(풍수×만삼길) 공식 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'hwasan-pear';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/shinhwa-pear.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'shinhwa-pear';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'shinhwa-pear')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?mode=view&prgId=day_farmprmninfoEntry&dataNo=100000798381',
       '농촌진흥청 보도자료 「추석 과일, 앞으로 해마다 맛있어집니다」(dataNo=100000798381, 공공누리 제1유형) 신화 배 공식 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'shinhwa-pear';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/cheongsu-grape.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'cheongsu-grape';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'cheongsu-grape')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&dataNo=100000436160&mode=view',
       '농촌진흥청 보도자료 「포도주 품종으로 청수 최고자리 등극」(dataNo=100000436160, 공공누리 제1유형) 청수 포도 공식 실사',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'cheongsu-grape';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/sunfre-nectarine.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'sunfre-nectarine';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'sunfre-nectarine')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://commons.wikimedia.org/wiki/File:Nectarine_on_white.jpg',
       'Wikimedia Commons 천도복숭아 화이트 스튜디오 실사 (File:Nectarine on white.jpg, CC BY-SA 4.0 · 원본 무보정)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'wikimedia_commons'
WHERE fv.slug = 'sunfre-nectarine';

UPDATE fruit_varieties
SET hero_image_path = '/images/varieties/mihong-peach.jpg',
    hero_image_is_ai_generated = false,
    updated_at = NOW()
WHERE slug = 'mihong-peach';
DELETE FROM source_evidence
WHERE entity_type = 'variety'
  AND entity_id = (SELECT id FROM fruit_varieties WHERE slug = 'mihong-peach')
  AND field_name = 'hero_image_path';
INSERT INTO source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', fv.id, 'hero_image_path', ds.id,
       'https://www.korea.kr/briefing/pressReleaseView.do?newsId=156139264',
       '대한민국 정책브리핑·농촌진흥청 보도자료(newsId=156139264, 공공누리 제1유형) 국산 조생종 미홍 복숭아 공식 실사 (하단 텍스트 여백만 제외 크롭)',
       'verified', NOW()
FROM fruit_varieties fv
JOIN data_sources ds ON ds.source_code = 'rda_kogl1_press'
WHERE fv.slug = 'mihong-peach';
