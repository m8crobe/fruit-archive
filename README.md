# Fruit Archive · 과일 아카이브

국내에서 만날 수 있는 과일을 품종별로 비교합니다. 제철과 출시 이력, 실제 판매 규격과 가격, 네이버 월간 검색량을 함께 볼 수 있습니다. 개별 판매처나 구매 링크를 홍보하지 않습니다.

[운영 서비스](https://fruit-archive.amplify.app) · [기술·운영 지표](https://fruit-archive.amplify.app/data-lab) · [포트폴리오 요약](docs/PORTFOLIO_SUMMARY.md) · [검증 보고서](docs/AUDIT.md)

GitHub의 `main`과 AWS 배포는 분리되어 있습니다. 검증한 소스를 필요할 때 수동으로 업로드합니다. 이 버전의 개선 내용은 [배포 절차](docs/HANDOFF.md)를 거친 뒤 사이트에 반영됩니다.

## 먼저 볼 만한 화면

| 화면 | 확인할 내용 |
|---|---|
| [홈](https://fruit-archive.amplify.app/) | 인기 품종과 이달의 판매 시즌 |
| [도감](https://fruit-archive.amplify.app/fruits) | 검색, 제철·인기·가격 정렬과 사진 필터 |
| [홍로](https://fruit-archive.amplify.app/fruits/hongro-apple) · [엔비](https://fruit-archive.amplify.app/fruits/envy-apple) · [감홍](https://fruit-archive.amplify.app/fruits/gamhong-apple) | 공공 조사 단위, 소비자 배송비, 가격 미확보 상태 |
| [품종 비교](https://fruit-archive.amplify.app/compare) | 같은 과일에 속하는 품종별 특징과 시세 |
| [신상](https://fruit-archive.amplify.app/new) | 국내 출시와 서비스 최초 발견 구분 |
| [캘린더](https://fruit-archive.amplify.app/calendar) | 국내 판매 시즌을 월별로 탐색 |
| [Data Lab](https://fruit-archive.amplify.app/data-lab) | 수집량, 실행 결과, 설정 주기, 오류와 출처 |

## 데이터 읽는 법

2026-12-12 운영 공개 응답과 저장소 자료를 대조한 결과입니다. 사진 수는 13번째 SQL까지 적용한 로컬 검증 기준입니다.

| 항목 | 확인한 범위 |
|---|---|
| 과일과 품종 | 50종, 공개 품종 175개, 관리 검색어 209개 |
| 가격과 상태 | 54개 상품·공공 조사 계열, 682건 중 유효 금액 678건과 상태만 확인한 4건 |
| 유효 금액 | 공공 조사 649건, 소비자 가격 29건. 품목 참고가를 포함해 27개 품종에 연결 |
| 검색량 | 합계 확인 117종, 한쪽 기기만 수치 확인 25종, 양쪽 모두 10회 미만 33종 |
| 대표 이미지 | [사진 22장 보완](docs/PHOTO_SOURCES.md) 후 실사 110종, AI 참고 이미지 2종, 일러스트 63종(보류 28종·미등록 35종) |
| 수집 이력 | 뉴스 14건. 종료된 수동 실행 13회 중 완전 성공 11회, 부분 성공 2회 |

소비자 가격은 동일한 기준의 일별 중앙값으로 비교합니다. aT/KAMIS는 조사 계열을 분리합니다. 누락일은 보간하지 않으며 중량과 개수가 불명확하면 해당 환산가를 표시하지 않습니다. 양쪽 검색량이 모두 확인된 품종에만 순위를 매깁니다.

## 구현과 재현

- Next.js 16 App Router, React 19, TypeScript로 공개 화면과 API를 구현합니다.
- AWS Amplify Gen 3 Basic의 기존 `eu-north-1` 환경과 PostgreSQL 17을 사용합니다. 공개 읽기는 RLS를 적용하고 쓰기는 Bearer 검증을 거친 서버에서만 수행합니다.
- Python 수집기와 Antigravity 운영 지침은 [공통 출력 규격](agents/OUTPUT_SCHEMA.json)을 사용합니다. 서버가 스키마와 단위를 다시 검사합니다. 예약 활성화 여부는 외부 실행 환경에서 별도 확인합니다.

Node.js 24와 Python 3.11 이상 환경에서 저장소 루트를 기준으로 실행합니다. 테스트와 빌드에는 운영 DB 접근이 필요하지 않습니다.

```bash
npm ci
python -m pip install -r scripts/requirements.txt
npm test
python -m unittest discover -s tests -p "test_*.py"
node node_modules/typescript/bin/tsc --noEmit
npm run build
python scripts/ingest/submit_output.py --dry-run --input scripts/verify/e2e_5fruits_real_output.json
```

실제 화면을 로컬에서 실행할 때는 기존 백엔드의 공개 읽기 설정을 개발 환경에 주입한 뒤 `npm run dev`를 실행합니다. 환경 파일과 수집 원문은 커밋하지 않습니다.

[DB 설계](docs/DATABASE_DESIGN.md) · [파이프라인](docs/DATA_PIPELINE.md) · [운영 프롬프트](agents/DAILY_RESEARCH.md) · [개발 일지](docs/DEV_LOG.md)
