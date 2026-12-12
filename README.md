# Fruit Archive — 과일 아카이브

> **세상에는 아직 맛보지 못한 과일이 많다.**

국내에서 유통되는 다양한 과일과 세부 품종을 소개하고, 가격·출시 소식·관련 뉴스 데이터를 매일 자동으로 수집하고 축적하는 데이터 기반 과일 아카이브 프로젝트입니다.

## 현재 진행 상태: Phase 0 & Phase 1 완료

- **운영 아키텍처:** Google Antigravity (Remote Agents + Cloud Automations) AI Research Agent 중심 운영 + Python 검증·제출 모듈 + **AWS Amplify Gen 3 Basic (\$0 무료 플랜, `eu-north-1`, PostgreSQL 17)**
- **Preview 배포 URL:** `https://preview-qrnl--fruit-archive.amplify.app`
- **완료 항목:**
  - 국내외 공공 API·판매처 10곳 `robots.txt` 실측·초기 10개 품종 교차 검증 및 `docs/` 10종 설계 문서화
  - Antigravity 운영 프롬프트 4종 및 정형 스키마(`agents/OUTPUT_SCHEMA.json`) 작성
  - PostgreSQL 17 21개 테이블 + RLS 공개 읽기 전용 정책 마이그레이션 적용 완료
  - 제한된 쓰기 API(`POST /api/ingest`, Bearer 인증 + SigV4 `service_role` + 멱등성 UPSERT) 및 라이브 E2E 검증 5/5 통과

## 디렉토리 구조

```text
fruit-archive/
├── agents/                     # Antigravity 일일 운영 프롬프트 및 정형 출력 스키마
│   ├── DAILY_RESEARCH.md
│   ├── DISCOVERY.md
│   ├── PRICE_RESEARCH.md
│   ├── VALIDATION.md
│   └── OUTPUT_SCHEMA.json
├── docs/                       # 조사·설계·개발 계획 문서 (10종)
├── migrations/                 # AWS Amplify Gen 3 PostgreSQL 17 SQL 마이그레이션
│   └── 20261212020000_init_fruit_archive.sql
├── scripts/
│   ├── ingest/                 # Python 검증 및 /api/ingest 제출 모듈
│   └── verify/                 # 출처 실측·파서 경계·라이브 E2E 검증 스크립트
├── src/                        # Next.js (React + TypeScript) 웹 및 API Route
└── amplify.jsonc               # AWS Amplify Gen 3 빌드·백엔드 설정
```
