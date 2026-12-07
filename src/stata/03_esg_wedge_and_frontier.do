* ==============================================================================
* Stage 3 (Stata): Greenwashing Wedge (reghdfe), Dynamic Event Study, and
*                  Eco-Social Stochastic Frontier (sfpanel)
* Input:  data/processed/esg_panel_imputed.dta
* Output: output/tables/table_gw_wedge.tex
*         output/tables/table_sfpanel_frontier.tex
*         output/validation/stata_stage3_results.csv
*         output/validation/stata_event_study.csv
*         data/processed/gg_esg_final_panel.dta
* ==============================================================================

clear all
set more off
cap mkdir "output"
cap mkdir "output/tables"
cap mkdir "output/validation"

use "data/processed/esg_panel_imputed.dta", clear

sysdir set PLUS ".statalib"
sysdir set PERSONAL ".statalib"
adopath ++ ".statalib"

encode ultimate_parent_lei, gen(firm_id)
encode mrio_sector, gen(sector_id)
encode parent_country_iso2, gen(country_id)

xtset firm_id year

* Winsorize continuous financial & risk variables at 1% / 99%
foreach v in market_credit_spread_bps cost_of_debt tail_risk_var tail_risk_es log_revenue log_assets log_employees {
    qui _pctile `v', p(1 99)
    local p1 = r(r1)
    local p99 = r(r2)
    qui replace `v' = `p1' if `v' < `p1' & !missing(`v')
    qui replace `v' = `p99' if `v' > `p99' & !missing(`v')
}

* Biophysical Carbon Intensity (tonnes CO2e per USD revenue)
gen double bio_carbon_intensity = exp(log_co2e_final) / (exp(log_revenue) + 1)
gen double log_bio_intensity    = ln(bio_carbon_intensity + 1e-6)

* Sector-year standardized Greenwashing Wedge (Delta_GW)
bysort sector_id year: egen z_disclosed_e = std(disclosed_e_score)
bysort sector_id year: egen z_bio_dirty   = std(log_bio_intensity)
replace z_disclosed_e = 0 if missing(z_disclosed_e)
replace z_bio_dirty   = 0 if missing(z_bio_dirty)
gen double z_bio_clean = -z_bio_dirty
gen double gw_wedge    = z_disclosed_e - z_bio_clean

* Explicit data opacity metric from Stage 2 posterior SD
gen double data_opacity = log_co2e_post_sd

* Scale contagion_weight into basis-point interpretable units (per 0.01 centrality unit)
gen double contagion_bps = contagion_weight * 100.0

label var gw_wedge                "Greenwashing Wedge"
label var data_opacity            "Bayesian Emissions Opacity"
label var contagion_bps           "MRIO Supply-Chain Contagion"
label var contagion_weight        "MRIO Supply-Chain Contagion (Raw)"
label var is_imputed              "Imputed Emissions Indicator"
label var reg_shock_dummy         "Regulatory Shock Indicator"

* ------------------------------------------------------------------------------
* 1. Market Credit Spread & Tail-Risk Regressions (reghdfe)
* ------------------------------------------------------------------------------
eststo clear

