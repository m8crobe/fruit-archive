# DATABASE_DESIGN — 초기 관계형 데이터베이스 설계 방향

> 대상 DBMS: **PostgreSQL 17** (AWS Amplify Gen 3 관리형 서버리스 PostgreSQL)  
> 원칙: 본 문서는 Phase 0 설계 방향이며, 실제 DDL 마이그레이션은 Phase 1 초기 데이터 확보 검증 직후 확정한다.

---

## 1. 핵심 설계 원칙

1. **개념의 엄격한 분리:** `과일 종류(fruit_categories)` ≠ `실제 품종(fruit_varieties)` ≠ `브랜드(brands)` ≠ `유통 상품(products)` ≠ `원산지(origin_country/region)`.
2. **시계열 보존 및 삭제 금지:** 현재 판매 종료된 과일이나 과거 가격 이력을 삭제하지 않고 누적 보존하여 장기 가격 추이·시즌 패턴 분석에 활용한다.
3. **미확인 상태의 명시적 표현:** 확인되지 않은 당도, 중량, 국내 최초 출시일은 임의의 기본값(0 등) 대신 `NULL`로 저장하고, 판매 상태는 `in_stock / sold_out / discontinued / fetch_failed / unverified`로 구분한다.
4. **멱등성(Idempotency):** 동일 일자 파이프라인을 재실행해도 중복 레코드가 발생하지 않도록 자연 키 및 복합 `UNIQUE` 제약을 둔다.
5. **해외 과일 도감 확장성:** `fruit_varieties`에 `is_korea_distributed` / `korea_launch_status` 및 `origin_country_code`를 두어 향후 글로벌 과일 도감으로 스키마 변경 없이 확장 가능하도록 설계한다.
6. **최소 권한 보안 (RLS + 역할 분리):**
   - 공개 웹 프론트엔드(Publishable Key): **RLS 기반 `SELECT` 전용** (승인된 공개 데이터 + 안전한 Data Lab 집계 뷰만 노출).
   - 운영 파이프라인 쓰기 API: **제한된 쓰기 전용 역할** (`INSERT/UPDATE`만 허용, `DELETE`/`DROP`/`ALTER` 원천 차단).

---

## 2. 데이터 영역 및 핵심 테이블 (21개 영역)

### A. 과일·품종 도메인 (5개)
| 테이블명 | 핵심 컬럼 및 역할 |
| :--- | :--- |
| `fruit_categories` | `id`, `slug (UNIQUE)`, `name_ko`, `name_en`, `scientific_genus`, `description_ko` — 사과, 키위, 딸기, 복숭아, 포도, 감귤류 등 대분류 |
| `fruit_varieties` | `id`, `category_id (FK)`, `slug (UNIQUE)`, `official_cultivar_name` (예: `ZES008`, `Scilate`, `감평`, `신비경복2호`), `name_ko`, `name_en`, `brand_id (FK, nullable)`, `developer_country`, `breeder_org`, `cultivation_countries[]`, `developed_year`, `korea_first_release_date`, `first_discovered_at` *(출시일과 발견일 엄격 분리)*, `appearance_color`, `avg_weight_g`, `brix_min`, `brix_max`, `acidity_note`, `aroma_note`, `texture_note`, `ripening_required`, `storage_guide`, `diff_from_common`, `publish_status (draft/published/archived)` |
| `variety_aliases` | `id`, `variety_id (FK)`, `alias_name`, `alias_type (common/brand_trade/typo/en)`, `is_ambiguous (bool)` — 예: `레드키위`는 `is_ambiguous=true`로 규칙 자동 매칭 제외 |
| `brands` | `id`, `slug (UNIQUE)`, `name_ko`, `name_en`, `owner_company`, `country`, `official_url` — 제스프리, 엔비, 델몬트 등 |
| `variety_relationships` | `id`, `variety_id (FK)`, `related_variety_id (FK)`, `relation_type (maternal_parent/paternal_parent/mutation_of/sibling/comparable)` — 교배 계보 및 품종 비교 연결 |

### B. 시즌 및 출처 추적 (3개)
| 테이블명 | 핵심 컬럼 및 역할 |
| :--- | :--- |
| `seasonality` | `id`, `variety_id (FK)`, `country_code`, `season_type (harvest / korea_retail_sale)`, `start_month (1..12)`, `end_month (1..12)`, `peak_months[]`, `notes` — 수확 시기와 국내 판매 시즌 분리 |
| `data_sources` | `id`, `source_code (UNIQUE)`, `name`, `source_type (gov_api/retailer/media/overseas_db/official_brand)`, `base_url`, `license_type`, `robots_policy_note`, `is_active` |
| `source_evidence` | `id`, `entity_type`, `entity_id`, `field_name`, `source_id (FK)`, `evidence_url`, `evidence_quote`, `verified_at`, `verification_status` — 품종 속성·출시일·이미지의 출처 및 저작권 근거 추적 |

