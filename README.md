# 🚩 Appalti sotto la Lente — Italian Procurement Red Flags

Forensic analysis of **3.83 million Italian public tenders (€2.16 trillion,
2022–2025)** from ANAC open data, screened for procurement red flags and
served in a fully interactive React dashboard.

**Live dashboard**: https://appalti-redflags.vercel.app · Companion projects:
[energy-grid-italy](https://github.com/pruthvirajsinhpunada/energy-grid-italy) ·
[metro-housing-milan](https://github.com/pruthvirajsinhpunada/metro-housing-milan)

## Findings

- **78.3% of tender lots are direct awards** (affidamento diretto) — €939B
  awarded without competitive bidding.
- **Threshold bunching**: lot values spike just under the €40k simplified-regime
  ceiling — values chosen to stay below oversight limits.
- Direct-award volume grows steadily through 2024–2025.
- A watchlist of 150 major buyers ranked by value, with per-agency
  direct-award share.

*A high direct-award share is a screening signal, not proof of wrongdoing.*

## Architecture

```
ANAC open data (48 monthly CIG zips, CC BY-SA)
        │  src/download.py       (browser-UA required; WAF blocks plain curl)
        ▼
DuckDB warehouse                  sql/schema.sql
  staging (3.83M lots) → 5 marts: region×year, monthly, CPV sector,
  €1k-bin value histogram (bunching), buyer watchlist
        │  src/export_json.py    (compact JSON, 140 KB total)
        ▼
React dashboard                   dashboard/ (Vite + TS + Recharts)
  cross-filtering: years / region / procedure class
  click-to-drill region bars · sortable, searchable buyer table
```

## Reproduce

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python src/download.py --start 2022 --end 2025   # ~700 MB of zips
python src/build_warehouse.py
python src/export_json.py
cd dashboard && npm install && npm run dev
```

## Stack

Python + DuckDB (pipeline), SQL (marts), React/TypeScript + Recharts
(dashboard), Vercel (hosting). Design: custom "forensic dossier" theme —
Archivo + IBM Plex Mono, validated dark-mode chart palette.
