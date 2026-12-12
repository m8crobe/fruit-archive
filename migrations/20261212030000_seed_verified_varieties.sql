-- Fruit Archive 초기 10개 검증 품종 공식 마스터·별칭·교배·시즌·출처 시드 마이그레이션
-- 원칙:
-- 1) 공식 1차 자료 및 교차 검증된 사실 정보만 기록하며, 미확인 수치는 NULL로 유지한다.
-- 2) 가상 가격·가상 상품·가상 뉴스는 일절 삽입하지 않는다.
-- 3) 멱등성(ON CONFLICT DO NOTHING)을 보장한다.

-- 1. 공식 데이터 출처 마스터
insert into public.data_sources (source_code, name, source_type, base_url, license_type, robots_policy_note, is_active) values
  ('ksvs_pvp', '국립종자원 품종보호권·국가품종목록 (공공데이터포털)', 'gov_api', 'https://www.data.go.kr', '공공데이터 개방', '공공데이터포털 Open API 경유', true),
  ('rda_nongsaro', '농촌진흥청 농사로 (Nongsaro)', 'gov_api', 'https://www.nongsaro.go.kr', '공공누리(개별 확인)', '공식 Open API 및 사실 인용', true),
  ('kamis_at', '한국농수산식품유통공사 KAMIS', 'gov_api', 'https://www.kamis.or.kr', '공공데이터 개방', '공공데이터포털 Open API 경유', true),
  ('usda_grin', 'USDA GRIN-Global', 'overseas_db', 'https://npgsweb.ars-grin.gov', 'U.S. Public Domain (CC0)', '해외 품종 계보 보완용', true),
  ('naro_jp', '일본 농업·식품산업기술종합연구기구 (NARO)', 'overseas_db', 'https://www.naro.go.jp', '출처 표시 사실 인용', '일본 육성 품종 1차 출처', true),
  ('zespri_kr', '제스프리 코리아 공식 자료', 'official_brand', 'https://www.zespri.com/ko-KR', '사실 인용·이미지 무단사용 금지', '공식 보도자료 및 품종 정보 참조', true),
  ('envy_kr', '엔비 사과 코리아 (에이치엔비아시아)', 'official_brand', 'https://envyapple.co.kr', '사실 인용·이미지 무단사용 금지', '국내 독점 유통 공식 안내 참조', true),
  ('homeplus_online', '홈플러스 온라인', 'retailer', 'https://mfront.homeplus.co.kr', '공개 웹 조회', 'robots.txt 허용 및 Content-Signal 확인', true),
  ('ssg_retail', 'SSG.COM (이마트·신세계)', 'retailer', 'https://www.ssg.com', '공개 웹 조회', 'robots.txt 준수·저빈도 탐색', true),
  ('kurly_retail', '마켓컬리', 'retailer', 'https://www.kurly.com', '공개 웹 조회', 'robots.txt 준수·저빈도 탐색', true),
  ('thehyundai_retail', '더현대닷컴', 'retailer', 'https://www.thehyundai.com', '공개 웹 조회', 'robots.txt AI 에이전트 정책 확인', true)
on conflict (source_code) do nothing;

-- 2. 초기 10개 검증 품종 마스터 (검증된 사실만 기입, 미확인 수치 NULL)
insert into public.fruit_varieties (
  category_id, brand_id, slug, official_cultivar_name, name_ko, name_en,
  developer_country, breeder_org, cultivation_countries, developed_year,
  is_korea_distributed, korea_launch_status, korea_first_release_date,
  appearance_color, avg_weight_g, brix_min, brix_max,
  acidity_note, aroma_note, texture_note, ripening_required, storage_guide,
  diff_from_common, publish_status
)
select
  c.id, b.id, v.slug, v.official_cultivar_name, v.name_ko, v.name_en,
  v.developer_country, v.breeder_org, v.cultivation_countries, v.developed_year,
  true, v.korea_launch_status, v.korea_first_release_date,
  v.appearance_color, v.avg_weight_g, v.brix_min, v.brix_max,
  v.acidity_note, v.aroma_note, v.texture_note, v.ripening_required, v.storage_guide,
  v.diff_from_common, 'published'
