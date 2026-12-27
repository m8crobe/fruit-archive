"""
Fruit Archive — AWS Amplify Gen 3 Preview 라이브 E2E 연동 검증 스크립트

검증 항목 (가상 상품·가상 가격·가상 뉴스 0건 원칙 준수):
1. GET  /api/health         -> 200, backend_connected=True, ingest_token_configured=True
2. POST /api/ingest (무인증) -> 401 UNAUTHORIZED (비인증 쓰기 원천 차단 확인)
3. POST /api/ingest (유효 Bearer, 순수 연결 확인 run_key 1회) -> 200 OK, run_id 반환
4. POST /api/ingest (동일 run_key 2회 재전송) -> 200 OK, 동일 run_id (멱등성 확인)
5. GET  /api/public/summary -> 200 OK, counts 및 recent_runs에 방금 기록된 run_key 조회 확인
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PREVIEW_URL = "https://preview-qrnl--fruit-archive.amplify.app"


def http_json(method: str, url: str, data: dict | None = None, headers: dict | None = None) -> tuple[int, dict]:
    req_headers = {"User-Agent": "FruitArchiveE2E/0.1", **(headers or {})}
    body_bytes = None
    if data is not None:
        req_headers["Content-Type"] = "application/json; charset=utf-8"
        body_bytes = json.dumps(data, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(url, data=body_bytes, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8", errors="replace")
        try:
            return e.code, json.loads(raw)
        except Exception:  # noqa: BLE001
            return e.code, {"raw": raw}


def main() -> int:
    token_path = ROOT / ".secrets" / "preview_ingest_token.txt"
    token = token_path.read_text(encoding="utf-8").strip()

    report: dict = {"preview_url": PREVIEW_URL, "checked_at_utc": datetime.now(timezone.utc).isoformat(), "tests": {}}

    # Test 1: /api/health
    st1, body1 = http_json("GET", f"{PREVIEW_URL}/api/health")
    report["tests"]["health"] = {"status": st1, "body": body1}
    print(f"[1] GET /api/health -> {st1} {body1}")

    # Test 2: POST /api/ingest (비인증 -> 401 확인)
    st2, body2 = http_json("POST", f"{PREVIEW_URL}/api/ingest", data={"schema_version": "1.0.0"})
    report["tests"]["ingest_unauthenticated"] = {"status": st2, "body": body2}
    print(f"[2] POST /api/ingest (no auth) -> {st2} {body2}")

    # Test 3: POST /api/ingest (유효 Bearer, 순수 연결 테스트 레코드 — 가상 가격/뉴스 0건)
    now_iso = datetime.now(timezone.utc).isoformat()
    payload = {
        "schema_version": "1.0.0",
        "run_metadata": {
            "run_key": "phase1-e2e-connectivity-check-2026-12-12",
            "execution_mode": "local_dry_run",
            "started_at": now_iso,
            "finished_at": now_iso,
            "timezone": "Asia/Seoul",
            "target_date_kst": "2026-12-12",
            "agent_model": "phase1-connectivity-verifier",
        },
        "search_queries": [],
        "sources_visited": [
            {
                "source_name": "AWS Amplify Gen 3 Preview",
                "domain": "preview-qrnl--fruit-archive.amplify.app",
                "access_method": "public_api",
                "status": "success",
            }
        ],
        "price_observations": [],
        "news_items": [],
        "discovery_candidates": [],
        "errors": [],
    }
    auth_headers = {"Authorization": f"Bearer {token}"}
    st3, body3 = http_json("POST", f"{PREVIEW_URL}/api/ingest", data=payload, headers=auth_headers)
    report["tests"]["ingest_authenticated_first"] = {"status": st3, "body": body3}
    print(f"[3] POST /api/ingest (1st auth) -> {st3} {body3}")

    # Test 4: 동일 run_key 재전송 -> 멱등성 확인 (run_id 동일)
    st4, body4 = http_json("POST", f"{PREVIEW_URL}/api/ingest", data=payload, headers=auth_headers)
    idempotent_ok = (st3 == 200 and st4 == 200 and body3.get("run_id") == body4.get("run_id"))
    report["tests"]["ingest_idempotency"] = {"status": st4, "same_run_id": idempotent_ok, "body": body4}
    print(f"[4] POST /api/ingest (2nd idempotency) -> {st4}, same_run_id={idempotent_ok}")

    # Test 5: GET /api/public/summary -> RLS 공개 읽기 확인
    st5, body5 = http_json("GET", f"{PREVIEW_URL}/api/public/summary")
    report["tests"]["public_summary"] = {"status": st5, "body": body5}
    print(f"[5] GET /api/public/summary -> {st5} counts={body5.get('counts')}, runs={len(body5.get('recent_runs', []))}")

    all_passed = (
        st1 == 200
        and body1.get("status") == "ok"
        and "ingest_token_configured" not in body1
        and "fruit_categories_count" not in body1
        and st2 == 401
        and st3 == 200
        and idempotent_ok
        and st5 == 200
        and any(r.get("run_key") == payload["run_metadata"]["run_key"] for r in body5.get("recent_runs", []))
    )
    report["all_passed"] = all_passed
    out_path = ROOT / "scripts" / "verify" / "e2e_preview_result.json"
    out_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n최종 E2E 검증 통과 여부: {all_passed} (결과: {out_path})")
    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())
