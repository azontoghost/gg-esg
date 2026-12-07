# Global Ground-Truth ESG (GG-ESG) Suite

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24925570.svg)](https://doi.org/10.5281/zenodo.24925570)

**Repository:** [https://github.com/azontoghost/gg-esg](https://github.com/azontoghost/gg-esg)  
**Zenodo Archive (v1.0.0):** [https://doi.org/10.5281/zenodo.24925570](https://doi.org/10.5281/zenodo.24925570) (Concept DOI: [10.5281/zenodo.24925569](https://doi.org/10.5281/zenodo.24925569))  
**Target Venue:** *One Earth* (Cell Press — Original Research Article)

Open-access, reproducible polyglot (**Python + R + Stata**) empirical databank, econometric pipeline, interactive research workbench, and publication figure generator built around five frontier ESG modeling paradigms targeting *One Earth* (Cell Press):

1. **Biophysical Ground-Truth ESG & The Greenwashing Wedge ($\Delta_{\mathrm{GW}}$)** — linking 5,339 Climate TRACE v6 physical facilities to 2,522 GLEIF Level 1 / 2,389 Level 2 legal entity trees via DuckDB and Splink 5 probabilistic record linkage across 94 resolved global corporations (564 firm-years, conservation error $= 1.48 \times 10^{-16}$).
2. **Regionalized Supply-Chain ESG Contagion (Network Double Materiality)** — solving a 48-node (6 macro-regions $\times$ 8 ISIC sectors) sparse Leontief inverse matrix and asset-location-weighted directed PageRank contagion centrality in R (`Matrix` + `igraph`).
3. **State-Dependent Tail-Risk Insurance** — testing market credit spread pricing and 95% Value-at-Risk across tranquil vs. regulatory shock regimes alongside a Stata `reghdfe` dynamic event study.
4. **Eco-Social Stochastic Frontier & Cost-of-Capital Feedback** — estimating Battese–Coelli (1995) truncated-normal technical efficiency in Stata (`sfpanel`) against Merton (1974) structural credit spreads alongside 4-chain hierarchical Student-$t$ Bayesian missingness imputation ($\max \hat{R} = 1.0015$).
5. **High-Frequency Say-Do Gap Dynamics** — tracking 2,256 quarterly SEC EDGAR/TCFD sustainability discourse observations (2019Q1–2024Q4) against 4-quarter-ahead capital expenditure reallocation.

## Project Structure

- `config/params.yaml` — Scaled 96-firm global equity universe (12 per sector across 8 ISIC/MRIO sectors; 6 macro-regions), linkage thresholds, and MCMC hyperparameters.
- `src/python/` — Stage 0 open-access harvester (GLEIF, Climate TRACE, SEC EDGAR, Yahoo Finance), Stage 1 DuckDB + Splink 5 entity resolution, Stage 4 causal multiverse/IV/DML/SBTi validation, Stage 5 workbench exporter, and Stage 6 Equal Earth 300 DPI *One Earth* Graphical Abstract + 5 figure generator.
- `src/r/` — Stage 2 48-node sparse MRIO Leontief inversion, PageRank contagion centrality, 4-chain hierarchical Student-$t$ Gibbs imputation, and `fixest` cross-checks.
- `src/stata/` — Stage 3 `reghdfe` high-dimensional fixed-effects, dynamic event study, and `sfpanel` BC95 eco-social stochastic frontier estimation.
- `workbench/` — Code-split, light-first React + TypeScript empirical explorer featuring Referees/Exec mode switching, EU CBAM basket exposure simulation, facility OpenStreetMap verification links, Zero-Friction Data Access Snippets (DuckDB, R, Stata, BibTeX), and embedded manuscript dossier preview.
- `paper/` — *One Earth* manuscript, cover letter, and BibTeX references (`one_earth_manuscript.pdf`, `one_earth_cover_letter.pdf`).
- `tests/` — Automated `pytest` suite verifying data schemas, accounting conservation, 48-node MRIO variation, Bayesian uncertainty invariants, workbench code-splitting, compiled PDFs, and repository hygiene.
- `.github/workflows/` — Quarterly automated verification CI workflow (`ci_refresh.yml`).

## Quick Execution

```powershell
# Re-run full pipeline from cached raw data (or omit -SkipHarvest to re-query APIs)
.\run_all.ps1 -SkipHarvest

# Run automated invariant checks
.\.venv\Scripts\python.exe -m pytest -v tests\test_pipeline_invariants.py
```

## Author & Citation

- **Samuel Asumadu Sarkodie** (Corresponding Author & Lead Contact, Independent Researcher) — [asumadusarkodiesamuel@yahoo.com](mailto:asumadusarkodiesamuel@yahoo.com) · ORCID: [0000-0001-5035-5983](https://orcid.org/0000-0001-5035-5983)

```bibtex
@software{sarkodie_2026_24925570,
  author       = {Sarkodie, Samuel Asumadu},
  title        = {Global Ground-Truth ESG (GG-ESG): Open-Access Polyglot Econometric Suite and Research Workbench},
  month        = dec,
  year         = 2026,
  publisher    = {Zenodo},
  version      = {v1.0.0},
  doi          = {10.5281/zenodo.24925570},
  url          = {https://doi.org/10.5281/zenodo.24925570}
}
```
