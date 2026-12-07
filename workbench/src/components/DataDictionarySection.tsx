import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { formatSciCompact, renderHtmlMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord } from '../types/esg';

interface DataDictionarySectionProps {
  panel: EnrichedFirmRecord[];
}

interface VariableSpec {
  name: string;
  stage: 'Stage A · Python' | 'Stage B · R' | 'Stage C · Stata';
  unit: string;
  formula: string;
  winsor: string;
  license: string;
  missingPct: number;
}

export const DataDictionarySection: React.FC<DataDictionarySectionProps> = ({ panel }) => {
  const [query, setQuery] = useState('');
  const imputedPct = useMemo(
    () => (panel.filter((f) => f.isImputed).length / Math.max(1, panel.length)) * 100,
    [panel]
  );

  const catalog = useMemo<VariableSpec[]>(
    () => [
      { name: 'ultimate_parent_lei', stage: 'Stage A · Python', unit: 'ISO 17442 (20-char)', formula: 'GLEIF Level 2 recursive parent consolidation key', winsor: 'None', license: 'CC0 1.0 (GLEIF)', missingPct: 0 },
      { name: 'ultimate_parent_name', stage: 'Stage A · Python', unit: 'UTF-8 String', formula: 'Normalized canonical legal entity name', winsor: 'None', license: 'CC0 1.0 (GLEIF)', missingPct: 0 },
      { name: 'ticker', stage: 'Stage A · Python', unit: 'Exchange Ticker', formula: 'Primary equity market symbol via OpenFIGI crosswalk', winsor: 'None', license: 'MIT / OpenFIGI', missingPct: 0 },
      { name: 'parent_country_iso2', stage: 'Stage A · Python', unit: 'ISO 3166-1 α-2', formula: 'Ultimate parent legal domicile jurisdiction', winsor: 'None', license: 'CC0 1.0', missingPct: 0 },
      { name: 'region_group', stage: 'Stage A · Python', unit: 'Binary Strata', formula: 'Global North vs. Global South audit stratification', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'mrio_sector', stage: 'Stage B · R', unit: 'ISIC / GLORIA Class', formula: '8-sector harmonized multi-regional input-output class', winsor: 'None', license: 'CC-BY 4.0 (GLORIA)', missingPct: 0 },
      { name: 'year', stage: 'Stage A · Python', unit: 'Calendar Year', formula: 'Annual biophysical & financial panel vintage', winsor: '2019–2025', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'n_assets', stage: 'Stage A · Python', unit: 'Count (facilities)', formula: 'Total Climate TRACE physical assets rolled up to parent', winsor: 'None', license: 'CC-BY 4.0 (Climate TRACE)', missingPct: 0 },
      { name: 'avg_match_prob', stage: 'Stage A · Python', unit: 'Probability [0, 1]', formula: 'Fellegi–Sunter posterior match probability (Splink 4)', winsor: 'Cutoff p ≥ 0.75', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'is_imputed', stage: 'Stage B · R', unit: 'Binary {0, 1}', formula: '1 if right-censored satellite footprint imputed via brms', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'log_co2e_final', stage: 'Stage B · R', unit: 'ln(tCO₂e · yr⁻¹)', formula: 'ln(Σ ownership_share × asset_co2e) or Student-t posterior mean', winsor: '1% / 99%', license: 'CC-BY 4.0', missingPct: imputedPct },
      { name: 'log_co2e_post_sd', stage: 'Stage B · R', unit: 'Posterior SD (σ_post)', formula: '0 for verified satellite footprints; MCMC SD for imputed', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'bio_carbon_intensity', stage: 'Stage C · Stata', unit: 'tCO₂e · $M⁻¹ rev', formula: 'exp(log_co2e_final) / revenue_usd_m', winsor: '1% / 99%', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'disclosed_e_score', stage: 'Stage C · Stata', unit: 'Index [0, 100]', formula: 'Composite vendor self-disclosed environmental rating', winsor: 'None', license: 'ODbL / Public Filings', missingPct: 0 },
      { name: 'gw_wedge', stage: 'Stage C · Stata', unit: 'Standardized σ', formula: 'Δ_GW = z(disclosed_e_score) − z(−ln(bio_carbon_intensity))', winsor: '1% / 99%', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'scope3_upstream_intensity', stage: 'Stage B · R', unit: 'tCO₂e · $1k⁻¹', formula: 'Column sum of F · (I − A)⁻¹ excluding direct diagonal', winsor: 'Prune ≥ 1e-6', license: 'CC-BY 4.0 (GLORIA)', missingPct: 0 },
      { name: 'contagion_weight', stage: 'Stage B · R', unit: 'PageRank [0, 1]', formula: 'Directed weighted eigenvector centrality on MRIO carbon graph', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'contagion_adjusted_co2e', stage: 'Stage B · R', unit: 'tCO₂e · yr⁻¹', formula: 'Direct Scope 1 + Leontief upstream Scope 3 embodied carbon', winsor: '1% / 99%', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'eco_tech_eff', stage: 'Stage C · Stata', unit: 'Efficiency η ∈ (0, 1]', formula: 'Battese–Coelli (1995) stochastic frontier E[exp(−u_it) | ε_it]', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'eff_quartile', stage: 'Stage C · Stata', unit: 'Ordinal {1,2,3,4}', formula: 'Within-sector quartile of eco_tech_eff (Q4 = Frontier)', winsor: 'None', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'cost_of_debt_bps', stage: 'Stage C · Stata', unit: 'Basis Points (bps)', formula: 'Option-adjusted corporate credit spread over sovereign curve', winsor: '1% / 99%', license: 'Public SEC / EDGAR', missingPct: 0 },
      { name: 'tail_risk_var_pct', stage: 'Stage C · Stata', unit: 'Left-Tail VaR (%)', formula: 'Monthly 95% Value-at-Risk conditional on climate uncertainty', winsor: '1% / 99%', license: 'CC-BY 4.0', missingPct: 0 },
      { name: 'say_do_gap_score', stage: 'Stage C · Stata', unit: 'Index [−100, +100]', formula: 'ClimateBERT rhetoric commitment minus 4Q forward Green CapEx', winsor: 'None', license: 'CC-BY 4.0 / SEC 10-K', missingPct: 0 },
    ],
    [imputedPct]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        v.stage.toLowerCase().includes(q) ||
        v.formula.toLowerCase().includes(q) ||
        v.unit.toLowerCase().includes(q)
    );
  }, [catalog, query]);

  return (
    <section className="space-y-6 pt-6 border-t border-[#cbc3b7] dark:border-[#242429]">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Open-Science Metadata Registry · 23 Harmonized Panel Variables
          </div>
          <h2 className="font-display text-2xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
            Interactive Data Dictionary &amp; Audit Changelog
          </h2>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#676056] dark:text-[#8a8a95] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter variable, unit, or stage..."
            className="w-full h-9 pl-8 pr-3 text-xs bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
          />
        </div>
      </div>

      <div className="overflow-x-auto border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b border-b-[#c5bdb0] dark:border-b-[#2a2a31] bg-[#f3efe9] dark:bg-[#161618]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[10.5px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
              <th className="py-2.5 px-4 sticky left-0 bg-[#e8e3dc] dark:bg-[#121215]">Variable Name</th>
              <th className="py-2.5 px-3">Pipeline Stage</th>
              <th className="py-2.5 px-3">SI Unit / Type</th>
              <th className="py-2.5 px-3">Exact Formula &amp; Construction</th>
              <th className="py-2.5 px-3">Winsor / Bounds</th>
              <th className="py-2.5 px-3 text-right">Imputed %</th>
              <th className="py-2.5 px-4">Open License</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228]">
            {filtered.map((v) => (
              <tr key={v.name} className="hover:bg-[#ece7df] dark:hover:bg-[#1c1c21]">
                <td className="py-2.5 px-4 font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444] sticky left-0 bg-[#f3efe9] dark:bg-[#161618] whitespace-nowrap">
                  {v.name}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] text-[#4e4840] dark:text-[#a1a1ad] whitespace-nowrap">
                  {v.stage}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                  {renderHtmlMath(v.unit)}
                </td>
                <td className="py-2.5 px-3 text-[#2b2824] dark:text-[#cfcfd7]">
                  {renderHtmlMath(v.formula)}
                </td>
                <td className="py-2.5 px-3 font-mono text-[11px] whitespace-nowrap">
                  {v.winsor}
                </td>
                <td className="py-2.5 px-3 font-mono tabular-nums text-right">
                  {formatSciCompact(v.missingPct, 1)}%
                </td>
                <td className="py-2.5 px-4 font-mono text-[11px] text-[#5c554c] dark:text-[#8e8e99] whitespace-nowrap">
                  {v.license}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Versioned Audit Changelog */}
      <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-5 space-y-3">
        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
          Versioned Audit Changelog
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-1">
            <div className="font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444]">
              v2.1 · Frontier Identification &amp; Live Feeds
            </div>
            <p className="text-[#4e4840] dark:text-[#9898a3] leading-relaxed">
              Added 32-spec Specification Curve, 2SLS IV, Oster (2019) bounds, 5-fold Double ML, live Climate TRACE &amp; GLEIF L2 ownership DAG, Zenodo ZIP archive builder, and LaTeX/Quarto manuscript drafts.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-mono font-semibold text-[#141312] dark:text-[#f2f1ed]">
              v2.0 · Causal &amp; Portfolio Workbench
            </div>
            <p className="text-[#4e4840] dark:text-[#9898a3] leading-relaxed">
              Introduced two-way clustered, Conley spatial, and Rubin MI (M = 20) inference, Callaway–Sant’Anna staggered DiD, Structural Path Analysis, Fisher permutation placebo, and Custom Portfolio Auditor.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-mono font-semibold text-[#141312] dark:text-[#f2f1ed]">
              v1.0 · Base Biophysical Crosswalk
            </div>
            <p className="text-[#4e4840] dark:text-[#9898a3] leading-relaxed">
              Initial DuckDB + Splink 4 Climate TRACE to GLEIF crosswalk, Natural Earth 1:110m Equal Earth (EPSG:8857) atlas, GLORIA MRIO Leontief inverse, and 300 DPI white-canvas editorial monograph renderer.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
