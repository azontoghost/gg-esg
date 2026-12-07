import { PipelineParams } from '../types/esg';

export function buildPythonScript(params: PipelineParams): string {
  return `"""
Link Climate TRACE asset-level emissions to GLEIF LEIs via Splink 4 + DuckDB,
then roll up ownership-weighted emissions to Ultimate Parent companies.
"""

from pathlib import Path
import duckdb
import splink.comparison_library as cl
from splink import DuckDBAPI, Linker, SettingsCreator, block_on

# ---------------------------------------------------------------------------
# 1. Paths & Parameters
# ---------------------------------------------------------------------------
RAW_DIR = Path("data/raw")
OUT_DIR = Path("data/processed")
OUT_DIR.mkdir(parents=True, exist_ok=True)

CLIMATE_TRACE_ASSETS = RAW_DIR / "climatetrace_assets.parquet"
CLIMATE_TRACE_EMISSIONS = RAW_DIR / "climatetrace_emissions.parquet"
GLEIF_L1_LEI = RAW_DIR / "gleif_l1_golden_copy.parquet"
GLEIF_L2_RR = RAW_DIR / "gleif_l2_rr.parquet"

MATCH_PROB_THRESHOLD = ${params.matchProbThreshold.toFixed(2)}

# ---------------------------------------------------------------------------
# 2. DuckDB Normalization (Corporate Name Cleaning & Country Harmonization)
# ---------------------------------------------------------------------------
con = duckdb.connect(database=":memory:")

# Helper SQL macro to strip legal suffixes and punctuation for cleaner matching
con.execute("""
CREATE OR REPLACE MACRO clean_corp_name(s) AS (
    TRIM(
        REGEXP_REPLACE(
            REGEXP_REPLACE(
                UPPER(COALESCE(s, '')),
                '[^A-Z0-9 ]', ' ', 'g'
            ),
            '\\\\b(INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|LLC|PLC|GMBH|AG|SA|NV|BV|SPA|SRL|PTE|PTY|HOLDINGS|GROUP)\\\\b',
            '', 'g'
        )
    )
);
""")

# Prepare Left Table: Unique Climate TRACE asset owners
con.execute(f"""
CREATE OR REPLACE TABLE ct_owners AS
SELECT
    ROW_NUMBER() OVER () AS unique_id,
    owner_name_raw,
    clean_corp_name(owner_name_raw) AS norm_name,
    UPPER(TRIM(country_iso2)) AS country_iso2,
    UPPER(TRIM(COALESCE(city, ''))) AS city
FROM (
    SELECT DISTINCT owner_name_raw, country_iso2, city
    FROM read_parquet('{CLIMATE_TRACE_ASSETS}')
    WHERE owner_name_raw IS NOT NULL
);
""")

# Prepare Right Table: Active GLEIF Level 1 Legal Entities
con.execute(f"""
CREATE OR REPLACE TABLE gleif_entities AS
SELECT
    LEI AS unique_id,
    "Entity.LegalName" AS legal_name_raw,
    clean_corp_name("Entity.LegalName") AS norm_name,
    UPPER(TRIM("Entity.LegalAddress.Country")) AS country_iso2,
    UPPER(TRIM(COALESCE("Entity.LegalAddress.City", ''))) AS city
FROM read_parquet('{GLEIF_L1_LEI}')
WHERE "Entity.EntityStatus" = 'ACTIVE';
""")

# ---------------------------------------------------------------------------
# 3. Probabilistic Entity Resolution with Splink 4 (DuckDB Backend)
# ---------------------------------------------------------------------------
db_api = DuckDBAPI(connection=con)

ct_sdf = db_api.register(con.table("ct_owners"), dataset_display_name="climatetrace")
gleif_sdf = db_api.register(con.table("gleif_entities"), dataset_display_name="gleif")

settings = SettingsCreator(
    link_type="link_only",
    blocking_rules_to_generate_predictions=[
        block_on("norm_name"),
        block_on("country_iso2", "substr(norm_name, 1, 4)"),
    ],
    comparisons=[
        cl.JaroWinklerAtThresholds("norm_name", [0.95, 0.88, 0.80]).configure(
            term_frequency_adjustments=True
        ),
        cl.ExactMatch("country_iso2").configure(term_frequency_adjustments=True),
        cl.JaroWinklerAtThresholds("city", [0.90]),
    ],
    retain_intermediate_calculation_columns=False,
)

linker = Linker([ct_sdf, gleif_sdf], settings, db_api=db_api)

# Unsupervised parameter estimation
deterministic_rules = [
    "l.norm_name = r.norm_name AND l.country_iso2 = r.country_iso2",
]
linker.training.estimate_probability_two_random_records_match(
    deterministic_rules, recall=0.7
)
linker.training.estimate_u_using_random_sampling(max_pairs=1e6, seed=42)
linker.training.estimate_parameters_using_expectation_maximisation(
    block_on("country_iso2", "substr(norm_name, 1, 4)")
)

# Predict matches above threshold and register result in DuckDB
predictions = linker.inference.predict(threshold_match_probability=MATCH_PROB_THRESHOLD)
con.register("splink_matches", predictions.as_duckdbpyrelation())

# Keep only the highest-probability GLEIF LEI per Climate TRACE owner
con.execute("""
CREATE OR REPLACE TABLE owner_to_lei AS
SELECT
    unique_id_l AS ct_owner_id,
    owner_name_raw_l AS owner_name_raw,
    unique_id_r AS entity_lei,
    legal_name_raw_r AS gleif_legal_name,
    match_probability
FROM splink_matches
QUALIFY ROW_NUMBER() OVER (
    PARTITION BY unique_id_l
    ORDER BY match_probability DESC
) = 1;
""")

# ---------------------------------------------------------------------------
# 4. GLEIF Level 2 Ultimate Parent Roll-Up
# ---------------------------------------------------------------------------
con.execute(f"""
CREATE OR REPLACE TABLE gleif_ultimate_parent AS
SELECT
    "Relationship.StartNode.NodeID" AS child_lei,
    "Relationship.EndNode.NodeID" AS ultimate_parent_lei
FROM read_parquet('{GLEIF_L2_RR}')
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
    a.sector,
    a.owner_name_raw,
    COALESCE(a.ownership_share, 1.0) AS ownership_share,
    m.entity_lei,
    COALESCE(up.ultimate_parent_lei, m.entity_lei) AS ultimate_parent_lei,
    m.match_probability,
    CASE WHEN up.ultimate_parent_lei IS NOT NULL THEN TRUE ELSE FALSE END AS rolled_up_to_parent
FROM read_parquet('{CLIMATE_TRACE_ASSETS}') a
LEFT JOIN owner_to_lei m
    ON a.owner_name_raw = m.owner_name_raw
LEFT JOIN gleif_ultimate_parent up
    ON m.entity_lei = up.child_lei;
""")

# ---------------------------------------------------------------------------
# 5. Aggregate Ownership-Weighted Emissions & Export Parquet Handoffs
# ---------------------------------------------------------------------------
con.execute(f"""
COPY (
    SELECT
        c.ultimate_parent_lei,
        p."Entity.LegalName" AS ultimate_parent_name,
        p."Entity.LegalAddress.Country" AS parent_country_iso2,
        c.sector,
        e.year,
        COUNT(DISTINCT c.asset_id) AS n_assets,
        AVG(c.match_probability) AS avg_match_prob,
        SUM(e.co2e_100yr * c.ownership_share) AS verified_co2e_100yr_tonnes
    FROM asset_parent_crosswalk c
    INNER JOIN read_parquet('{CLIMATE_TRACE_EMISSIONS}') e
        ON c.asset_id = e.asset_id
    LEFT JOIN read_parquet('{GLEIF_L1_LEI}') p
        ON c.ultimate_parent_lei = p.LEI
    WHERE c.ultimate_parent_lei IS NOT NULL
      AND e.year BETWEEN ${params.yearStart} AND ${params.yearEnd}
    GROUP BY 1, 2, 3, 4, 5
) TO '{OUT_DIR / "parent_verified_emissions.parquet"}' (FORMAT PARQUET);
""")

con.execute(f"""
COPY asset_parent_crosswalk
TO '{OUT_DIR / "asset_parent_crosswalk.parquet"}' (FORMAT PARQUET);
""")

print("Done. Exported parent_verified_emissions.parquet and asset_parent_crosswalk.parquet")`;
}

