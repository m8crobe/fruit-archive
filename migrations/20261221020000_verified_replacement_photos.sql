-- 품종이 명시된 실사 22건을 연결한다. 원본 파일과 이전 근거는 보존한다.
-- 기존 12개 마이그레이션 이후 별도로 사진을 변경한 품종은 건너뛴다.
-- 개별 파일의 저자와 적용 조건은 각 근거와 docs/PHOTO_SOURCES.md에 기록한다.
UPDATE public.data_sources
SET license_type = '파일별 확인 · CC0 / 퍼블릭 도메인 / CC BY / CC BY-SA'
WHERE source_code = 'wikimedia_commons'
  AND license_type = 'CC0 / Public domain / CC BY 4.0';

WITH photos(slug, old_path, new_path, source_code, url, credit) AS (
  VALUES
    ('sweetgold-kiwi', NULL, '/images/varieties/051000/sweetgold-kiwi.jpg', 'rda_kogl1_press',
     'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&dataNo=100000783416&mode=view',
     '스위트골드 키위 · 농촌진흥청(rda.go.kr) 2022년 보도자료 · “국산 골드키위 경쟁력 높인다” 산학관연 협력 · PDF 1쪽의 스위트골드 사진 · 공공누리 제1유형'),
    ('supergold-pear', NULL, '/images/varieties/051000/supergold-pear.jpg', 'rda_kogl1_press',
     'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&dataNo=100000804866&mode=view',
     '슈퍼골드 배 · 농촌진흥청(rda.go.kr) 2025년 보도자료 · 과즙 꽉 찬 색다른 우리 배 맛볼까? 울산서 시식 판매 행사 · 첨부 문서의 슈퍼골드 사진 7번 · 공공누리 제1유형'),
    ('harye-wase-mandarin', NULL, '/images/varieties/051000/harye-wase-mandarin.jpg', 'rda_kogl1_press',
     'https://www.rda.go.kr/board/board.do?boardId=farmprmninfo&prgId=day_farmprmninfoEntry&dataNo=100000791496&mode=view',
     '하례조생 감귤 · 농촌진흥청(rda.go.kr) 2023년 보도자료 · 농촌진흥청 개발 ‘콩’, ‘감귤’ 우수 품종상 장관상 받아 · 수상 품종 표의 하례조생 사진 8번 · 공공누리 제1유형'),
    ('daebong-hachiya-persimmon', '/images/varieties/daebong-hachiya-persimmon.jpg', '/images/varieties/051000/daebong-hachiya-persimmon.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Koshuhyakume_Persimmon.JPG',
     '대봉감 (갑주백목) · さかおり · Koshuhyakume Persimmon.JPG · 위키미디어 공용 제공 축소본 · CC BY-SA 3.0'),
    ('redhyang-kanpei', '/images/varieties/redhyang-kanpei.jpg?v=2', '/images/varieties/051000/redhyang-kanpei.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Kanpei3.jpg',
     '레드향 · Jpbrigand2 · Kanpei3.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('hayward-green-kiwi', '/images/varieties/hayward-green-kiwi.jpg', '/images/varieties/051000/hayward-green-kiwi.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Kiwi_(Actinidia_chinensis)_1_Luc_Viatour.jpg',
     '그린키위 (헤이워드) · Luc Viatour / https://Lucnix.be · Kiwi (Actinidia chinensis) 1 Luc Viatour.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 2.5'),
    ('melogold-grapefruit', '/images/varieties/melogold-grapefruit.jpg', '/images/varieties/051000/melogold-grapefruit.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Melogold_Hybrid.jpg',
     '메로골드 자몽 · Jpbrigand2 · Melogold Hybrid.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('fuyu-persimmon', '/images/varieties/fuyu-persimmon.jpg', '/images/varieties/051000/fuyu-persimmon.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Persimmon_(fuyu).jpg',
     '부유 단감 · Rhododendrites · Persimmon (fuyu).jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('jonathan-hongok-apple', '/images/varieties/jonathan-hongok-apple.jpg', '/images/varieties/051000/jonathan-hongok-apple.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Malus_Jonathan_4534.jpg',
     '홍옥 사과 · Sven Teschke · Malus Jonathan 4534.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 3.0 DE'),
    ('cripps-pink-apple', '/images/varieties/cripps-pink-apple.jpg', '/images/varieties/051000/cripps-pink-apple.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Apple_Pink_Lady.jpg',
     '핑크레이디 사과 · Krzysztof Golik · Apple Pink Lady.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('kyoho-geobong-grape', '/images/varieties/kyoho-geobong-grape.jpg', '/images/varieties/051000/kyoho-geobong-grape.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:%E5%B7%A8%E5%B3%B0.jpg',
     '거봉 포도 · GGGLS · 巨峰.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('nam-dok-mai-mango', '/images/varieties/nam-dok-mai-mango.jpg?v=2', '/images/varieties/051000/nam-dok-mai-mango.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Mango_fruit_Nam_Dok_Mai.jpg',
     '태국 남독마이 골드망고 · Ivar Leidus · Mango fruit Nam Dok Mai.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('lapins-cherry', '/images/varieties/lapins-cherry.jpg', '/images/varieties/051000/lapins-cherry.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Lapins_cherries_in_bowl.jpg',
     '라핀 체리 · DrThneed · Lapins cherries in bowl.jpg · 위키미디어 공용 제공 축소본 · CC BY 4.0'),
    ('sungold-zesy002-kiwi', '/images/varieties/sungold-zesy002-kiwi.jpg', '/images/varieties/051000/sungold-zesy002-kiwi.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Zespri_SunGold_20250410_185802.jpg',
     '썬골드 키위 (제스프리 골드) · Prosperosity · Zespri SunGold 20250410 185802.jpg · 위키미디어 공용 제공 축소본 · CC BY 4.0'),
    ('hongyang-red-kiwi', '/images/varieties/hongyang-red-kiwi.jpg', '/images/varieties/051000/hongyang-red-kiwi.png', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:The_fruit_of_%E2%80%98Hongyang%E2%80%99.png',
     '홍양 레드키위 · Zhiming Zhang, Yuhong Gao, Wenjuan Zhao, Zhuo Wei, Xiaozhen Liu, Hanyao Zhang · The fruit of ‘Hongyang’.png · 위키미디어 공용 제공 축소본 · CC BY 4.0'),
    ('eureka-lemon', '/images/varieties/eureka-lemon.jpg', '/images/varieties/051000/eureka-lemon.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Citrus_%C3%97_limon_-_Eureka_-_Fruits.jpg',
     '유레카 레몬 · Genet · Citrus × limon - Eureka - Fruits.jpg · 위키미디어 공용 원본 · CC BY-SA 3.0 DE'),
    ('tarocco-blood-orange', '/images/varieties/tarocco-blood-orange.jpg', '/images/varieties/051000/tarocco-blood-orange.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Arance_MG_4104.JPG',
     '타로코 블러드 오렌지 · Assianir · Arance MG 4104.JPG · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('valencia-orange', '/images/varieties/valencia-orange.jpg?v=2', '/images/varieties/051000/valencia-orange.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Starr_070730-7915_Citrus_sinensis.jpg',
     '발렌시아 오렌지 · Forest & Kim Starr · Starr 070730-7915 Citrus sinensis.jpg · 위키미디어 공용 제공 축소본 · CC BY 3.0'),
    ('red-lady-solo-papaya', '/images/varieties/red-lady-solo-papaya.jpg', '/images/varieties/051000/red-lady-solo-papaya.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Red_Lady_Fruit_LS.jpg',
     '레드레이디 완숙 파파야 · Vijayanrajapuram · Red Lady Fruit LS.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('wonderful-pomegranate', '/images/varieties/wonderful-pomegranate.jpg', '/images/varieties/051000/wonderful-pomegranate.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Melagrane_variet%C3%A0_Wonderful_azienda_agricola_gallo,_squeezelife.jpg',
     '원더풀 석류 (캘리포니아 석류) · Squeezelife · Melagrane varietà Wonderful azienda agricola gallo, squeezelife.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0'),
    ('rongrien-rambutan', '/images/varieties/rongrien-rambutan.jpg', '/images/varieties/051000/rongrien-rambutan.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:9938Rambutan_in_the_Philippines_43.jpg',
     '롱리엔 람부탄 · Judgefloro · 9938Rambutan in the Philippines 43.jpg · 위키미디어 공용 제공 축소본 · CC0 1.0'),
    ('ruby-red-grapefruit', '/images/varieties/ruby-red-grapefruit.jpg', '/images/varieties/051000/ruby-red-grapefruit.jpg', 'wikimedia_commons',
     'https://commons.wikimedia.org/wiki/File:Ruby_red_grapefruit_organic.jpg',
     '루비레드 자몽 · Zenyrgarden · Ruby red grapefruit organic.jpg · 위키미디어 공용 제공 축소본 · CC BY-SA 4.0')
), changed AS (
  UPDATE public.fruit_varieties AS fv
  SET hero_image_path = p.new_path,
      hero_image_is_ai_generated = FALSE,
      updated_at = NOW()
  FROM photos AS p
  JOIN public.data_sources AS ds ON ds.source_code = p.source_code
  WHERE fv.slug = p.slug
    AND fv.hero_image_path IS NOT DISTINCT FROM p.old_path
  RETURNING fv.id, ds.id AS source_id, p.url, p.credit
)
INSERT INTO public.source_evidence
  (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status, verified_at)
SELECT 'variety', id, 'hero_image_path', source_id, url, credit, 'verified', NOW()
FROM changed;
