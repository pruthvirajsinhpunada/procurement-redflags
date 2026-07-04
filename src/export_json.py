"""Export warehouse marts as compact JSON for the React dashboard.

Usage:
    python src/export_json.py
"""

import json
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1]
DB = ROOT / "data" / "processed" / "procurement.duckdb"
OUT = ROOT / "dashboard" / "src" / "data"


def dump(name: str, rows) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    path = OUT / f"{name}.json"
    path.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {path.name}: {len(rows) if isinstance(rows, list) else 1} records")


def main() -> None:
    con = duckdb.connect(str(DB), read_only=True)
    q = lambda sql: con.execute(sql).df().to_dict("records")

    dump("regionYear", q("""
        SELECT regione AS r, anno AS y, proc_class AS p,
               n, round(value_eur) AS v
        FROM mart_region_year ORDER BY r, y
    """))

    dump("monthly", q("""
        SELECT anno AS y, mese AS m, proc_class AS p,
               n, round(value_eur) AS v
        FROM mart_monthly ORDER BY y, m
    """))

    dump("sector", q("""
        WITH top AS (
            SELECT cpv2 FROM mart_sector
            GROUP BY 1 ORDER BY sum(value_eur) DESC LIMIT 16
        )
        SELECT s.cpv2 AS c, min(s.cpv_label) AS label, s.anno AS y,
               s.proc_class AS p, sum(s.n) AS n, round(sum(s.value_eur)) AS v
        FROM mart_sector s JOIN top USING (cpv2)
        GROUP BY 1, 3, 4 ORDER BY 1, 3
    """))

    dump("bunching", q("""
        SELECT anno AS y, bin_keur AS b, n
        FROM mart_bunching WHERE bin_keur <= 300 ORDER BY y, b
    """))

    dump("buyers", q("""
        SELECT buyer AS name, n_lots AS n, round(value_eur) AS v,
               round(direct_share, 3) AS ds, round(median_eur) AS med
        FROM mart_buyers ORDER BY value_eur DESC LIMIT 150
    """))

    meta = con.execute("""
        SELECT count(*) AS lots, round(sum(importo)) AS value_eur,
               count(DISTINCT buyer_cf) AS buyers,
               min(anno) AS y0, max(anno) AS y1,
               avg(CASE WHEN proc_class = 'direct award' THEN 1.0 ELSE 0 END) AS direct_share
        FROM v_class
    """).df().to_dict("records")[0]
    dump("meta", meta)
    con.close()


if __name__ == "__main__":
    main()
