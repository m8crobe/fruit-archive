# Fruit Archive — 과일 아카이브

> **세상에는 아직 맛보지 못한 과일이 많다.**

국내에서 유통되는 다양한 과일과 세부 품종을 소개하고, 가격·출시 소식·관련 뉴스 데이터를 매일 자동으로 수집하고 축적하는 데이터 기반 과일 아카이브 웹 서비스입니다.

## 현재 진행 상태: Phase 0~3 MVP 코드 완성 (Preview 배포 대기)

- **운영 아키텍처:** Google Antigravity (Remote Agents + Cloud Automations) AI Research Agent 중심 운영 + Python 검증·제출 모듈 + **AWS Amplify Gen 3 Basic (\$0 무료 플랜, `eu-north-1`, PostgreSQL 17)**
- **Preview 배포 URL:** `https://preview-qrnl--fruit-archive.amplify.app`
- **구현 완료 화면 (7개):**
  - `/` 메인 화면 (감성 도감 에디토리얼 히어로·이달의 시즌·생소한 품종·종류별 탐색·뉴스)
  - `/fruits` 과일 도감 (종류·시즌 필터 및 품종명·공식 코드·별칭 실시간 검색)
  - `/fruits/[slug]` 품종 상세 (차이점·맛·교배 계보·보관법·판매처 가격·과거 가격 차트·출처 근거)
  - `/compare` 품종 비교 (동일 과일류 복수 품종 비교표)
  - `/new` 신상 과일 (실제 국내 최초 출시일 vs 서비스 발견일 구분)
  - `/calendar` 과일 캘린더 (월별 산지 수확 시기 vs 국내 판매 시즌 분리 탐색)
  - `/data-lab` Data Lab (실제 DB 기반 자동화 운영 현황·아키텍처·보안·장애 대응)

## 디렉토리 구조

```text
fruit-archive/
├── agents/                     # Antigravity 일일 운영 프롬프트 및 정형 출력 스키마
├── docs/                       # 조사·설계·개발 계획·일지 문서 (10종)
├── migrations/                 # AWS Amplify Gen 3 PostgreSQL 17 SQL 마이그레이션
│   ├── 20261212020000_init_fruit_archive.sql
│   └── 20261212030000_seed_verified_varieties.sql
├── scripts/
│   ├── ingest/                 # 컨텍스트 조회 및 검증·제출 Python 모듈
│   └── verify/                 # 출처 실측·파서 경계·라이브 E2E 검증 스크립트
├── src/                        # Next.js (React 19 + TypeScript) 7개 화면 및 API
└── amplify.jsonc               # AWS Amplify Gen 3 빌드·백엔드 설정
```
