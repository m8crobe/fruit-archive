"""
Google Antigravity 공식 문서(llms.txt 및 .md 미러) 조회 스크립트
목적: Remote Agents, Automations/Sidecars, Permissions, Browser, Network Secrets의
      실제 공식 사양을 1차 출처로 검증한다.
"""

from __future__ import annotations

import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

URLS = {
    "llms_txt": "https://antigravity.google/llms.txt",
    "sidecars": "https://antigravity.google/docs/sidecars.md",
    "permissions": "https://antigravity.google/docs/permissions.md",
    "remote_agents": "https://antigravity.google/docs/remote-agents.md",
    "automation_cmd": "https://antigravity.google/docs/commands/automation.md",
    "unattended_runs": "https://antigravity.google/docs/learn/permissions-and-unattended-runs.md",
    "working_remotely": "https://antigravity.google/docs/learn/working-remotely.md",
    "plans": "https://antigravity.google/docs/plans.md",
    "browser": "https://antigravity.google/docs/browser.md",
}


def fetch(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveDocVerifier/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            text = resp.read().decode("utf-8", errors="replace")
            return {"ok": True, "status": resp.status, "length": len(text), "text": text}
    except urllib.error.HTTPError as e:
        return {"ok": False, "status": e.code, "error": str(e)}
    except Exception as e:  # noqa: BLE001
        return {"ok": False, "status": None, "error": f"{type(e).__name__}: {e}"}


def main() -> int:
    out_dir = Path(__file__).resolve().parent / "agy_docs_cache"
    out_dir.mkdir(exist_ok=True)
    summary = {}
    for key, url in URLS.items():
        res = fetch(url)
        summary[key] = {"url": url, "ok": res["ok"], "status": res.get("status"), "length": res.get("length")}
        if res["ok"]:
            (out_dir / f"{key}.md").write_text(res["text"], encoding="utf-8")
            print(f"[OK] {key}: {res['length']} chars")
        else:
            summary[key]["error"] = res.get("error")
            print(f"[ERR] {key}: {res.get('error')}")
    (out_dir / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
