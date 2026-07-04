-- Procurement Red Flags: DuckDB warehouse over ANAC CIG monthly extracts.
-- Reads CSVs directly out of the zip archives (DuckDB handles zip:// paths
-- via the local extraction step in build_warehouse.py).

-- ---------------------------------------------------------------
-- STAGING: one row per lot (CIG), typed, deduplicated
-- ---------------------------------------------------------------
CREATE OR REPLACE TABLE stg_cig AS
SELECT DISTINCT
    cig,
    oggetto_lotto                                        AS descr,
    TRY_CAST(importo_lotto AS DOUBLE)                    AS importo,
    settore,
    provincia,
    sezione_regionale                                    AS regione,
    TRY_CAST(anno_pubblicazione AS INT)                  AS anno,
    TRY_CAST(mese_pubblicazione AS INT)                  AS mese,
    tipo_scelta_contraente                               AS procedura,
    cod_cpv,
    descrizione_cpv                                      AS cpv,
    cf_amministrazione_appaltante                        AS buyer_cf,
    denominazione_amministrazione_appaltante             AS buyer
FROM read_csv('data/raw/csv/cig_csv_*.csv',
              delim = ';', header = true, quote = '"',
              union_by_name = true, all_varchar = true,
              ignore_errors = true)
WHERE TRY_CAST(importo_lotto AS DOUBLE) > 0
  AND TRY_CAST(anno_pubblicazione AS INT) BETWEEN 2022 AND 2025;

-- ---------------------------------------------------------------
-- Procedure classification: direct awards vs negotiated vs open
-- ---------------------------------------------------------------
CREATE OR REPLACE VIEW v_class AS
SELECT *,
    CASE
        WHEN procedura ILIKE '%affidamento diretto%'  THEN 'direct award'
        WHEN procedura ILIKE '%negoziata%'            THEN 'negotiated'
        WHEN procedura ILIKE '%aperta%'               THEN 'open'
        WHEN procedura ILIKE '%ristretta%'            THEN 'restricted'
        ELSE 'other'
    END AS proc_class
FROM stg_cig;

-- ---------------------------------------------------------------
-- MARTS for the dashboard (exported to JSON)
-- ---------------------------------------------------------------
CREATE OR REPLACE TABLE mart_region_year AS
SELECT
    coalesce(NULLIF(TRIM(regione), ''), 'NON CLASSIFICATO') AS regione,
    anno,
    proc_class,
    count(*)                        AS n,
    sum(importo)                    AS value_eur,
    median(importo)                 AS median_eur
FROM v_class
GROUP BY 1, 2, 3;

CREATE OR REPLACE TABLE mart_monthly AS
SELECT anno, mese, proc_class,
       count(*) AS n, sum(importo) AS value_eur
FROM v_class
GROUP BY 1, 2, 3;

CREATE OR REPLACE TABLE mart_sector AS
SELECT
    coalesce(NULLIF(TRIM(substr(cod_cpv, 1, 2)), ''), '??') AS cpv2,
    min(cpv)                        AS cpv_label,   -- representative label
    anno,
    proc_class,
    count(*)                        AS n,
    sum(importo)                    AS value_eur
FROM v_class
GROUP BY 1, 3, 4;

-- Threshold bunching: value histogram around oversight thresholds.
-- 40k (simplified regime, pre-2023 code), 140k/150k (direct-award ceiling
-- for services post-2023), 215k (EU services threshold).
CREATE OR REPLACE TABLE mart_bunching AS
SELECT
    anno,
    CAST(floor(importo / 1000) AS INT)  AS bin_keur,
    count(*)                            AS n
FROM v_class
WHERE importo BETWEEN 1000 AND 400000
GROUP BY 1, 2;

-- Top buyers by direct-award intensity (min volume filter)
CREATE OR REPLACE TABLE mart_buyers AS
SELECT
    buyer,
    buyer_cf,
    count(*)                                                  AS n_lots,
    sum(importo)                                              AS value_eur,
    avg(CASE WHEN proc_class = 'direct award' THEN 1.0 ELSE 0 END) AS direct_share,
    median(importo)                                           AS median_eur
FROM v_class
GROUP BY 1, 2
HAVING count(*) >= 100
ORDER BY value_eur DESC;
