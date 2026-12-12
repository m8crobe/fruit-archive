# DATA_FEASIBILITY — 5개 과일 품종 실데이터 E2E 검증 결과

> 최종 검증 일시: 2026-12-12 (KST)  
> 배포 검증 환경: `https://preview-qrnl--fruit-archive.amplify.app` (AWS Amplify Gen 3 Basic, `eu-north-1`)  
> 검증 증적 파일: `scripts/verify/e2e_5fruits_live_proof.json`, `scripts/verify/resolved_real_news.json`, `scripts/verify/verified_news_and_commons.json`

---

## 1. 5개 테스트 품종 실데이터 확보 결과 요약

| 품종 | 공식 품종명 | 확인 상품 수 | 현재 판매 중 (`in_stock`) | 판매 종료 (`discontinued`) | 대표 판매 규격 (자동 선정) | 검증 뉴스 | 검증 실물 사진 |
|---|---|---:|---:|---:|---|---:|---|
| **루비레드 키위** | `ZES008` | 1건 (홈플러스) | 0건 (12월 비시즌) | 1건 (`price=NULL`) | `1팩` (확인 규격) | 3건 | Wikimedia `CC BY 4.0` |
| **엔비 사과** | `Scilate` | 4건 (컬리·이마트·공식몰·홈플러스) | 3건 (컬리 15,900 / 이마트 8,946 / 공식몰 실속 5kg 16,900 무료배송) | 1건 (`맛난이 1.8kg`, `NULL`) | `1팩 · 1.3kg` | 3건 | Wikimedia `Public domain` |
| **금실 딸기** | `금실` | 3건 (컬리·이마트·홈플러스) | 2건 (이마트 12,480 / 컬리 19,900+배송 3,000) | 1건 (`NULL`) | **`1팩 · 500g`** (3개 판매처 일치) | 2건 | 단면 보태니컬 일러스트 (저작권 미확인 사진 배제) |
| **만년설 딸기** | `만년설` | 1건 (SSG.COM) | 1건 (SSG 19,080, 350g) | 0건 | `1팩 · 350g` | 3건 | 단면 보태니컬 일러스트 (파인베리 오매칭 배제) |
| **킹스베리** | `킹스베리` | 3건 (컬리·이마트·홈플러스) | 2건 (이마트 400g 13,980 / 컬리 550g 24,900) | 1건 (`NULL`) | `1팩 · 550g` | 2건 | 단면 보태니컬 일러스트 |
| **합계** | **5종** | **12건** | **8건** | **4건** | **5종 전원 자동 확정** | **9건 (고유 기사)** | **2종 오픈 라이선스 실사** |

---

## 2. AI 직접 검색·검증 과정에서 실제로 발견하고 차단한 5가지 데이터 함정

실제 웹 검색 및 브라우저 검증을 수행하면서 **왜 원본 페이지 확인과 일반 코드 검증 가드레일이 필수인지**를 입증하는 5가지 실전 문제를 발견하고 모두 차단했습니다.

1. **웹 검색 요약문의 기사 URL 환각(Hallucination):**
   - 검색 요약 텍스트가 생성한 URL(`news1.kr/articles/5582352`, `ikpnews.net?idxno=47672`, `health.chosun.com/...01886.html` 등)을 HTTP 직접 검증한 결과 404 또는 무관한 정치·금융 기사로 판명되었습니다.
   - **해결:** 실제 grounding redirect 최종 URL을 HTTP 200·`<title>`·발행일 직접 검증해 100% 실존 기사 9건만 적재했습니다.
2. **홈플러스 HTML JSON-LD `price: "0"` 판매종료 함정:**
   - 홈플러스 정적 HTML의 JSON-LD가 `price: "0"`을 반환했으나, 브라우저 렌더링 확인 결과 4개 상품 모두 실제 `판매종료` 상태였습니다.
   - **해결:** `availability_status = "discontinued"`, `regular_price_krw = null`, `sale_price_krw = null`로 저장해 `0원` 왜곡을 원천 차단했습니다.
3. **마켓컬리 회원 전용 옵션가(`23,900원~`) 혼동 함정:**
   - 킹스베리(`/goods/5065480`) 검색·상단 표시는 `23,900원~`이었으나 실제 옵션창 확인 결과 `23,900원`은 `컬리멤버스` 전용, `14,900원`은 앱 첫구매 특가였고, 일반 비회원 공개 판매가는 `24,900원`(정가 `34,900원`)이었습니다.
   - **해결:** 공개 판매가 `24,900원`만 저장하고 회원가·첫구매 조건은 `discount_condition`에 별도 명시했습니다.
4. **SSG.COM 비로그인 배송비 비노출 & 상한 중량 표기:**
   - SSG.COM은 비로그인 상태에서 배송비를 숨기고, `엔비사과 4~6입 봉`은 중량을 `1.3kg 이내` 상한 표기로만 제공했습니다.
   - **해결:** 배송비와 중량을 추정하지 않고 `shipping_known = false`, `weight_grams = null`로 유지했습니다.
5. **품종·비생과 오매칭 차단:**
   - 마켓컬리 `만년설` 검색 시 나온 액자 상품(`[아티쉬] ... 만년설`) 및 Wikimedia Commons의 외국 품종 `Pineberry`(만년설과 다른 품종)를 모두 배제했습니다.
   - 엔비사과 공식몰의 `실속 엔비사과 5kg (16,900원)`은 `quality_tier = "home_ugly"`로 분류해 일반 상품 대표 규격 및 100g당 가격 정렬과 혼합되지 않도록 분리했습니다.

---

## 3. AWS DB 2회 반복 적재(중복 방지) & 웹사이트 표시 검증 결과

- **AWS DB 2회 동일 payload 적재 (`scripts/verify/run_live_e2e_5fruits.py`):**
  - 1차 실행: HTTP 200, `run_id = 3`, `products = 12`, `price_history = 12`, `news_articles = 9`, `representative_specs_updated = 5`, `errors_logged = 3`
  - 2차 실행(동일 JSON 재전송): HTTP 200, `run_id = 3` (`same_run_id = true`), `products = 12`, `price_history = 12`, `news_articles = 9` (**중복 0건 입증**)
  - 주기 판정 (`check_due.py`): `fruit_price_tracker` → `is_due = false`, `next_due_at = 2026-12-15T03:02:34+00:00` 자동 갱신 확인.
- **라이브 웹사이트 브라우저 검증 (`https://preview-qrnl--fruit-archive.amplify.app`):**
  - 홈(`/`), 도감(`/fruits`, 8종 정렬 동작), 5개 품종 상세(`/fruits/geumsil-strawberry` 등), Data Lab(`/data-lab`) 8개 페이지 모두 HTTP 200, 콘솔 오류 0건, 깨진 이미지 0건으로 실제 DB 데이터 렌더링 확인 완료.
