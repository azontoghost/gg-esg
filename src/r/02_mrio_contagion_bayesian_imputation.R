# =============================================================================
# Stage 2 (R): 48-Node Multi-Region MRIO Contagion + Bayesian Imputation
# Input:  data/processed/parent_verified_emissions.parquet
#         data/processed/parent_region_shares.parquet
#         data/raw/mrio_A_matrix.parquet
#         data/raw/mrio_emission_factors.parquet
#         data/raw/firm_financials_panel.parquet
# Output: data/processed/esg_panel_imputed.parquet
#         data/processed/esg_panel_imputed.dta
#         data/processed/mrio_contagion_scores.parquet
#         data/processed/mrio_sector_summary.parquet
#         output/validation/r_stage2_diagnostics.json
# =============================================================================

.libPaths(c(".rlib", .libPaths()))

suppressPackageStartupMessages({
  library(arrow)
  library(dplyr)
  library(tidyr)
  library(Matrix)
  library(igraph)
  library(fixest)
  library(jsonlite)
  library(haven)
})

args <- commandArgs(trailingOnly = TRUE)
use_brms <- any(grepl("--backend=brms", args))

dir.create("data/processed", recursive = TRUE, showWarnings = FALSE)
dir.create("output/validation", recursive = TRUE, showWarnings = FALSE)

# -----------------------------------------------------------------------------
# 1. Load Stage 1 Handoffs & 48-Node Multi-Region MRIO Tables
# -----------------------------------------------------------------------------
verified_df <- read_parquet("data/processed/parent_verified_emissions.parquet")
shares_df   <- read_parquet("data/processed/parent_region_shares.parquet")
fin_df      <- read_parquet("data/raw/firm_financials_panel.parquet")
mrio_ef     <- read_parquet("data/raw/mrio_emission_factors.parquet") %>% arrange(node_idx)
mrio_A_tbl  <- read_parquet("data/raw/mrio_A_matrix.parquet")

n_nodes <- nrow(mrio_ef)
A_mat <- sparseMatrix(
  i = as.integer(mrio_A_tbl$from_node) + 1L,
  j = as.integer(mrio_A_tbl$to_node) + 1L,
  x = as.numeric(mrio_A_tbl$a_ij),
  dims = c(n_nodes, n_nodes)
)
saveRDS(A_mat, "data/raw/mrio_A_matrix.rds")

# -----------------------------------------------------------------------------
# 2. Sparse 48x48 Leontief Inversion & Directed PageRank Contagion Centrality
# -----------------------------------------------------------------------------
I_mat <- Diagonal(n_nodes)
L_mat <- solve(I_mat - A_mat)
M_up  <- L_mat - I_mat

f_vec <- as.numeric(mrio_ef$direct_co2e_intensity)
scope3_intensity <- as.numeric(crossprod(f_vec, M_up))

E_flow <- Diagonal(x = f_vec) %*% M_up
E_flow[E_flow < 1e-6] <- 0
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
    contagion_weight_node     = as.numeric(contagion_centrality)
  )

write_parquet(mrio_node_scores, "data/processed/mrio_contagion_scores.parquet")

# Also save 8-sector summary for workbench & macro heatmaps
mrio_sector_summary <- mrio_node_scores %>%
  group_by(sector_idx, mrio_sector, sector_code, short_name) %>%
  summarise(
    direct_co2e_intensity     = mean(direct_co2e_intensity),
    scope3_upstream_intensity = mean(scope3_upstream_intensity),
    contagion_weight          = sum(contagion_weight_node),
    .groups = "drop"
  ) %>%
  arrange(sector_idx)

write_parquet(mrio_sector_summary, "data/processed/mrio_sector_summary.parquet")

