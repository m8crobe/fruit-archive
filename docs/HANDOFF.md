# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> 라이브 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (`eu-north-1`, AWS Amplify Gen 3 Basic \$0 무료 플랜)

---

## 1. 현재 완료된 전체 구현 및 실증 상태

1. **AWS Amplify Gen 3 `preview` 인프라 및 3종 마이그레이션 적용 완료:**
   - 27개 PostgreSQL 17 테이블 + 전 테이블 RLS(`anon` SELECT 전용) + Bearer/SigV4 제한 쓰기 API(`POST /api/ingest`)
   - 초기 10개 검증 품종, 20개 판매처(8대 판매 채널+도매 보조), 17개 검색 키워드·동명이의어 제외 규칙, 3개 독립 자동화 주기 상태(`collection_job_state`), Wikimedia Commons 검증 실물 사진 2건(`rubyred-kiwi`, `envy-apple`) 적용 완료.
2. **5개 품종 실데이터 E2E 적재 및 2회 반복 중복 방지 검증 완료:**
   - 대상 5종(루비레드 키위, 엔비 사과, 금실 딸기, 만년설 딸기, 킹스베리)
   - 실제 호스트 검증 상품 **12건**(판매 중 8건 + 판매 종료 4건), 실제 HTTP 200 검증 뉴스 **9건**, 대표 판매 규격 **5종 자동 확정**, 준법 차단 로그 3건 적재.
   - 동일 payload 2회 연속 제출 시 `run_id = 3` 동일 유지 및 중복 레코드 **0건** 입증.
3. **고도화된 웹 UI 및 라이브 브라우저 검증(8개 페이지 HTTP 200, 콘솔 오류 0건) 완료:**
   - 소비자 중심 대표 판매 규격 히어로 + 판매 채널별 가격 범위(인터넷/대형마트/백화점/산지직송/최저가) + 채널 필터 + 배송비 포함 총액(미확인 정직 표기) + 품질 등급(`가정용·못난이·흠과` 등) 분리
   - 인터랙티브 가격 변동 그래프(대표 규격/100g/1kg/개당/기타 규격 전환, 상품가 vs 배송비 포함가 분리 토글, 채널 그룹·개별 판매처 비교, 기간 선택, 툴팁)
   - 외부 검색 인기도 및 12개월 트렌드 그래프(가격 그래프와 기간 동기화, 월간 검색량 스냅샷 vs 데이터랩 상대 지수 단위 분리, 인과관계 비단정 안내)
   - 과일 도감 8종 정렬(인기순, 급상승순, 신규 출시순, 최근 등록순, 가나다순, 가격 낮은순/높은순 100g당 기준, 제철순)
   - Data Lab 고도화(11개 실시간 KPI, 3개 독립 자동화 카드, AI vs 일반 코드 비율 SVG 바, 누적 추이 SVG 그래프, 9개 판매 채널 현황 테이블, 검색 인기도 현황, 실행 이력 및 차단 로그)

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