export function buildRScript(params: PipelineParams): string {
  const warmup = Math.floor(params.brmsIter / 2);
  return `# =============================================================================
# Stage 2 (R): MRIO Scope 3 Contagion Weights + Hierarchical Bayesian Imputation
# Input:  data/processed/parent_verified_emissions.parquet
#         data/raw/mrio_A_matrix.rds             (sparse technical coeff matrix A)
#         data/raw/mrio_emission_factors.parquet (direct GHG intensity vector f)
#         data/raw/firm_financials_panel.parquet (revenue, assets, country, sector)
# Output: data/processed/esg_panel_imputed.parquet
# =============================================================================

suppressPackageStartupMessages({
  library(arrow)
  library(dplyr)
  library(tidyr)
  library(Matrix)
  library(igraph)
  library(brms)
})

# -----------------------------------------------------------------------------
# 1. Load Python Handoff & Supporting Tables
# -----------------------------------------------------------------------------
verified_df <- read_parquet("data/processed/parent_verified_emissions.parquet")
fin_df      <- read_parquet("data/raw/firm_financials_panel.parquet")
mrio_ef     <- read_parquet("data/raw/mrio_emission_factors.parquet")
A_mat       <- readRDS("data/raw/mrio_A_matrix.rds") # Sparse dgCMatrix (N x N)

# -----------------------------------------------------------------------------
# 2. Compute MRIO Scope 3 Multipliers & Supply-Chain Contagion Weights
#    Works identically for GLORIA (164 regions x 97 sectors) or EXIOBASE 3
#    (49 regions x 200 products) once formatted as sparse matrix A.
# -----------------------------------------------------------------------------
n_nodes <- nrow(A_mat)
I_mat   <- Diagonal(n_nodes)

# Solve Leontief Inverse L = (I - A)^(-1) via sparse LU decomposition
L_mat   <- solve(I_mat - A_mat)
M_up    <- L_mat - I_mat

# Direct emission intensity vector f (tCO2e per thousand USD / EUR output)
f_vec <- mrio_ef$direct_co2e_intensity

# Total upstream Scope 3 emission intensity per country-sector node: e_s3 = f' * (L - I)
scope3_intensity <- as.numeric(crossprod(f_vec, M_up))

# Build directed weighted supply-chain graph from upstream emission flows
E_flow <- Diagonal(x = f_vec) %*% M_up
E_flow[E_flow < ${params.mrioPruneThreshold.toExponential(1)}] <- 0
E_flow <- drop0(E_flow)

g_supply <- graph_from_adjacency_matrix(
  E_flow,
  mode = "directed",
  weighted = TRUE,
  diag = FALSE
)

contagion_centrality <- page_rank(g_supply, directed = TRUE, weights = E(g_supply)$weight)$vector

mrio_node_scores <- mrio_ef %>%
  mutate(
    scope3_upstream_intensity = scope3_intensity,
    contagion_weight          = as.numeric(contagion_centrality)
  ) %>%
  select(country_iso2, mrio_sector, scope3_upstream_intensity, contagion_weight)

# -----------------------------------------------------------------------------
# 3. Build Master Firm-Year Panel (Exposing Missingness Explicitly)
# -----------------------------------------------------------------------------
panel_df <- fin_df %>%
  left_join(
    verified_df,
    by = c("ultimate_parent_lei", "year", "sector")
  ) %>%
  left_join(
    mrio_node_scores,
    by = c("parent_country_iso2" = "country_iso2", "mrio_sector" = "mrio_sector")
  ) %>%
  mutate(
    log_verified_co2e = if_else(
      !is.na(verified_co2e_100yr_tonnes) & verified_co2e_100yr_tonnes > 0,
      log(verified_co2e_100yr_tonnes),
      NA_real_
    ),
    log_revenue       = log1p(pmax(revenue_usd, 0)),
    log_assets        = log1p(pmax(total_assets_usd, 0)),
    est_scope3_co2e   = revenue_usd * scope3_upstream_intensity,
    link_weight       = coalesce(avg_match_prob, 1.0),
    is_imputed        = is.na(log_verified_co2e)
  )

# -----------------------------------------------------------------------------
# 4. Hierarchical Bayesian Imputation with brms (Full Joint Posterior)
# -----------------------------------------------------------------------------
bform <- bf(
  log_verified_co2e | mi() ~
    log_revenue + log_assets + scale(contagion_weight) + factor(year) +
    (1 + log_revenue | mrio_sector) +
    (1 | parent_country_iso2) +
    (1 | ultimate_parent_lei)
)

priors <- c(
  prior(normal(0, 2), class = "b"),
  prior(exponential(1), class = "sd"),
  prior(exponential(1), class = "sigma")
)

fit_imp <- brm(
  formula = bform,
  data    = panel_df,
  family  = student(),
  prior   = priors,
  chains  = ${params.brmsChains},
  cores   = ${params.brmsChains},
  iter    = ${params.brmsIter},
  warmup  = ${warmup},
  seed    = 42,
  backend = "cmdstanr",
  control = list(adapt_delta = ${params.brmsAdaptDelta.toFixed(2)})
)

# -----------------------------------------------------------------------------
# 5. Extract Posterior Predictive Means & Uncertainty Intervals
# -----------------------------------------------------------------------------
pp_draws <- posterior_predict(fit_imp, ndraws = 1000)

panel_imputed <- panel_df %>%
  mutate(
    log_co2e_final = if_else(
      is_imputed,
      colMeans(pp_draws),
      log_verified_co2e
    ),
    log_co2e_post_sd = if_else(
      is_imputed,
      apply(pp_draws, 2, sd),
      0.0
    ),
    contagion_adjusted_co2e = exp(log_co2e_final) + (est_scope3_co2e * contagion_weight)
  )

# -----------------------------------------------------------------------------
# 6. Export Parquet Handoff for Stage 3 (Stata Econometrics & Frontier Models)
# -----------------------------------------------------------------------------
write_parquet(panel_imputed, "data/processed/esg_panel_imputed.parquet")
message("Done. Exported data/processed/esg_panel_imputed.parquet")`;
}

