"""Extract CSVs from the monthly zips and build the DuckDB warehouse.

Usage:
    python src/build_warehouse.py
"""

import zipfile
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw"
CSV_DIR = RAW / "csv"
DB = ROOT / "data" / "processed" / "procurement.duckdb"


def extract_all() -> None:
    CSV_DIR.mkdir(parents=True, exist_ok=True)
    for z in sorted(RAW.glob("cig_csv_*.zip")):
        target = CSV_DIR / f"{z.stem}.csv"
        if target.exists():
            continue
        with zipfile.ZipFile(z) as zf:
            member = next(n for n in zf.namelist() if n.endswith(".csv"))
            target.write_bytes(zf.read(member))
        print(f"extracted {target.name}")


def main() -> None:
    extract_all()
    DB.parent.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(DB))
    con.execute(f"SET file_search_path = '{ROOT}'")
    con.execute((ROOT / "sql" / "schema.sql").read_text())

    n, v = con.execute(
        "SELECT count(*), round(sum(importo)/1e9, 1) FROM stg_cig"
    ).fetchone()
    print(f"stg_cig: {n:,} lots, EUR {v} billion total")
    for t in ["mart_region_year", "mart_monthly", "mart_sector",
              "mart_bunching", "mart_buyers"]:
        print(f"  {t}: {con.execute(f'SELECT count(*) FROM {t}').fetchone()[0]} rows")
    con.close()


if __name__ == "__main__":
    main()