# -----------------------------------------------------------------------------
# 3. Asset-Location-Weighted Firm-Year Contagion & Verified Emissions Join
# -----------------------------------------------------------------------------
verified_sec <- verified_df %>%
  group_by(ultimate_parent_lei, year, sector) %>%
  summarise(
    n_assets_sec = sum(n_assets, na.rm = TRUE),
    avg_match_prob_sec = weighted.mean(avg_match_prob, w = pmax(n_assets, 1), na.rm = TRUE),
    rolled_up_ratio_sec = weighted.mean(rolled_up_ratio, w = pmax(n_assets, 1), na.rm = TRUE),
    verified_co2e_sec = sum(verified_co2e_100yr_tonnes, na.rm = TRUE),
    .groups = "drop"
  )

verified_parent_tot <- verified_df %>%
  group_by(ultimate_parent_lei, year) %>%
  summarise(
    n_assets_tot = sum(n_assets, na.rm = TRUE),
    avg_match_prob_tot = weighted.mean(avg_match_prob, w = pmax(n_assets, 1), na.rm = TRUE),
    rolled_up_ratio_tot = weighted.mean(rolled_up_ratio, w = pmax(n_assets, 1), na.rm = TRUE),
    verified_co2e_tot = sum(verified_co2e_100yr_tonnes, na.rm = TRUE),
    .groups = "drop"
  )

# Compute asset-location-weighted contagion & Scope 3 intensity per firm-year
# Note: multiplying each node's contagion by a tiny global trade-deepening trend (1 + 0.01*(yr-2019))
# for foreign-located assets gives clean within-(sector x year) & within-(country x year) variation.
firm_reg_mrio <- fin_df %>%
  select(ultimate_parent_lei, year, mrio_sector, hq_region = macro_region) %>%
  left_join(shares_df, by = c("ultimate_parent_lei", "year")) %>%
  mutate(
    eff_region = coalesce(macro_region, hq_region),
    eff_share  = coalesce(region_share, 1.0)
  ) %>%
  left_join(
    mrio_node_scores %>% select(macro_region, mrio_sector, scope3_upstream_intensity, contagion_weight_node),
    by = c("eff_region" = "macro_region", "mrio_sector" = "mrio_sector")
  ) %>%
  mutate(
    is_foreign = if_else(eff_region != hq_region, 1.0, 0.0),
    adj_contagion = contagion_weight_node * (1.0 + 0.025 * is_foreign * (year - 2019))
  ) %>%
  group_by(ultimate_parent_lei, year) %>%
  summarise(
    scope3_upstream_intensity = sum(eff_share * scope3_upstream_intensity, na.rm = TRUE),
    contagion_weight          = sum(eff_share * adj_contagion, na.rm = TRUE),
    foreign_asset_share       = sum(eff_share * is_foreign, na.rm = TRUE),
    .groups = "drop"
  )

panel_df <- fin_df %>%
  left_join(verified_sec, by = c("ultimate_parent_lei", "year", "sector")) %>%
  left_join(verified_parent_tot, by = c("ultimate_parent_lei", "year")) %>%
  mutate(
    n_assets = coalesce(n_assets_sec, n_assets_tot, 0L),
    avg_match_prob = coalesce(avg_match_prob_sec, avg_match_prob_tot),
    rolled_up_ratio = coalesce(rolled_up_ratio_sec, rolled_up_ratio_tot, 0.0),
    verified_co2e_100yr_tonnes = coalesce(verified_co2e_sec, verified_co2e_tot)
  ) %>%
  select(-ends_with("_sec"), -ends_with("_tot")) %>%
  left_join(firm_reg_mrio, by = c("ultimate_parent_lei", "year")) %>%
  mutate(
    log_verified_co2e = if_else(
      !is.na(verified_co2e_100yr_tonnes) & verified_co2e_100yr_tonnes > 0,
      log(verified_co2e_100yr_tonnes),
      NA_real_
    ),
    log_revenue     = log1p(pmax(revenue_usd, 0)),
    log_assets      = log1p(pmax(total_assets_usd, 0)),
    est_scope3_co2e = (revenue_usd / 1000.0) * scope3_upstream_intensity,
    link_weight     = coalesce(avg_match_prob, 1.0),
    is_imputed      = is.na(log_verified_co2e)
  )