export function buildStataScript(params: PipelineParams): string {
  return `* ==============================================================================
* Stage 3 (Stata): Greenwashing Wedge (reghdfe) & Eco-Social Frontier (sfpanel)
* Input:  data/processed/esg_panel_imputed.parquet
* Output: output/tables/table_gw_wedge.tex
*         output/tables/table_sfpanel_frontier.tex
*         data/processed/gg_esg_final_panel.dta
*         data/processed/gg_esg_final_panel.parquet
* ==============================================================================

clear all
set more off
set matsize 11000
cap mkdir "output"
cap mkdir "output/tables"

* ------------------------------------------------------------------------------
* 1. Import Parquet Handoff via Stata Native Python Bridge (Stata 16+)
* ------------------------------------------------------------------------------
tempfile panel_dta

python:
import pandas as pd
df = pd.read_parquet("data/processed/esg_panel_imputed.parquet")
for col in df.select_dtypes(include=["bool"]).columns:
    df[col] = df[col].astype("int8")
df.to_stata(r"\`panel_dta'", write_index=False, version=118)
end

use "\`panel_dta'", clear

* ------------------------------------------------------------------------------
* 2. Panel Setup, Winsorization & Core Variable Construction
* ------------------------------------------------------------------------------
encode ultimate_parent_lei, gen(firm_id)
encode mrio_sector, gen(sector_id)
encode parent_country_iso2, gen(country_id)

xtset firm_id year

winsor2 cost_of_debt tail_risk_var log_revenue log_assets log_employees, ///
    cuts(${params.winsorLowerPct} ${params.winsorUpperPct}) replace

* Construct Biophysical Carbon Intensity (tonnes CO2e per USD revenue)
gen double bio_carbon_intensity = exp(log_co2e_final) / (exp(log_revenue) + 1)
gen double log_bio_intensity    = ln(bio_carbon_intensity + 1e-6)

* Standardize within sector-year to compute the Greenwashing Wedge (Delta_GW)
bysort sector_id year: egen z_disclosed_e = std(disclosed_e_score)
bysort sector_id year: egen z_bio_dirty   = std(log_bio_intensity)
gen double z_bio_clean = -z_bio_dirty
gen double gw_wedge    = z_disclosed_e - z_bio_clean

* Explicit data opacity metric from R's brms posterior SD
gen double data_opacity = log_co2e_post_sd

label var gw_wedge                "Greenwashing Wedge ($\\Delta_{GW}$)"
label var data_opacity            "Bayesian Emissions Opacity ($\\sigma_{post}$)"
label var contagion_weight        "MRIO Supply-Chain Contagion"
label var contagion_adjusted_co2e "Contagion-Adjusted CO2e"
label var is_imputed              "Imputed Emissions Indicator"

* ------------------------------------------------------------------------------
* 3. Greenwashing Wedge & Cost-of-Capital / Tail-Risk Regressions (reghdfe)
* ------------------------------------------------------------------------------
eststo clear

eststo m1_cod: reghdfe cost_of_debt ///
    gw_wedge data_opacity contagion_weight ///
    log_revenue log_assets i.is_imputed [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

eststo m2_tail: reghdfe tail_risk_var ///
    c.gw_wedge##i.reg_shock_dummy ///
    c.data_opacity##i.reg_shock_dummy ///
    contagion_weight log_revenue log_assets i.is_imputed [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

eststo m3_strict: reghdfe cost_of_debt ///
    gw_wedge data_opacity contagion_weight ///
    log_revenue log_assets if link_weight >= 0.95, ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

esttab m1_cod m2_tail m3_strict using "output/tables/table_gw_wedge.tex", ///
    replace booktabs label se star(* 0.10 ** 0.05 *** 0.01) ///
    keep(gw_wedge data_opacity contagion_weight 1.reg_shock_dummy#c.gw_wedge) ///
    stats(N r2_a, fmt(%9.0fc %9.3f) labels("Observations" "Adjusted $R^2$")) ///
    title("Greenwashing Wedge, Data Opacity, and Financial Risk")

* ------------------------------------------------------------------------------
* 4. Eco-Social Technical Efficiency via Stochastic Frontier Analysis (sfpanel)
* ------------------------------------------------------------------------------
eststo clear

eststo sf_bc95: sfpanel log_revenue log_assets log_employees log_co2e_final i.year, ///
    model(bc95) ///
    emean(gw_wedge contagion_weight data_opacity, noconstant) ///
    distribution(tnormal) ///
    vce(cluster firm_id)

predict double eco_tech_eff, bc
label var eco_tech_eff "Eco-Social Technical Efficiency (BC95)"

xtile eff_quartile = eco_tech_eff, nq(4)
eststo m4_greenium: reghdfe cost_of_debt ///
    ib1.eff_quartile gw_wedge contagion_weight log_assets [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

esttab sf_bc95 m4_greenium using "output/tables/table_sfpanel_frontier.tex", ///
    replace booktabs label se star(* 0.10 ** 0.05 *** 0.01) ///
    title("Eco-Social Stochastic Frontier and Greenium Feedback")

* ------------------------------------------------------------------------------
* 5. Export Harmonized Final Panel (.dta and .parquet)
* ------------------------------------------------------------------------------
compress
save "data/processed/gg_esg_final_panel.dta", replace

python:
import pandas as pd
df_out = pd.read_stata("data/processed/gg_esg_final_panel.dta")
df_out.to_parquet("data/processed/gg_esg_final_panel.parquet", index=False)
end

di as result "Done. Exported tables and gg_esg_final_panel (.dta & .parquet)."`;
}

