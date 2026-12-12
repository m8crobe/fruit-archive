"""
INGEST_API_TOKEN 랜덤 생성 -> .secrets/preview_ingest_token.txt 저장 -> AWS Amplify Gen 3 preview 시크릿 등록.
보안: 토큰 값을 stdout/stderr에 절대 출력하지 않는다.
"""
import secrets
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
secret_dir = ROOT / ".secrets"
secret_dir.mkdir(exist_ok=True)
token_file = secret_dir / "preview_ingest_token.txt"

if token_file.exists() and len(token_file.read_text(encoding="utf-8").strip()) >= 32:
    token = token_file.read_text(encoding="utf-8").strip()
    created = False
else:
    token = secrets.token_hex(32)
    token_file.write_text(token, encoding="utf-8")
    created = True

aws_exe = r"C:\Program Files\Amazon\AWSCLIV2\aws.exe"
import os

env = os.environ.copy()
env["PYTHONUTF8"] = "1"
env["AWS_REGION"] = "eu-north-1"

# stdin으로 전달하여 커맨드라인 히스토리/로그 노출 방지
proc = subprocess.run(
    [aws_exe, "amplifygen3", "var", "set", "INGEST_API_TOKEN", "--secret", "--env", "preview", "--region", "eu-north-1"],
    input=token,
    text=True,
    cwd=str(ROOT),
    env=env,
    capture_output=True,
)
print(f"token_created={created}, token_file={token_file}")
print(f"var_set_returncode={proc.returncode}")
if proc.stdout.strip():
    print("stdout:", proc.stdout.strip())
if proc.stderr.strip():
    print("stderr:", proc.stderr.strip())
sys.exit(proc.returncode)
