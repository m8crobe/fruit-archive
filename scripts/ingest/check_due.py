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
            "https://fruit-archive.amplify.app",
        ),
    )
    args = parser.parse_args()

    url = f"{args.base_url.rstrip('/')}/api/public/job-status?job_code={args.job}"
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveDueChecker/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.load(resp)
    except (OSError, ValueError):
        print("공개 API 응답을 확인할 수 없어 실행을 중단합니다.", file=sys.stderr)
        return 2
    jobs = data.get("jobs") if isinstance(data, dict) else None
    if (not isinstance(jobs, list) or len(jobs) != 1 or not isinstance(jobs[0], dict)
            or jobs[0].get("job_code") != args.job or type(jobs[0].get("is_due")) is not bool):
        print("실행 상태가 없거나 불완전하여 수집을 중단합니다.", file=sys.stderr)
        return 2

    job = jobs[0]
    print(json.dumps(job, ensure_ascii=False, indent=2))
    return 0 if job.get("is_due") else 10


if __name__ == "__main__":
    sys.exit(main())
