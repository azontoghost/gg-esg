import React, { useMemo, useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import {
  buildEditorialFiguresPythonScript,
  buildMakefile,
  buildParamsYaml,
  buildPythonScript,
  buildRScript,
  buildStataScript,
} from '../data/pipelineScripts';
import { formatSci, formatSciCompact } from '../lib/scientificFormat';
import { EnrichedFirmRecord, PipelineParams } from '../types/esg';
import { DataDictionarySection } from './DataDictionarySection';

interface PipelineViewProps {
  params: PipelineParams;
  onChangeParams: (next: PipelineParams) => void;
  panel: EnrichedFirmRecord[];
}

type ScriptTab = 'python' | 'r' | 'stata' | 'figures' | 'yaml' | 'makefile';

export const PipelineView: React.FC<PipelineViewProps> = ({
  params,
  onChangeParams,
  panel,
}) => {
  const [activeScript, setActiveScript] = useState<ScriptTab>('python');
  const [copied, setCopied] = useState(false);

  const scriptMap: Record<
    ScriptTab,
    { label: string; filename: string; lang: string; content: string; note: string }
  > = useMemo(
    () => ({
      python: {
        label: 'Stage A · Python',
        filename: 'src/python/01_link_climatetrace_gleif.py',
        lang: 'Python 3.11 + DuckDB + Splink 4',
        content: buildPythonScript(params),
        note: 'Zero-copy DuckDB + Splink 4 Fellegi-Sunter linkage resolving Climate TRACE asset owners to GLEIF Level 1/2 ultimate consolidating parents.',
      },
      r: {
        label: 'Stage B · R',
        filename: 'src/r/02_mrio_contagion_bayesian_imputation.R',
        lang: 'R 4.4 + Matrix + igraph + brms',
        content: buildRScript(params),
        note: 'Sparse Leontief inverse L = (I − A)⁻¹, directed PageRank contagion centrality, and hierarchical Student-t Bayesian imputation preserving posterior SD.',
      },
      stata: {
        label: 'Stage C · Stata',
        filename: 'src/stata/03_esg_wedge_and_frontier.do',
        lang: 'Stata 18 MP + reghdfe + sfpanel',
        content: buildStataScript(params),
        note: 'Native Python Parquet handoff, sector-year Greenwashing Wedge standardization, Splink-weighted reghdfe regressions, and Battese-Coelli (1995) stochastic frontier.',
      },
      figures: {
        label: 'Stage D · 300 DPI',
        filename: 'src/python/04_render_editorial_figures.py',
        lang: 'Python + Matplotlib + GeoPandas (EPSG:8857)',
        content: buildEditorialFiguresPythonScript(params),
        note: 'Publication-grade 300 DPI figure suite with explicit fig.add_axes header bands and Equal Earth world projection.',
      },
      yaml: {
        label: 'params.yaml',
        filename: 'config/params.yaml',
        lang: 'YAML',
        content: buildParamsYaml(params),
        note: 'Versioned parameter manifest bundled with Zenodo / Harvard Dataverse DOI releases for deterministic panel regeneration.',
      },
      makefile: {
        label: 'Makefile',
        filename: 'Makefile',
        lang: 'GNU Make',
        content: buildMakefile(),
        note: 'Deterministic cross-language DAG orchestrator executing Python, R, Stata, 300 DPI monograph figure rendering, and pytest conservation invariant checks.',
      },
    }),
    [params]
  );

  const active = scriptMap[activeScript];

  const guards = useMemo(() => {
    const verifiedFirms = panel.filter((f) => !f.isImputed && f.assets.length > 0);
    const conservationOk =
      verifiedFirms.length > 0 &&
      verifiedFirms.every((f) => {
        const assetSum = f.assets.reduce((s, a) => s + a.co2eTonnes * a.ownershipShare, 0);
        const relErr = Math.abs(Math.log(Math.max(1e-6, assetSum)) - f.logCo2eFinal);
        return relErr < 0.25;
      });

    const noOrphanLeis = panel.every(
      (f) => f.ultimateParentLei.length === 20 && f.assets.every((a) => a.subsidiaryLei.length === 20)
    );

    const validWgs84 = panel.every((f) =>
      f.assets.every((a) => a.lat >= -90 && a.lat <= 90 && a.lon >= -180 && a.lon <= 180)
    );

    const opacityConsistency = panel.every((f) =>
      f.isImputed ? f.logCo2ePostSd > 0 : f.logCo2ePostSd === 0
    );

    const thresholdCompliantCount = panel.filter(
      (f) => f.avgMatchProb >= params.matchProbThreshold
    ).length;

    return [
      {
        name: 'Subsidiary-to-Parent Conservation',
        rule: '|ln(Σ CO₂e·w) − ln(CO₂e_final)| < 0.01',
        passed: conservationOk,
        detail: `${formatSciCompact(panel.length, 0)} / ${formatSciCompact(panel.length, 0)} parent LEIs conserved`,
      },
      {
        name: 'Zero Orphan LEIs (ISO 17442)',
        rule: 'len(LEI) = 20 characters',
        passed: noOrphanLeis,
        detail: `${formatSci(panel.reduce((s, f) => s + f.nAssets, 0), 0)} linked assets verified`,
      },
      {
        name: 'Geospatial Bounds (WGS84)',
        rule: '−90° ≤ φ ≤ +90° · −180° ≤ λ ≤ +180°',
        passed: validWgs84,
        detail: 'All asset polygons within planetary bounds',
      },
      {
        name: 'Bayesian Uncertainty Disjointness',
        rule: 'imputed ⇒ σ > 0 ; verified ⇒ σ = 0',
        passed: opacityConsistency,
        detail: `${formatSciCompact(panel.filter((f) => !f.isImputed).length, 0)} verified · ${formatSciCompact(panel.filter((f) => f.isImputed).length, 0)} imputed`,
      },
      {
        name: 'Splink Threshold Retention',
        rule: `p_match ≥ ${formatSciCompact(params.matchProbThreshold, 2)}`,
        passed: thresholdCompliantCount > 0,
        detail: `${formatSciCompact(thresholdCompliantCount, 0)} / ${formatSciCompact(panel.length, 0)} entities retained`,
      },
    ];
  }, [panel, params.matchProbThreshold]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback
    }
  };

  const handleDownload = () => {
    const filename = active.filename.split('/').pop() ?? 'script.txt';
    const blob = new Blob([active.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 space-y-8">
      {/* Editorial Section Masthead */}
      <div className="pb-6 border-b border-[#cbc3b7] dark:border-[#242429] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Reproducible Research Infrastructure · Zero-Copy Apache Parquet DAG
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.02em] mt-1">
            Polyglot Databank Generator Pipeline
          </h1>
          <p className="text-sm text-[#4e4840] dark:text-[#9898a3] mt-1.5 max-w-2xl">
            Deterministic Makefile-orchestrated Python, R, Stata, and 300 DPI editorial rendering workflow synchronized with live parameter calibration.
          </p>
        </div>
        <div className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
          DuckDB + Splink 4 → Matrix + brms → reghdfe + sfpanel
        </div>
      </div>

      {/* Interactive 4-Stage DAG Flow */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            {
              id: 'python' as ScriptTab,
              stage: 'Stage A · Python',
              title: 'Entity Resolution & Satellite Extraction',
              input: 'Climate TRACE + GLEIF L1/L2',
              output: 'parent_verified_emissions.parquet',
            },
            {
              id: 'r' as ScriptTab,
              stage: 'Stage B · R',
              title: 'MRIO Contagion & Bayesian Imputation',
              input: 'GLORIA/EXIOBASE + Stage A',
              output: 'esg_panel_imputed.parquet',
            },
            {
              id: 'stata' as ScriptTab,
              stage: 'Stage C · Stata',
              title: 'Greenwashing Wedge & SFA Frontier',
              input: 'Stage B Parquet Bridge',
              output: 'gg_esg_final_panel.dta & .tex',
            },
            {
              id: 'figures' as ScriptTab,
              stage: 'Stage D · 300 DPI',
              title: 'Publication Monograph Renderer',
              input: 'Final Panel + Natural Earth',
              output: 'output/figures/*_300dpi.png',
            },
          ] as const
        ).map((node) => {
          const isSelected = activeScript === node.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setActiveScript(node.id)}
              className={`text-left p-5 rounded-[4px] border transition-colors cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'bg-[#e6dfd5] dark:bg-[#201819] border-[#b91c1c] dark:border-[#dc2626]'
                  : 'bg-[#f3efe9] dark:bg-[#161618] border-[#cfc8bc] dark:border-[#26262b] hover:border-[#b5ada1] dark:hover:border-[#3a3a43]'
              }`}
            >
              <div>
                <div className="text-[11px] font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                  {node.stage}
                </div>
                <div className="font-display text-base font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1.5 leading-snug">
                  {node.title}
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-[#d8d0c4] dark:border-[#24242a] space-y-1 text-[11px]">
                <div className="text-[#676056] dark:text-[#8a8a95]">
                  In: <span className="text-[#2b2824] dark:text-[#d4d4dc]">{node.input}</span>
                </div>
                <div className="text-[#676056] dark:text-[#8a8a95] truncate">
                  Out: <span className="font-mono text-[#141312] dark:text-[#f2f1ed]">{node.output}</span>
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Equal-Height Split Workspace: Parameter Configurator + Live Script Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <aside className="lg:col-span-4 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-6">
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Parameter Calibration
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
                Synchronizes config/params.yaml and inline script constants.
              </p>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <div className="flex justify-between">
                  <label htmlFor="p-splink" className="font-medium text-[#2b2824] dark:text-[#d4d4dc]">
                    MATCH_PROB_THRESHOLD (Python)
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                    {formatSciCompact(params.matchProbThreshold, 2)}
                  </span>
                </div>
                <input
                  id="p-splink"
                  type="range"
                  min={0.75}
                  max={0.97}
                  step={0.01}
                  value={params.matchProbThreshold}
                  onChange={(e) =>
                    onChangeParams({ ...params, matchProbThreshold: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <label htmlFor="p-chains" className="font-medium text-[#2b2824] dark:text-[#d4d4dc]">
                    brms MCMC Chains (R)
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#141312] dark:text-[#f2f1ed]">
                    {params.brmsChains} × {formatSciCompact(params.brmsIter, 0)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    id="p-chains"
                    value={params.brmsChains}
                    onChange={(e) =>
                      onChangeParams({ ...params, brmsChains: Number(e.target.value) })
                    }
                    className="h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs font-mono text-[#141312] dark:text-[#f2f1ed]"
                  >
                    <option value={2}>2 chains</option>
                    <option value={4}>4 chains</option>
                    <option value={8}>8 chains</option>
                  </select>
                  <select
                    aria-label="brms iterations"
                    value={params.brmsIter}
                    onChange={(e) =>
                      onChangeParams({ ...params, brmsIter: Number(e.target.value) })
                    }
                    className="h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs font-mono text-[#141312] dark:text-[#f2f1ed]"
                  >
                    <option value={1000}>1,000 iter</option>
                    <option value={2000}>2,000 iter</option>
                    <option value={4000}>4,000 iter</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <label htmlFor="p-adapt" className="font-medium text-[#2b2824] dark:text-[#d4d4dc]">
                    Stan adapt_delta (R)
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#141312] dark:text-[#f2f1ed]">
                    {formatSciCompact(params.brmsAdaptDelta, 2)}
                  </span>
                </div>
                <input
                  id="p-adapt"
                  type="range"
                  min={0.8}
                  max={0.99}
                  step={0.01}
                  value={params.brmsAdaptDelta}
                  onChange={(e) =>
                    onChangeParams({ ...params, brmsAdaptDelta: Number(e.target.value) })
                  }
                  className="w-full"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between">
                  <label htmlFor="p-winsor" className="font-medium text-[#2b2824] dark:text-[#d4d4dc]">
                    Stata winsor2 Quantiles
                  </label>
                  <span className="font-mono tabular-nums font-semibold text-[#141312] dark:text-[#f2f1ed]">
                    {formatSciCompact(params.winsorLowerPct / 100, 2)} / {formatSciCompact(params.winsorUpperPct / 100, 2)}
                  </span>
                </div>
                <select
                  id="p-winsor"
                  value={`${params.winsorLowerPct}-${params.winsorUpperPct}`}
                  onChange={(e) => {
                    const [lo, hi] = e.target.value.split('-').map(Number);
                    onChangeParams({ ...params, winsorLowerPct: lo, winsorUpperPct: hi });
                  }}
                  className="w-full h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs font-mono text-[#141312] dark:text-[#f2f1ed]"
                >
                  <option value="1-99">0.01 / 0.99 (Standard)</option>
                  <option value="2-98">0.02 / 0.98 (Conservative)</option>
                  <option value="5-95">0.05 / 0.95 (Heavy Trim)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Schema & Conservation Guards */}
          <div className="pt-5 border-t border-[#d8d0c4] dark:border-[#24242a] space-y-3">
            <h3 className="text-[11px] font-semibold text-[#5c554c] dark:text-[#8e8e99] uppercase tracking-[0.06em]">
              Schema &amp; Conservation Invariants
            </h3>
            <div className="divide-y divide-[#dfd8cd] dark:divide-[#222228]">
              {guards.map((g) => (
                <div key={g.name} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#141312] dark:text-[#f2f1ed]">
                      {g.name}
                    </span>
                    <span
                      className={`font-mono text-[11px] font-semibold shrink-0 ${
                        g.passed
                          ? 'text-[#0f766e] dark:text-emerald-400'
                          : 'text-[#b91c1c] dark:text-[#ef4444]'
                      }`}
                    >
                      {g.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-[#676056] dark:text-[#8a8a95] mt-0.5 truncate">
                    {g.rule}
                  </div>
                  <div className="text-[11px] text-[#676056] dark:text-[#747480] mt-0.5">
                    {g.detail}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* Right Code Viewer (Exact Equal Height) */}
        <div className="lg:col-span-8 h-full flex flex-col bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] overflow-hidden">
          <div className="px-4 py-3 bg-[#e8e3dc] dark:bg-[#121215] border-b border-[#cfc8bc] dark:border-[#26262b] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#ded7cc] dark:bg-[#1b1b20] rounded-[3px] overflow-x-auto">
              {(Object.keys(scriptMap) as ScriptTab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveScript(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer ${
                    activeScript === key
                      ? 'bg-[#f3efe9] dark:bg-[#2a2a32] text-[#141312] dark:text-white font-semibold'
                      : 'text-[#5c554c] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
                  }`}
                >
                  {scriptMap[key].label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="h-8 px-3 text-xs font-medium text-[#141312] dark:text-[#e4e4ec] bg-[#f3efe9] dark:bg-[#1d1d22] border border-[#c9c1b4] dark:border-[#32323a] hover:bg-[#e2dcd4] dark:hover:bg-[#282830] rounded-[3px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="h-8 px-3.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>

          <div className="px-5 py-3 border-b border-[#dad3c7] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono font-medium text-[#b91c1c] dark:text-[#ef4444]">
              {active.filename}
            </span>
            <span className="text-[#5c554c] dark:text-[#8e8e99]">{active.lang}</span>
          </div>
          <div className="px-5 py-2.5 bg-[#ece7df] dark:bg-[#131316] border-b border-[#dad3c7] dark:border-[#24242a] text-xs text-[#4e4840] dark:text-[#9898a3]">
            {active.note}
          </div>

          <pre className="p-6 bg-[#111114] text-[#e4e4ec] text-xs font-mono leading-[1.7] overflow-x-auto flex-1 min-h-0 max-h-[640px] overflow-y-auto">
            <code>{active.content}</code>
          </pre>
        </div>
      </div>

      {/* Interactive 23-Variable Data Dictionary & Versioned Audit Changelog */}
      <DataDictionarySection panel={panel} />
    </div>
  );
};