from (
  values
    (
      'kiwi', 'zespri', 'rubyred-kiwi', 'ZES008', '루비레드 키위', 'Zespri RubyRed Kiwifruit',
      '뉴질랜드', 'Zespri / Plant & Food Research', array['뉴질랜드'], null::integer,
      'confirmed_selling', date '2024-04-19',
      '갈색 껍질 · 선명한 루비빛 붉은 과육', null::numeric, null::numeric, null::numeric,
      '산미가 낮고 베리류 특유의 부드러운 달콤함', '딸기·블루베리 계열의 은은한 천연 베리 향', '부드럽고 과즙이 풍부한 식감',
      true, '단단하면 상온에서 후숙하고, 말랑해지면 냉장 보관하여 빠르게 섭취한다.',
      '그린·썬골드 키위와 달리 과육 전체가 안토시아닌이 풍부한 붉은색을 띠며, 매년 4월 중순~5월 초 약 한 달만 국내에 한정 출하된다.'
    ),
    (
      'apple', 'envy', 'envy-apple', 'Scilate', '엔비 사과', 'Envy Apple',
      '뉴질랜드', 'Plant & Food Research', array['대한민국', '뉴질랜드', '미국'], null::integer,
      'confirmed_selling', null::date,
      '짙은 선홍빛 껍질 · 밝고 치밀한 크림색 과육', null::numeric, null::numeric, null::numeric,
      '신맛이 튀지 않고 단맛과 균형을 이루는 산미', '은은하고 깔끔한 사과 향', '밀도가 높고 매우 아삭하며 잘른 뒤 갈변이 느린 식감',
      false, '수분 증발을 막기 위해 개별 밀봉하여 냉장(0~4℃) 보관한다.',
      '로얄갈라와 브래번을 자연 교배한 클럽 품종으로, 아시아에서는 대한민국(충남 예산·강원 양구·충북 보은 등)에서 독점 재배·유통된다.'
    ),
    (
      'strawberry', null, 'geumsil-strawberry', '금실', '금실 딸기', 'Geumsil Strawberry',
      '대한민국', '경상남도농업기술원', array['대한민국'], null::integer,
      'confirmed_selling', null::date,
      '선명한 붉은빛 원추형 · 윤기 있는 과피', null::numeric, 11.4, 15.0,
      '산미가 과하지 않고 당산 균형이 깔끔함', '은은한 복숭아 향', '설향 대비 과육이 단단하고 치밀해 무름이 적은 식감',
      false, '꼭지를 떼지 않고 씻지 않은 상태로 키친타월을 깔아 밀폐 냉장 보관한다.',
      '매향과 설향을 교배해 육성한 국산 프리미엄 품종으로, 설향보다 경도가 높아 유통성과 수출 경쟁력이 뛰어나고 복숭아 향이 감돈다.'
    ),
    (
      'strawberry', null, 'mannyeonseol-strawberry', '만년설', '만년설 딸기', 'Mannyeonseol White Strawberry',
      '대한민국', '경남 산청 민간 육종 농가', array['대한민국'], null::integer,
      'confirmed_selling', null::date,
      '겉과 속이 하얗거나 연분홍빛을 띠는 과피·과육', null::numeric, 11.0, 14.0,
      '신맛이 거의 없고 부드러운 단맛 중심', '은은하고 달콤한 딸기·파인애플 계열 향', '부드럽고 과즙이 풍부한 식감',
      false, '흰 과피는 멍이 눈에 잘 띄므로 겹치지 않게 담아 냉장 보관하고 가급적 빠르게 섭취한다.',
      '기존 빨간 딸기 재배 중 발견된 자연 돌연변이를 고정한 국산 흰 딸기 품종으로, 덜 익은 듯한 색과 달리 높은 당도와 낮은 산미가 특징이다.'
    ),
    (
      'strawberry', null, 'kingsberry-strawberry', '킹스베리', '킹스베리', 'King''s Berry Strawberry',
      '대한민국', '충청남도농업기술원 과채연구소', array['대한민국'], null::integer,
      'confirmed_selling', null::date,
      '일반 딸기보다 1.5~2배 큰 초대형 선홍색 원추형', null::numeric, 9.8, 12.0,
      '부드럽고 낮은 산미', '입안 가득 퍼지는 은은한 복숭아 향', '과즙이 매우 풍부하고 부드러운 식감',
      false, '크기가 크고 과육이 부드러워 눌리지 않게 1단으로 보관하며 섭취 직전 가볍게 헹군다.',
      'NS001309와 아키히메를 교배한 논산 대표 초대형 대과종 국산 딸기로, 한 입에 베어 물기 어려울 만큼 압도적인 크기와 과즙이 강점이다.'
    ),
    (
      'peach', null, 'sinbi-peach', '신비경복2호', '신비복숭아', 'Sinbi Peach',
      '대한민국', '경북 경산 경복육종농원 (이윤도 명인)', array['대한민국'], null::integer,
      'confirmed_selling', null::date,
      '털 없이 매끈한 붉은 천도 겉면 · 하얀 백도 과육', null::numeric, 11.0, 13.0,
      '일반 천도복숭아보다 신맛이 훨씬 적고 달콤함', '달콤한 백도 특유의 복숭아 향', '후숙 전에는 아삭하고 후숙하면 백도처럼 부드러워지는 식감',
      true, '단단한 상태에서는 상온에서 1~2일 후숙하고, 말랑해지면 냉장 보관 후 먹기 전 잠시 꺼내두면 향이 살아난다.',
      '겉은 털이 없는 천도복숭아지만 속살은 하얀 백도인 백육계 천도 품종으로, 6월 중순~말 약 2주 동안만 집중 출하되는 초단기 시즌 과일이다.'
    ),
    (
      'kiwi', null, 'haegeum-gold-kiwi', '해금', '해금 골드키위', 'Haegeum Gold Kiwifruit',
      '대한민국', '전라남도농업기술원 과수연구소', array['대한민국'], 2010,
      'confirmed_selling', null::date,
      '잔털이 적은 갈색 타원형 껍질 · 선명한 황금빛 과육', null::numeric, 15.0, 16.5,
      '후숙 후 산미가 부드럽게 잦아들며 단맛이 도드라짐', '상큼하고 달콤한 열대과일 계열 향', '과즙이 풍부하고 부드럽게 녹는 식감',
      true, '단단할 때 사과·바나나와 함께 상온에서 후숙하면 빠르게 익으며, 익은 뒤에는 냉장 보관한다.',
      '전라남도농업기술원이 금풍과 옥천을 교배해 2010년 품종보호(제3080호) 등록한 대표 국산 골드키위로, 수입산 대비 신선한 가을~겨울 국내 출하가 강점이다.'
    ),
    (
      'kiwi', null, 'gamhwang-kiwi', '감황', '감황 키위', 'Gamhwang Gold Kiwifruit',
      '대한민국', '농촌진흥청 국립원예특작과학원', array['대한민국'], null::integer,
      'confirmed_selling', null::date,
      '깔끔한 황갈색 껍질 · 진한 황금색 과육', null::numeric, 16.0, 17.5,
      '후숙 시 산미가 줄고 진한 단맛이 강하게 느껴짐', '풍부한 달콤한 골드키위 향', '부드럽고 밀도 있는 과육',
      true, '건물률 17% 이상 기준 수확 과실로, 상온에서 손끝에 살짝 들어갈 때까지 후숙 후 냉장 보관한다.',
      '농촌진흥청이 제주 전문 생산단지를 중심으로 육성·보급한 프리미엄 국산 골드키위로, 충분한 후숙 시 16~17°Bx 이상의 높은 당도가 특징이다.'
    ),
    (
      'citrus', null, 'redhyang-kanpei', '감평', '레드향', 'Redhyang (Kanpei Mandarin)',
      '일본', '에히메현 과수시험장', array['대한민국', '일본'], null::integer,
      'confirmed_selling', null::date,
      '붉은빛이 감도는 납작한 구형 · 쉽게 벗겨지는 얇은 껍질', null::numeric, null::numeric, null::numeric,
      '한라봉보다 산미가 부드럽고 달콤함이 강조됨', '진하고 상쾌한 감귤류 향', '알갱이가 톡톡 터지고 아삭한 식감',
      false, '서늘하고 통풍이 잘되는 곳에 보관하거나 신문지·키친타월로 감싸 냉장 보관한다.',
      '정식 품종명은 감평(甘平)으로 서지향과 폰칸(병감)을 교배한 만감류이며, 일반 감귤보다 붉은 과피와 톡톡 터지는 식감, 1월 전후 최성기가 특징이다.'
    ),
    (
      'grape', null, 'shine-muscat', 'Shine Muscat', '샤인머스캣', 'Shine Muscat Grape',
      '일본', 'NARO (농업·식품산업기술종합연구기구)', array['대한민국', '일본'], null::integer,
      'confirmed_selling', null::date,
      '선명한 연두~황록색 대립 · 씨가 없고 얇은 껍질', null::numeric, 18.0, 20.0,
      '산미가 매우 낮고 진한 단맛 중심', '은은한 머스캣(망고 계열) 향', '껍질째 씹을 때 탱글하고 아삭한 식감',
      false, '씻지 않은 상태로 한 송이씩 종이타월이나 지퍼백에 감싸 냉장 보관한다.',
      '아키츠-21과 하쿠난을 교배한 청포도로 2014년경부터 국내에 본격 보급되었으며, 씨 없이 껍질째 먹는 편의성과 18°Bx 이상의 높은 당도로 대표 품종이 되었다.'
    )
) as v(
  cat_slug, brand_slug, slug, official_cultivar_name, name_ko, name_en,
  developer_country, breeder_org, cultivation_countries, developed_year,
  korea_launch_status, korea_first_release_date,
  appearance_color, avg_weight_g, brix_min, brix_max,
  acidity_note, aroma_note, texture_note, ripening_required, storage_guide,
  diff_from_common
)
join public.fruit_categories c on c.slug = v.cat_slug
left join public.brands b on b.slug = v.brand_slug
on conflict (slug) do nothing;

