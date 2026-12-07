# GG-ESG Reproducible Polyglot Pipeline Orchestrator
PYTHON := .venv/Scripts/python.exe
RSCRIPT := Rscript
STATA := StataMP-64.exe

.PHONY: all harvest link impute stata validate workbench figures test clean

all: harvest link impute stata validate export_wb figures test

harvest:
	$(PYTHON) -u src/python/00_harvest_real_pilot.py

link:
	$(PYTHON) -u src/python/01_link_climatetrace_gleif.py

impute:
	$(RSCRIPT) src/r/02_mrio_contagion_bayesian_imputation.R

stata:
	$(STATA) /e do src/stata/03_esg_wedge_and_frontier.do
	$(PYTHON) -c "import pandas as pd; pd.read_stata('data/processed/gg_esg_final_panel.dta').to_parquet('data/processed/gg_esg_final_panel.parquet', index=False)"

validate:
	$(PYTHON) -u src/python/04_saydo_nlp_and_tailrisk.py

export_wb:
	$(PYTHON) -u src/python/05_export_workbench_json.py

figures:
	$(PYTHON) -u src/python/06_generate_figures.py

workbench: export_wb
	cd workbench && npm run lint && npm run build

test:
	$(PYTHON) -m pytest -v tests/test_pipeline_invariants.py

clean:
	rm -rf data/processed/* output/tables/* output/figures/* output/validation/*
