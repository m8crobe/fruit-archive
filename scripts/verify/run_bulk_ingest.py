# -*- coding: utf-8 -*-
"""
Fruit Archive — 초기 대량 구축 가격 21건 + 뉴스 6건 AWS preview 2회 멱등성 적재 검증 스크립트.

보안 원칙:
- `.secrets/preview_ingest_token.txt`에서 토큰을 메모리로만 읽어 전송하며 절대 stdout/파일에 출력하지 않는다.
"""

from __future__ import annotations

import json
import os
import sys
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "ingest"))
from submit_output import submit_to_ingest_api  # noqa: E402

BASE_URL = "https://preview-qrnl--fruit-archive.amplify.app"


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveBulkIngest/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    token_path = ROOT_DIR / ".secrets" / "preview_ingest_token.txt"
    if not token_path.exists():
        print("오류: .secrets/preview_ingest_token.txt 파일이 없습니다.", file=sys.stderr)
        return 2

    os.environ["INGEST_API_TOKEN"] = token_path.read_text(encoding="utf-8").strip()
    input_path = ROOT_DIR / "scripts" / "verify" / "bulk_prices_and_news_20261212.json"
    ingest_url = f"{BASE_URL}/api/ingest"

    # 0. 로컬 스키마 dry-run 선검증
    dry = submit_to_ingest_api(input_path, ingest_url, dry_run=True)
    print("DRY_RUN:", json.dumps(dry, ensure_ascii=False))

    before_summary = fetch_json(f"{BASE_URL}/api/public/summary")

    # 1차 적재
    run1 = submit_to_ingest_api(input_path, ingest_url, dry_run=False)
    after_run1 = fetch_json(f"{BASE_URL}/api/public/summary")

    # 2차 동일 적재 (중복 방지·멱등성 검증)
    run2 = submit_to_ingest_api(input_path, ingest_url, dry_run=False)
    after_run2 = fetch_json(f"{BASE_URL}/api/public/summary")

    run1_id = run1.get("response", {}).get("run_id")
    run2_id = run2.get("response", {}).get("run_id")
    c1 = after_run1.get("counts", {})
    c2 = after_run2.get("counts", {})

    proof = {
        "base_url": BASE_URL,
        "before_counts": before_summary.get("counts", {}),
        "run1": run1,
        "run2": run2,
        "counts_after_run1": c1,
        "counts_after_run2": c2,
        "idempotency_verified": {
            "run1_status": run1.get("status"),
            "run2_status": run2.get("status"),
            "same_run_id": run1_id is not None and run1_id == run2_id,
            "run_id": run1_id,
            "counts_identical_after_rerun": c1 == c2,
            "rejected_count_run1": len(run1.get("response", {}).get("rejected", [])),
        },
    }

    out_path = ROOT_DIR / "scripts" / "verify" / "bulk_ingest_live_proof.json"
    out_path.write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding="utf-8")
    print("LIVE_PROOF:", json.dumps(proof["idempotency_verified"], ensure_ascii=False, indent=2))
    print("COUNTS_AFTER:", json.dumps(c2, ensure_ascii=False, indent=2))
    return 0 if (
        proof["idempotency_verified"]["run1_status"] == 200
        and proof["idempotency_verified"]["same_run_id"]
        and proof["idempotency_verified"]["counts_identical_after_rerun"]
    ) else 1


if __name__ == "__main__":
    sys.exit(main())