-- 3. 품종 별칭 시드 (모호한 표기는 is_ambiguous=true로 규칙 자동 매칭 차단)
insert into public.variety_aliases (variety_id, alias_name, alias_type, is_ambiguous)
select fv.id, a.alias_name, a.alias_type, a.is_ambiguous
from (
  values
    ('rubyred-kiwi', 'ZES008', 'official', false),
    ('rubyred-kiwi', '루비레드키위', 'common', false),
    ('rubyred-kiwi', '제스프리 루비레드', 'brand_trade', false),
    ('rubyred-kiwi', '레드키위', 'common', true),
    ('envy-apple', 'Scilate', 'official', false),
    ('envy-apple', '엔비사과', 'common', false),
    ('envy-apple', 'Envy Apple', 'en', false),
    ('geumsil-strawberry', '금실딸기', 'common', false),
    ('geumsil-strawberry', '금실', 'official', false),
    ('mannyeonseol-strawberry', '만년설딸기', 'common', false),
    ('mannyeonseol-strawberry', '흰딸기 만년설', 'common', false),
    ('kingsberry-strawberry', '킹스베리 딸기', 'common', false),
    ('kingsberry-strawberry', 'King''s Berry', 'en', false),
    ('sinbi-peach', '신비경복2호', 'official', false),
    ('sinbi-peach', '신비 복숭아', 'common', false),
    ('haegeum-gold-kiwi', '해금키위', 'common', false),
    ('haegeum-gold-kiwi', '해금 골드키위', 'common', false),
    ('gamhwang-kiwi', '감황키위', 'common', false),
    ('gamhwang-kiwi', '감황 골드키위', 'common', false),
    ('redhyang-kanpei', '감평', 'official', false),
    ('redhyang-kanpei', 'Kanpei', 'en', false),
    ('shine-muscat', '샤인머스켓', 'typo', false),
    ('shine-muscat', '청포도 샤인머스캣', 'common', false)
) as a(slug, alias_name, alias_type, is_ambiguous)
join public.fruit_varieties fv on fv.slug = a.slug
on conflict (variety_id, alias_name) do nothing;

