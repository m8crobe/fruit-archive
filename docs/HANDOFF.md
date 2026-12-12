# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> 라이브 Production URL: `https://fruit-archive.amplify.app` (`eu-north-1`, AWS Amplify Gen 3 Basic \$0 무료 플랜 기본 도메인)  
> 보존 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (기존 스테이징 데이터 100% 보존)

---

## 1. 현재 완료된 전체 구현 및 실증 상태

1. **AWS Amplify Gen 3 `preview` 인프라 및 12종 마이그레이션 적용 완료:**
   - 27개 PostgreSQL 17 테이블 + 전 테이블 RLS(`anon` SELECT 전용) + Bearer/SigV4 제한 쓰기 API(`POST /api/ingest`)
   - **초기 대량 카탈로그 구축 완료:** 과일 종류 **50종**(+44), 공개 세부 품종 **175종**(+165, 출처 근거 100% 확보), 판매처 **20곳**(내부 검증·중복 방지 전용 보관), 관리 검색 키워드 **209개**(동명이의어 제외 규칙 포함), 3개 독립 자동화 주기 상태(`collection_job_state`).
   - **주의 (마이그레이션 불변성):** 이미 AWS `preview`에 적용된 12개 SQL 파일(`20261212020000`~`20261212050900`)은 체크섬이 고정되어 있으므로 절대 수정하지 말고, 이후 변경은 반드시 새 타임스탬프 마이그레이션 파일로 추가합니다.
2. **스튜디오 톤 UI & 검증 사진 137종(78.3%) 구축 완료 (`migrations/20261212050800`, `20261212050900`):**
   - Wikimedia Commons(`PD`/`CC0`/`CC BY`/`CC BY-SA`/`UK NFC OGL 2`) + Openverse(`CC BY 2.0`) + 농촌진흥청·정책브리핑 **공공누리 제1유형** 기반 **137종** 사진 확보(실물 오픈 라이선스 **135종** + 투명 표기 AI 스튜디오 참고 **2종**: `남고 매실`, `죽향 딸기`), 깨진 이미지·인물 사진 **0건**.
   - `20261212050900`에서 인기 상위 미확보 10종(`감홍 사과` #1, `죽향 딸기` #5, `쓰가루 사과` #6, `루비에스` #12, `그린 파파야` #13, `황금배` #14, `추희 자두` #16, `시나노스위트` #17, `감황 키위` #18, `화산 배` #19) + 보너스 4종(`신화 배`, `청수 포도`, `선프레 천도복숭아`, `미홍 복숭아`) 총 **14종** 추가 반영 → **인기 TOP 10 전체 10/10종 100% 사진 완성**.
   - 최초 대표 사진 탐색·선별은 `Hydrogen` (`Pro` 티어), 스튜디오 배경·구도 편집은 이미지 편집 모델, 일상 3일/7일 가격·뉴스 수집은 `Flash` 모델로 이원화 확정.
   - *(잔여 미확보 인기 10종: `태추 단감`, `청도반시`, `만년설 딸기`, `신비복숭아`, `무등산수박`, `추황배`, `머루포도 MBA`, `양광 사과`, `애플수박`, `해금 골드키위` — 깨끗한 오픈 라이선스 실물 사진이 전무하며 이미지 생성기 할당량 쿨다운 중이라 오매칭 없이 보태니컬 일러스트로 정직 유지, 추후 할당량 회복 또는 공공 실사 확보 시 `051000`으로 보충 가능.)*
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

### A. 무료 API 인증키 현황
상세 신청 방법과 무료 한도는 [`docs/DATA_SOURCES.md`](./DATA_SOURCES.md) 2장을 참고하세요.
1. **네이버 검색광고 API** — ✅ **발급·연동 완료** (`.secrets/api_keys.env` 보관, 전체 175종 실측 반영)
2. **공공데이터포털 통합 키 (`DATA_GO_KR_API_KEY`) & 농식품부 키 (`MAFRA_API_KEY`)** — ✅ **발급·연동 완료** (aT/KAMIS 90일 소매 시세 649건 및 국립종자원 55,493건 확인)
3. **농사로 Open API (`NONGSARO_API_KEY`)** — ⏳ 선택 확장 (`https://www.nongsaro.go.kr`, 국산 과수 품종 특성 보완)
4. **네이버 데이터랩 API** — ⏸️ 선택 보류 (`NAVER API HUB` 이관으로 별도 클라우드 계정 등록 필요, 무료·단순 운영 원칙에 따라 보류)

### B. Antigravity Cloud Automations (PC 종료 상태 자동 실행) 활성화 절차
1. GitHub 저장소(`https://github.com/m8crobe/fruit-archive`)에 현재 로컬 `main` 브랜치 커밋을 푸시합니다.
2. `https://antigravity.google.com` (개인 Google AI Pro/Ultra 계정)에서 Remote Project로 `m8crobe/fruit-archive` 연결 및 **Settings → AI Credit Overages = Never** 확인.
3. **Network Secrets**에 허용 호스트 `fruit-archive.amplify.app`, 헤더 `Authorization: Bearer <로컬 .secrets/preview_ingest_token.txt 값>` 등록 (+ 발급한 공공/네이버 API 키 등록). *(Preview 테스트가 필요하면 `preview-qrnl--fruit-archive.amplify.app`도 동일 토큰으로 병행 허용 가능)*
4. 아래 2개 독립 Cloud Automation 등록 (기본 모델: **Flash**, 시간대: `Asia/Seoul`):
   - **Automation 1 (`Fruit Discovery`, 7일 주기):** `CRON_TZ=Asia/Seoul 0 6 * * 1`, 프롬프트 `agents/FRUIT_DISCOVERY.md`
   - **Automation 2 (`Fruit Price Tracker`, 3일 주기):** `CRON_TZ=Asia/Seoul 0 6 */3 * *` (3일 간격 미지원 시 매일 `0 6 * * *`로 두고 `check_due.py` 사전 판정으로 3일마다만 실행), 프롬프트 `agents/FRUIT_PRICE_TRACKER.md`
5. 초기 1회 수동 Remote 실행으로 `https://fruit-archive.amplify.app/api/ingest` 적재 및 할당량 정상 동작을 확인하면 일일 자동 운영이 완료됩니다.

### C. IDE 권장 설정
- 현재 활성 워크스페이스가 미지정 상태입니다. `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive` 폴더를 활성 워크스페이스로 열어 두시면 이후 작업이 편리합니다.
