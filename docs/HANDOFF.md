# 운영 인수인계

프로젝트 루트는 `fruit-archive`다. 2026-12-13 한국 시간 기준 [GitHub main](https://github.com/m8crobe/fruit-archive/tree/main)을 필요할 때 수동 업로드한다. GitHub 자동 배포는 의도적으로 사용하지 않는다. 이번 검증은 기존 서비스 읽기와 수정본 로컬 테스트까지 진행했다. 새 AWS 배포 이력은 없다.

- [Production](https://fruit-archive.amplify.app)은 주 검증 대상이다. [Preview](https://preview-qrnl--fruit-archive.amplify.app)는 보존용 스테이징이다.
- 기존 AWS Amplify Gen 3 Basic, `eu-north-1`, 월 추가 비용 0달러 조건을 유지한다. 별도 저장소, 유료 DNS, 플랜 변경, 유료 AI API, GitHub Actions 예약을 추가하지 않는다.
- 기존 적용 SQL 12개(`20261212020000`부터 `20261212050900`까지) 및 1일 주기 SQL(`20261221010000_set_daily_collection_interval.sql`)은 바이트 단위로 보존한다. 사진 22장 보완 SQL(`20261221020000_verified_replacement_photos.sql`, 기존 `20261212051000`에서 타임스탬프 정렬)을 `preview`·`production`에 순차 반영했다. 후속 변경은 새 타임스탬프 마이그레이션으로 추가한다.
- 공개 읽기에는 기존 RLS가 적용된다. 쓰기는 인증된 서버의 `POST /api/ingest`로 제한한다. 인증정보를 파일, 로그, 프롬프트, 배포 묶음에 포함하지 않는다.

## 사진 22장 수동 반영 시 확인할 점

- [사진 목록](PHOTO_SOURCES.md)의 파일이 있는 `public/images/varieties/051000/`, 새 SQL, 웹 소스를 같은 커밋에서 준비한다. 이미 적용된 SQL을 실행하거나 사진 경로를 직접 바꾸지 않는다.
- 새 SQL은 교체 전 경로나 빈 값이 일치하는 품종에만 실사와 출처 근거를 연결한다. 별도로 수정한 품종은 건너뛴다. 위키미디어 출처 분류의 라이선스 안내도 갱신한다. 과거 사진과 근거는 보존한다.
- 최초 12개 SQL 상태에서 반영하면 실사 110종, AI 참고 이미지 2종, 보류 28종, 미등록 35종이다. 도감과 비교의 루비레드·헤이워드·스위트골드 키위, 상세 페이지의 원문 및 이용 조건을 대조한다. 별도 변경이 있다면 해당 품종은 따로 확인한다.
- 사진 경로가 이미 변경된 DB와 배포 전 소스를 함께 사용하면 파일이 누락될 수 있다. 이후에도 새 사진 디렉터리를 포함해 배포한다.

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

[독립 운영 지침](../agents/DAILY_RESEARCH.md)의 현재 활성 주기는 당분간 가격·품종발굴·검색량 **1일 주기**, 공식 등록 확인 30일이다(추후 3일/7일로 복원 가능). 예약 실행 여부와 DB에 저장된 주기는 `/api/public/job-status`로 별도 확인한다. 30일 작업은 미실행이며 인증정보를 평문 HTTP로 보내는 경로는 차단했다. 네이버 데이터랩 상대 지수는 선택 기능이다.

- 공개 조회 기본 주소는 Production이다. 점검에는 `check_due.py`와 `fetch_context.py`를 사용한다. 쓰기는 명시한 허용 주소로만 보내며 드라이런과 검토를 거친다.
- 같은 요청 재시도에는 원본 파일과 실행 키를 재사용한다. 다른 본문은 별도 실행으로 구분한다. 구버전 실행 기록에는 본문 해시가 없으므로 과거 완료 키를 재사용하지 않는다.
- 다중 테이블 쓰기는 단일 트랜잭션이 아니다. 서버 중단 시 해당 실행의 상태와 개별 행을 대조한다. 진행 중인 키를 무조건 다른 키로 재전송하지 않는다. 분할 전송 도중 실패하면 누락 배치를 별도로 확인한다.
- 원본 보류 목록은 `src/lib/public-display.ts`에 남긴다. 교체 사진은 품종, 저자와 라이선스, 카드 구도, AI 여부를 확인하고 새 SQL과 `src/lib/verified-photos.ts`에 파일별로 등록한다. [최초 보류 사유](AUDIT.md)와 [현재 남은 목록](PHOTO_SOURCES.md)을 함께 참고한다.
