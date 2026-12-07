# GG-ESG Full End-to-End Windows PowerShell Orchestrator
param(
    [switch]$SkipHarvest
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root

$Py = Join-Path $Root ".venv\Scripts\python.exe"
$Rscript = (Get-ChildItem "C:\Program Files\R\R-*\bin\Rscript.exe" | Sort-Object FullName -Descending | Select-Object -First 1).FullName
$Stata = "C:\Program Files\Stata17\StataMP-64.exe"

if (-not $SkipHarvest) {
    Write-Host "=== Stage 0: Open-Access Pilot Harvest ===" -ForegroundColor Cyan
    & $Py -u src\python\00_harvest_real_pilot.py
}

Write-Host "=== Stage 1: Python DuckDB + Splink 5 Entity Resolution ===" -ForegroundColor Cyan
& $Py -u src\python\01_link_climatetrace_gleif.py

Write-Host "=== Stage 2: R MRIO Contagion & Hierarchical Bayesian Imputation ===" -ForegroundColor Cyan
& $Rscript src\r\02_mrio_contagion_bayesian_imputation.R

Write-Host "=== Stage 3: Stata/MP 17 Econometric Wedge & Stochastic Frontier ===" -ForegroundColor Cyan
$proc = Start-Process -FilePath $Stata -ArgumentList '/e do "src\stata\03_esg_wedge_and_frontier.do"' -PassThru
$proc.WaitForExit(120000) | Out-Null
& $Py -c "import pandas as pd; pd.read_stata('data/processed/gg_esg_final_panel.dta').to_parquet('data/processed/gg_esg_final_panel.parquet', index=False)"

Write-Host "=== Stage 4: Causal Robustness & Validation Suite ===" -ForegroundColor Cyan
& $Py -u src\python\04_saydo_nlp_and_tailrisk.py

Write-Host "=== Stage 5: Workbench Dataset Export & Vite Build ===" -ForegroundColor Cyan
& $Py -u src\python\05_export_workbench_json.py
Push-Location (Join-Path $Root "workbench")
npm run lint
npm run build
Pop-Location

Write-Host "=== Stage 6: Publication-Grade 300 DPI Figures ===" -ForegroundColor Cyan
& $Py -u src\python\06_generate_figures.py

Write-Host "=== Stage 7: Automated Invariant Tests ===" -ForegroundColor Cyan
& $Py -m pytest -v tests\test_pipeline_invariants.py
