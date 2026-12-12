"""
Fruit Archive — AWS preview 실데이터 2회 반복 적재(중복 방지/멱등성) 및 주기 판정 검증 스크립트

보안 원칙:
- `.secrets/preview_ingest_token.txt`에서 토큰을 읽어 메모리로만 전달하며 절대 stdout/파일에 출력하지 않는다.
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
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveE2EVerifier/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main() -> int:
    token_path = ROOT_DIR / ".secrets" / "preview_ingest_token.txt"
    if not token_path.exists():
        print("오류: .secrets/preview_ingest_token.txt 파일이 없습니다.", file=sys.stderr)
        return 2

    os.environ["INGEST_API_TOKEN"] = token_path.read_text(encoding="utf-8").strip()
    input_path = ROOT_DIR / "scripts" / "verify" / "e2e_5fruits_real_output.json"
    ingest_url = f"{BASE_URL}/api/ingest"

    # 사전 상태 조회
    before_summary = fetch_json(f"{BASE_URL}/api/public/summary")
    before_due = fetch_json(f"{BASE_URL}/api/public/job-status?job=fruit_price_tracker")

    # 1차 적재 실행
    run1 = submit_to_ingest_api(input_path, ingest_url, dry_run=False)
    after_run1_summary = fetch_json(f"{BASE_URL}/api/public/summary")
    after_run1_due = fetch_json(f"{BASE_URL}/api/public/job-status?job=fruit_price_tracker")

    # 2차 동일 적재 실행 (중복 방지·멱등성 검증)
    run2 = submit_to_ingest_api(input_path, ingest_url, dry_run=False)
    after_run2_summary = fetch_json(f"{BASE_URL}/api/public/summary")

    run1_id = run1.get("response", {}).get("run_id")
    run2_id = run2.get("response", {}).get("run_id")
    counts1 = after_run1_summary.get("counts", {})
    counts2 = after_run2_summary.get("counts", {})

    proof = {
        "base_url": BASE_URL,
        "before_summary": before_summary,
        "before_due": before_due,
        "run1": run1,
        "after_run1_summary": after_run1_summary,
        "after_run1_due": after_run1_due,
        "run2": run2,
        "after_run2_summary": after_run2_summary,
        "idempotency_verified": {
            "run1_status": run1.get("status"),
            "run2_status": run2.get("status"),
            "same_run_id": run1_id is not None and run1_id == run2_id,
            "run_id": run1_id,
            "counts_identical_after_rerun": counts1 == counts2,
            "counts_after_run1": counts1,
            "counts_after_run2": counts2,
            "due_gate_switched_to_false": after_run1_due.get("is_due") is False,
        },
    }

    out_path = ROOT_DIR / "scripts" / "verify" / "e2e_5fruits_live_proof.json"
    out_path.write_text(json.dumps(proof, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(proof["idempotency_verified"], ensure_ascii=False, indent=2))
    return 0 if (proof["idempotency_verified"]["same_run_id"] and proof["idempotency_verified"]["counts_identical_after_rerun"]) else 1


if __name__ == "__main__":
    sys.exit(main())
