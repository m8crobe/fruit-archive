"""
Fruit Archive — 공공 API 및 외부 검색량 API 준비 상태 점검 모듈 (일반 코드 전담)

역할:
- AI에게 맡기지 않고 일반 Python 코드로 호출할 공공 API 및 네이버 검색량·트렌드 API의
  인증키 설정 여부, 발급 URL, 신청 방법, 무료 한도, 환경변수명, 활용 목적을 관리한다.
- 인증키가 미설정된 API는 임의 데이터를 생성하지 않고 안전하게 건너뛴다.
"""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

PUBLIC_API_REGISTRY = [
    {
        "code": "ksvs_pvp",
        "name": "국립종자원 품종보호권·국가품종목록 Open API",
        "env_vars": ["DATA_GO_KR_API_KEY"],
        "portal_url": "https://www.data.go.kr",
        "apply_method": "공공데이터포털 회원가입 → '국립종자원 품종' 검색 → 활용신청(자동승인) → 일반 인증키 발급",
        "free_quota": "개발계정 일 1,000건~10,000건 (운영신청 시 증량 가능)",
        "interval_days": 30,
        "purpose": "공식 품종명, 출원·등록번호, 육종기관, UPOV 코드 대량 확보",
    },
    {
        "code": "rda_nongsaro",
        "name": "농촌진흥청 농사로 과수 품종 Open API",
        "env_vars": ["NONGSARO_API_KEY"],
        "portal_url": "https://www.nongsaro.go.kr",
        "apply_method": "농사로 Open API 페이지 회원가입 → 인증키 신청 → 과수 품종 상세 조회 서비스 선택",
        "free_quota": "무료 (비상업·연구·공공 활용, 일 호출량 안내 준수)",
        "interval_days": 30,
        "purpose": "국내 육성 품종의 당도·교배·수확기·재배 특성 보완",
    },
    {
        "code": "at_kamis_daily_price",
        "name": "한국농수산식품유통공사(aT/KAMIS) 일별 도·소매 가격정보 조회",
        "env_vars": ["DATA_GO_KR_API_KEY"],
        "portal_url": "https://www.data.go.kr",
        "apply_method": "공공데이터포털 → '한국농수산식품유통공사 전국 주요 농산물 일별 도소매 가격' 활용신청",
        "free_quota": "개발계정 일 1,000건~10,000건 (무료)",
        "interval_days": 3,
        "purpose": "공공기관 조사 평균 소매가격 및 과거 시계열 확보 (개별 판매처 가격과 분리 저장)",
    },
    {
        "code": "at_standard_code",
        "name": "한국농수산식품유통공사 농축수산물 표준코드",
        "env_vars": ["DATA_GO_KR_API_KEY"],
        "portal_url": "https://www.data.go.kr",
        "apply_method": "공공데이터포털 → '농축수산물 표준코드' 활용신청 (동일 DATA_GO_KR_API_KEY 재사용 가능)",
        "free_quota": "무료",
        "interval_days": 30,
        "purpose": "도매·소매 시세의 품목/품종 표준코드 매핑",
    },
    {
        "code": "mfds_import_food",
        "name": "식품의약품안전처 수입식품정보마루 제품 DB Open API",
        "env_vars": ["DATA_GO_KR_API_KEY"],
        "portal_url": "https://www.data.go.kr",
        "apply_method": "공공데이터포털 → '식품의약품안전처 수입식품' 검색 → 활용신청",
        "free_quota": "무료",
        "interval_days": 7,
        "purpose": "신규 수입 과일 및 원산지 동향 보조 확인 (판매 중 판정 단독 근거 금지)",
    },
    {
        "code": "naver_searchad_volume",
        "name": "네이버 검색광고 API (월간 PC·모바일 검색수)",
        "env_vars": [
            "NAVER_SEARCHAD_API_KEY",
            "NAVER_SEARCHAD_SECRET_KEY",
            "NAVER_SEARCHAD_CUSTOMER_ID",
        ],
        "portal_url": "https://searchad.naver.com",
        "apply_method": "네이버 검색광고 가입(광고 집행·결제 불필요) → 도구 → API 사용 관리 → 라이선스/비밀키/CUSTOMER_ID 발급",
        "free_quota": "무료 (초당 호출 제한 준수, 1회 5키워드 조회)",
        "interval_days": 7,
        "purpose": "과일 품종별 실제 월간 PC·모바일 검색수 수집 및 인기순 산정 (<10 미만 추정 금지)",
    },
    {
        "code": "naver_datalab_trend",
        "name": "네이버 데이터랩 검색어 트렌드 API",
        "env_vars": ["NAVER_CLIENT_ID", "NAVER_CLIENT_SECRET"],
        "portal_url": "https://developers.naver.com",
        "apply_method": "네이버 개발자센터 애플리케이션 등록 → 사용 API에 '데이터랩(검색어트렌드)' 선택 → Client ID/Secret 발급",
        "free_quota": "일 1,000회 무료",
        "interval_days": 7,
        "purpose": "최근 12개월 월간 상대 검색 관심도 및 앵커 정규화 트렌드 (생성형 AI 입력·제3자 재배포 금지)",
    },
]


def inspect_readiness() -> dict:
    statuses = []
    for api in PUBLIC_API_REGISTRY:
        missing = [v for v in api["env_vars"] if not os.environ.get(v, "").strip()]
        configured = len(missing) == 0
        statuses.append(
            {
                **api,
                "configured": configured,
                "missing_env_vars": missing,
                "status": "ready" if configured else "missing_api_key",
            }
        )
    return {
        "checked_at_utc": datetime.now(timezone.utc).isoformat(),
        "ready_count": sum(1 for s in statuses if s["configured"]),
        "missing_count": sum(1 for s in statuses if not s["configured"]),
        "apis": statuses,
    }


def main() -> int:
    report = inspect_readiness()
    out = Path(__file__).resolve().parent / "public_api_readiness.json"
    out.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
