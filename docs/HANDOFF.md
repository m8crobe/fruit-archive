# HANDOFF — 현재 상태 및 다음 작업 가이드

> 최종 업데이트: 2026-12-12  
> 프로젝트 경로: `C:\Users\82103\.gemini\antigravity\scratch\fruit-archive`  
> 원격 저장소: `https://github.com/m8crobe/fruit-archive`  
> 라이브 Preview URL: `https://preview-qrnl--fruit-archive.amplify.app` (`eu-north-1`, AWS Amplify Gen 3 Basic \$0 무료 플랜)

---

## 1. 현재 완료된 전체 구현 및 실증 상태

1. **AWS Amplify Gen 3 `preview` 인프라 및 10종 마이그레이션 적용 완료 (`DeploymentID g83o16rbgl`):**
   - 27개 PostgreSQL 17 테이블 + 전 테이블 RLS(`anon` SELECT 전용) + Bearer/SigV4 제한 쓰기 API(`POST /api/ingest`)
   - **초기 대량 카탈로그 구축 완료:** 과일 종류 **50종**(+44), 공개 세부 품종 **175종**(+165, 출처 근거 100% 확보), 판매처 **20곳**(8대 판매 채널+도매 보조), 관리 검색 키워드 **209개**(동명이의어 제외 규칙 포함), 3개 독립 자동화 주기 상태(`collection_job_state`).
   - **주의 (마이그레이션 불변성):** 이미 AWS `preview`에 적용된 10개 SQL 파일(`20261212020000`~`20261212050700`)은 체크섬이 고정되어 있으므로 절대 수정하지 말고, 이후 변경은 반드시 새 타임스탬프 마이그레이션 파일로 추가합니다.
2. **스튜디오 톤 UI & 100% 검증 실물 사진 123종(70.3%) 적용 완료 (AI 이미지 0건):**
   - Wikimedia Commons 오픈 라이선스(`PD`/`CC0`/`CC BY`/`CC BY-SA`) + 농촌진흥청·대한민국 정책브리핑 **공공누리 제1유형(출처표시)** 공식 실물 사진 15종 추가 및 엔비사과 실사 교체(흰 접시+단면)로 **123종 실물 사진**(`public/images/varieties/`, 123개 파일 · `16.58 MB`, 깨진 이미지 0건) 확보, 미확보 52종은 50개 과일별 스튜디오 보태니컬 단면 일러스트 표시.
   - 메인 화면(`/`) 전체 13개 카드 **100% 실물 사진** 우선 노출, `/fruits` 도감 기본 상위 36개 카드 **100% 실물 사진** 배치, `실물 사진 확보 품종만`(123종)·`현재 판매가 확인 품종만`(16종) 빠른 필터 및 8종 정렬 적용.
3. **다채널 실측 유통 가격(33개 상품·17개 품종) 및 검증 뉴스(14건) 2회 멱등성 적재 완료:**
   - **판매 채널별 실측 상품:** 백화점(신세계백화점몰) **5건**, 대형마트(이마트·SSG·홈플러스) **13건**, 온라인 전문몰(마켓컬리) **14건**, 생산자 직영몰(엔비사과 공식몰) **1건** = 총 **33개 상품 / 33건 가격 기록**, 대표 판매 규격 **17종 자동 확정**.
   - **Entity Resolution 차단 검증:** 세부 품종 미명시 상품 6건(`당찬사과`, 일반 `딸기 500g`, `불로초 감귤`, 일반 `단감`, `제주 하우스 감귤`, `칠레산 아보카도`) 자동 매칭 차단 및 `collection_errors`(`AMBIGUOUS_CULTIVAR_HELD`) 기록.
   - **중복 방지 입증:** 1차 E2E(`run_id=3`) 및 대량 배치(`run_id=5`) 모두 동일 payload 2회 연속 전송 시 `same_run_id=true`, 중복 레코드 **0건**, 거부 **0건** 확인.
4. **고도화된 웹 UI 및 라이브 브라우저 검증 완료 (`https://preview-qrnl--fruit-archive.amplify.app`):**
   - 홈(`/`), 도감(`/fruits`), 다채널 상세 5곳(`/fruits/shine-muscat`, `/fruits/singo-pear`, `/fruits/fuji-apple`, `/fruits/hwanggeumhyang-benimadonna`, `/fruits/musang-king-durian`), Data Lab(`/data-lab`) 모두 HTTP 200 및 깨진 이미지 0건 확인.
   - 황금향 선물용 분리, 신고배 3채널(무료배송·배송비 포함·배송비 미확인) 비교, Data Lab 실측 KPI(50종·175품종·실물 사진 98종 56%·가격 확보 17종·상품 33개·뉴스 14건) 반영 확인.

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
