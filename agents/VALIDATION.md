# Fruit Archive — 데이터 검증 지침 (`VALIDATION.md`)

> AI Research Agent가 수집·구조화한 결과를 DB에 적재하기 전, 에이전트 자체 교차 검증과 Python 검증 모듈이 공통으로 준수하는 품질·안전 기준입니다.

---

## 1. 4단계 검증 상태 (`validation_state`)

모든 품종 매칭, 속성 업데이트, 신규 후보 항목은 아래 4가지 상태 중 하나로 분류합니다.

| 상태 | 의미 | DB 반영 정책 |
| :--- | :--- | :--- |
| `auto_ready` | 공식 출처 또는 명확한 상품 페이지로 교차 검증 완료, 기존 DB와 충돌 없음 | 검증 모듈 통과 시 자동 적재(UPSERT) |
| `needs_review` | 유력하지만 단일 출처이거나 표현이 모호함 (예: 신규 품종 후보, 모호한 품종명) | 검토 대기열(`discovery_candidates` 또는 `review_status='pending'`) 저장, 공개 화면 미노출 |
| `conflict` | 기존 DB의 검증된 공식 정보와 상충함 (예: 다른 육종기관, 극단적 가격 이상치) | 기존 DB 덮어쓰기 금지, 충돌 로그 저장 후 관리자 검토 |
| `rejected` | 출처 부재, 가공품, 해외 미출시 과일, 명백한 오류 | 적재 제외 및 사유 기록 |

---

## 2. 필수 검증 체크리스트

1. **실제 출처 존재 여부**:
   - 모든 `price_observations`, `news_items`, `variety_updates`, `discovery_candidates`는 유효한 `http://` 또는 `https://` URL(`evidence_url` / `source_url`)을 반드시 포함해야 합니다.
   - AI의 사전 학습 기억만으로 생성한 값은 `evidence_url`이 없으므로 무조건 `rejected` 처리합니다.
2. **가격 및 중량 유효성 (이상치 탐지)**:
   - `sale_price_krw > regular_price_krw`인 경우 비정상으로 간주하여 `conflict` 또는 `needs_review` 처리합니다.
   - 생과 가격이 100원 미만이거나 5,000,000원 초과인 경우 이상치로 격리합니다.
   - 중량이 10g 미만이거나 50,000g(50kg) 초과인 경우 소매 상품 기준 이상치로 격리합니다.
   - 직전 관측 가격 대비 ±70% 이상 급변한 경우 단위/오타 오류 가능성을 점검하고 경고 플래그를 남깁니다.
3. **국내 유통 근거 확인**:
   - 신규 후보(`discovery_candidates`)는 반드시 국내 판매처 상품 페이지, 국내 언론 보도, 국내 공공기관 발표 등 한국 유통/출시 근거를 명시해야 합니다.
4. **저작권 및 요약 준수**:
   - `news_items.summary_ko`는 원문 기사 본문을 복사·붙여넣기하지 않고 400자 이내의 사실 요약만 작성합니다.
   - 네이버 검색 API처럼 약관상 장기 DB 저장·AI 입력이 금지된 출처의 원문 데이터는 파이프라인 입력으로 사용하지 않습니다.
5. **신뢰도 점수 오용 금지**:
   - LLM이 자체 생성하는 임의의 확률 숫자(예: `confidence: 0.95`)를 실제 정확도로 표시하지 않습니다.
   - 대신 근거 URL 수, 공식 기관 출처 여부, 상품 상세 페이지 확인 여부 등 **검증 가능한 사실 근거(`basis`, `evidence_url`)**를 기록합니다.

---

## 3. 일반 코드 검증 모듈의 역할 (최종 관문)

에이전트가 `run_output.json`을 생성한 뒤 반드시 일반 Python 검증 모듈을 실행합니다. 검증 모듈은 아래를 기계적으로 강제합니다:

- `agents/OUTPUT_SCHEMA.json` 기반 스키마 일치 검사
- 날짜(ISO 8601 / KST)·중량(g)·가격(KRW 정수) 정규화
- `weight_grams`가 존재하는 레코드에 한해 `price_per_100g` 계산 (`None`이면 `None` 유지)
- 가공품 키워드/정규식 2차 차단 필터
- URL 및 `(retailer_code, external_product_id, observed_date)` 기반 멱등성 중복 제거
- 허용된 쓰기 API 엔드포인트로만 전송 (DELETE/DDL 명령 원천 부재)
