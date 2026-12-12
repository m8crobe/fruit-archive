# Fruit Archive — 과일 아카이브

> **세상에는 아직 맛보지 못한 과일이 많다.**

국내에서 유통되는 다양한 과일과 희귀·신품종의 **실제 품종명, 육종 계보, 대표 포장 규격 기준 시장 시세 추이, 외부 검색 인기도, 관련 뉴스**를 **공공·외부 API + Google Antigravity AI Research Agent + 결정론적 검증 파이프라인**으로 자동 수집·축적하는 데이터 기반 과일 아카이브 서비스입니다.

- **라이브 서비스 (Production):** https://fruit-archive.amplify.app *(로그인 불필요 · 접속 즉시 탐색 가능)*
- **실시간 운영 현황 (Data Lab):** https://fruit-archive.amplify.app/data-lab *(실제 DB 적재 수치 · 파이프라인 실행 기록 공개)*
- **인프라 운영 비용:** **월 \$0** *(AWS Amplify Gen 3 Basic 무료 플랜 · `eu-north-1`, 유료 도메인·별도 유료 AI API 미사용)*

---

## 한눈에 보는 실측 현황 (2026-12-12 기준)

| 지표 | 실측 수치 | 비고 |
|---|---:|---|
| 등록 과일 종류 / 공개 세부 품종 | **50종 / 175종** | 전 품종 1차 출처 근거(`source_evidence`) 연결 · 가상 데이터 0건 |
| 저작권 검증 사진 확보 | **137 / 175종 (78.3%)** | 인기 TOP 10 **10/10종 100%** 확보 · 인물/트레이/워터마크 0건 |
| 시세 확보 품종 / 누적 가격 기록 | **28종 / 682건** | 소비자 실판매가 33건 + aT/KAMIS 90일 공식 소매가 649건 분리 관리 |
| 외부 월간 검색량 확보 | **175 / 175종 (100%)** | 네이버 검색광고 API 실수치 142종 + `<10` 미달 33종 정직 표기 |
| 검증 뉴스·보도자료 | **14건** | 원본 URL 직접 검증 · 기사 전문 무단 저장 금지(400자 사실 요약) |
| 관계형 DB 테이블 / 보안 정책 | **27개 / 전 테이블 RLS** | `anon` SELECT 전용 + Bearer 인증 제한 쓰기 API(`POST /api/ingest`) |

---

## 핵심 설계 포인트

### 1. AI와 일반 코드(Deterministic Code)의 명확한 역할 분리
- **공공·외부 API + 일반 Python/TypeScript 코드:** aT/KAMIS 90일 일별 소매가(649건), 네이버 검색광고 월간 검색량(175종), 국립종자원 품종코드 검증(55,493건), JSON Schema 검증, 가공품 차단, 중량/단위 정규화, 100g/1kg/개당 환산가 계산, 대표 판매 규격 자동 선정, 멱등성 UPSERT.
- **Google Antigravity AI Research Agent:** 공공데이터로 확보하기 어려운 신규 유통 품종 발굴, 비정형 상품명·뉴스 문맥 분석 및 품종 매칭(Entity Resolution), 다출처 교차 검증, 신규 품종 최초 실물 사진 시각 선별(`Hydrogen`/`Pro` 티어) 및 일상 수집(`Flash` 모델) 이원화.
- **최소 권한 쓰기 경계:** 운영 에이전트에 DB 직접 접속·삭제·DDL 권한을 부여하지 않고, 스키마 검증·가공품 2차 차단·중량 미확인 환산 차단·신규 후보 자동 공개 차단이 내장된 단일 `POST /api/ingest` 엔드포인트만 허용합니다.

### 2. 소비자 친화적 비광고성 UX & 데이터 정직성
- **실제 장보기 포장 규격 중심 가격 표시:** 100g당 가격이 아니라 소비자가 실제 구매하는 **대표 판매 규격(예: 1팩 · 500g)** 가격을 메인으로 표시하고, 100g/1kg/개당 환산가와 90일 SVG 시세 변동 그래프를 전환 제공합니다.
- **비광고성 익명 시세 UI:** 공개 화면에서 개별 쇼핑몰·마트명과 외부 구매 링크를 배제하여 광고성 비교 사이트가 아닌 감성적 과일 도감 톤을 유지하되, 내부 PostgreSQL에는 판매처·상품 URL·배송비 조건을 보존하여 중복 방지와 시세 정합성을 검증합니다.
- **추정·보간 금지 원칙:** 품절 상품은 0원으로 저장하지 않고 `NULL` 유지, 수집 누락일 가격 임의 보간 금지, 네이버 검색량 `<10` 구간 임의 수치 치환 금지, 공공 평균가와 소비자 실판매가 데이터 계열 분리.

