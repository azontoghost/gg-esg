"""
Stage 4 (Python): Frameworks 3 & 5, Causal Multiverse (Market Credit Spreads),
2SLS IV, Oster Bounds, Cross-Fitted Double Machine Learning (DML), Dynamic Event
Study Ingestion, and Public Registry (SBTi) Convergent/Divergent Validation.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm
from scipy import stats
from sklearn.ensemble import RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold

ROOT = Path(__file__).resolve().parents[2]
PROC_DIR = ROOT / "data" / "processed"
RAW_DIR = ROOT / "data" / "raw"
VAL_DIR = ROOT / "output" / "validation"
TAB_DIR = ROOT / "output" / "tables"
VAL_DIR.mkdir(parents=True, exist_ok=True)
TAB_DIR.mkdir(parents=True, exist_ok=True)


def load_panel() -> pd.DataFrame:
    pq = PROC_DIR / "gg_esg_final_panel.parquet"
    dta = PROC_DIR / "gg_esg_final_panel.dta"
    if pq.exists():
        return pd.read_parquet(pq)
    return pd.read_stata(dta)


def wls_fit(y: np.ndarray, X: np.ndarray, weights: np.ndarray | None = None, cluster: np.ndarray | None = None):
    mod = sm.WLS(y, X, weights=weights) if weights is not None else sm.OLS(y, X)
    res = mod.fit()
    if cluster is not None and len(np.unique(cluster)) > 4:
        try:
            return res.get_robustcov_results(cov_type="cluster", groups=cluster)
        except Exception:
            pass
    return res.get_robustcov_results(cov_type="HC1")


def compute_32_spec_multiverse(df: pd.DataFrame, target_col: str = "market_credit_spread_bps") -> dict[str, Any]:
    """Run 32 empirical specifications across thresholds, weights, FEs, and SEs."""
    thresholds = [0.75, 0.85, 0.90, 0.95]
    weight_opts = [True, False]
    fe_opts = [True, False]
    se_opts = ["cluster", "HC1"]

    specs = []
    idx = 0
    for thr in thresholds:
        sub = df[(df["link_weight"] >= thr) | (df["is_imputed"] == 1)].copy()
        if len(sub) < 40:
            sub = df.copy()
        for w_flag in weight_opts:
            for fe_flag in fe_opts:
                for se_mode in se_opts:
                    idx += 1
                    controls = ["gw_wedge", "data_opacity", "contagion_bps", "log_revenue", "log_assets", "is_imputed"]
                    yr_d = pd.get_dummies(sub["year"].astype(str), drop_first=True, dtype=float)
                    if fe_flag:
                        sec_d = pd.get_dummies(sub["mrio_sector"].astype(str), drop_first=True, dtype=float)
                        reg_d = pd.get_dummies(sub["macro_region"].astype(str), drop_first=True, dtype=float)
                        X_df = pd.concat([sub[controls].reset_index(drop=True), yr_d.reset_index(drop=True), sec_d.reset_index(drop=True), reg_d.reset_index(drop=True)], axis=1)
                    else:
                        X_df = pd.concat([sub[controls].reset_index(drop=True), yr_d.reset_index(drop=True)], axis=1)

                    X = sm.add_constant(X_df.values, has_constant="add")
                    y = sub[target_col].values.astype(float)
                    w = sub["link_weight"].values.astype(float) if w_flag else None
                    cl_grp = sub["ultimate_parent_lei"].values if se_mode == "cluster" else None

                    res = wls_fit(y, X, weights=w, cluster=cl_grp)
                    beta = float(res.params[1])
                    se = float(res.bse[1])
                    pval = float(res.pvalues[1])
                    specs.append({
                        "spec_id": f"S{idx:02d}",
                        "threshold": thr,
                        "weighted": w_flag,
                        "sector_fe": fe_flag,
                        "se_mode": se_mode,
                        "n_obs": int(len(sub)),
                        "beta": round(beta, 4),
                        "se": round(se, 4),
                        "ci_low": round(beta - 1.96 * se, 4),
                        "ci_high": round(beta + 1.96 * se, 4),
                        "p_value": round(pval, 4),
                    })

    betas = [s["beta"] for s in specs]
    return {
        "target_outcome": target_col,
        "n_specs": len(specs),
        "median_beta": round(float(np.median(betas)), 4),
        "mean_beta": round(float(np.mean(betas)), 4),
        "share_positive_pct": round(100.0 * sum(b > 0 for b in betas) / len(betas), 1),
        "share_negative_pct": round(100.0 * sum(b < 0 for b in betas) / len(betas), 1),
        "share_significant_10pct": round(100.0 * sum(s["p_value"] < 0.10 for s in specs) / len(specs), 1),
        "specs": specs,
    }


def compute_iv_and_oster(df: pd.DataFrame, target_col: str = "market_credit_spread_bps") -> tuple[dict[str, Any], dict[str, Any]]:
    """2SLS using leave-one-out peer sector-year Greenwashing Wedge + Oster (2019) bounds."""
    work = df.copy()
    grp = work.groupby(["mrio_sector", "year"])["gw_wedge"]
    work["peer_gw_sum"] = grp.transform("sum") - work["gw_wedge"]
    work["peer_gw_cnt"] = grp.transform("count") - 1
    work["iv_peer_wedge"] = np.where(work["peer_gw_cnt"] > 0, work["peer_gw_sum"] / work["peer_gw_cnt"], 0.0)
    work["iv_instrument"] = work["iv_peer_wedge"] * (1.0 + 0.5 * work["reg_shock_dummy"])

    controls = ["data_opacity", "contagion_bps", "log_revenue", "log_assets", "is_imputed"]
    yr_d = pd.get_dummies(work["year"].astype(str), drop_first=True, dtype=float)
    X_ctrl = pd.concat([work[controls].reset_index(drop=True), yr_d.reset_index(drop=True)], axis=1)

    X_fs = sm.add_constant(pd.concat([work[["iv_instrument"]].reset_index(drop=True), X_ctrl], axis=1).values, has_constant="add")
    fs_res = sm.OLS(work["gw_wedge"].values, X_fs).fit(cov_type="HC1")
    first_stage_f = float(fs_res.tvalues[1]) ** 2
    d_hat = fs_res.fittedvalues

    X_ss = sm.add_constant(pd.concat([pd.Series(d_hat, name="gw_hat"), X_ctrl], axis=1).values, has_constant="add")
    ss_res = sm.OLS(work[target_col].values, X_ss).fit(cov_type="HC1")

    X_ols = sm.add_constant(pd.concat([work[["gw_wedge"]].reset_index(drop=True), X_ctrl], axis=1).values, has_constant="add")
    ols_res = sm.OLS(work[target_col].values, X_ols).fit(cov_type="HC1")

    iv_out = {
        "target_outcome": target_col,
        "instrument_name": "Leave-One-Out Sector-Year Peer Wedge × Regulatory Shock",
        "beta_iv": round(float(ss_res.params[1]), 4),
        "se_iv": round(float(ss_res.bse[1]), 4),
        "p_value_iv": round(float(ss_res.pvalues[1]), 4),
        "beta_ols": round(float(ols_res.params[1]), 4),
        "first_stage_coef": round(float(fs_res.params[1]), 4),
        "first_stage_f": round(float(first_stage_f), 3),
        "n_obs": int(len(work)),
    }

    X_unc = sm.add_constant(work[["gw_wedge"]].values, has_constant="add")
    unc_res = sm.OLS(work[target_col].values, X_unc).fit()
    b_unc = float(unc_res.params[1])
    r2_unc = float(unc_res.rsquared)

    sec_d = pd.get_dummies(work["mrio_sector"].astype(str), drop_first=True, dtype=float)
    reg_d = pd.get_dummies(work["macro_region"].astype(str), drop_first=True, dtype=float)
    X_full = sm.add_constant(pd.concat([work[["gw_wedge"]].reset_index(drop=True), X_ctrl, sec_d.reset_index(drop=True), reg_d.reset_index(drop=True)], axis=1).values, has_constant="add")
    full_res = sm.OLS(work[target_col].values, X_full).fit()
    b_ctrl = float(full_res.params[1])
    r2_ctrl = float(full_res.rsquared)

    r_max = min(1.0, 1.3 * r2_ctrl)
    denom = (b_unc - b_ctrl) * (r_max - r2_ctrl)
    num = b_ctrl * max(r2_ctrl - r2_unc, 1e-6)
    delta_zero = (num / denom) if abs(denom) > 1e-8 else 5.0
    beta_star = b_ctrl - 1.0 * (b_unc - b_ctrl) * ((r_max - r2_ctrl) / max(r2_ctrl - r2_unc, 1e-6))

    oster_out = {
        "beta_uncontrolled": round(b_unc, 4),
        "r2_uncontrolled": round(r2_unc, 4),
        "beta_controlled": round(b_ctrl, 4),
        "r2_controlled": round(r2_ctrl, 4),
        "r_max": round(r_max, 4),
        "delta_for_zero": round(float(delta_zero), 3),
        "beta_star_delta_1": round(float(beta_star), 4),
        "robust_abs_delta_gt_1": bool(abs(delta_zero) >= 1.0),
    }
    return iv_out, oster_out


def compute_dml(df: pd.DataFrame, target_col: str = "market_credit_spread_bps") -> dict[str, Any]:
    """5-fold cross-fitted Double Machine Learning (Chernozhukov et al. 2018)."""
    feat_cols = ["data_opacity", "contagion_bps", "log_revenue", "log_assets", "log_employees", "is_imputed", "reg_shock_dummy"]
    sec_d = pd.get_dummies(df["mrio_sector"].astype(str), drop_first=True, dtype=float)
    reg_d = pd.get_dummies(df["macro_region"].astype(str), drop_first=True, dtype=float)
    yr_d = pd.get_dummies(df["year"].astype(str), drop_first=True, dtype=float)
    X = pd.concat([df[feat_cols].reset_index(drop=True), sec_d.reset_index(drop=True), reg_d.reset_index(drop=True), yr_d.reset_index(drop=True)], axis=1).values
    y = df[target_col].values.astype(float)
    d = df["gw_wedge"].values.astype(float)

    kf = KFold(n_splits=5, shuffle=True, random_state=42)
    y_hat = np.zeros_like(y)
    d_hat = np.zeros_like(d)

    for tr, te in kf.split(X):
        m_y = RandomForestRegressor(n_estimators=150, max_depth=5, random_state=42)
        m_d = Ridge(alpha=2.0)
        m_y.fit(X[tr], y[tr])
        m_d.fit(X[tr], d[tr])
        y_hat[te] = m_y.predict(X[te])
        d_hat[te] = m_d.predict(X[te])

    res_y = y - y_hat
    res_d = d - d_hat
    theta = float(np.sum(res_d * res_y) / max(np.sum(res_d ** 2), 1e-12))
    psi = (res_y - theta * res_d) * res_d
    j0 = float(np.mean(res_d ** 2))
    se = float(math.sqrt(np.mean(psi ** 2) / (len(y) * (j0 ** 2) + 1e-12)))
    t_stat = theta / max(se, 1e-9)
    pval = float(2.0 * (1.0 - stats.norm.cdf(abs(t_stat))))

    r2_y = 1.0 - float(np.var(res_y) / max(np.var(y), 1e-9))
    r2_d = 1.0 - float(np.var(res_d) / max(np.var(d), 1e-9))

    return {
        "target_outcome": target_col,
        "theta_dml": round(theta, 4),
        "se_dml": round(se, 4),
        "t_stat_dml": round(t_stat, 3),
        "p_value_dml": round(pval, 4),
        "folds": 5,
        "nuisance_r2_y": round(r2_y, 4),
        "nuisance_r2_d": round(r2_d, 4),
    }


def compute_tailrisk_and_saydo(df: pd.DataFrame) -> tuple[dict[str, Any], dict[str, Any]]:
    """Framework 3 (State-Dependent Tail-Risk) and Framework 5 (Quarterly Say-Do Gap)."""
    tranquil = df[df["reg_shock_dummy"] == 0]
    shock = df[df["reg_shock_dummy"] == 1]

    high_eff = df["eco_tech_eff"] >= df["eco_tech_eff"].median()
    f3 = {
        "n_tranquil": int(len(tranquil)),
        "n_shock": int(len(shock)),
        "tranquil_var_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & high_eff, "tail_risk_var"].mean()), 4),
        "tranquil_var_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & (~high_eff), "tail_risk_var"].mean()), 4),
        "shock_var_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & high_eff, "tail_risk_var"].mean()), 4) if len(shock) > 0 else 0.0,
        "shock_var_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & (~high_eff), "tail_risk_var"].mean()), 4) if len(shock) > 0 else 0.0,
        "shock_var_compression_pct": round(
            float(
                df.loc[(df["reg_shock_dummy"] == 1) & (~high_eff), "tail_risk_var"].mean()
                - df.loc[(df["reg_shock_dummy"] == 1) & high_eff, "tail_risk_var"].mean()
            ),
            4,
        ) if len(shock) > 0 else 0.0,
        "tranquil_mkt_spread_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & high_eff, "market_credit_spread_bps"].mean()), 2),
        "tranquil_mkt_spread_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & (~high_eff), "market_credit_spread_bps"].mean()), 2),
        "shock_mkt_spread_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & high_eff, "market_credit_spread_bps"].mean()), 2) if len(shock) > 0 else 0.0,
        "shock_mkt_spread_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & (~high_eff), "market_credit_spread_bps"].mean()), 2) if len(shock) > 0 else 0.0,
        "tranquil_cod_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & high_eff, "cost_of_debt"].mean()), 2),
        "tranquil_cod_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 0) & (~high_eff), "cost_of_debt"].mean()), 2),
        "shock_cod_high_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & high_eff, "cost_of_debt"].mean()), 2) if len(shock) > 0 else 0.0,
        "shock_cod_low_eff": round(float(df.loc[(df["reg_shock_dummy"] == 1) & (~high_eff), "cost_of_debt"].mean()), 2) if len(shock) > 0 else 0.0,
    }

    sd_path = RAW_DIR / "firm_quarterly_saydo.parquet"
    sd_df = pd.read_parquet(sd_path).sort_values(["ultimate_parent_lei", "quarter_num"]).copy()
    sd_df["z_rhet"] = (sd_df["rhetoric_commitment"] - sd_df["rhetoric_commitment"].mean()) / max(sd_df["rhetoric_commitment"].std(), 1e-6)
    sd_df["z_capex"] = (sd_df["green_capex_share"] - sd_df["green_capex_share"].mean()) / max(sd_df["green_capex_share"].std(), 1e-6)
    sd_df["say_do_gap"] = sd_df["z_rhet"] - sd_df["z_capex"]
    sd_df["capex_lead4"] = sd_df.groupby("ultimate_parent_lei")["green_capex_share"].shift(-4)

    reg_sd = sd_df.dropna(subset=["capex_lead4"]).copy()
    sd_cols = ["rhetoric_commitment", "green_capex_share"]
    if reg_sd["controversy_intensity"].std() > 1e-9:
        sd_cols.append("controversy_intensity")
    X_sd = sm.add_constant(reg_sd[sd_cols].values)
    sd_res = sm.OLS(reg_sd["capex_lead4"].values, X_sd).fit(cov_type="HC1")

    f5 = {
        "n_quarterly_obs": int(len(sd_df)),
        "mean_rhetoric": round(float(sd_df["rhetoric_commitment"].mean()), 2),
        "std_rhetoric": round(float(sd_df["rhetoric_commitment"].std()), 2),
        "mean_capex_share_pct": round(float(sd_df["green_capex_share"].mean()), 2),
        "mean_say_do_gap": round(float(sd_df["say_do_gap"].mean()), 4),
        "std_say_do_gap": round(float(sd_df["say_do_gap"].std()), 4),
        "lead4_rhetoric_beta": round(float(sd_res.params[1]), 4),
        "lead4_rhetoric_se": round(float(sd_res.bse[1]), 4),
        "lead4_rhetoric_p": round(float(sd_res.pvalues[1]), 4),
        "lead4_r2": round(float(sd_res.rsquared), 4),
    }
    return f3, f5


def compute_validation_audit(df: pd.DataFrame) -> dict[str, Any]:
    """Convergent/divergent correlation matrix, SBTi external benchmark & regional bias audit."""
    corr_cols = [
        "log_bio_intensity",
        "disclosed_e_score",
        "gw_wedge",
        "data_opacity",
        "contagion_weight",
        "eco_tech_eff",
        "market_credit_spread_bps",
        "cost_of_debt",
        "tail_risk_var",
        "sbti_validated",
    ]
    corr_mat = df[corr_cols].corr().round(4).to_dict()

    coverage_by_region = {}
    for reg, grp in df.groupby("region_group"):
        coverage_by_region[str(reg)] = {
            "n_firm_years": int(len(grp)),
            "n_firms": int(grp["ultimate_parent_lei"].nunique()),
            "pct_satellite_verified": round(100.0 * float((grp["is_imputed"] == 0).mean()), 1),
            "pct_bayesian_imputed": round(100.0 * float((grp["is_imputed"] == 1).mean()), 1),
            "mean_post_sd": round(float(grp["log_co2e_post_sd"].mean()), 4),
            "mean_gw_wedge": round(float(grp["gw_wedge"].mean()), 4),
            "mean_mkt_spread_bps": round(float(grp["market_credit_spread_bps"].mean()), 2),
            "mean_cost_of_debt_bps": round(float(grp["cost_of_debt"].mean()), 2),
        }

    sbti_audit = {}
    for flag, lbl in [(1, "SBTi Validated"), (0, "Non-SBTi")]:
        grp = df[df["sbti_validated"] == flag]
        sbti_audit[lbl] = {
            "n_firm_years": int(len(grp)),
            "mean_log_bio_intensity": round(float(grp["log_bio_intensity"].mean()), 3),
            "mean_disclosed_e": round(float(grp["disclosed_e_score"].mean()), 2),
            "mean_gw_wedge": round(float(grp["gw_wedge"].mean()), 3),
            "mean_mkt_spread_bps": round(float(grp["market_credit_spread_bps"].mean()), 2),
        }

    coverage_by_sector = []
    for sec, grp in df.groupby("mrio_sector"):
        coverage_by_sector.append({
            "sector": str(sec),
            "n_firm_years": int(len(grp)),
            "pct_verified": round(100.0 * float((grp["is_imputed"] == 0).mean()), 1),
            "mean_gw_wedge": round(float(grp["gw_wedge"].mean()), 4),
            "mean_eco_tech_eff": round(float(grp["eco_tech_eff"].mean()), 4),
            "mean_contagion_weight": round(float(grp["contagion_weight"].mean()), 4),
        })

    return {
        "n_total_firm_years": int(len(df)),
        "n_unique_firms": int(df["ultimate_parent_lei"].nunique()),
        "years": sorted([int(y) for y in df["year"].unique()]),
        "correlation_matrix": corr_mat,
        "coverage_by_region": coverage_by_region,
        "sbti_registry_audit": sbti_audit,
        "coverage_by_sector": coverage_by_sector,
    }


def write_robustness_latex(iv_out: dict[str, Any], oster_out: dict[str, Any], dml_out: dict[str, Any], multi_out: dict[str, Any], f5: dict[str, Any]) -> None:
    tex = rf"""\begin{{tabular}}{{lcccc}}
