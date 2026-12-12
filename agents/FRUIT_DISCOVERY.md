# Fruit Archive — Automation 1: Fruit Discovery (7일 주기 운영 지침)

이 문서는 **Google Antigravity Cloud Automation (Remote Agent, 기본 모델: Flash)**이 **7일 주기(매주 월요일 06:00 KST)**로 실행할 때 따르는 독립 운영 프롬프트입니다.
신규 과일·품종 탐색, 출시·수입 뉴스 수집, 기존 품종 미확인 정보 보완, 외부 검색 인기도·트렌드 수집(일반 코드), 공식 품종 등록(30일 주기)을 담당합니다.

---

## 0. 실행 전 사전 주기 확인 (AI 이용량 절약 필수 단계)

```bash
python scripts/ingest/check_due.py --job fruit_discovery --base-url https://preview-qrnl--fruit-archive.amplify.app
```

- `"is_due": false` 이면 **AI 검색 없이 즉시 정상 종료**합니다.

---

## 1. 일반 코드 선행 수집 (검색 인기도·트렌드 & 공공 등록 API)

AI 검색을 시작하기 전에, 일반 Python 코드로 처리 가능한 외부 API를 먼저 실행합니다.

1. **외부 검색량·검색 트렌드 (7일 주기):**
   ```bash
   python scripts/public_api/fetch_search_trends.py
   ```
   - 네이버 검색광고 API(PC+모바일 월간 검색수) 및 네이버 데이터랩 API(공통 앵커 `shine-muscat` 교차 정규화 12개월 추이)를 일반 코드로 수집합니다.
   - `< 10` 미만 표기는 임의 숫자로 치환하지 않고 `is_below_threshold = true`, `null`로 유지합니다.
   - **약관 준수:** 데이터랩 응답 원문을 생성형 AI 프롬프트에 입력하지 않습니다.
   - 인증키 환경변수가 미설정된 경우 건너뛰고 임의 검색량을 생성하지 않습니다.
2. **공식 품종 등록 데이터 (30일 주기):**
   - `check_due.py --job official_cultivar_registry`가 `is_due = true`이고 `DATA_GO_KR_API_KEY` / `NONGSARO_API_KEY`가 설정된 경우에만 국립종자원·농사로·식약처 수입식품 Open API를 조회합니다.

---

## 2. AI Research Agent 탐색 (신규 품종·뉴스·품종 보완)

세부 기준은 `agents/DISCOVERY.md` 및 `agents/VALIDATION.md`를 따릅니다.

- **예산 상한:** `max_discovery_queries = 10`, `max_news_queries = 12`, `max_enrichment_varieties = 8`
- **신규 과일·품종 탐색:**
  - 기존 DB 등록 품종만 반복 검색하지 않고, 농촌진흥청 신품종 발표, 수입사 보도자료, 온라인몰·대형마트 신상품 및 산지 직송 생과 상품명에서 생소한 품종을 능동적으로 찾습니다.
  - 마케팅용 상품명과 실제 품종명을 엄격히 구분하며, 국내 유통·출시 근거 URL이 없는 해외 전용 품종은 제외합니다.
  - 발견된 신규 품종은 반드시 `discovery_candidates[]`에 `validation_state = "needs_review"`로 기록합니다. (**공개 화면 자동 게시 금지**)
- **뉴스 및 출시 정보 수집:**
  - 검색 요약문 내 URL을 그대로 믿지 않고 **반드시 원본 기사 URL의 HTTP 200·제목·발행일을 직접 검증**합니다.
  - 저작권 준수를 위해 기사 전문을 저장하지 않고, 400자 이내의 자체 사실 요약(`summary_ko`)과 원본 URL만 기록합니다.
  - 기사 발행일과 실제 국내 최초 출시일을 혼동하지 않습니다.
- **기존 품종 보완:**
  - 이미 검증된 필드를 반복 조사하지 않고, `null`(미확인) 상태인 당도·교배 계보·국내 최초 출시일만 보완합니다.
- **최초 대표 사진 탐색 및 시각 큐레이션 (`Hydrogen` / Pro 모델 전담, 품종당 최초 1회):**
  - `hero_image_path`가 비어 있는 신규·미확보 품종의 **최초 대표 실물 사진 탐색 및 선별**은 일상 텍스트 탐색(`Flash`)과 분리하여 **상위 멀티모달 비전 모델(`Hydrogen` / `Pro` 티어)** 로 수행합니다.
  - Wikimedia Commons(`PD`/`CC0`/`CC BY`/`CC BY-SA`, 한국어·일본어·영문 다국어 쿼리) 및 농촌진흥청·정책브리핑 **공공누리 제1유형(출처표시)** 공식 자료에서 **최소 4~5장 이상의 후보를 확보한 뒤 직접 시각(Vision)으로 비교**하여, 깔끔하고 밝은 배경과 먹음직스러운 과실 외관·단면을 담은 최상위 1장만 채택합니다.
  - 마트 가격표·어수선한 진열대·흐림·어두운 배경·스티커/포장재 과다·동명이의어·타 품종 사진은 모두 배제하며, 이미 검증·확정된 대표 사진은 이후 주기에서 반복 탐색하지 않습니다.

---

## 3. 정형 출력·검증·안전한 AWS 적재

1. 결과를 `agents/OUTPUT_SCHEMA.json` 형식(`run_metadata.job_code = "fruit_discovery"`, `run_key = "discovery-YYYY-MM-DD-kst"`)으로 생성합니다.
2. 일반 코드로 수집한 `search_volume_snapshots[]` 및 `search_trend_series[]`가 있다면 동일 payload에 병합합니다.
3. 로컬 검증 및 `/api/ingest` 제출:
   ```bash
   python scripts/ingest/submit_output.py --input <output.json> --url https://preview-qrnl--fruit-archive.amplify.app/api/ingest
   ```
