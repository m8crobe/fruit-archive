"""AWS Amplify Gen 3 마이그레이션/RLS/서버코드/키 공식 문서 조회"""
import urllib.request
from pathlib import Path

BASE = "https://docs.aws.amazon.com/amplify/latest/userguide/"
PAGES = {
    "backend_data": "backend-data.md",
    "backend_rls": "backend-rls.md",
    "backend_server_code": "backend-server-code.md",
    "backend_keys": "backend-keys.md",
}

out_dir = Path(__file__).resolve().parent / "agy_docs_cache"
out_dir.mkdir(exist_ok=True)

for key, page in PAGES.items():
    url = BASE + page
    req = urllib.request.Request(url, headers={"User-Agent": "FruitArchiveSetup/0.1"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            text = resp.read().decode("utf-8", errors="replace")
            (out_dir / f"amplify_{key}.md").write_text(text, encoding="utf-8")
            print(f"[OK] {key}: {len(text)} chars")
    except Exception as e:  # noqa: BLE001
        print(f"[ERR] {key}: {e}")