-- 4. 교배 관계 시드
insert into public.variety_relationships (variety_id, related_name_text, relation_type, notes)
select fv.id, r.related_name_text, r.relation_type, r.notes
from (
  values
    ('envy-apple', '로얄갈라 (Royal Gala)', 'maternal_parent', '자연 교배 모본'),
    ('envy-apple', '브래번 (Braeburn)', 'paternal_parent', '자연 교배 부본'),
    ('geumsil-strawberry', '매향', 'maternal_parent', '경남농업기술원 교배 모본'),
    ('geumsil-strawberry', '설향', 'paternal_parent', '경남농업기술원 교배 부본'),
    ('mannyeonseol-strawberry', '설향·장희 계통', 'mutation_of', '재배 중 발견된 자연 돌연변이 선발 고정'),
    ('kingsberry-strawberry', 'NS001309', 'maternal_parent', '충남농업기술원 교배 모본'),
    ('kingsberry-strawberry', '아키히메 (장희)', 'paternal_parent', '충남농업기술원 교배 부본'),
    ('haegeum-gold-kiwi', '금풍', 'maternal_parent', '전남농업기술원 교배 모본 (중국 강서성 수집)'),
    ('haegeum-gold-kiwi', '옥천', 'paternal_parent', '전남농업기술원 교배 부본 (중국 광동 수집)'),
    ('redhyang-kanpei', '서지향', 'maternal_parent', '에히메현 만감류 교배 모본'),
    ('redhyang-kanpei', '폰칸 (병감)', 'paternal_parent', '에히메현 만감류 교배 부본'),
    ('shine-muscat', '아키츠-21 (Akitsu-21)', 'maternal_parent', 'NARO 교배 모본'),
    ('shine-muscat', '하쿠난 (白南)', 'paternal_parent', 'NARO 교배 부본')
) as r(slug, related_name_text, relation_type, notes)
join public.fruit_varieties fv on fv.slug = r.slug
where not exists (
  select 1 from public.variety_relationships vr
  where vr.variety_id = fv.id
    and vr.related_name_text = r.related_name_text
    and vr.relation_type = r.relation_type
);

