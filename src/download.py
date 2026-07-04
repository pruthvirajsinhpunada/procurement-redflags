"""Download ANAC CIG monthly tender extracts (dati.anticorruzione.it, CC BY-SA).

Usage:
    python src/download.py --start 2022 --end 2025
"""

from __future__ import annotations

import argparse
import time
from pathlib import Path

import requests

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
BASE = "https://dati.anticorruzione.it/opendata/download/dataset"
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
      "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36")
PAUSE_S = 3.0


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--start", type=int, default=2022)
    ap.add_argument("--end", type=int, default=2025)
    args = ap.parse_args()

    RAW.mkdir(parents=True, exist_ok=True)
    s = requests.Session()
    s.headers["User-Agent"] = UA

    for year in range(args.start, args.end + 1):
        for month in range(1, 13):
            name = f"cig_csv_{year}_{month:02d}"
            out = RAW / f"{name}.zip"
            if out.exists() and out.stat().st_size > 1000:
                print(f"skip {out.name}", flush=True)
                continue
            url = f"{BASE}/cig-{year}/filesystem/{name}.zip"
            try:
                r = s.get(url, timeout=300)
                if r.status_code == 404:
                    print(f"no data {name} (404)", flush=True)
                    continue
                r.raise_for_status()
            except requests.RequestException as exc:
                print(f"FAIL {name}: {exc}", flush=True)
                time.sleep(10)
                continue
            out.write_bytes(r.content)
            print(f"wrote {out.name}: {len(r.content) // 1_048_576} MB", flush=True)
            time.sleep(PAUSE_S)

    n = len(list(RAW.glob("cig_csv_*.zip")))
    print(f"== {n} monthly archives on disk", flush=True)


if __name__ == "__main__":
    main()
