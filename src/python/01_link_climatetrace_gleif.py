"""
Stage 1 (Python): Link Climate TRACE asset-level emissions to GLEIF LEIs via
DuckDB + Splink 5 probabilistic record linkage, resolve GLEIF Level 2 ultimate
parents (IS_ULTIMATELY_CONSOLIDATED_BY), compute asset-location macro-region
shares, enforce Pandera schema & conservation invariants, and export Parquet handoffs.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import duckdb
import pandas as pd
import pandera.pandas as pa
import splink.comparison_library as cl
import yaml
from pandera.pandas import Check, Column, DataFrameSchema
from splink import DuckDBAPI, Linker, SettingsCreator, block_on

ROOT = Path(__file__).resolve().parents[2]
CONFIG_PATH = ROOT / "config" / "params.yaml"
RAW_DIR = ROOT / "data" / "raw"
OUT_DIR = ROOT / "data" / "processed"
VAL_DIR = ROOT / "output" / "validation"
OUT_DIR.mkdir(parents=True, exist_ok=True)
VAL_DIR.mkdir(parents=True, exist_ok=True)


def load_config() -> dict[str, Any]:
    with open(CONFIG_PATH, "r", encoding="utf-8") as f:
        return yaml.safe_load(f)


def validate_outputs(crosswalk_df: pd.DataFrame, parent_df: pd.DataFrame) -> None:
    """Enforce Pandera schema and accounting conservation invariants."""
    crosswalk_schema = DataFrameSchema(
        {
            "asset_id": Column(str, nullable=False),
            "sector": Column(str, nullable=False),
            "ownership_share": Column(float, checks=[Check.gt(0), Check.le(1.0)], nullable=False),
            "lat": Column(float, checks=[Check.ge(-90.0), Check.le(90.0)], nullable=False),
            "lon": Column(float, checks=[Check.ge(-180.0), Check.le(180.0)], nullable=False),
            "ultimate_parent_lei": Column(
                str,
                checks=[Check.str_length(min_value=20, max_value=20)],
                nullable=True,
            ),
        },
        strict=False,
        coerce=True,
    )
    crosswalk_schema.validate(crosswalk_df)

    parent_schema = DataFrameSchema(
        {
            "ultimate_parent_lei": Column(
                str,
                checks=[Check.str_length(min_value=20, max_value=20)],
                nullable=False,
            ),
            "year": Column(int, checks=[Check.ge(2015), Check.le(2030)], nullable=False),
            "n_assets": Column(int, checks=[Check.ge(1)], nullable=False),
            "avg_match_prob": Column(float, checks=[Check.ge(0.0), Check.le(1.0)], nullable=False),
            "verified_co2e_100yr_tonnes": Column(float, checks=[Check.ge(0.0)], nullable=False),
        },
        strict=False,
        coerce=True,
    )
    parent_schema.validate(parent_df)


def main() -> None:
    cfg = load_config()
    match_threshold = float(cfg["pipeline"]["match_prob_threshold"])
    seed = int(cfg["pipeline"]["random_seed"])

    country_to_macro: dict[str, str] = {}
    for mr in cfg["macro_regions"]:
        for c in mr["countries"]:
            country_to_macro[c] = mr["code"]

    ct_assets = RAW_DIR / "climatetrace_assets.parquet"
    ct_emissions = RAW_DIR / "climatetrace_emissions.parquet"
    gleif_l1 = RAW_DIR / "gleif_l1_golden_copy.parquet"
    gleif_l2 = RAW_DIR / "gleif_l2_rr.parquet"

    con = duckdb.connect(database=":memory:")

    con.execute("""
    CREATE OR REPLACE MACRO clean_corp_name(s) AS (
        TRIM(
            REGEXP_REPLACE(
                REGEXP_REPLACE(
                    REGEXP_REPLACE(
                        UPPER(COALESCE(s, '')),
                        '[^A-Z0-9 ]', ' ', 'g'
                    ),
                    '\\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|LLC|PLC|GMBH|AG|SA|NV|BV|SPA|SRL|PTE|PTY|HOLDINGS|GROUP|SE|ASA|AB|KK|SAB|CV|SOC|AKTIENGESELLSCHAFT|PUBLIC|LIMITED)\\b',
                    '', 'g'
                ),
                '\\s+', ' ', 'g'
            )
        )
    );
    """)

    con.execute(f"""
    CREATE OR REPLACE TABLE ct_owners AS
    SELECT
        CAST(ROW_NUMBER() OVER () AS VARCHAR) AS unique_id,
        owner_name_raw AS raw_name,
        clean_corp_name(owner_name_raw) AS norm_name,
        SPLIT_PART(clean_corp_name(owner_name_raw), ' ', 1) AS first_word,
        UPPER(TRIM(COALESCE(country_iso2, ''))) AS country_iso2,
        UPPER(TRIM(COALESCE(city, ''))) AS city
    FROM (
        SELECT DISTINCT owner_name_raw, country_iso2, city
        FROM read_parquet('{ct_assets.as_posix()}')
        WHERE owner_name_raw IS NOT NULL AND LENGTH(TRIM(owner_name_raw)) > 0
    );
    """)

    con.execute(f"""
    CREATE OR REPLACE TABLE gleif_entities AS
    SELECT
        LEI AS unique_id,
        "Entity.LegalName" AS raw_name,
        clean_corp_name("Entity.LegalName") AS norm_name,
        SPLIT_PART(clean_corp_name("Entity.LegalName"), ' ', 1) AS first_word,
        UPPER(TRIM(COALESCE("Entity.LegalAddress.Country", ''))) AS country_iso2,
        UPPER(TRIM(COALESCE("Entity.LegalAddress.City", ''))) AS city
    FROM read_parquet('{gleif_l1.as_posix()}')
    WHERE "Entity.EntityStatus" = 'ACTIVE';
    """)

    n_ct_owners = con.execute("SELECT COUNT(*) FROM ct_owners").fetchone()[0]
    n_gleif = con.execute("SELECT COUNT(*) FROM gleif_entities").fetchone()[0]
    print(f"[Stage 1] Loaded {n_ct_owners} unique Climate TRACE owners and {n_gleif} active GLEIF entities.")

    db_api = DuckDBAPI(connection=con)
    ct_sdf = db_api.register(con.table("ct_owners"), dataset_display_name="climatetrace")
    gleif_sdf = db_api.register(con.table("gleif_entities"), dataset_display_name="gleif")

    settings = SettingsCreator(
        link_type="link_only",
        blocking_rules_to_generate_predictions=[
            block_on("norm_name"),
            block_on("first_word"),
            block_on("country_iso2", "substr(norm_name, 1, 4)"),
            block_on("substr(norm_name, 1, 5)"),
        ],
        comparisons=[
            cl.JaroWinklerAtThresholds("norm_name", [0.95, 0.88, 0.80]).configure(
                term_frequency_adjustments=True
            ),
            cl.ExactMatch("first_word").configure(term_frequency_adjustments=True),
            cl.ExactMatch("country_iso2").configure(term_frequency_adjustments=True),
        ],
        additional_columns_to_retain=["raw_name"],
        retain_intermediate_calculation_columns=False,
    )

    linker = Linker([ct_sdf, gleif_sdf], settings)

    deterministic_rules = [
        "l.norm_name = r.norm_name AND l.country_iso2 = r.country_iso2",
        "l.norm_name = r.norm_name",
    ]
    try:
        linker.training.estimate_probability_two_random_records_match(deterministic_rules, recall=0.7)
    except Exception:
        pass
    linker.training.estimate_u_using_random_sampling(max_pairs=500_000, seed=seed)

    for em_rule in [
        block_on("country_iso2"),
        block_on("substr(norm_name, 1, 3)"),
    ]:
        try:
            linker.training.estimate_parameters_using_expectation_maximisation(em_rule)
        except Exception as exc:
            print(f"[Stage 1] EM warning on {em_rule}: {exc}")
            continue

    predictions = linker.inference.predict(threshold_match_probability=match_threshold)
    con.register("splink_matches", predictions.as_duckdbpyrelation())

    con.execute("""
    CREATE OR REPLACE TABLE owner_to_lei AS
    SELECT
        unique_id_l AS ct_owner_id,
        raw_name_l AS owner_name_raw,
        unique_id_r AS entity_lei,
        raw_name_r AS gleif_legal_name,
        match_probability
    FROM splink_matches
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY unique_id_l
        ORDER BY match_probability DESC
    ) = 1;
    """)

    con.execute(f"""
    CREATE OR REPLACE TABLE gleif_ultimate_parent AS
    SELECT
        "Relationship.StartNode.NodeID" AS child_lei,
        "Relationship.EndNode.NodeID" AS ultimate_parent_lei
    FROM read_parquet('{gleif_l2.as_posix()}')
    WHERE "Relationship.RelationshipType" = 'IS_ULTIMATELY_CONSOLIDATED_BY'
      AND "Relationship.RelationshipStatus" = 'ACTIVE'
    QUALIFY ROW_NUMBER() OVER (
        PARTITION BY "Relationship.StartNode.NodeID"
        ORDER BY "Registration.LastUpdateDate" DESC
    ) = 1;
    """)

    con.execute(f"""
    CREATE OR REPLACE TABLE asset_parent_crosswalk AS
    SELECT
        a.asset_id,
        a.asset_name,
        a.asset_type,
        a.sector,
        a.subsector,
        a.country_iso2,
        a.lat,
        a.lon,
        a.ch4_tonnes,
        a.owner_name_raw,
        COALESCE(a.ownership_share, 1.0) AS ownership_share,
        m.entity_lei,
        m.gleif_legal_name,
        COALESCE(up.ultimate_parent_lei, m.entity_lei) AS ultimate_parent_lei,
        m.match_probability,
        CASE WHEN up.ultimate_parent_lei IS NOT NULL THEN TRUE ELSE FALSE END AS rolled_up_to_parent
    FROM read_parquet('{ct_assets.as_posix()}') a
    LEFT JOIN owner_to_lei m
        ON a.owner_name_raw = m.owner_name_raw
    LEFT JOIN gleif_ultimate_parent up
        ON m.entity_lei = up.child_lei;
    """)

    parent_sql = f"""
    SELECT
        c.ultimate_parent_lei,
        p."Entity.LegalName" AS ultimate_parent_name,
        p."Entity.LegalAddress.Country" AS parent_country_iso2,
        c.sector,
        CAST(e.year AS INTEGER) AS year,
        CAST(COUNT(DISTINCT c.asset_id) AS INTEGER) AS n_assets,
        AVG(c.match_probability) AS avg_match_prob,
        AVG(CASE WHEN c.rolled_up_to_parent THEN 1.0 ELSE 0.0 END) AS rolled_up_ratio,
        SUM(e.co2e_100yr * c.ownership_share) AS verified_co2e_100yr_tonnes
    FROM asset_parent_crosswalk c
    INNER JOIN read_parquet('{ct_emissions.as_posix()}') e
        ON c.asset_id = e.asset_id
    LEFT JOIN read_parquet('{gleif_l1.as_posix()}') p
        ON c.ultimate_parent_lei = p.LEI
    WHERE c.ultimate_parent_lei IS NOT NULL
    GROUP BY 1, 2, 3, 4, 5
    """
    parent_df = con.execute(parent_sql).df()
    crosswalk_df = con.execute("SELECT * FROM asset_parent_crosswalk").df()
    crosswalk_df["macro_region"] = crosswalk_df["country_iso2"].map(country_to_macro).fillna("ROW_GS")

    # Compute parent_region_shares (ownership-weighted emission share by asset macro_region)
    em_df = pd.read_parquet(ct_emissions)
    cw_matched = crosswalk_df[crosswalk_df["ultimate_parent_lei"].notna()].merge(em_df, on="asset_id", how="inner")
    cw_matched["weighted_co2e"] = cw_matched["co2e_100yr"] * cw_matched["ownership_share"]
    reg_grp = cw_matched.groupby(["ultimate_parent_lei", "year", "macro_region"], as_index=False)["weighted_co2e"].sum()
    tot_grp = reg_grp.groupby(["ultimate_parent_lei", "year"], as_index=False)["weighted_co2e"].sum().rename(columns={"weighted_co2e": "total_co2e"})
    shares_df = reg_grp.merge(tot_grp, on=["ultimate_parent_lei", "year"])
    shares_df["region_share"] = shares_df["weighted_co2e"] / shares_df["total_co2e"].clip(lower=1e-6)

    asset_check = float(cw_matched["weighted_co2e"].sum())
    parent_sum = float(parent_df["verified_co2e_100yr_tonnes"].sum()) if not parent_df.empty else 0.0
    rel_err = abs(asset_check - parent_sum) / max(asset_check, 1.0)
    assert rel_err < 1e-6, f"Conservation violation: rel_err={rel_err}"

    validate_outputs(crosswalk_df, parent_df)

    parent_df.to_parquet(OUT_DIR / "parent_verified_emissions.parquet", index=False)
    crosswalk_df.to_parquet(OUT_DIR / "asset_parent_crosswalk.parquet", index=False)
    shares_df.to_parquet(OUT_DIR / "parent_region_shares.parquet", index=False)

    matched_assets = int(crosswalk_df["ultimate_parent_lei"].notna().sum())
    rolled_up_assets = int(crosswalk_df["rolled_up_to_parent"].sum())
    audit = {
        "n_ct_owners": int(n_ct_owners),
        "n_gleif_entities": int(n_gleif),
        "n_matched_owners": int(con.execute("SELECT COUNT(*) FROM owner_to_lei").fetchone()[0]),
        "n_total_assets": int(len(crosswalk_df)),
        "n_matched_assets": matched_assets,
        "n_rolled_up_to_l2_parent": rolled_up_assets,
        "n_parent_sector_years": int(len(parent_df)),
        "n_unique_parent_leis": int(parent_df["ultimate_parent_lei"].nunique()) if not parent_df.empty else 0,
        "n_parent_region_share_rows": int(len(shares_df)),
        "conservation_rel_error": float(rel_err),
        "match_prob_threshold": match_threshold,
    }
    with open(VAL_DIR / "stage1_linkage_audit.json", "w", encoding="utf-8") as f:
        json.dump(audit, f, indent=2)

    print("[Stage 1] Entity resolution & L2 roll-up complete:")
    print(json.dumps(audit, indent=2))


if __name__ == "__main__":
    main()