\toprule
Identification / Robustness Estimator & Point Estimate & Std. Error & Key Diagnostic & Observations \\
\midrule
32-Spec Multiverse (Median $\hat{{\beta}}_{{\Delta_{{GW}}}}$) & {multi_out['median_beta']:.3f} & --- & {multi_out['share_significant_10pct']:.1f}\% sig. ($p<0.10$) & {multi_out['specs'][0]['n_obs']} \\
2SLS Instrumental Variables (Peer Wedge $\times$ Shock) & {iv_out['beta_iv']:.3f} & ({iv_out['se_iv']:.3f}) & First-Stage $F = {iv_out['first_stage_f']:.2f}$ & {iv_out['n_obs']} \\
Cross-Fitted Double ML (5-Fold RF + Ridge) & {dml_out['theta_dml']:.3f} & ({dml_out['se_dml']:.3f}) & $t = {dml_out['t_stat_dml']:.2f}$ & {iv_out['n_obs']} \\
Oster (2019) Bias-Adjusted Bound ($\delta = 1$) & {oster_out['beta_star_delta_1']:.3f} & --- & $\delta_{{\beta=0}} = {oster_out['delta_for_zero']:.2f}$ & {iv_out['n_obs']} \\
Say-Do 4-Quarter CapEx Reallocation ($\hat{{\beta}}_{{\text{{Rhetoric}}}}$) & {f5['lead4_rhetoric_beta']:.3f} & ({f5['lead4_rhetoric_se']:.3f}) & $R^2 = {f5['lead4_r2']:.3f}$ & {f5['n_quarterly_obs']} qtrs \\
\bottomrule
\end{{tabular}}
"""
    with open(TAB_DIR / "table_robustness_validation.tex", "w", encoding="utf-8") as f:
        f.write(tex)


def main() -> None:
    df = load_panel()
    print(f"[Stage 4] Loaded scaled final panel: {len(df)} firm-years across {df['ultimate_parent_lei'].nunique()} parent LEIs.")

    multi_out = compute_32_spec_multiverse(df, "market_credit_spread_bps")
    iv_out, oster_out = compute_iv_and_oster(df, "market_credit_spread_bps")
    dml_out = compute_dml(df, "market_credit_spread_bps")
    f3_out, f5_out = compute_tailrisk_and_saydo(df)
    audit_out = compute_validation_audit(df)

    s1 = json.loads((VAL_DIR / "stage1_linkage_audit.json").read_text(encoding="utf-8")) if (VAL_DIR / "stage1_linkage_audit.json").exists() else {}
    s2 = json.loads((VAL_DIR / "r_stage2_diagnostics.json").read_text(encoding="utf-8")) if (VAL_DIR / "r_stage2_diagnostics.json").exists() else {}
    s3_df = pd.read_csv(VAL_DIR / "stata_stage3_results.csv") if (VAL_DIR / "stata_stage3_results.csv").exists() else pd.DataFrame()
    s3 = dict(zip(s3_df["metric"], s3_df["value"])) if not s3_df.empty else {}
    ev_df = pd.read_csv(VAL_DIR / "stata_event_study.csv") if (VAL_DIR / "stata_event_study.csv").exists() else pd.DataFrame()
    event_study = ev_df.to_dict("records") if not ev_df.empty else []

    report = {
        "stage1_linkage": s1,
        "stage2_r_bayesian": s2,
        "stage3_stata": s3,
        "event_study": event_study,
        "framework3_tail_risk": f3_out,
        "framework5_say_do_gap": f5_out,
        "multiverse_32_specs": multi_out,
        "iv_2sls": iv_out,
        "oster_2019": oster_out,
        "double_ml": dml_out,
        "validation_audit": audit_out,
    }

    with open(VAL_DIR / "validation_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)

    write_robustness_latex(iv_out, oster_out, dml_out, multi_out, f5_out)

    md_lines = [
        "# GG-ESG Scaled Empirical Validation & Causal Robustness Report",
        "",
        f"- **Panel Dimensions:** {audit_out['n_total_firm_years']} firm-years across {audit_out['n_unique_firms']} GLEIF ultimate parents ({min(audit_out['years'])}–{max(audit_out['years'])})",
        f"- **32-Spec Multiverse (Market Spreads):** Median beta = {multi_out['median_beta']:.3f} bps ({multi_out['share_significant_10pct']:.1f}% sig at 10%)",
        f"- **2SLS IV:** beta = {iv_out['beta_iv']:.3f} (SE = {iv_out['se_iv']:.3f}, First-Stage F = {iv_out['first_stage_f']:.2f})",
        f"- **Cross-Fitted DML:** theta = {dml_out['theta_dml']:.3f} (SE = {dml_out['se_dml']:.3f}, p = {dml_out['p_value_dml']:.4f})",
        f"- **Oster (2019) Bounds:** delta = {oster_out['delta_for_zero']:.3f}, beta* = {oster_out['beta_star_delta_1']:.3f}",
        f"- **Framework 3 Tail-Risk Compression (Shock Regime):** {f3_out['shock_var_compression_pct']:.3f} pp VaR difference; {f3_out['shock_mkt_spread_high_eff'] - f3_out['shock_mkt_spread_low_eff']:.2f} bps market spread delta",
        f"- **Framework 5 Say-Do 4Q Lead:** beta = {f5_out['lead4_rhetoric_beta']:.4f} (SE = {f5_out['lead4_rhetoric_se']:.4f})",
    ]
    with open(VAL_DIR / "validation_report.md", "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines) + "\n")

    print("[Stage 4] Scaled validation & causal robustness suite complete.")


if __name__ == "__main__":
    main()
