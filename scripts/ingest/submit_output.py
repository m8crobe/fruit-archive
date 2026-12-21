"""
Fruit Archive — 검증 완료된 에이전트 출력(run_output.json)을 AWS Amplify 쓰기 API(/api/ingest)로 제출하는 모듈

보안 원칙:
1. 토큰을 소스코드나 커밋에 절대 하드코딩하지 않는다.
2. Antigravity Remote Agent 환경에서는 Network Secrets 프록시가 허용 호스트로 나가는 요청에
   Authorization: Bearer 헤더를 자동 주입하므로 컨테이너 쉘에 토큰이 노출되지 않는다.
3. 로컬/수동 검증 시에는 환경변수 INGEST_API_TOKEN 이 설정된 경우에만 Authorization 헤더를 첨부한다.
4. 전송 전 반드시 로컬 JSON Schema 및 가공품/가격 무결성 검증을 먼저 통과해야 한다.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT_DIR / "scripts" / "verify"))

from validate_agent_output import validate_and_normalize  # noqa: E402


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def submit_to_ingest_api(
    input_path: Path,
    ingest_url: str,
    dry_run: bool = False,
) -> dict:
    schema_path = ROOT_DIR / "agents" / "OUTPUT_SCHEMA.json"
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    raw_data = json.loads(input_path.read_text(encoding="utf-8"))

    # 1차 로컬 검증 (스키마·가공품 차단·가격/중량 무결성·중복 제거)
    # 공공 시계열은 여러 날짜를 한 파일로 생성한다. 전송 단위마다 동일한 스키마를 적용한다.
    observations = raw_data.get("price_observations") if isinstance(raw_data, dict) else None
    if isinstance(observations, list) and len(observations) > 100:
        raise ValueError("가격 관측은 파일당 100건 이하로 분할해 주세요.")
    validation = validate_and_normalize(raw_data, schema)
    if not validation["schema_valid"]:
        raise ValueError(f"스키마 검증 실패: {validation['schema_errors']}")

    payload = validation["normalized_payload_preview"]
    payload["schema_version"] = raw_data.get("schema_version", "1.0.0")

    # 검증 미리보기의 파생 필드와 멱등 키는 전송하지 않는다. 서버가 다시 계산한다.
    for key, rows in payload.items():
        if isinstance(rows, list) and rows:
            fields = schema["properties"][key]["items"]["properties"]
            payload[key] = [{k: v for k, v in row.items() if k in fields} for row in rows]

    if dry_run:
        return {"dry_run": True, "validation_stats": validation["stats"], "rejected": len(validation["rejected_records"])}

    if validation["rejected_records"] or payload["run_metadata"]["execution_mode"] == "local_dry_run":
        raise ValueError("차단된 항목 또는 로컬 검증용 파일은 제출할 수 없습니다.")
    if ingest_url not in {
        "https://fruit-archive.amplify.app/api/ingest",
        "https://preview-qrnl--fruit-archive.amplify.app/api/ingest",
    }:
        raise ValueError("허용되지 않은 적재 URL입니다.")

    headers = {
        "Content-Type": "application/json; charset=utf-8",
        "User-Agent": "FruitArchiveIngestor/0.1",
    }
    token = os.environ.get("INGEST_API_TOKEN", "").strip()
    if not token:
        local_token_file = ROOT_DIR / ".secrets" / "preview_ingest_token.txt"
        if local_token_file.is_file():
            token = local_token_file.read_text(encoding="utf-8").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(
        ingest_url,
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.build_opener(NoRedirect).open(req, timeout=120) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            result = json.loads(body)
            if not isinstance(result, dict):
                raise ValueError("적재 응답 오류")
            return {"status": resp.status, "ok": result.get("ok") is True,
                    "run_id": result.get("run_id"), "rejected": len(result.get("rejected") or []),
                    "replayed": result.get("replayed") is True}
    except urllib.error.HTTPError as e:
        return {"status": e.code, "ok": False}


def main() -> int:
    parser = argparse.ArgumentParser(description="Fruit Archive 정형 출력 검증 및 AWS 적재 모듈")
    parser.add_argument("--input", required=True, help="에이전트 출력 JSON 파일 경로")
    parser.add_argument("--url", default=os.environ.get("FRUIT_ARCHIVE_INGEST_URL", ""), help="POST /api/ingest URL")
    parser.add_argument("--dry-run", action="store_true", help="실제 전송 없이 로컬 검증만 수행")
    args = parser.parse_args()

    if not args.dry_run and not args.url:
        print("오류: --url 또는 FRUIT_ARCHIVE_INGEST_URL 환경변수가 필요합니다.", file=sys.stderr)
        return 2

    try:
        res = submit_to_ingest_api(Path(args.input), args.url, dry_run=args.dry_run)
    except (ValueError, OSError, TypeError, KeyError):
        print("입력 검증 또는 적재 실패. 파일 형식과 전송 대상을 확인하세요.", file=sys.stderr)
        return 2
    print(json.dumps(res, ensure_ascii=False, indent=2))
    if not args.dry_run and (not res.get("ok") or res.get("rejected")):
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