-- 5. 수확 시기 vs 국내 판매 시즌 분리 시드
insert into public.seasonality (variety_id, country_code, season_type, start_month, end_month, peak_months, notes)
select fv.id, s.country_code, s.season_type, s.start_month, s.end_month, s.peak_months, s.notes
from (
  values
    ('rubyred-kiwi', 'NZ', 'harvest', 3, 4, array[3,4]::smallint[], '뉴질랜드 가을 수확'),
    ('rubyred-kiwi', 'KR', 'korea_retail_sale', 4, 5, array[4]::smallint[], '국내 4월 중순~5월 초 약 1개월 한정 출하'),
    ('envy-apple', 'KR', 'harvest', 10, 11, array[10]::smallint[], '충남 예산·강원 양구 등 국내 수확'),
    ('envy-apple', 'KR', 'korea_retail_sale', 10, 4, array[11,12,1]::smallint[], '10월 말 햇사과 출시 후 저장 물량 소진 시까지'),
    ('geumsil-strawberry', 'KR', 'harvest', 11, 4, array[12,1,2,3]::smallint[], '시설 재배 겨울~봄 수확'),
    ('geumsil-strawberry', 'KR', 'korea_retail_sale', 11, 4, array[12,1,2,3]::smallint[], '겨울~초봄 국내 유통 주력'),
    ('mannyeonseol-strawberry', 'KR', 'harvest', 12, 3, array[1,2]::smallint[], '겨울 시즌 한정 수확'),
    ('mannyeonseol-strawberry', 'KR', 'korea_retail_sale', 12, 3, array[1,2]::smallint[], '겨울 프리미엄 딸기 시즌 판매'),
    ('kingsberry-strawberry', 'KR', 'harvest', 11, 4, array[12,1,2]::smallint[], '논산 주산지 겨울~봄 수확'),
    ('kingsberry-strawberry', 'KR', 'korea_retail_sale', 11, 4, array[12,1,2]::smallint[], '대형마트·백화점·컬리 시즌 판매'),
    ('sinbi-peach', 'KR', 'harvest', 6, 6, array[6]::smallint[], '6월 중순~말 약 2주 조생종 집중 수확'),
    ('sinbi-peach', 'KR', 'korea_retail_sale', 6, 6, array[6]::smallint[], '6월 중순~말 초단기 국내 판매'),
    ('haegeum-gold-kiwi', 'KR', 'harvest', 10, 10, array[10]::smallint[], '10월 중·하순 국내 수확'),
    ('haegeum-gold-kiwi', 'KR', 'korea_retail_sale', 11, 2, array[11,12,1]::smallint[], '가을~겨울 국내 유통'),
    ('gamhwang-kiwi', 'KR', 'harvest', 10, 10, array[10]::smallint[], '제주 10월 상~하순 수확 (건물률 17%↑ 기준)'),
    ('gamhwang-kiwi', 'KR', 'korea_retail_sale', 10, 2, array[11,12]::smallint[], '10월 말~겨울 국내 유통'),
    ('redhyang-kanpei', 'KR', 'harvest', 12, 2, array[1]::smallint[], '제주 12월 말~2월 수확'),
    ('redhyang-kanpei', 'KR', 'korea_retail_sale', 12, 2, array[1]::smallint[], '1월 전후 최성기 판매'),
    ('shine-muscat', 'KR', 'harvest', 8, 10, array[9,10]::smallint[], '8월 말~10월 국내 주산지 수확'),
    ('shine-muscat', 'KR', 'korea_retail_sale', 8, 1, array[9,10,11]::smallint[], '가을 생과 출하 후 저온 저장으로 겨울까지 유통')
) as s(slug, country_code, season_type, start_month, end_month, peak_months, notes)
join public.fruit_varieties fv on fv.slug = s.slug
on conflict (variety_id, country_code, season_type) do nothing;

