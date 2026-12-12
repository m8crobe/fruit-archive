# DEVELOPMENT_PLAN — 단계별 개발 계획 및 MVP 제안

## 1. 현실적인 MVP 범위 제안

채용담당자가 접속 즉시 **풍부한 실제 과일 데이터**와 **살아 움직이는 AI 자동화 운영 상태(Data Lab)**를 확인할 수 있도록 아래 범위를 MVP로 정의한다.

- **초기 품종 목표:** 우선 검증 10개 품종을 100% 완성도(공식 품종명, 교배, 당도 근거, 국내 출시 이력, 시즌, 출처 링크, 합법적 이미지)로 구축 + 추가 국내 유통 희귀·인기 품종 10~20개 확장(총 **20~30개 품종**으로 런칭).
- **가격·유통 데이터:** Tier 1 판매처 4곳(홈플러스 온라인, SSG/이마트·신세계, 마켓컬리, 더현대닷컴) + KAMIS 공공 소매/도매 시세 보조 연동.
- **자동화 파이프라인:** Google Antigravity Cloud Automation (Remote Agents) 매일 KST 06:00 실행 + Python 검증·적재 모듈 + 제한된 AWS 쓰기 API.
- **프론트엔드 화면:** 메인 화면(감성 도감형), 과일 도감(검색·필터), 품종 상세(과거 가격 그래프 포함), 품종 비교, 신상 과일, 과일 캘린더, **Data Lab**. *(초기 MVP에서 별도 관리자 웹 UI는 제외하고 DB/스크립트로 후보 검토 처리)*

---

## 2. 추천 데이터 출처 및 기술 스택

### 추천 데이터 출처
1. **품종 마스터·계보:** 국립종자원 품종보호권(`data.go.kr` Open API) + 농촌진흥청 농사로 Open API + 해외 보완 USDA GRIN / 일본 NARO.
2. **소매 가격·신상품:** Antigravity AI Research Agent (홈플러스 온라인, SSG/이마트몰·신세계백화점, 마켓컬리, 더현대닷컴) + KAMIS Open API(보조).
3. **뉴스·출시 소식:** 농림축산식품부·농촌진흥청 공식 보도자료, 제스프리·에이치엔비아시아 등 제조·수입사 발표, 국내외 언론 공개 기사(메타데이터 + 400자 자체 요약만 저장; 네이버 검색 API는 약관 충돌로 미채택).

### 추천 기술 스택
| 계층 | 선택 기술 | 선정 이유 |
| :--- | :--- | :--- |
| **호스팅 + DB + API** | **AWS Amplify Gen 3 Basic** (`eu-north-1` 스톡홀름, PostgreSQL 17, PostgREST Data API) | 영구 무료($0), 초과 과금 기본 차단, 1 GB DB, 100 GB 트래픽, RLS 보안 |
| **프론트엔드** | **React + TypeScript** (Vite 또는 Next.js — Amplify 호스팅 호환) | 컴포넌트 기반 도감 UI, 정적 이미지 번들링(S3 과금 회피) |
| **AI 운영·스케줄러** | **Google Antigravity (Remote Agents + Cloud Automations)** | PC 종료 상태 무인 실행, 내장 브라우저+웹검색, Network Secrets, 추가 API 비용 0원 |
| **검증·적재 코드** | **Python 3.11+** (`pydantic`/`jsonschema`, `httpx`) | 결정론적 스키마 검증, 정규화, 100g 환산, 가공품 차단, 멱등성 UPSERT |
| **버전 관리** | **GitHub** (저장소 + `.agents/environment.json` + `agents/` 운영 프롬프트) | Antigravity Remote Agents에 직접 연결 |

---

## 3. 핵심 기술적 문제 및 대응 전략

