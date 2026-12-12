"""
Fruit Archive — Antigravity Automation 실행 대상 여부(3일/7일/30일 주기) 사전 판단 모듈

목적:
- 3일/7일 간격을 직접 지원하지 않는 cron 환경이나 매일 실행 체크 시,
  AI 웹 검색을 시작하기 전에 먼저 AWS DB의 마지막 성공 일시와 설정 주기를 확인한다.
- 아직 주기가 도래하지 않았으면 종료 코드 10(SKIP_NOT_DUE)을 반환하여 AI 이용량 낭비를 방지한다.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request


def main() -> int:
    parser = argparse.ArgumentParser(description="수집 작업 실행 주기(is_due) 사전 점검")
    parser.add_argument(
        "--job",
        required=True,
        choices=["fruit_price_tracker", "fruit_discovery", "official_cultivar_registry"],
        help="확인할 작업 코드",
    )
    parser.add_argument(
        "--base-url",
        default=os.environ.get(
            "FRUIT_ARCHIVE_BASE_URL",
            "https://preview-qrnl--fruit-archive.amplify.app",
        ),
    )
    args = parser.parse_args()

    url = f"{args.base_url.rstrip('/')}/api/public/job-status?job_code={args.job}"
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveDueChecker/0.1"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="replace"))

    jobs = data.get("jobs", [])
    if not jobs:
        print(json.dumps({"is_due": True, "reason": "no_prior_state_record"}, ensure_ascii=False))
        return 0

    job = jobs[0]
    print(json.dumps(job, ensure_ascii=False, indent=2))
    return 0 if job.get("is_due") else 10


if __name__ == "__main__":
    sys.exit(main())