* Model 1: Market Credit Spread (bps) vs Greenwashing Wedge, Opacity, Contagion
eststo m1_mkt: reghdfe market_credit_spread_bps ///
    gw_wedge data_opacity contagion_bps ///
    log_revenue log_assets i.is_imputed [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

local m1_b_gw = _b[gw_wedge]
local m1_se_gw = _se[gw_wedge]
local m1_b_op = _b[data_opacity]
local m1_se_op = _se[data_opacity]
local m1_b_ctg = _b[contagion_bps]
local m1_se_ctg = _se[contagion_bps]
local m1_n = e(N)
local m1_r2a = e(r2_a)

* Model 2: Asymmetric Downside Tail-Risk (95% VaR) under Regulatory Shock
eststo m2_tail: reghdfe tail_risk_var ///
    c.gw_wedge##i.reg_shock_dummy ///
    c.data_opacity##i.reg_shock_dummy ///
    contagion_bps log_revenue log_assets i.is_imputed [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

local m2_b_int = _b[1.reg_shock_dummy#c.gw_wedge]
local m2_se_int = _se[1.reg_shock_dummy#c.gw_wedge]
local m2_n = e(N)
local m2_r2a = e(r2_a)

* Model 3: High-Confidence Subsample Robustness (Splink match prob >= 0.95)
qui count if link_weight >= 0.95
if r(N) >= 50 {
    eststo m3_strict: reghdfe market_credit_spread_bps ///
        gw_wedge data_opacity contagion_bps ///
        log_revenue log_assets i.is_imputed if link_weight >= 0.95, ///
        absorb(firm_id sector_id#year country_id#year) ///
        vce(cluster firm_id)
}
else {
    eststo m3_strict: reghdfe market_credit_spread_bps ///
        gw_wedge data_opacity contagion_bps ///
        log_revenue log_assets if is_imputed == 0, ///
        absorb(firm_id sector_id#year country_id#year) ///
        vce(cluster firm_id)
}

local m3_b_gw = _b[gw_wedge]
local m3_se_gw = _se[gw_wedge]
local m3_n = e(N)
local m3_r2a = e(r2_a)

esttab m1_mkt m2_tail m3_strict using "output/tables/table_gw_wedge.tex", ///
    replace booktabs label se star(* 0.10 ** 0.05 *** 0.01) ///
    keep(gw_wedge data_opacity contagion_bps 1.reg_shock_dummy#c.gw_wedge log_revenue log_assets) ///
    stats(N r2_a, fmt(%9.0fc %9.3f) labels("Observations" "Adjusted R-squared")) ///
    title("Greenwashing Wedge, Emissions Opacity, Contagion, and Financial Risk")

* ------------------------------------------------------------------------------
* 2. Dynamic Staggered Event Study around 2023 Regulatory Shock (t=-3..+1)
*    Omitted base period: t = -1 (2022)
* ------------------------------------------------------------------------------
gen int rel_t = year - 2023
gen double ev_m4 = (rel_t == -4) * reg_shock_ever
gen double ev_m3 = (rel_t == -3) * reg_shock_ever
gen double ev_m2 = (rel_t == -2) * reg_shock_ever
gen double ev_0  = (rel_t == 0)  * reg_shock_ever
gen double ev_p1 = (rel_t == 1)  * reg_shock_ever

reghdfe tail_risk_var ///
    ev_m4 ev_m3 ev_m2 ev_0 ev_p1 ///
    gw_wedge log_revenue log_assets [aw=link_weight], ///
    absorb(firm_id sector_id#year) ///
    vce(cluster firm_id)

test ev_m4 ev_m3 ev_m2
local pretrend_p = r(p)

file open evf using "output/validation/stata_event_study.csv", write replace
file write evf "rel_t,att,se,pretrend_p" _n
file write evf "-4," (_b[ev_m4]) "," (_se[ev_m4]) ",`pretrend_p'" _n
file write evf "-3," (_b[ev_m3]) "," (_se[ev_m3]) ",`pretrend_p'" _n
file write evf "-2," (_b[ev_m2]) "," (_se[ev_m2]) ",`pretrend_p'" _n
file write evf "-1,0,0,`pretrend_p'" _n
file write evf "0," (_b[ev_0]) "," (_se[ev_0]) ",`pretrend_p'" _n
file write evf "1," (_b[ev_p1]) "," (_se[ev_p1]) ",`pretrend_p'" _n
file close evf

* ------------------------------------------------------------------------------
* 3. Eco-Social Technical Efficiency via Stochastic Frontier Analysis (sfpanel)
* ------------------------------------------------------------------------------
eststo clear

egen double z_contagion = std(contagion_weight)
replace z_contagion = 0 if missing(z_contagion)

local sf_converged = 0
local sf_spec "bc95"

capture noisily {
    eststo sf_bc95: sfpanel log_revenue log_assets log_employees log_co2e_final i.year, ///
        model(bc95) ///
        emean(gw_wedge z_contagion data_opacity, noconstant) ///
        distribution(tnormal) ///
        vce(cluster firm_id) ///
        difficult iterate(120)
    if e(converged) == 1 {
        predict double eco_tech_eff, bc
        local sf_converged = 1
    }
}

if `sf_converged' == 0 {
    eststo clear
    capture noisily {
        eststo sf_bc95: sfpanel log_revenue log_assets log_employees log_co2e_final, ///
            model(bc92) ///
            difficult iterate(120)
        if e(converged) == 1 {
            predict double eco_tech_eff, bc
            local sf_converged = 1
            local sf_spec "bc92"
        }
    }
}

if `sf_converged' == 0 {
    eststo clear
    eststo sf_bc95: frontier log_revenue log_assets log_employees log_co2e_final i.year, ///
        distribution(hnormal) difficult iterate(120)
    predict double eco_tech_eff, te
    local sf_converged = 1
    local sf_spec "frontier_hnormal"
}

label var eco_tech_eff "Eco-Social Technical Efficiency"
local sf_b_co2 = _b[log_co2e_final]
local sf_b_ast = _b[log_assets]
local sf_n     = e(N)

xtile eff_quartile = eco_tech_eff, nq(4)
eststo m4_greenium: reghdfe market_credit_spread_bps ///
    ib1.eff_quartile gw_wedge contagion_bps log_assets [aw=link_weight], ///
    absorb(firm_id sector_id#year country_id#year) ///
    vce(cluster firm_id)

local q4_b = _b[4.eff_quartile]
local q4_se = _se[4.eff_quartile]

esttab sf_bc95 m4_greenium using "output/tables/table_sfpanel_frontier.tex", ///
    replace booktabs label se star(* 0.10 ** 0.05 *** 0.01) ///
    drop(*year*) ///
    stats(N, fmt(%9.0fc) labels("Observations")) ///
    title("Eco-Social Stochastic Frontier and Market Greenium Feedback")

* ------------------------------------------------------------------------------
* 4. Export Stage 3 Summary CSV & Harmonized Final Panel
* ------------------------------------------------------------------------------
file open fh using "output/validation/stata_stage3_results.csv", write replace
file write fh "metric,value" _n
file write fh "m1_b_gw,`m1_b_gw'" _n
file write fh "m1_se_gw,`m1_se_gw'" _n
file write fh "m1_b_op,`m1_b_op'" _n
file write fh "m1_se_op,`m1_se_op'" _n
file write fh "m1_b_ctg,`m1_b_ctg'" _n
file write fh "m1_se_ctg,`m1_se_ctg'" _n
file write fh "m1_n,`m1_n'" _n
file write fh "m1_r2a,`m1_r2a'" _n
file write fh "m2_b_int,`m2_b_int'" _n
file write fh "m2_se_int,`m2_se_int'" _n
file write fh "m2_n,`m2_n'" _n
file write fh "m2_r2a,`m2_r2a'" _n
file write fh "m3_b_gw,`m3_b_gw'" _n
file write fh "m3_se_gw,`m3_se_gw'" _n
file write fh "m3_n,`m3_n'" _n
file write fh "m3_r2a,`m3_r2a'" _n
file write fh "pretrend_p,`pretrend_p'" _n
file write fh "sf_spec,`sf_spec'" _n
file write fh "sf_b_co2,`sf_b_co2'" _n
file write fh "sf_b_ast,`sf_b_ast'" _n
file write fh "sf_n,`sf_n'" _n
file write fh "q4_greenium_b,`q4_b'" _n
file write fh "q4_greenium_se,`q4_se'" _n
file close fh

compress
save "data/processed/gg_esg_final_panel.dta", replace

di as result "Done. Exported tables, event study CSV, summary CSV, and gg_esg_final_panel.dta."
exit, clear