| 핵심 문제 | 리스크 | 대응 전략 |
| :--- | :--- | :--- |
| **AWS Amplify Gen 3 서울 리전 미지원 & 간편 무료 플랜 리전 고정** | `ap-northeast-2` 생성 불가 및 AWS `New Project` 리전 고정(`eu-north-1`) | Amplify Gen 3 공식 지원 리전인 **`eu-north-1`** 그대로 사용 (호스팅은 글로벌 CDN) |
| **Amplify Basic 7일 비활성 일시 중지(Pause)** | 7일 무접속 시 수동 CLI 재개 필요 | 매일 KST 06:00 파이프라인의 DB 접근으로 자동 예방 + 실행 실패 알림 점검 |
| **Antigravity Network Secrets ↔ AWS SigV4 불일치** | SigV4는 동적 HMAC 서명이 필요해 고정 헤더 주입 불가 | Amplify 백엔드에 **Bearer 인증 전용 쓰기 API(INSERT/UPSERT only)**를 두고 Network Secrets로 호출 |
| **판매처 봇 차단 및 SPA 구조** | 롯데온 `Disallow: /`, 트레이더스 `403`, 코스트코 회원제 | 차단 사이트는 우회 금지·제외하고, 허용 Tier 1 판매처만 저빈도·예산 상한 내 탐색 |
| **한국어 상품명 오매칭·오탐** | `"산청"`↔`"청"`, `"레드키위"`↔`"루비레드"` 충돌 | 문맥 정규식 + 모호 별칭 AI 위임 + 근거 부족 시 `needs_review` 보류 |
| **과일 이미지 저작권** | 유통몰·브랜드 사진 무단 사용 불가 | 공공누리 1유형·Wikimedia CC 우선 확보, 불가 시 AI 참고 이미지 명시 표기 |

---

## 4. 단계별 개발 계획

| 단계 | 목표 | 주요 산출물 및 검증 관문 |
| :---: | :--- | :--- |
| **Phase 0 (완료)** | 조사, 기술 검증, 아키텍처 확정, 최소 검증 코드 | `docs/` 10종, `agents/` 5종, `scripts/verify/` 실측 및 파서/스키마 테스트 |
| **Phase 1 (인프라·연동 PoC)** | AWS Amplify Gen 3 프로젝트 생성 + DB 스키마 + 최소 쓰기 API + Antigravity Remote 연동 테스트 | PostgreSQL 17 마이그레이션, RLS 설정, Bearer 쓰기 API, Remote Agent에서 1건 E2E 쓰기 성공 확인 |
| **Phase 2 (초기 데이터 & 파이프라인)** | 초기 20~30개 품종 시드 구축 + Cloud Automation 드라이런 + 평가 데이터셋 | 공공 API 수집 스크립트, 초기 10+ 품종 검증 데이터 적재, 7일간 Cloud Automation 실측(지연·할당량·정확도) |
| **Phase 3 (웹 서비스 MVP & Data Lab)** | 감성 과일 도감 6개 화면 + Data Lab 공개 페이지 구현 및 배포 | React+TypeScript UI, 과거 가격 차트, 과일 캘린더, Data Lab 실시간 운영 지표 연동 |
| **Phase 4 (안정화 & 포트폴리오 마감)** | AI 성능 평가 리포트 반영, 장애 복구·백업 검증, README/문서 최종 정리 | 골든 데이터셋 평가 결과 공개, 2주 이상 무인 운영 이력 확보 |

---

## 5. 무료 운영 가능 여부 요약

- **가능 (월 추가 운영비 0원):** 사용자가 기존 Google Antigravity 유료 구독(Google AI Pro/Ultra)을 유지하고 **`AI Credit Overages = Never`**를 설정하며, AWS Amplify Gen 3 Basic 무료 플랜(S3 미사용, 정적 이미지 번들)만 사용하면 추가 과금 없이 안정적으로 운영 가능하다.

---

## 6. 사용자가 직접 준비·발급해야 하는 항목 (Phase 1 착수 전)

1. **Google Antigravity 계정 확인:**
   - 개인 Google 계정으로 **Google AI Pro 또는 Ultra** 구독 중인지 확인
   - `https://antigravity.google.com` 접속 후 **Remote Agents** 및 **Automations** 탭 사용 가능 여부 확인
   - Settings에서 **`AI Credit Overages = Never`** 설정 확인
2. **GitHub 저장소 준비:**
   - `fruit-archive` 저장소 생성 및 Antigravity Remote Project에 GitHub OAuth 연결
3. **AWS 계정 및 Amplify Gen 3 Basic 프로젝트 승인:**
   - 도쿄 리전(`ap-northeast-1`)에 Amplify Gen 3 Basic($0) 앱·백엔드 생성 승인 (사전 승인 없이 생성하지 않음)
4. **공공데이터 인증키 발급 (무료):**
   - **공공데이터포털 (`data.go.kr`) 인증키:** 국립종자원 품종보호권/품종목록, KAMIS 최근일자 도·소매가격정보, 농축수산물 표준코드 활용신청
   - **농사로 (`nongsaro.go.kr`) Open API 인증키:** 과수 품종 정보 활용신청
