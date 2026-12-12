# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> 라이브 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (`eu-north-1`, AWS Amplify Gen 3 Basic \$0 무료 플랜)

---

## 1. 현재 완료된 전체 구현 및 실증 상태

1. **AWS Amplify Gen 3 `preview` 인프라 및 11종 마이그레이션 적용 완료:**
   - 27개 PostgreSQL 17 테이블 + 전 테이블 RLS(`anon` SELECT 전용) + Bearer/SigV4 제한 쓰기 API(`POST /api/ingest`)
   - **초기 대량 카탈로그 구축 완료:** 과일 종류 **50종**(+44), 공개 세부 품종 **175종**(+165, 출처 근거 100% 확보), 판매처 **20곳**(내부 검증·중복 방지 전용 보관), 관리 검색 키워드 **209개**(동명이의어 제외 규칙 포함), 3개 독립 자동화 주기 상태(`collection_job_state`).
   - **주의 (마이그레이션 불변성):** 이미 AWS `preview`에 적용된 11개 SQL 파일(`20261212020000`~`20261212050800`)은 체크섬이 고정되어 있으므로 절대 수정하지 말고, 이후 변경은 반드시 새 타임스탬프 마이그레이션 파일로 추가합니다.
2. **스튜디오 톤 UI & 검증 사진 123종(70.3%) 리뉴얼 완료 (`migrations/20261212050800`):**
   - Wikimedia Commons 오픈 라이선스(`PD`/`CC0`/`CC BY`/`CC BY-SA`) + 농촌진흥청 **공공누리 제1유형** 기반 123종 사진 확보 및 **18종 집중 리뉴얼** 완료(사용자 지적 8종 — 금실·킹스베리·설향·신고배·황금향·남독마이·레드향·천혜향 + 전수 감사 인물/손/꽃 오매칭 10종 전면 교체, 깨진 이미지·인물 사진 **0건**).
   - 최초 대표 사진 탐색·선별은 `Hydrogen` (`Pro` 티어), 스튜디오 배경·구도 편집은 이미지 편집 모델, 일상 3일/7일 가격·뉴스 수집은 `Flash` 모델로 이원화 확정.
   - 메인 화면(`/`) 전체 13개 카드 **100% 사진** 노출, `/fruits` 도감 상위 36개 카드 **100% 사진** 배치.
3. **비광고성 익명 시세 UI & 공공 API 90일 시계열 실측 적재 완료 (`DeploymentID r6pz39ptad`):**
   - 공개 화면(`/`, `/fruits/[slug]`, `/data-lab`)에서 판매 채널 구분, 개별 쇼핑몰/마트/백화점명, 외부 구매 링크를 **전면 제거**하여 도감 본연의 에디토리얼 톤을 확보했습니다.
   - 공공데이터포털(`DATA_GO_KR_API_KEY`) aT/KAMIS 일별·최근일자 소매 가격 API를 연동(`scripts/public_api/collect_at_kamis_prices.py`)해 **20개 과일 품종의 최근 90일 공공 평균 소매가 649건**을 멱등성 적재했습니다(`가격 확보 품종 28종`, `누적 상품 54건`, `누적 가격 기록 682건`, `공공 API 수집 649건`, 국립종자원 품종코드 55,493건 API 정상 확인).
   - 내부 PostgreSQL(`retailers`, `products`, `price_history`, `product_url`)에는 소비자 실측 33개 상품 + aT/KAMIS 21개 공공 시계열을 분리 관리하며, 공개 화면에는 비광고성 익명 시세 및 90일 변동 그래프만 노출합니다.
4. **네이버 검색광고 API 연동 완료 — 전체 175종 실제 월간 검색량 및 인기순 TOP 10 활성화:**
   - `scripts/public_api/collect_naver_searchad_all.py`로 전체 175종(142종 실수치 + 33종 `<10` 정직 표기, 일반 과일명·동명이의어 5종 오염 차단)을 수집·멱등성 적재 완료.
   - 메인 `지금 인기 있는 과일 TOP 10`·`12월 관심도 높은 제철 과일`, 도감 기본 `인기순` 정렬·순위 배지, 품종 상세 PC/모바일 검색량·전체/과일별 순위, Data Lab `175/175종 (100%)` 지표가 모두 라이브 반영되었습니다.
   - *(참고: 네이버 데이터랩은 네이버 클라우드 플랫폼 `NAVER API HUB` 이관 정책으로 신규 발급 시 별도 클라우드 계정이 필요해 무료 원칙에 따라 선택 확장 항목으로 유지합니다.)*

---

## 2. 사용자가 직접 설정·발급해야 하는 항목

### A. 무료 API 인증키 발급 (선택 우선순위순)
상세 신청 방법과 무료 한도는 [`docs/DATA_SOURCES.md`](./DATA_SOURCES.md) 2장을 참고하세요.
1. **네이버 검색광고 API** (`NAVER_SEARCHAD_API_KEY`, `NAVER_SEARCHAD_SECRET_KEY`, `NAVER_SEARCHAD_CUSTOMER_ID`) — https://searchad.naver.com (광고 집행 없이 무료, 인기순 TOP 10·월간 검색량 활성화)
2. **네이버 데이터랩 API** (`NAVER_CLIENT_ID`, `NAVER_CLIENT_SECRET`) — https://developers.naver.com (일 1,000회 무료, 12개월 검색 트렌드 그래프 활성화)
3. **공공데이터포털 통합 키** (`DATA_GO_KR_API_KEY`) — https://www.data.go.kr (국립종자원·aT/KAMIS·표준코드·식약처 4종 통합 사용)
4. **농사로 Open API** (`NONGSARO_API_KEY`) — https://www.nongsaro.go.kr (국산 과수 품종 특성 보완)

### B. Antigravity Cloud Automations (PC 종료 상태 자동 실행) 활성화 절차
1. GitHub 저장소(`https://github.com/m8crobe/fruit-archive`)에 현재 로컬 `main` 브랜치 커밋을 푸시합니다.
2. `https://antigravity.google.com` (개인 Google AI Pro/Ultra 계정)에서 Remote Project로 `m8crobe/fruit-archive` 연결 및 **Settings → AI Credit Overages = Never** 확인.
3. **Network Secrets**에 허용 호스트 `preview-qrnl--fruit-archive.amplify.app`, 헤더 `Authorization: Bearer <로컬 .secrets/preview_ingest_token.txt 값>` 등록 (+ 발급한 공공/네이버 API 키 등록).
4. 아래 2개 독립 Cloud Automation 등록 (기본 모델: **Flash**, 시간대: `Asia/Seoul`):
   - **Automation 1 (`Fruit Discovery`, 7일 주기):** `CRON_TZ=Asia/Seoul 0 6 * * 1`, 프롬프트 `agents/FRUIT_DISCOVERY.md`
   - **Automation 2 (`Fruit Price Tracker`, 3일 주기):** `CRON_TZ=Asia/Seoul 0 6 */3 * *` (3일 간격 미지원 시 매일 `0 6 * * *`로 두고 `check_due.py` 사전 판정으로 3일마다만 실행), 프롬프트 `agents/FRUIT_PRICE_TRACKER.md`
5. 초기 1회 수동 Remote 실행으로 할당량·적재 정상 동작 확인 후 정식 `production` 배포 여부를 결정합니다.

### C. IDE 권장 설정
- 현재 활성 워크스페이스가 미지정 상태입니다. `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive` 폴더를 활성 워크스페이스로 열어 두시면 이후 작업이 편리합니다.