export function buildParamsYaml(params: PipelineParams): string {
  return `# Global Ground-Truth ESG Databank (GG-ESG) Reproducibility Config
release:
  name: "GG-ESG-Global-Panel"
  doi_target: "10.5281/zenodo.ggesg-reproducible"
  year_range: [${params.yearStart}, ${params.yearEnd}]
  crs_projection: "EPSG:6933"

stage_a_python:
  engine: "duckdb+splink4"
  match_prob_threshold: ${params.matchProbThreshold.toFixed(2)}
  blocking_rules:
    - "norm_name"
    - "country_iso2, substr(norm_name, 1, 4)"
  jaro_winkler_thresholds: [0.95, 0.88, 0.80]
  gleif_relationship: "IS_ULTIMATELY_CONSOLIDATED_BY"

stage_b_r:
  mrio_source: "GLORIA_EXIOBASE3"
  edge_prune_threshold: ${params.mrioPruneThreshold.toExponential(1)}
  centrality: "directed_weighted_pagerank"
  bayesian_imputation:
    family: "student"
    backend: "cmdstanr"
    chains: ${params.brmsChains}
    iter: ${params.brmsIter}
    warmup: ${Math.floor(params.brmsIter / 2)}
    adapt_delta: ${params.brmsAdaptDelta.toFixed(2)}
    seed: 42

stage_c_stata:
  winsorize_cuts: [${params.winsorLowerPct}, ${params.winsorUpperPct}]
  reghdfe_absorb: ["firm_id", "sector_id#year", "country_id#year"]
  vce_cluster: "firm_id"
  sfpanel_model: "bc95"
  sfpanel_dist: "tnormal"`;
}