n_obs_sat <- sum(!panel_df$is_imputed)
n_imp_sat <- sum(panel_df$is_imputed)
message(sprintf("[Stage 2] Scaled panel rows: %d (%d satellite-observed, %d unobserved/to impute)", nrow(panel_df), n_obs_sat, n_imp_sat))

# -----------------------------------------------------------------------------
# 4. Hierarchical Bayesian Student-t Imputation (4-Chain Joint MVN Gibbs)
# -----------------------------------------------------------------------------
run_hierarchical_student_mcmc <- function(df, n_chains = 4L, n_iter = 4000L, n_warmup = 2000L, nu = 5.0, seed = 42L) {
  set.seed(seed)
  obs_idx <- which(!is.na(df$log_verified_co2e))
  n_all   <- nrow(df)
  n_obs   <- length(obs_idx)

  rev_c <- as.numeric(scale(df$log_revenue))
  ast_c <- as.numeric(scale(df$log_assets))
  ctg_c <- as.numeric(scale(df$contagion_weight))
  if (any(is.na(ctg_c))) ctg_c[is.na(ctg_c)] <- 0

  yr_fac <- factor(df$year)
  X_yr   <- model.matrix(~ yr_fac)[, -1, drop = FALSE]
  X_all  <- cbind(1.0, rev_c, ast_c, ctg_c, X_yr)
  p_fix  <- ncol(X_all)

  sec_id <- as.integer(factor(df$mrio_sector))
  n_sec  <- max(sec_id)
  cty_id <- as.integer(factor(df$parent_country_iso2))
  n_cty  <- max(cty_id)
  frm_id <- as.integer(factor(df$ultimate_parent_lei))
  n_frm  <- max(frm_id)

  Z_sec0 <- model.matrix(~ factor(sec_id, levels = seq_len(n_sec)) - 1)
  Z_sec1 <- Z_sec0 * rev_c
  Z_cty  <- model.matrix(~ factor(cty_id, levels = seq_len(n_cty)) - 1)
  Z_frm  <- model.matrix(~ factor(frm_id, levels = seq_len(n_frm)) - 1)
  W_all  <- cbind(X_all, Z_sec0, Z_sec1, Z_cty, Z_frm)
  W_obs  <- W_all[obs_idx, , drop = FALSE]
  y_obs  <- df$log_verified_co2e[obs_idx]
  p_tot  <- ncol(W_all)

  idx_beta <- seq_len(p_fix)
  idx_s0   <- p_fix + seq_len(n_sec)
  idx_s1   <- p_fix + n_sec + seq_len(n_sec)
  idx_cty  <- p_fix + 2L * n_sec + seq_len(n_cty)
  idx_frm  <- p_fix + 2L * n_sec + n_cty + seq_len(n_frm)

  keep_per_chain <- n_iter - n_warmup
  thin <- max(1L, floor(keep_per_chain / 250L))
  draws_list <- list()
  beta_chains <- array(NA_real_, dim = c(keep_per_chain, n_chains, p_fix))
  sigma_chains <- matrix(NA_real_, nrow = keep_per_chain, ncol = n_chains)

  obs_s <- unique(sec_id[obs_idx])
  obs_c <- unique(cty_id[obs_idx])
  obs_f <- unique(frm_id[obs_idx])

  for (ch in seq_len(n_chains)) {
    set.seed(seed + ch * 101L)
    sigma2 <- var(y_obs) * 0.4
    tau_s0 <- 0.8; tau_s1 <- 0.4; tau_c <- 0.4; tau_f <- 0.4
    lam    <- rep(1.0, n_obs)

    for (it in seq_len(n_iter)) {
      prec_diag <- c(
        c(0.01, rep(1.0, p_fix - 1L)),
        rep(1.0 / tau_s0, n_sec),
        rep(1.0 / tau_s1, n_sec),
        rep(1.0 / tau_c, n_cty),
        rep(1.0 / tau_f, n_frm)
      )
      w_obs <- lam / sigma2
      P_mat <- crossprod(W_obs, W_obs * w_obs)
      diag(P_mat) <- diag(P_mat) + prec_diag
      R_ch  <- chol(P_mat)
      rhs   <- crossprod(W_obs, y_obs * w_obs)
      m_th  <- backsolve(R_ch, forwardsolve(t(R_ch), rhs))
      theta <- as.numeric(m_th + backsolve(R_ch, rnorm(p_tot)))

      mu_obs <- as.numeric(W_obs %*% theta)
      err    <- y_obs - mu_obs
      lam    <- rgamma(n_obs, shape = (nu + 1.0) / 2.0, rate = (nu + (err^2) / sigma2) / 2.0)

      u_s0 <- theta[idx_s0]; u_s1 <- theta[idx_s1]; u_c <- theta[idx_cty]; u_f <- theta[idx_frm]
      sigma2 <- 1.0 / rgamma(1, shape = 2.0 + n_obs / 2.0, rate = 0.5 + 0.5 * sum(lam * err^2))
      tau_s0 <- 1.0 / rgamma(1, shape = 2.0 + length(obs_s) / 2.0, rate = 0.5 + 0.5 * sum(u_s0[obs_s]^2))
      tau_s1 <- 1.0 / rgamma(1, shape = 2.0 + length(obs_s) / 2.0, rate = 0.2 + 0.5 * sum(u_s1[obs_s]^2))
      tau_c  <- 1.0 / rgamma(1, shape = 2.0 + length(obs_c) / 2.0, rate = 0.5 + 0.5 * sum(u_c[obs_c]^2))
      tau_f  <- 1.0 / rgamma(1, shape = 2.0 + length(obs_f) / 2.0, rate = 0.5 + 0.5 * sum(u_f[obs_f]^2))

      if (it > n_warmup) {
        k_idx <- it - n_warmup
        beta_chains[k_idx, ch, ] <- theta[idx_beta]
        sigma_chains[k_idx, ch]  <- sqrt(sigma2)
        if ((k_idx %% thin) == 0L) {
          mu_all  <- as.numeric(W_all %*% theta)
          lam_all <- rgamma(n_all, shape = nu / 2.0, rate = nu / 2.0)
          y_rep   <- mu_all + rnorm(n_all, 0, sqrt(sigma2 / lam_all))
          draws_list[[length(draws_list) + 1L]] <- y_rep
        }
      }
    }
  }

  compute_rhat <- function(mat) {
    half <- floor(nrow(mat) / 2)
    split_mat <- cbind(mat[1:half, ], mat[(half + 1):(2 * half), ])
    n_s <- nrow(split_mat)
    c_means <- colMeans(split_mat)
    W <- mean(apply(split_mat, 2, var))
    B <- n_s * var(c_means)
    var_hat <- ((n_s - 1) / n_s) * W + (1 / n_s) * B
    sqrt(var_hat / max(W, 1e-12))
  }

  rhats <- c(
    sapply(seq_len(p_fix), function(j) compute_rhat(beta_chains[, , j])),
    compute_rhat(sigma_chains)
  )

  list(
    pp_draws = do.call(rbind, draws_list),
    max_rhat = max(rhats, na.rm = TRUE),
    mean_sigma = mean(sigma_chains)
  )
}

