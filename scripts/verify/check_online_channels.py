"""
추가 온라인 판매처(쿠팡, G마켓, 11번가, 오아시스마켓, 엔비사과 공식몰) robots.txt 비침입적 1회 실측
"""
import json
import urllib.error
import urllib.request
from pathlib import Path

UA = "FruitArchiveFeasibilityBot/0.1 (+https://github.com/m8crobe/fruit-archive; research-only)"
TARGETS = [
    ("oasis", "오아시스마켓", "https://www.oasis.co.kr/robots.txt"),
    ("coupang", "쿠팡", "https://www.coupang.com/robots.txt"),
    ("gmarket", "G마켓", "https://www.gmarket.co.kr/robots.txt"),
    ("11st", "11번가", "https://www.11st.co.kr/robots.txt"),
    ("envy_official", "엔비사과 공식몰", "https://envyapple.co.kr/robots.txt"),
]

results = []
for code, name, url in TARGETS:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            text = resp.read(8192).decode("utf-8", errors="replace")
            lines = [l.strip() for l in text.splitlines() if l.strip() and not l.strip().startswith("#")]
            disallow_root = any(l.lower().replace(" ", "") == "disallow:/" for l in lines)
            results.append({
                "code": code,
                "name": name,
                "url": url,
                "status": resp.status,
                "disallow_root": disallow_root,
                "sample": lines[:12],
            })
            print(f"[{code}] status={resp.status} disallow_root={disallow_root} sample={lines[:4]}")
    except urllib.error.HTTPError as e:
        results.append({"code": code, "name": name, "url": url, "status": e.code, "error": f"HTTP {e.code}"})
        print(f"[{code}] HTTP {e.code}")
    except Exception as e:
        results.append({"code": code, "name": name, "url": url, "status": None, "error": str(e)})
        print(f"[{code}] ERR: {e}")

Path(__file__).resolve().parent.joinpath("online_channels_robots.json").write_text(
    json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8"
)