### C. 판매처·상품·시계열 가격 (5개)
| 테이블명 | 핵심 컬럼 및 역할 |
| :--- | :--- |
| `retailers` | `id`, `retailer_code (UNIQUE)`, `name_ko`, `channel_type (online/offline/public_avg)`, `base_url`, `collection_tier (tier1/tier2/excluded)` |
| `products` | `id`, `retailer_id (FK)`, `external_product_id`, `product_name`, `brand_name`, `origin_country`, `origin_region`, `channel_type (online/offline)`, `weight_grams (nullable)`, `quantity_count (nullable)`, `product_url`, `first_seen_at`, `last_checked_at`, `current_status` — **`UNIQUE (retailer_id, external_product_id)`** |
| `product_variety_matches` | `id`, `product_id (FK)`, `variety_id (FK, nullable)`, `match_method (rule_exact/ai_agent/human_verified)`, `validation_state (auto_ready/needs_review/conflict/rejected)`, `match_basis`, `matched_at`, `is_active` |
| `price_history` | `id`, `product_id (FK)`, `observed_date_kst`, `observed_at`, `regular_price_krw`, `sale_price_krw`, `discount_condition`, `is_member_only_price`, `shipping_fee_included`, `effective_public_price_krw`, `price_per_100g_krw (nullable — weight_grams NULL이면 반드시 NULL)`, `price_per_unit_krw`, `run_id (FK)` — **`UNIQUE (product_id, observed_date_kst)`** |
| `availability_history` | `id`, `product_id (FK)`, `observed_date_kst`, `status (in_stock/sold_out/discontinued/fetch_failed/unverified)`, `observed_at`, `run_id (FK)` — **`UNIQUE (product_id, observed_date_kst)`** |

### D. 뉴스 및 신규 품종 후보 대기열 (3개)
| 테이블명 | 핵심 컬럼 및 역할 |
| :--- | :--- |
| `news_articles` | `id`, `source_id (FK)`, `title`, `publisher`, `source_url (UNIQUE)`, `published_at`, `collected_at`, `article_type (9종 Enum)`, `summary_ko (<=400자, 전문 저장 금지)`, `contains_new_variety` |
| `news_variety_relations` | `id`, `article_id (FK)`, `variety_id (FK)`, `relation_note` — `UNIQUE (article_id, variety_id)` |
| `discovery_candidates` | `id`, `fruit_category_name`, `candidate_name_ko`, `official_cultivar_name`, `name_en`, `brand_name`, `origin_country`, `korea_launch_status`, `korea_first_release_date`, `korea_distribution_evidence`, `evidence_urls JSONB`, `validation_state (needs_review/conflict/rejected)`, `review_status (pending/approved/dismissed)`, `promoted_variety_id (FK, nullable)`, `first_discovered_at`, `run_id (FK)` — **검토 전 공개 도감 자동 게시 차단** |

### E. 파이프라인 실행·Data Lab·평가·변경 이력 (5개)
| 테이블명 | 핵심 컬럼 및 역할 |
| :--- | :--- |
| `collection_runs` | `id`, `run_key (UNIQUE)`, `execution_mode`, `agent_model`, `started_at`, `finished_at`, `duration_seconds`, `status (success/partial_success/failed)`, `targets_checked`, `validation_passed_count`, `validation_failed_count`, `new_products_count`, `new_prices_count`, `new_news_count`, `new_candidates_count`, `db_changes_summary JSONB`, `sources_visited JSONB`, `search_queries JSONB` |
| `collection_errors` | `id`, `run_id (FK)`, `stage`, `target`, `error_code`, `safe_message` *(스택 트레이스·민감 키 저장 금지)*, `occurred_at` |
| `ai_processing_logs` | `id`, `run_id (FK)`, `task_type (entity_resolution/discovery/news_classification/summarization)`, `rule_handled_count`, `ai_handled_count`, `agent_model`, `notes` |
| `ai_evaluations` | `id`, `eval_version`, `dataset_size`, `precision_score`, `false_positive_rate`, `needs_review_rate`, `discovery_recall`, `rule_vs_ai_comparison JSONB`, `evaluated_at` |
| `entity_change_logs` | `id`, `run_id (FK, nullable)`, `entity_type`, `entity_id`, `action (insert/update)`, `changed_fields JSONB`, `changed_at` — 데이터 변경 이력 추적 |

---

## 3. 핵심 ER 관계 요약

```mermaid
erDiagram
    fruit_categories ||--o{ fruit_varieties : "분류"
    brands ||--o{ fruit_varieties : "브랜드"
    fruit_varieties ||--o{ variety_aliases : "별칭"
    fruit_varieties ||--o{ variety_relationships : "교배·비교"
    fruit_varieties ||--o{ seasonality : "수확·판매시즌"
    retailers ||--o{ products : "판매처"
    products ||--o{ product_variety_matches : "품종매칭"
    fruit_varieties ||--o{ product_variety_matches : "연결"
    products ||--o{ price_history : "일별가격"
    products ||--o{ availability_history : "판매상태"
    news_articles ||--o{ news_variety_relations : "관련기사"
    fruit_varieties ||--o{ news_variety_relations : "언급품종"
    collection_runs ||--o{ price_history : "수집실행"
    collection_runs ||--o{ collection_errors : "오류기록"
    collection_runs ||--o{ discovery_candidates : "신규후보"
```

---

## 4. 인덱스·보존·백업 정책

- **핵심 인덱스:**
  - `price_history (product_id, observed_date_kst DESC)` — 품종별 과거 가격 그래프 고속 조회
  - `availability_history (observed_date_kst DESC, status)` — 최근 판매 확인 과일 조회
  - `news_articles (published_at DESC)` — 최신 뉴스 피드 조회
  - `collection_runs (started_at DESC)` — Data Lab 최근 실행 현황 및 시계열 집계
- **보존 정책:** 가격·판매 상태·뉴스 메타데이터·실행 이력은 영구 보존(1 GB 한도 대비 여유 충분).
- **백업 및 복구:** 주 1회 또는 스키마 변경 전 `pg_dump`로 논리 백업(SQL/압축본)을 별도 안전한 저장소(비공개 아카이브)에 보관하는 절차를 Phase 1에 수립한다.