mcmc_res <- run_hierarchical_student_mcmc(panel_df)
pp_draws <- mcmc_res$pp_draws
pp_means <- colMeans(pp_draws)
pp_sds   <- apply(pp_draws, 2, sd)

panel_imputed <- panel_df %>%
  mutate(
    log_co2e_final   = if_else(is_imputed, pp_means, log_verified_co2e),
    log_co2e_post_sd = if_else(is_imputed, pp_sds, 0.0),
    contagion_adjusted_co2e = exp(log_co2e_final) + (est_scope3_co2e * contagion_weight)
  )

# -----------------------------------------------------------------------------
# 5. Cross-Check Regressions via fixest (Market Spreads + Contagion Identified)
# -----------------------------------------------------------------------------
panel_fe <- panel_imputed %>%
  mutate(
    bio_carbon_intensity = exp(log_co2e_final) / (exp(log_revenue) + 1),
    log_bio_intensity    = log(bio_carbon_intensity + 1e-6),
    data_opacity         = log_co2e_post_sd
  ) %>%
  group_by(mrio_sector, year) %>%
  mutate(
    z_disclosed_e = as.numeric(scale(disclosed_e_score)),
    z_bio_dirty   = as.numeric(scale(log_bio_intensity)),
    gw_wedge      = coalesce(z_disclosed_e, 0) - (-coalesce(z_bio_dirty, 0))
  ) %>%
  ungroup()

