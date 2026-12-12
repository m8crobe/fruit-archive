# 운영 인수인계

프로젝트 루트는 `fruit-archive`다. 2026-12-12 기준 [GitHub main](https://github.com/m8crobe/fruit-archive/tree/main)을 필요할 때 수동 업로드한다. GitHub 자동 배포는 의도적으로 사용하지 않는다. 이번 검증은 기존 서비스 읽기와 수정본 로컬 테스트까지 진행했다. 새 AWS 배포 이력은 없다.

- [Production](https://fruit-archive.amplify.app)은 주 검증 대상이다. [Preview](https://preview-qrnl--fruit-archive.amplify.app)는 보존용 스테이징이다.
- 기존 AWS Amplify Gen 3 Basic, `eu-north-1`, 월 추가 비용 0달러 조건을 유지한다. 별도 저장소, 유료 DNS, 플랜 변경, 유료 AI API, GitHub Actions 예약을 추가하지 않는다.
- 적용된 SQL 12개(`20261212020000`부터 `20261212050900`까지)는 바이트 단위로 보존한다. 이번 수정에는 DB 변경이 없다. 다음 변경은 `migrations/20261212051000_설명.sql`부터 추가한다.
- 공개 읽기에는 기존 RLS가 적용된다. 쓰기는 인증된 서버의 `POST /api/ingest`로 제한한다. 인증정보를 파일, 로그, 프롬프트, 배포 묶음에 포함하지 않는다.

## 수동 배포 절차

1. [검증 보고서](AUDIT.md)와 [로컬 검사 명령](../README.md#구현과-재현)을 확인한다. 작업 중인 파일을 덮어쓰지 않도록 검증할 커밋의 깨끗한 소스를 별도 폴더에 준비한다. `amplify.jsonc`, `migrations`, `agents/OUTPUT_SCHEMA.json`, `src`, `public`이 포함된 루트에서 실행한다. GitHub 소스 압축을 풀었다면 한 단계 안의 프로젝트 루트를 선택한다.
2. 기존 AWS 계정·앱·리전·Basic 한도와 Preview 데이터 보존 여부, 적용 대기 SQL 및 배포 변경 내역을 확인한다. 새 리소스 생성, 초기화, 삭제, 유료 전환, 알 수 없는 SQL 변경이 있으면 중단한다.
3. 기존 CLI 인증이 있는 Windows PowerShell에서 우선 Preview에 올린다.

```powershell
$env:PYTHONUTF8='1'
aws amplifygen3 deploy --env preview --region eu-north-1
```

4. Preview의 `/api/public/summary`를 업로드 전 값과 비교한다. [화면별 확인표](AUDIT.md#배포-후-확인표)를 수행한다. 오류가 없고 데이터와 비용 조건이 유지될 때만 **동일 커밋**을 Production에 올린다.

```powershell
aws amplifygen3 deploy --env production --region eu-north-1
```

5. Production에서 같은 확인표를 반복하고 커밋, 대상 환경, 확인 시각, 결과를 개발 일지에 기록한다. 이상이 있으면 후속 배포를 중단한다. 직전 정상 소스 재배포를 검토하고 DB와 Preview는 보존한다.

## 수집 운영

[독립 운영 지침](../agents/DAILY_RESEARCH.md)의 설정 주기는 가격 3일, 품종 발굴과 검색 7일, 공식 등록 확인 30일이다. 예약 실행 여부와 DB에 저장된 주기는 별도로 확인한다. 점검 시 13회 모두 수동 실행이었다. 30일 작업은 미실행이며 인증정보를 평문 HTTP로 보내는 경로는 차단했다. 네이버 데이터랩 상대 지수는 선택 기능이다.

- 공개 조회 기본 주소는 Production이다. 점검에는 `check_due.py`와 `fetch_context.py`를 사용한다. 쓰기는 명시한 허용 주소로만 보내며 드라이런과 검토를 거친다.
- 같은 요청 재시도에는 원본 파일과 실행 키를 재사용한다. 다른 본문은 별도 실행으로 구분한다. 구버전 실행 기록에는 본문 해시가 없으므로 과거 완료 키를 재사용하지 않는다.
- 다중 테이블 쓰기는 단일 트랜잭션이 아니다. 서버 중단 시 해당 실행의 상태와 개별 행을 대조한다. 진행 중인 키를 무조건 다른 키로 재전송하지 않는다. 분할 전송 도중 실패하면 누락 배치를 별도로 확인한다.
- 사진 보류 목록은 `src/lib/public-display.ts`에 있다. 사진을 보완할 때 품종, 원문 저자·라이선스, 표시 조건, 카드 크롭 및 AI 여부를 검수하고 새 SQL로 기록한 뒤 보류를 해제한다. [보류 대상과 원인](AUDIT.md)을 확인한다.