### 3. 시스템 아키텍처

```mermaid
flowchart LR
  subgraph Sources["외부 공식 출처 & API"]
    GOV["공공 API<br/>aT/KAMIS · 국립종자원"]
    NAVER["네이버 검색광고 API<br/>월간 PC/MO 검색수"]
    WEB["농진청 공공누리 1유형<br/>Wikimedia · 공식 보도자료"]
  end

  subgraph Ops["자동 수집 · 검증 파이프라인"]
    PY["결정론적 Python 수집기<br/>(공공 API · 주기 판정 · 정규화)"]
    AGY["Antigravity AI Agent<br/>(신규 품종 탐색 · 매칭 · 뉴스)"]
  end

  subgraph AWS["AWS Amplify Gen 3 Basic ($0/월, eu-north-1)"]
    INGEST["POST /api/ingest<br/>Bearer 인증 · 검증 · 멱등성"]
    PG["PostgreSQL 17<br/>27개 테이블 · 전 테이블 RLS"]
    WEBAPP["Next.js 16 + React 19<br/>도감 · 시세 그래프 · Data Lab"]
  end

  GOV --> PY
  NAVER --> PY
  WEB --> AGY
  PY --> INGEST
  AGY --> INGEST
  INGEST --> PG
  PG -->|anon SELECT 전용| WEBAPP
```

---

## 주요 화면 구성

| 경로 | 설명 |
|---|---|
| `/` | 아카이브 스포트라이트, 지금 인기 있는 과일 TOP 10, 이달의 제철 과일, 최근 시세 확인 과일, 최신 뉴스 |
| `/fruits` | 50종·175품종 과일 도감 (외부 월간 검색량 인기순·제철순·가나다순·가격순 정렬, 실물 사진/시세 필터) |
| `/fruits/[slug]` | 품종 계보·당도/산미/식감·보관법, 대표 포장 규격 익명 시세 & 90일 SVG 시세 변동 그래프, 월간 검색량·순위, 관련 뉴스, 1차 출처 근거 |
| `/compare` | 동일 과일 종류 내 세부 품종 나란히 비교 (예: 설향 / 금실 / 킹스베리 / 죽향 / 만년설) |
| `/new` | 국내 신규 출시·수입·발굴 과일 아카이브 (실제 출시일과 최초 발견일 구분) |
| `/calendar` | 월별 수확 시기 및 국내 판매 시즌 캘린더 |
| `/data-lab` | 채용담당자·개발자용 실시간 운영 대시보드 (누적 DB 지표, 공공 API/AI 수집 현황, 자동화 주기, 최근 실행 로그) |

---

## 기술 스택

- **Frontend & API:** Next.js 16 (App Router), React 19, TypeScript
- **Cloud & Database:** AWS Amplify Gen 3 Basic (\$0/월), Serverless PostgreSQL 17 (RLS, PostgREST)
- **Data Pipeline & Validation:** Python 3, JSON Schema, 결정론적 단위/가격 파서, 멱등성 UPSERT
- **AI Operations:** Google Antigravity Remote Agents + Cloud Automations (`Fruit Discovery` 7일 주기, `Fruit Price Tracker` 3일 주기)
- **External APIs:** 공공데이터포털 aT/KAMIS 도·소매 가격 Open API, 농림축산식품부 국립종자원 품종코드 API, 네이버 검색광고 API

---

## 저장소 구조

- `src/`: Next.js 앱 (7개 공개 화면, `/api/health`, `/api/public/*`, 제한 쓰기 API `/api/ingest`)
- `migrations/`: PostgreSQL 17 스키마·RLS·초기 시드·5단계 대량 품종·검증 사진 마이그레이션 12종
- `public/images/varieties/`: 농촌진흥청·정책브리핑 공공누리 제1유형 + Wikimedia Commons·Openverse 검증 사진 137종 (실물 135종 + 투명 표기 AI 스튜디오 참고 2종)
- `agents/`: 개발 프롬프트와 분리해 버전 관리하는 독립 운영 지침(`FRUIT_PRICE_TRACKER.md`, `FRUIT_DISCOVERY.md`, `PRICE_RESEARCH.md`, `DISCOVERY.md`, `VALIDATION.md`, `OUTPUT_SCHEMA.json`)
- `scripts/`: 주기 사전 판정(`ingest/check_due.py`), 컨텍스트 복구(`ingest/fetch_context.py`), 공공·네이버 API 수집(`public_api/`), 파서·출력 검증(`verify/`)
- `docs/`: 요구사항·출처·타당성·AI 설계·파이프라인·DB·클라우드·개발일지·핸드오프·[포트폴리오 요약서](docs/PORTFOLIO_SUMMARY.md)
