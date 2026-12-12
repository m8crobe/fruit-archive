"""
Fruit Archive — Antigravity AI Research Agent STEP 1 컨텍스트 복구 스크립트

목적:
- 매 예약 실행 시작 시 AWS 공개 읽기 API(GET /api/public/context)를 호출하여
  등록 품종·별칭·이번 달(KST) 판매 시즌 품종·확인이 오래된 상품 목록을 출력한다.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request


def main() -> int:
    parser = argparse.ArgumentParser(description="Fruit Archive DB 컨텍스트 조회 (읽기 전용)")
    parser.add_argument(
        "--base-url",
        default=os.environ.get(
            "FRUIT_ARCHIVE_BASE_URL",
            "https://fruit-archive.amplify.app",
        ),
        help="Fruit Archive 서비스 기본 URL",
    )
    args = parser.parse_args()
    url = f"{args.base_url.rstrip('/')}/api/public/context"
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveAgent/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.load(resp)
    except (OSError, ValueError):
        print("공개 API 응답을 확인할 수 없어 실행을 중단합니다.", file=sys.stderr)
        return 2
    if not isinstance(data, dict) or not isinstance(data.get("registered_varieties"), list) or not data["registered_varieties"]:
        print("등록된 품종을 확인할 수 없습니다.", file=sys.stderr)
        return 2
    # 배포 전 구버전 응답에서도 상품명과 URL을 에이전트 입력에서 제외한다.
    data["stale_products"] = [
        {k: row.get(k) for k in ("id", "current_status", "last_checked_at")}
        for row in data.get("stale_products") or [] if isinstance(row, dict)
    ]
    print(json.dumps(data, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