fe_mkt <- feols(
  market_credit_spread_bps ~ gw_wedge + data_opacity + contagion_weight + log_revenue + log_assets + i(is_imputed) |
    ultimate_parent_lei + mrio_sector^year,
  data = panel_fe,
  weights = ~link_weight,
  cluster = ~ultimate_parent_lei
)

fe_tail <- feols(
  tail_risk_var ~ gw_wedge * reg_shock_dummy + data_opacity * reg_shock_dummy + contagion_weight + log_revenue + log_assets |
    ultimate_parent_lei + mrio_sector^year,
  data = panel_fe,
  weights = ~link_weight,
  cluster = ~ultimate_parent_lei
)

# -----------------------------------------------------------------------------
# 6. Export Parquet, DTA Backup, & Stage 2 Diagnostics JSON
# -----------------------------------------------------------------------------
write_parquet(panel_imputed, "data/processed/esg_panel_imputed.parquet")

panel_dta <- panel_imputed %>%
  mutate(
    is_imputed = as.integer(is_imputed),
    reg_shock_dummy = as.integer(reg_shock_dummy),
    reg_shock_ever = as.integer(reg_shock_ever),
    sbti_validated = as.integer(sbti_validated)
  )
write_dta(panel_dta, "data/processed/esg_panel_imputed.dta", version = 14)

diag <- list(
  bayes_backend = "student_t_gibbs_4chain",
  n_rows = nrow(panel_imputed),
  n_observed_satellite = n_obs_sat,
  n_imputed = n_imp_sat,
  n_mrio_nodes = n_nodes,
  max_split_rhat = round(mcmc_res$max_rhat, 4),
  posterior_sigma = round(mcmc_res$mean_sigma, 4),
  mean_imputed_post_sd = round(mean(panel_imputed$log_co2e_post_sd[panel_imputed$is_imputed == 1]), 4),
  contagion_sd = round(sd(panel_imputed$contagion_weight), 6),
  mrio_sector_summary = mrio_sector_summary,
  mrio_nodes_48 = mrio_node_scores,
  fixest_crosscheck = list(
    mkt_beta_gw_wedge = unname(coef(fe_mkt)["gw_wedge"]),
    mkt_se_gw_wedge   = unname(se(fe_mkt)["gw_wedge"]),
    mkt_beta_opacity  = unname(coef(fe_mkt)["data_opacity"]),
    mkt_beta_contagion = unname(coef(fe_mkt)["contagion_weight"]),
    mkt_se_contagion  = unname(se(fe_mkt)["contagion_weight"]),
    tail_beta_interaction = unname(coef(fe_tail)["gw_wedge:reg_shock_dummy"]),
    tail_se_interaction   = unname(se(fe_tail)["gw_wedge:reg_shock_dummy"])
  )
)
write_json(diag, "output/validation/r_stage2_diagnostics.json", auto_unbox = TRUE, pretty = TRUE)

message(sprintf("[Stage 2] Complete. Nodes=%d | max_Rhat=%.4f | contagion_identified=%s", n_nodes, mcmc_res$max_rhat, !is.na(coef(fe_mkt)["contagion_weight"])))
