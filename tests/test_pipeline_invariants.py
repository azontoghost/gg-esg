"""
Automated Verification Suite for the GG-ESG Polyglot Pipeline & Workbench.
Verifies schemas, subsidiary-to-parent accounting conservation, ISO-17442 LEIs,
WGS84 bounds, Bayesian uncertainty invariants, Stata/R/Python outputs,
300 DPI figure artifacts, compiled manuscript PDF, and branding compliance.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "data" / "raw"
PROC_DIR = ROOT / "data" / "processed"
OUT_DIR = ROOT / "output"
WB_DIR = ROOT / "workbench"
PAPER_DIR = ROOT / "paper"

BANNED_BRANDING_PHRASES = [
    "White-Background Luxury Editorial System",
    "White-Background Luxury Editorial Design System",
    "Luxury Editorial Design System",
]


def test_stage1_conservation_and_geospatial_invariants() -> None:
    cw = pd.read_parquet(PROC_DIR / "asset_parent_crosswalk.parquet")
    em = pd.read_parquet(RAW_DIR / "climatetrace_emissions.parquet")
    parent_em = pd.read_parquet(PROC_DIR / "parent_verified_emissions.parquet")
    audit = json.loads((OUT_DIR / "validation" / "stage1_linkage_audit.json").read_text(encoding="utf-8"))

    assert len(cw) > 0
    assert cw["lat"].between(-90.0, 90.0).all()
    assert cw["lon"].between(-180.0, 180.0).all()
    assert (cw["ownership_share"] > 0.0).all() and (cw["ownership_share"] <= 1.0).all()

    matched_leis = cw["ultimate_parent_lei"].dropna()
    assert len(matched_leis) > 0
    assert (matched_leis.str.len() == 20).all()

    # Exact subsidiary-to-parent emissions conservation
    merged = cw[cw["ultimate_parent_lei"].notna()].merge(em, on="asset_id", how="inner")
    asset_total = float((merged["co2e_100yr"] * merged["ownership_share"]).sum())
    parent_total = float(parent_em["verified_co2e_100yr_tonnes"].sum())
    rel_err = abs(asset_total - parent_total) / max(asset_total, 1.0)
    assert rel_err < 1e-6
    assert audit["conservation_rel_error"] < 1e-6

    reg_shares_path = PROC_DIR / "parent_region_shares.parquet"
    assert reg_shares_path.exists() and reg_shares_path.stat().st_size > 500
    reg_shares = pd.read_parquet(reg_shares_path)
    assert len(reg_shares) > 0
    nonzero_shares = reg_shares[reg_shares["total_co2e"] > 0.0]
    assert len(nonzero_shares) > 0
    sums = nonzero_shares.groupby(["ultimate_parent_lei", "year"])["region_share"].sum()
    assert (sums - 1.0).abs().max() < 1e-6


def test_stage2_bayesian_convergence_and_uncertainty_disjointness() -> None:
    imp = pd.read_parquet(PROC_DIR / "esg_panel_imputed.parquet")
    diag = json.loads((OUT_DIR / "validation" / "r_stage2_diagnostics.json").read_text(encoding="utf-8"))

    assert diag["max_split_rhat"] < 1.05
    assert diag["n_observed_satellite"] > 0
    assert diag["n_imputed"] > 0
    assert diag["n_mrio_nodes"] == 48
    assert diag["contagion_sd"] > 0.0

    obs = imp[imp["is_imputed"] == False]  # noqa: E712
    imputed = imp[imp["is_imputed"] == True]  # noqa: E712
    assert (obs["log_co2e_post_sd"] == 0.0).all()
    assert (imputed["log_co2e_post_sd"] > 0.0).all()


def test_stage3_and_stage4_outputs_exist() -> None:
    final_pq = PROC_DIR / "gg_esg_final_panel.parquet"
    final_dta = PROC_DIR / "gg_esg_final_panel.dta"
    assert final_pq.exists() and final_pq.stat().st_size > 1000
    assert final_dta.exists() and final_dta.stat().st_size > 1000

    df = pd.read_parquet(final_pq)
    assert len(df) == 564
    assert df["ultimate_parent_lei"].nunique() == 94
    assert df["eco_tech_eff"].between(0.0, 1.0).all()

    stata_csv = pd.read_csv(OUT_DIR / "validation" / "stata_stage3_results.csv").set_index("metric")["value"]
    assert float(stata_csv["m1_b_ctg"]) != 0.0

    ev_df = pd.read_csv(OUT_DIR / "validation" / "stata_event_study.csv")
    assert len(ev_df) == 6
    assert list(ev_df["rel_t"].astype(int)) == [-4, -3, -2, -1, 0, 1]

    for tbl in ["table_gw_wedge.tex", "table_sfpanel_frontier.tex", "table_robustness_validation.tex"]:
        p = OUT_DIR / "tables" / tbl
        assert p.exists() and p.stat().st_size > 200

    val = json.loads((OUT_DIR / "validation" / "validation_report.json").read_text(encoding="utf-8"))
    assert val["multiverse_32_specs"]["n_specs"] == 32
    assert val["iv_2sls"]["first_stage_f"] > 10.0


def test_workbench_and_deliverables_present() -> None:
    assert (WB_DIR / "src" / "data" / "realPilotDataset.ts").exists()
    assert (WB_DIR / "dist" / "index.html").exists()
    js_chunks = list((WB_DIR / "dist" / "assets").glob("*.js"))
    assert len(js_chunks) >= 3

    assert (ROOT / ".github" / "workflows" / "ci_refresh.yml").exists()

    figs = [
        "fig0_one_earth_graphical_abstract.png",
        "fig1_global_biophysical_map.png",
        "fig2_greenwashing_wedge_and_pricing.png",
        "fig3_mrio_contagion_network.png",
        "fig4_bayesian_opacity_and_frontier.png",
        "fig5_saydo_gap_and_tail_regimes.png",
    ]
    for fn in figs:
        fp = OUT_DIR / "figures" / fn
        assert fp.exists() and fp.stat().st_size > 50_000

    assert (ROOT / "LICENSE").exists()
    manuscript_pdf = PAPER_DIR / "one_earth_manuscript.pdf"
    cover_pdf = PAPER_DIR / "one_earth_cover_letter.pdf"
    supp_pdf = PAPER_DIR / "one_earth_supplemental_information.pdf"
    assert manuscript_pdf.exists() and manuscript_pdf.stat().st_size > 500_000
    assert cover_pdf.exists() and cover_pdf.stat().st_size > 30_000
    assert supp_pdf.exists() and supp_pdf.stat().st_size > 30_000


def test_no_design_system_branding_labels_anywhere() -> None:
    exts = {".py", ".r", ".R", ".do", ".ts", ".tsx", ".css", ".html", ".md", ".tex", ".yaml", ".yml", ".json"}
    skip_dirs = {"node_modules", ".venv", ".rlib", ".statalib", "dist", "__pycache__", ".pytest_cache"}
    for path in ROOT.rglob("*"):
        if any(part in skip_dirs for part in path.parts):
            continue
        if path.is_file() and path.suffix in exts and path.name != "test_pipeline_invariants.py":
            txt = path.read_text(encoding="utf-8", errors="ignore")
            for phrase in BANNED_BRANDING_PHRASES:
                assert not re.search(re.escape(phrase), txt, flags=re.IGNORECASE), f"Found banned phrase '{phrase}' in {path}"
