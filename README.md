# Fruit Archive — 과일 아카이브

> **세상에는 아직 맛보지 못한 과일이 많다.**

국내에서 유통되는 희귀·신품종 과일의 실제 품종명, 육종 계보, 판매 채널별 실제 포장 가격 추이, 외부 검색 인기도·트렌드, 관련 뉴스를 **공공 API + Google Antigravity AI Research Agent + 결정론적 검증 파이프라인**으로 자동 축적하는 데이터 기반 과일 아카이브입니다.

- **Production 배포 URL (기본 무료 도메인):** https://fruit-archive.amplify.app *(AWS Amplify Gen 3 Basic \$0 무료 플랜, `eu-north-1`)*
- **Data Lab (실시간 운영 현황):** https://fruit-archive.amplify.app/data-lab
- **Preview 스테이징 URL (검증·보존 환경):** https://preview-qrnl--fruit-archive.amplify.app

---

## 핵심 기술 스택 및 아키텍처

- **Frontend & API:** Next.js 16 (React 19, TypeScript)
- **Cloud & DB:** AWS Amplify Gen 3 Basic (\$0/월), Serverless PostgreSQL 17 (27개 테이블, 전 테이블 RLS `anon` SELECT 전용, Bearer + IAM SigV4 제한 쓰기 API `/api/ingest`)
- **AI Operations:** Google Antigravity Remote Agents + Cloud Automations (GitHub Actions 예약 실행·별도 유료 Gemini API 미사용, 기본 모델 Flash)
  - **Automation 1 (`Fruit Discovery`, 7일 주기):** 신규 품종 발견, 출시·수입 뉴스, 품종 보완, 네이버 검색광고·데이터랩 외부 검색량/트렌드 수집(일반 코드), 공식 품종 등록 확인(30일 주기)
  - **Automation 2 (`Fruit Price Tracker`, 3일 주기):** 8대 판매 채널(백화점·대형마트·창고형·온라인 전문몰·오픈마켓·산지 직송·생산자 직영몰·공공 평균) 가격·포장 규격·배송비·재고 추적 및 대표 판매 규격 자동 선정 *(3일 주기로 Amplify Basic 7일 비활성 중지 자동 예방)*
- **Deterministic Validation (`Python` & `TypeScript`):** JSON Schema 검증, 가공품 차단, 품절 0원 저장 금지, 100g/1kg/개당·배송비 포함 총구매가 계산, 대표 판매 규격 자동 선정, 멱등성 UPSERT

---

## 주요 디렉토리

- `src/`: Next.js 앱 (메인 `/`, 과일 도감 `/fruits` 50종·175품종·8종 정렬·실물 사진/판매가 필터·페이지네이션, 품종 상세 `/fruits/[slug]` 대표 규격·채널 비교·가격 변동 그래프·검색 트렌드, 비교 `/compare`, 신상 `/new`, 캘린더 `/calendar`, Data Lab `/data-lab`)
- `migrations/`: PostgreSQL 17 스키마·RLS·시드·5단계 대량 품종·검증 사진 마이그레이션 12종
- `public/images/varieties/`: Wikimedia Commons·Openverse 오픈 라이선스 + 농촌진흥청 공공누리 제1유형 검증 사진 137종 (실물 135종 + 투명 표기 AI 스튜디오 참고 2종)
- `agents/`: 개발 프롬프트와 분리된 독립 운영 지침(`FRUIT_PRICE_TRACKER.md`, `FRUIT_DISCOVERY.md`, `PRICE_RESEARCH.md`, `DISCOVERY.md`, `VALIDATION.md`, `OUTPUT_SCHEMA.json`)
- `config/collection_schedule.json`: 3일/7일/30일 수집 주기 및 채널별 예산 설정
- `scripts/`: 대량 카탈로그·사진 선별(`catalog/`), 사전 주기 판정(`ingest/check_due.py`), 공공·네이버 검색량 API 수집(`public_api/`), 로컬 검증·제출(`verify/`, `ingest/submit_output.py`)
- `docs/`: 설계·출처·타당성·파이프라인·DB·클라우드·개발일지·핸드오프 한글 문서 10종