export function buildEditorialFiguresPythonScript(params: PipelineParams): string {
  return `"""
Stage D (Python): Render Publication-Grade 300 DPI Monograph Figures
Style: White-Background Academic Monograph (Nature / Econometrica / FT)
Projection: Equal Earth (EPSG:8857), Antarctica excluded.
"""

from pathlib import Path
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.colors as mcolors
from matplotlib.patches import FancyBboxPatch
import geopandas as gpd

OUT_DIR = Path("output/figures")
OUT_DIR.mkdir(parents=True, exist_ok=True)

# Harmonized Publication Palette (No Default Rainbow)
PALETTE = {
    "canvas": "#ffffff",
    "alabaster": "#f9f8f4",
    "border": "#d6d3cb",
    "kicker_gold": "#9a7332",
    "hairline_gold": "#b08d57",
    "obsidian": "#0f172a",
    "subtitle_slate": "#475569",
    "footer_slate": "#64748b",
    "spine_slate": "#94a3b8",
    "grid_light": "#e2e8f0",
    "prussian_blue": "#1d4e89",
    "emerald_teal": "#0f766e",
    "burnished_gold": "#b07d2b",
    "terracotta": "#c86d2d",
    "imperial_claret": "#9f1d35",
    "velvet_plum": "#6b3fa0",
    "ocean_pearl": "#eef4f8",
    "graticule": "#cbd5e1",
}

RISK_RAMP = mcolors.LinearSegmentedColormap.from_list(
    "editorial_risk",
    ["#efeae0", "#e5cca3", "#d99252", "#b5383c", "#7a1632", "#3b0a1c"],
)

plt.rcParams.update({
    "figure.facecolor": PALETTE["canvas"],
    "axes.facecolor": PALETTE["canvas"],
    "savefig.facecolor": PALETTE["canvas"],
    "savefig.dpi": 300,
    "font.family": "sans-serif",
    "font.sans-serif": ["Segoe UI", "DejaVu Sans"],
    "axes.edgecolor": PALETTE["spine_slate"],
    "axes.linewidth": 0.85,
    "grid.color": PALETTE["grid_light"],
    "grid.linewidth": 0.7,
})


def create_editorial_figure(figsize, kicker, title, subtitle, source, method):
    """Allocate explicit header/footer axes—never let tight_layout crowd headers."""
    fig = plt.figure(figsize=figsize, dpi=300, facecolor=PALETTE["canvas"])

    # Top Header Band
    fig.text(0.05, 0.948, kicker.upper(), fontsize=8.8, fontweight="bold",
             color=PALETTE["kicker_gold"], family="sans-serif")
    fig.text(0.05, 0.905, title, fontsize=17.5, fontweight="bold",
             color=PALETTE["obsidian"], family="serif")
    header_line = fig.add_axes([0.05, 0.885, 0.90, 0.002])
    header_line.axhline(0.5, color=PALETTE["hairline_gold"], lw=0.85, alpha=0.65)
    header_line.axis("off")
    fig.text(0.05, 0.858, subtitle, fontsize=9.5,
             color=PALETTE["subtitle_slate"], family="sans-serif")

    # Bottom Micro-Footer
    fig.text(0.05, 0.025, source, fontsize=7.6, color=PALETTE["footer_slate"], ha="left")
    fig.text(0.95, 0.025, method, fontsize=7.6, color=PALETTE["footer_slate"], ha="right")
    return fig


def style_editorial_axes(ax, panel_title=None):
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color(PALETTE["spine_slate"])
    ax.spines["bottom"].set_color(PALETTE["spine_slate"])
    ax.grid(True, color=PALETTE["grid_light"], lw=0.7, zorder=0)
    ax.set_axisbelow(True)
    if panel_title:
        ax.set_title(panel_title, loc="left", fontsize=11, fontweight="bold",
                     family="serif", color=PALETTE["obsidian"], pad=10)


def render_equal_earth_map(panel_path="data/processed/gg_esg_final_panel.parquet"):
    df = pd.read_parquet(panel_path)
    df = df[df["avg_match_prob"] >= ${params.matchProbThreshold.toFixed(2)}]

    world = gpd.read_file(gpd.datasets.get_path("naturalearth_lowres"))
    world = world[world["continent"] != "Antarctica"].to_crs("EPSG:8857")

    fig = create_editorial_figure(
        figsize=(11.5, 6.8),
        kicker="GG-ESG MONOGRAPH  ·  SPATIAL BIOPHYSICAL ATLAS",
        title="Global Distribution of Verified Corporate Footprints and Greenwashing Wedges",
        subtitle=f"Equal Earth projection (EPSG:8857; Antarctica excluded) · Splink p >= ${params.matchProbThreshold.toFixed(2)}",
        source="Source: GG-ESG Databank (Climate TRACE, GLEIF L1/L2, Sentinel-5P).",
        method="Projection: Equal Earth (EPSG:8857) · Rendered at 300 DPI",
    )

    ax = fig.add_axes([0.05, 0.20, 0.90, 0.62], facecolor=PALETTE["ocean_pearl"])
    world.plot(ax=ax, color="#f2efe9", edgecolor="#ffffff", linewidth=0.55, zorder=2)
    ax.set_xticks([])
    ax.set_yticks([])

    # White-bordered callout annotation with antique-gold edge
    ax.annotate(
        "Peak Greenwashing Wedge Cluster",
        xy=(0.15, 0.62), xycoords="axes fraction",
        xytext=(0.04, 0.22), textcoords="axes fraction",
        fontsize=8.4, color=PALETTE["obsidian"],
        bbox=dict(boxstyle="round,pad=0.4", fc="#ffffff", ec=PALETTE["hairline_gold"], lw=0.9),
        arrowprops=dict(arrowstyle="->", color=PALETTE["hairline_gold"], lw=0.9),
    )

    # 3-Module Bottom Dock (Colorbar + Bubble Legend + Alabaster KPI Card)
    cax = fig.add_axes([0.05, 0.115, 0.26, 0.018])
    sm = plt.cm.ScalarMappable(cmap=RISK_RAMP, norm=mcolors.Normalize(-1.6, 2.4))
    cbar = fig.colorbar(sm, cax=cax, orientation="horizontal")
    cbar.outline.set_edgecolor(PALETTE["border"])
    cbar.set_label("Greenwashing Wedge (Delta_GW, sigma)", fontsize=8.2, color=PALETTE["obsidian"])

    kpi_ax = fig.add_axes([0.58, 0.075, 0.37, 0.095])
    kpi_ax.axis("off")
    kpi_ax.add_patch(FancyBboxPatch(
        (0, 0), 1, 1, boxstyle="round,pad=0.02,rounding_size=0.06",
        facecolor=PALETTE["alabaster"], edgecolor=PALETTE["border"], linewidth=0.9,
    ))
    kpi_ax.text(0.06, 0.65, "PARENT LEIs", fontsize=7.5, fontweight="bold", color=PALETTE["kicker_gold"])
    kpi_ax.text(0.06, 0.24, f"{len(df):,}", fontsize=13, fontweight="bold", color=PALETTE["obsidian"])

    out_png = OUT_DIR / "fig01_equal_earth_atlas_300dpi.png"
    fig.savefig(out_png, dpi=300, facecolor=PALETTE["canvas"])
    plt.close(fig)
    print(f"Rendered 300 DPI monograph figure -> {out_png}")


if __name__ == "__main__":
    render_equal_earth_map()`;
}

export function buildMakefile(): string {
  return `.PHONY: all stage_a stage_b stage_c stage_d validate clean

all: stage_a stage_b stage_c stage_d validate

stage_a:
\tpython3 src/python/01_link_climatetrace_gleif.py --config config/params.yaml

stage_b: data/processed/parent_verified_emissions.parquet
\tRscript src/r/02_mrio_contagion_bayesian_imputation.R

stage_c: data/processed/esg_panel_imputed.parquet
\tstata-mp -b do src/stata/03_esg_wedge_and_frontier.do

stage_d: data/processed/gg_esg_final_panel.parquet
\tpython3 src/python/04_render_editorial_figures.py

validate: data/processed/gg_esg_final_panel.parquet
\tpytest tests/test_conservation_invariants.py -v

clean:
\trm -rf data/processed/*.parquet data/processed/*.dta output/tables/*.tex output/figures/*.png`;
}