-- 6. 공식 출처 근거(source_evidence) 시드
insert into public.source_evidence (entity_type, entity_id, field_name, source_id, evidence_url, evidence_quote, verification_status)
select 'fruit_variety', fv.id, e.field_name, ds.id, e.evidence_url, e.evidence_quote, 'verified'
from (
  values
    ('rubyred-kiwi', 'korea_first_release_date', 'zespri_kr', 'https://www.zespri.com/ko-KR', '2024년 4월 한국 공식 출시 (ZES008, 약 1개월 시즌 한정)'),
    ('envy-apple', 'official_cultivar_name', 'envy_kr', 'https://envyapple.co.kr', '품종명 Scilate, 로얄갈라×브래번 교배, 아시아 독점 국내 재배'),
    ('geumsil-strawberry', 'breeder_org', 'rda_nongsaro', 'https://www.nongsaro.go.kr', '경상남도농업기술원 육성 (매향×설향, 평균 당도 약 11.4°Bx)'),
    ('mannyeonseol-strawberry', 'official_cultivar_name', 'ksvs_pvp', 'https://www.data.go.kr', '국립종자원 등록 국산 흰딸기 품종 (자연 돌연변이 선발)'),
    ('kingsberry-strawberry', 'breeder_org', 'rda_nongsaro', 'https://www.nongsaro.go.kr', '충청남도농업기술원 과채연구소 육성 (NS001309×아키히메)'),
    ('sinbi-peach', 'official_cultivar_name', 'ksvs_pvp', 'https://www.data.go.kr', '경북 경산 경복육종농원 육성, 정식 육성명 신비경복2호'),
    ('haegeum-gold-kiwi', 'breeder_org', 'ksvs_pvp', 'https://www.data.go.kr', '전라남도농업기술원 육성, 2010년 품종보호 제3080호 등록 (금풍×옥천)'),
    ('gamhwang-kiwi', 'breeder_org', 'rda_nongsaro', 'https://www.nongsaro.go.kr', '농촌진흥청 국립원예특작과학원 육성 국산 골드키위 (후숙 후 16~17°Bx)'),
    ('redhyang-kanpei', 'official_cultivar_name', 'rda_nongsaro', 'https://www.nongsaro.go.kr', '정식 품종명 감평(甘平), 서지향×폰칸 교배 만감류'),
    ('shine-muscat', 'breeder_org', 'naro_jp', 'https://www.naro.go.jp', '일본 NARO 육성 (아키츠-21×하쿠난), 국내 18°Bx 이상 기준 관리')
) as e(slug, field_name, source_code, evidence_url, evidence_quote)
join public.fruit_varieties fv on fv.slug = e.slug
join public.data_sources ds on ds.source_code = e.source_code
where not exists (
  select 1 from public.source_evidence se
  where se.entity_type = 'fruit_variety'
    and se.entity_id = fv.id
    and se.field_name = e.field_name
);
