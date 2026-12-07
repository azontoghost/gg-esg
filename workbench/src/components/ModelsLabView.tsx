import React, { useEffect, useMemo, useState } from 'react';
import { BookmarkPlus, Check, Copy, Download, GitCompare, Trash2, Upload } from 'lucide-react';
import { MRIO_A_MATRIX, MRIO_SECTORS } from '../data/ggEsgDataset';
import {
  computeMrioContagion,
  computeStaggeredDiD,
  computeStructuralPaths,
  computeTailRiskBacktest,
  generateLatexTable,
  mean,
  pearsonCorrelation,
  runWlsRegression,
} from '../lib/econometrics';
import {
  EDITORIAL_PALETTE,
  SEQUENTIAL_RAMP,
  interpolateEditorialRamp,
} from '../lib/editorialTheme';
import {
  formatSci,
  formatSciCompact,
  renderHtmlMath,
  renderSvgMath,
} from '../lib/scientificFormat';
import {
  AudienceMode,
  EnrichedFirmRecord,
  InferenceMode,
  ModelId,
  RegressionResult,
  SavedScenario,
} from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { MethodTooltip } from './MethodTooltip';
import { SpecificationCurveSection } from './SpecificationCurveSection';

interface ModelsLabViewProps {
  activeModel: ModelId;
  onSelectModel: (id: ModelId) => void;
  allPanel: EnrichedFirmRecord[];
  matchThreshold: number;
  onChangeMatchThreshold: (val: number) => void;
  inferenceMode: InferenceMode;
  onChangeInferenceMode: (mode: InferenceMode) => void;
  shockSectorIdx: number;
  onChangeShockSectorIdx: (idx: number) => void;
  shockPct: number;
  onChangeShockPct: (pct: number) => void;
  secondShockIdx: number;
  onChangeSecondShockIdx: (idx: number) => void;
  secondShockPct: number;
  onChangeSecondShockPct: (pct: number) => void;
  sayDoFirmLei: string;
  onChangeSayDoFirmLei: (lei: string) => void;
  audienceMode: AudienceMode;
  onOpenDossier: (lei: string) => void;
}

const MODEL_TABS: Array<{ id: ModelId; index: string; label: string }> = [
  { id: 'wedge', index: '01', label: 'Greenwashing Wedge' },
  { id: 'contagion', index: '02', label: 'MRIO Contagion' },
  { id: 'tailrisk', index: '03', label: 'Tail-Risk Insurance' },
  { id: 'frontier', index: '04', label: 'Stochastic Frontier' },
  { id: 'saydo', index: '05', label: 'Say-Do Gap NLP' },
];

const SCENARIOS_STORAGE_KEY = 'gg_esg_saved_scenarios_v1';

export const ModelsLabView: React.FC<ModelsLabViewProps> = ({
  activeModel,
  onSelectModel,
  allPanel,
  matchThreshold,
  onChangeMatchThreshold,
  inferenceMode,
  onChangeInferenceMode,
  shockSectorIdx,
  onChangeShockSectorIdx,
  shockPct,
  onChangeShockPct,
  secondShockIdx,
  onChangeSecondShockIdx,
  secondShockPct,
  onChangeSecondShockPct,
  sayDoFirmLei,
  onChangeSayDoFirmLei,
  audienceMode,
  onOpenDossier,
}) => {
  const [useSplinkWeights, setUseSplinkWeights] = useState(true);
  const [absorbSectorFe, setAbsorbSectorFe] = useState(true);
  const [hoveredFirmLei, setHoveredFirmLei] = useState<string | null>(null);
  const [pinnedFirmLeis, setPinnedFirmLeis] = useState<string[]>([]);
  const [copiedLatex, setCopiedLatex] = useState(false);

  // Side-by-side Spec Diff & Saved Scenarios (localStorage)
  const [pinnedSpec, setPinnedSpec] = useState<{
    label: string;
    matchThreshold: number;
    useSplinkWeights: boolean;
    absorbSectorFe: boolean;
    inferenceMode: InferenceMode;
    result: RegressionResult;
  } | null>(null);

  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>(() => {
    try {
      const raw = localStorage.getItem(SCENARIOS_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedScenario[]) : [];
    } catch {
      return [];
    }
  });
  const [scenarioNote, setScenarioNote] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(savedScenarios));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedScenarios]);

  // Model 2: SPA target sector & MRIO pruning
  const [spaTargetIdx, setSpaTargetIdx] = useState<number>(5); // Automotive & Mobility default
  const [mrioPrune, setMrioPrune] = useState<number>(0.02);
  const [hoveredSectorIdx, setHoveredSectorIdx] = useState<number | null>(null);

  const [uncertaintyIdx, setUncertaintyIdx] = useState<number>(1.6);
  const [crisisProb, setCrisisProb] = useState<number>(0.2);

  const [hoveredFrontierLei, setHoveredFrontierLei] = useState<string | null>(null);
  const [forwardLagQ, setForwardLagQ] = useState<4 | 6 | 8>(4);

  const activePanel = useMemo(
    () => allPanel.filter((f) => f.avgMatchProb >= matchThreshold),
    [allPanel, matchThreshold]
  );

  const togglePinFirm = (lei: string) => {
    setPinnedFirmLeis((prev) =>
      prev.includes(lei) ? prev.filter((x) => x !== lei) : [...prev.slice(-2), lei]
    );
  };

  const wedgeRegressions = useMemo<RegressionResult[]>(() => {
    const buildCols = (rows: EnrichedFirmRecord[], includeShock: boolean) => {
      const cols = [
        { term: 'gw_wedge', label: 'Greenwashing Wedge (Δ_GW)', values: rows.map((r) => r.gwWedge) },
        { term: 'data_opacity', label: 'Bayesian Opacity (σ_post)', values: rows.map((r) => r.logCo2ePostSd) },
        { term: 'contagion_weight', label: 'MRIO Contagion Weight', values: rows.map((r) => r.contagionWeight) },
        { term: 'log_rev', label: 'ln(Revenue)', values: rows.map((r) => Math.log(r.revenueUsdM + 1)) },
      ];
      if (includeShock) {
        cols.push({
          term: 'reg_shock',
          label: 'Audit / Reg. Shock Indicator',
          values: rows.map((r) => (r.regShockExposed ? 1 : 0)),
        });
        cols.push({
          term: 'gw_shock',
          label: 'Δ_GW × Reg. Shock',
          values: rows.map((r) => r.gwWedge * (r.regShockExposed ? 1 : 0)),
        });
      }
      return cols;
    };

    const getCoords = (rows: EnrichedFirmRecord[]): Array<[number, number]> =>
      rows.map((r) => [
        r.assets.reduce((s, a) => s + a.lat, 0) / Math.max(1, r.assets.length),
        r.assets.reduce((s, a) => s + a.lon, 0) / Math.max(1, r.assets.length),
      ]);

    const m1 = runWlsRegression({
      modelName: 'Cost of Debt',
      dependentVar: 'Cost of Debt (bps)',
      y: activePanel.map((r) => r.costOfDebtBps),
      xCols: buildCols(activePanel, false),
      weights: activePanel.map((r) => r.avgMatchProb),
      absorbGroups: absorbSectorFe ? activePanel.map((r) => r.mrioSector) : undefined,
      fixedEffectsLabel: absorbSectorFe ? 'Sector FE' : 'None',
      weighted: useSplinkWeights,
      inferenceMode,
      clusterGroupsA: activePanel.map((r) => r.mrioSector),
      clusterGroupsB: activePanel.map((r) => r.parentCountryIso2),
      coords: getCoords(activePanel),
      posteriorSdVec: activePanel.map((r) => r.logCo2ePostSd),
    });

    const m2 = runWlsRegression({
      modelName: 'Tail-Risk VaR',
      dependentVar: '95% VaR (%)',
      y: activePanel.map((r) => r.tailRiskVarPct),
      xCols: buildCols(activePanel, true),
      weights: activePanel.map((r) => r.avgMatchProb),
      absorbGroups: absorbSectorFe ? activePanel.map((r) => r.mrioSector) : undefined,
      fixedEffectsLabel: absorbSectorFe ? 'Sector FE' : 'None',
      weighted: useSplinkWeights,
      inferenceMode,
      clusterGroupsA: activePanel.map((r) => r.mrioSector),
      clusterGroupsB: activePanel.map((r) => r.parentCountryIso2),
      coords: getCoords(activePanel),
      posteriorSdVec: activePanel.map((r) => r.logCo2ePostSd),
    });

    const strictRows = allPanel.filter((r) => r.avgMatchProb >= 0.95);
    const m3 = runWlsRegression({
      modelName: 'Strict p ≥ 0.95',
      dependentVar: 'Cost of Debt (bps)',
      y: strictRows.map((r) => r.costOfDebtBps),
      xCols: buildCols(strictRows, false),
      weights: strictRows.map((r) => r.avgMatchProb),
      absorbGroups: absorbSectorFe ? strictRows.map((r) => r.mrioSector) : undefined,
      fixedEffectsLabel: absorbSectorFe ? 'Sector FE' : 'None',
      weighted: false,
      inferenceMode,
      clusterGroupsA: strictRows.map((r) => r.mrioSector),
      clusterGroupsB: strictRows.map((r) => r.parentCountryIso2),
      coords: getCoords(strictRows),
      posteriorSdVec: strictRows.map((r) => r.logCo2ePostSd),
    });

    return [m1, m2, m3];
  }, [activePanel, allPanel, useSplinkWeights, absorbSectorFe, inferenceMode]);

  const staggeredDid = useMemo(
    () => computeStaggeredDiD(activePanel),
    [activePanel]
  );

  const activeShockMap = useMemo<Record<number, number>>(() => {
    const map: Record<number, number> = {};
    if (shockPct > 0) map[shockSectorIdx] = shockPct;
    if (secondShockIdx >= 0 && secondShockPct > 0) {
      map[secondShockIdx] = (map[secondShockIdx] ?? 0) + secondShockPct;
    }
    return map;
  }, [shockSectorIdx, shockPct, secondShockIdx, secondShockPct]);

  const mrioBase = useMemo(
    () => computeMrioContagion(MRIO_SECTORS, MRIO_A_MATRIX, mrioPrune, null, 0),
    [mrioPrune]
  );
  const mrioShocked = useMemo(
    () =>
      computeMrioContagion(
        MRIO_SECTORS,
        MRIO_A_MATRIX,
        mrioPrune,
        null,
        0,
        activeShockMap
      ),
    [mrioPrune, activeShockMap]
  );

  const structuralPaths = useMemo(
    () =>
      computeStructuralPaths(
        MRIO_SECTORS,
        MRIO_A_MATRIX,
        spaTargetIdx,
        activeShockMap,
        8
      ),
    [spaTargetIdx, activeShockMap]
  );

  const tailBacktest = useMemo(
    () => computeTailRiskBacktest(activePanel, uncertaintyIdx, crisisProb),
    [activePanel, uncertaintyIdx, crisisProb]
  );

  const sfaQuartiles = useMemo(() => {
    return ([1, 2, 3, 4] as const).map((q) => {
      const subset = activePanel.filter((r) => r.effQuartile === q);
      return {
        quartile: q,
        line1: `Q${q}`,
        line2: q === 1 ? 'Laggards' : q === 2 ? 'Below Med.' : q === 3 ? 'Above Med.' : 'Frontier',
        count: subset.length,
        meanEff: mean(subset.map((r) => r.ecoTechEff)),
        meanCod: mean(subset.map((r) => r.costOfDebtBps)),
        meanWedge: mean(subset.map((r) => r.gwWedge)),
      };
    });
  }, [activePanel]);

  const greeniumReg = useMemo(() => {
    return runWlsRegression({
      modelName: 'Greenium Feedback',
      dependentVar: 'Cost of Debt (bps)',
      y: activePanel.map((r) => r.costOfDebtBps),
      xCols: [
        { term: 'q2', label: 'Efficiency Q2 (vs Q1)', values: activePanel.map((r) => (r.effQuartile === 2 ? 1 : 0)) },
        { term: 'q3', label: 'Efficiency Q3 (vs Q1)', values: activePanel.map((r) => (r.effQuartile === 3 ? 1 : 0)) },
        { term: 'q4', label: 'Efficiency Q4 Frontier (vs Q1)', values: activePanel.map((r) => (r.effQuartile === 4 ? 1 : 0)) },
        { term: 'gw_wedge', label: 'Greenwashing Wedge (Δ_GW)', values: activePanel.map((r) => r.gwWedge) },
        { term: 'contagion_weight', label: 'MRIO Contagion Weight', values: activePanel.map((r) => r.contagionWeight) },
      ],
      weights: activePanel.map((r) => r.avgMatchProb),
      absorbGroups: activePanel.map((r) => r.mrioSector),
      fixedEffectsLabel: 'Sector FE',
      weighted: true,
    });
  }, [activePanel]);

  const sayDoFirm = useMemo(
    () =>
      allPanel.find((f) => f.ultimateParentLei === sayDoFirmLei) ?? allPanel[0],
    [allPanel, sayDoFirmLei]
  );

  const sayDoLagCorr = useMemo(() => {
    if (!sayDoFirm) return 0;
    const pts = sayDoFirm.quarterlySayDo;
    const x: number[] = [];
    const y: number[] = [];
    for (let i = 0; i + forwardLagQ < pts.length; i++) {
      x.push(pts[i].rhetoricCommitment);
      y.push(pts[i + forwardLagQ].greenCapexShare);
    }
    return pearsonCorrelation(x, y);
  }, [sayDoFirm, forwardLagQ]);

  const handleCopyLatex = async () => {
    const tex = generateLatexTable(
      'Greenwashing Wedge, Data Opacity, and Financial Risk',
      wedgeRegressions,
      [
        { term: 'gw_wedge', label: 'Greenwashing Wedge ($\\Delta_{GW}$)' },
        { term: 'data_opacity', label: 'Bayesian Opacity ($\\sigma_{post}$)' },
        { term: 'contagion_weight', label: 'MRIO Contagion Weight' },
        { term: 'gw_shock', label: '$\\Delta_{GW} \\times \\text{Reg. Shock}$' },
      ]
    );
    try {
      await navigator.clipboard.writeText(tex);
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 1800);
    } catch {
      // Ignore if clipboard restricted
    }
  };

  const hoveredFirm = hoveredFirmLei
    ? activePanel.find((f) => f.ultimateParentLei === hoveredFirmLei) ?? null
    : null;

  const hoveredFrontierFirm = hoveredFrontierLei
    ? activePanel.find((f) => f.ultimateParentLei === hoveredFrontierLei) ?? null
    : null;

  const peakWedgeFirm = useMemo(
    () => [...activePanel].sort((a, b) => b.gwWedge - a.gwWedge)[0],
    [activePanel]
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 space-y-8">
      {/* Editorial Section Masthead + 5-Model Segmented Switcher */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 pb-6 border-b border-[#cbc3b7] dark:border-[#242429]">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Live Client-Side Estimation · 300 DPI Monograph Plates
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.02em] mt-1">
            Interactive Econometric Models Lab
          </h1>
          <p className="text-sm text-[#4e4840] dark:text-[#9898a3] mt-1.5 max-w-2xl">
            Real-time WLS/HC1 normal equations, sparse Leontief contagion cascades, Markov tail-risk simulations, and Battese-Coelli stochastic frontiers.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#ded7cc] dark:bg-[#17171b] border border-[#c9c1b4] dark:border-[#28282f] rounded-[4px] overflow-x-auto shrink-0">
          {MODEL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectModel(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer ${
                activeModel === t.id
                  ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                  : 'text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
              }`}
            >
              {t.index}. {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* MODEL 1: BIOPHYSICAL GROUND-TRUTH & GREENWASHING WEDGE (reghdfe)      */}
      {/* ===================================================================== */}
      {activeModel === 'wedge' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Calibration Controls */}
            <aside className="lg:col-span-3 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-6">
              <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Estimator Calibration
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
                Recalculates WLS normal equations and monograph coordinates live.
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <label htmlFor="m1-splink" className="font-medium text-[#27272a] dark:text-[#e4e4e7]">
                  Splink Match Cutoff
                </label>
                <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444] tabular-nums">
                  p ≥ {formatSciCompact(matchThreshold, 2)}
                </span>
              </div>
              <input
                id="m1-splink"
                type="range"
                min={0.75}
                max={0.97}
                step={0.01}
                value={matchThreshold}
                onChange={(e) => onChangeMatchThreshold(Number(e.target.value))}
                className="w-full"
              />
              <div className="text-[11px] text-[#57524a] dark:text-[#a1a1aa] font-mono tabular-nums">
                Active sample: N = {formatSciCompact(activePanel.length, 0)} parent LEIs
              </div>
            </div>

            <div className="pt-4 border-t border-[#d9d2c7] dark:border-[#242429] space-y-3 text-xs">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={useSplinkWeights}
                  onChange={(e) => setUseSplinkWeights(e.target.checked)}
                  className="mt-0.5 accent-[#b91c1c] dark:accent-[#ef4444]"
                />
                <span>
                  <span className="font-medium text-[#18181b] dark:text-[#f4f4f5] block">
                    Splink Analytic Weights
                  </span>
                  <span className="text-[#57524a] dark:text-[#a1a1aa]">
                    Apply [aw=link_weight] matching Stage 3 reghdfe
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={absorbSectorFe}
                  onChange={(e) => setAbsorbSectorFe(e.target.checked)}
                  className="mt-0.5 accent-[#b91c1c] dark:accent-[#ef4444]"
                />
                <span>
                  <span className="font-medium text-[#18181b] dark:text-[#f4f4f5] block">
                    Absorb Sector × Year FE
                  </span>
                  <span className="text-[#57524a] dark:text-[#a1a1aa]">
                    Frisch-Waugh-Lovell within-sector demeaning
                  </span>
                </span>
              </label>
            </div>

            <div className="pt-4 border-t border-[#d9d2c7] dark:border-[#242429] space-y-2 text-xs">
              <div className="font-semibold text-[#27272a] dark:text-[#e4e4e7] flex items-center">
                Variance-Covariance Inference
                <MethodTooltip
                  term={
                    inferenceMode === 'rubin_mi'
                      ? 'rubin_mi'
                      : inferenceMode === 'conley_spatial'
                        ? 'conley_se'
                        : 'twoway_cluster'
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'hc1', label: 'HC1 Robust' },
                    { id: 'twoway_cluster', label: '2-Way Cluster' },
                    { id: 'conley_spatial', label: 'Conley Spatial' },
                    { id: 'rubin_mi', label: 'Rubin MI (M=20)' },
                  ] as Array<{ id: InferenceMode; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeInferenceMode(opt.id)}
                    className={`py-1.5 px-2 text-[11px] font-medium rounded-[3px] border transition-colors cursor-pointer ${
                      inferenceMode === opt.id
                        ? 'bg-[#b91c1c] dark:bg-[#dc2626] border-[#b91c1c] dark:border-[#dc2626] text-white font-semibold'
                        : 'bg-[#e8e3dc] dark:bg-[#101012] border-[#c9c1b4] dark:border-[#2a2a31] text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

              </div>
              <div className="pt-4 border-t border-[#d9d2c7] dark:border-[#242429] space-y-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    const m1 = wedgeRegressions[0];
                    setPinnedSpec({
                      label: `p≥${matchThreshold.toFixed(2)} · ${inferenceMode.toUpperCase()}`,
                      matchThreshold,
                      useSplinkWeights,
                      absorbSectorFe,
                      inferenceMode,
                      result: m1,
                    });
                  }}
                  className="w-full h-8 px-3 text-[11px] font-semibold text-[#141312] dark:text-[#f2f1ed] bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <GitCompare className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
                  {pinnedSpec ? 'Update Pinned Spec A' : 'Pin Spec A for Diff'}
                </button>
                <div className="font-semibold text-[#27272a] dark:text-[#e4e4e7]">
                  Cohort Breakdown
                </div>
                <div className="space-y-1.5 text-[11px] text-[#4a453e] dark:text-[#a1a1aa]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#9f1d35] dark:text-[#f87171] font-medium">
                      {renderHtmlMath('Elevated Wedge (Δ_GW ≥ +0.8)')}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatSciCompact(activePanel.filter((r) => r.gwWedge >= 0.8).length, 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#0f766e] dark:text-emerald-400 font-medium">
                      {renderHtmlMath('Verified Leader (Δ_GW ≤ −0.6)')}
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatSciCompact(activePanel.filter((r) => r.gwWedge <= -0.6).length, 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#1d4e89] dark:text-sky-400 font-medium">
                      Sector-Aligned
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatSciCompact(activePanel.filter((r) => r.gwWedge > -0.6 && r.gwWedge < 0.8).length, 0)}
                    </span>
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Editorial Monograph Scatter (Equal Height to Sidebar) */}
            <div className="lg:col-span-9 flex flex-col">
              <EditorialFigureFrame
                kicker="GG-ESG FRAMEWORK 01  ·  BIOPHYSICAL GROUND TRUTH"
                title="The Greenwashing Wedge: Disclosed Narrative vs. Satellite Footprints"
                subtitle={`Within-sector standardized z-scores (N = ${formatSciCompact(activePanel.length, 0)} parent LEIs; Splink p ≥ ${formatSciCompact(matchThreshold, 2)}). Entities above the 45° diagonal exhibit positive Δ_GW.`}
                source="Source: Climate TRACE, Sentinel-5P, GLEIF Level 1/2, corporate disclosures."
                methodology="Standardization: Sector × Year z-scores · Hollow markers = brms imputed"
                exportFilename="fig02_greenwashing_wedge_scatter_300dpi.png"
                width={880}
                plotHeight={350}
                className="h-full"
                toolbarRight={
                  hoveredFirm
                    ? `${hoveredFirm.ultimateParentName} (${hoveredFirm.ticker}) · Δ_GW = ${formatSciCompact(hoveredFirm.gwWedge, 2, true, 'σ')} · Debt ${formatSciCompact(hoveredFirm.costOfDebtBps, 0, false, 'bps')}`
                    : 'Hover any point to inspect standardized biophysical coordinates'
                }
              >
              {/* Panel Title */}
              <text
                x="32"
                y="18"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="11.5"
                fontWeight="700"
                fontFamily="Georgia, 'Source Serif 4', serif"
              >
                {renderSvgMath('A. Peer-Standardized Disclosure Divergence (Δ_GW = z_disclosed − z_bio)')}
              </text>

              {/* Crisp White Legend Box (#d6d3cb border) top-right */}
              <g transform="translate(556, 2)">
                <rect
                  x="0"
                  y="0"
                  width="292"
                  height="26"
                  rx="3"
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.alabasterBorder}
                  strokeWidth="0.85"
                />
                <circle cx="14" cy="13" r="4" fill={EDITORIAL_PALETTE.imperialClaret} />
                <text x="23" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.5" fontFamily="'IBM Plex Sans', sans-serif">
                  Wedge ≥ +0.8σ
                </text>
                <circle cx="106" cy="13" r="4" fill={EDITORIAL_PALETTE.prussianBlue} />
                <text x="115" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.5" fontFamily="'IBM Plex Sans', sans-serif">
                  Aligned
                </text>
                <circle cx="164" cy="13" r="4" fill={EDITORIAL_PALETTE.emeraldTeal} />
                <text x="173" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.5" fontFamily="'IBM Plex Sans', sans-serif">
                  Leader ≤ −0.6σ
                </text>
                <circle cx="250" cy="13" r="3.6" fill="#ffffff" stroke={EDITORIAL_PALETTE.obsidian} strokeWidth="1.4" />
                <text x="258" y="16" fill={EDITORIAL_PALETTE.subtitleSlate} fontSize="8.2" fontFamily="'IBM Plex Sans', sans-serif">
                  Imp.
                </text>
              </g>

              {/* Subtle Light Gridlines (#e2e8f0) & Slate Spines (#94a3b8, left & bottom only) */}
              {[-2, -1, 0, 1, 2].map((tick) => {
                const x = 86 + ((tick + 2.5) / 5) * 744;
                const y = 304 - ((tick + 2.5) / 5) * 260;
                const tickLabel = formatSciCompact(tick, 0, tick > 0, 'σ');
                return (
                  <g key={tick}>
                    <line x1={x} y1={44} x2={x} y2={304} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                    <line x1={86} y1={y} x2={830} y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                    <text x={x} y={321} textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="9.0" fontFamily="'IBM Plex Mono', monospace">
                      {tickLabel}
                    </text>
                    <text x={78} y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="9.0" fontFamily="'IBM Plex Mono', monospace">
                      {tickLabel}
                    </text>
                  </g>
                );
              })}

              {/* Left & Bottom Spines Only */}
              <line x1="86" y1="44" x2="86" y2="304" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
              <line x1="86" y1="304" x2="830" y2="304" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

              {/* 45-degree Zero-Wedge Reference Line */}
              <line
                x1="86"
                y1="304"
                x2="830"
                y2="44"
                stroke={EDITORIAL_PALETTE.hairlineGold}
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              {/* Label crossing reference line with opaque white halo */}
              <text
                x="702"
                y="84"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="8.8"
                fontWeight="600"
                fontFamily="'IBM Plex Mono', monospace"
                paintOrder="stroke"
                stroke="#ffffff"
                strokeWidth="3.5"
                strokeLinejoin="round"
              >
                {renderSvgMath('Δ_GW = 0.0 (Aligned)')}
              </text>

              {/* Scatter Points (Click to pin callout annotation; Shift+Click opens Audit Dossier) */}
              {activePanel.map((firm) => {
                const clampedX = Math.max(-2.4, Math.min(2.4, firm.zBioClean));
                const clampedY = Math.max(-2.4, Math.min(2.4, firm.zDisclosedE));
                const cx = 86 + ((clampedX + 2.5) / 5) * 744;
                const cy = 304 - ((clampedY + 2.5) / 5) * 260;
                const isHover = hoveredFirmLei === firm.ultimateParentLei;
                const isPinned = pinnedFirmLeis.includes(firm.ultimateParentLei);
                const color =
                  firm.gwWedge >= 0.8
                    ? EDITORIAL_PALETTE.imperialClaret
                    : firm.gwWedge <= -0.6
                      ? EDITORIAL_PALETTE.emeraldTeal
                      : EDITORIAL_PALETTE.prussianBlue;

                return (
                  <g key={firm.ultimateParentLei}>
                    {isPinned && (
                      <>
                        <circle
                          cx={cx}
                          cy={cy}
                          r={8.5}
                          fill="none"
                          stroke={EDITORIAL_PALETTE.hairlineGold}
                          strokeWidth="1.6"
                        />
                        <text
                          x={cx + 10}
                          y={cy - 6}
                          fill={EDITORIAL_PALETTE.obsidian}
                          fontSize="8.2"
                          fontWeight="700"
                          fontFamily="'IBM Plex Mono', monospace"
                          paintOrder="stroke"
                          stroke="#ffffff"
                          strokeWidth="3"
                        >
                          {firm.ticker} ({formatSciCompact(firm.gwWedge, 2, true)}σ)
                        </text>
                      </>
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHover || isPinned ? 6.8 : 5}
                      fill={firm.isImputed ? '#ffffff' : color}
                      fillOpacity={firm.isImputed ? 1 : 0.84}
                      stroke={color}
                      strokeWidth={isHover || isPinned ? 2.2 : 1.6}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredFirmLei(firm.ultimateParentLei)}
                      onMouseLeave={() => setHoveredFirmLei(null)}
                      onClick={(e) => {
                        if (e.shiftKey) {
                          onOpenDossier(firm.ultimateParentLei);
                        } else {
                          togglePinFirm(firm.ultimateParentLei);
                        }
                      }}
                    />
                  </g>
                );
              })}

              {/* White-bordered Gold Callout Pill pointing to Peak Wedge firm */}
              {peakWedgeFirm && (() => {
                const px = 86 + ((Math.max(-2.4, Math.min(2.4, peakWedgeFirm.zBioClean)) + 2.5) / 5) * 744;
                const py = 304 - ((Math.max(-2.4, Math.min(2.4, peakWedgeFirm.zDisclosedE)) + 2.5) / 5) * 260;
                return (
                  <g>
                    <line
                      x1="316"
                      y1="80"
                      x2={px}
                      y2={py}
                      stroke={EDITORIAL_PALETTE.hairlineGold}
                      strokeWidth="0.95"
                    />
                    <rect
                      x="100"
                      y="58"
                      width="216"
                      height="36"
                      rx="4"
                      fill="#ffffff"
                      stroke={EDITORIAL_PALETTE.hairlineGold}
                      strokeWidth="0.9"
                    />
                    <text x="108" y="72" fill={EDITORIAL_PALETTE.imperialClaret} fontSize="8.2" fontWeight="700" fontFamily="'IBM Plex Sans', sans-serif">
                      HIGHEST WEDGE · {peakWedgeFirm.ticker}
                    </text>
                    <text x="108" y="85" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Mono', monospace">
                      {renderSvgMath(`Δ_GW = ${formatSciCompact(peakWedgeFirm.gwWedge, 2, true, 'σ')} · ${formatSciCompact(peakWedgeFirm.costOfDebtBps, 0, false, 'bps')}`)}
                    </text>
                  </g>
                );
              })()}

              {/* Axis Labels */}
              <text x="458" y="342" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="10" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                {renderSvgMath('Satellite Biophysical Cleanliness (z_bio, standard deviations)')}
              </text>
              <text
                x="18"
                y="174"
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="10"
                fontWeight="600"
                fontFamily="'IBM Plex Sans', sans-serif"
                transform="rotate(-90 18 174)"
              >
                {renderSvgMath('Self-Disclosed E-Score (z_disclosed)')}
              </text>
            </EditorialFigureFrame>
            </div>
          </div>

          {/* Full-Width Live Stata-Format Booktabs Regression Table */}
          <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                    Table 1. Greenwashing Wedge, Bayesian Opacity, and Financial Risk (reghdfe WLS)
                  </h3>
                  <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
                    {wedgeRegressions[0]?.inferenceLabel ?? 'HC1 Robust SE'} in parentheses · * p &lt; 0.10, ** p &lt; 0.05, *** p &lt; 0.01 · Click scatter dots to pin labels (Shift+Click for Dossier)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyLatex}
                  className="h-8 px-3.5 text-xs font-medium text-[#141312] dark:text-[#e4e4ec] bg-[#e8e3dc] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] rounded-[3px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  {copiedLatex ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
                      Copied LaTeX
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy LaTeX (.tex)
                    </>
                  )}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[#2b2824] dark:text-[#d4d4dc]">
                      <th className="py-3 px-6 font-semibold uppercase tracking-[0.04em] text-[11px]">Independent Variable</th>
                      {wedgeRegressions.map((m, idx) => (
                        <th key={m.modelName} className="py-3 px-4 text-right font-semibold">
                          ({idx + 1}) {m.modelName}
                          <div className="font-normal text-[11px] text-[#676056] dark:text-[#8a8a95]">
                            {m.dependentVar}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ded8cd] dark:divide-[#242429] font-mono tabular-nums">
                    {[
                      { term: 'gw_wedge', label: 'Greenwashing Wedge (Δ_GW)' },
                      { term: 'data_opacity', label: 'Bayesian Opacity (σ_post)' },
                      { term: 'contagion_weight', label: 'MRIO Contagion Weight' },
                      { term: 'gw_shock', label: 'Δ_GW × Audit/Reg. Shock' },
                      { term: 'log_rev', label: 'ln(Revenue)' },
                    ].map((row) => (
                      <tr key={row.term} className="hover:bg-[#ece7df] dark:hover:bg-[#1e1e22]">
                        <td className="py-2.5 px-5 font-sans font-medium text-[#18181b] dark:text-[#f4f4f5]">
                          {renderHtmlMath(row.label)}
                        </td>
                        {wedgeRegressions.map((m) => {
                          const c = m.coefficients.find((x) => x.term === row.term);
                          if (!c) {
                            return (
                              <td key={m.modelName} className="py-2.5 px-4 text-right text-[#78716c] dark:text-[#71717a]">
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={m.modelName} className="py-2.5 px-4 text-right">
                              <div className="font-semibold text-[#18181b] dark:text-[#f4f4f5]">
                                {formatSciCompact(c.beta, 2, true)}
                                <span className="text-[#b91c1c] dark:text-[#ef4444]">{c.stars}</span>
                              </div>
                              <div className="text-[11px] text-[#57524a] dark:text-[#a1a1aa]">
                                ({formatSciCompact(c.se, 2)})
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                    <tr className="bg-[#e8e3dc]/70 dark:bg-[#121214] font-sans">
                      <td className="py-2.5 px-5 font-medium text-[#4a453e] dark:text-[#a1a1aa]">
                        Fixed Effects / Weights
                      </td>
                      {wedgeRegressions.map((m) => (
                        <td key={m.modelName} className="py-2.5 px-4 text-right text-[11px] text-[#57524a] dark:text-[#a1a1aa]">
                          {m.fixedEffects} · {m.weighted ? 'Splink WLS' : 'OLS'}
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-[#e8e3dc]/70 dark:bg-[#121214]">
                      <td className="py-2.5 px-5 font-sans font-medium text-[#4a453e] dark:text-[#a1a1aa]">
                        Observations (N)
                      </td>
                      {wedgeRegressions.map((m) => (
                        <td key={m.modelName} className="py-2.5 px-4 text-right font-semibold text-[#18181b] dark:text-[#f4f4f5]">
                          {formatSciCompact(m.nObs, 0)}
                        </td>
                      ))}
                    </tr>
                    <tr className="bg-[#e8e3dc]/70 dark:bg-[#121214]">
                      <td className="py-2.5 px-5 font-sans font-medium text-[#4a453e] dark:text-[#a1a1aa]">
                        Adjusted R²
                      </td>
                      {wedgeRegressions.map((m) => (
                        <td key={m.modelName} className="py-2.5 px-4 text-right font-semibold text-[#18181b] dark:text-[#f4f4f5]">
                          {formatSciCompact(m.adjR2, 2)}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Side-by-Side Specification Diff + Saved Analyst Scenarios */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left: Side-by-Side Specification Diff (Spec A vs Live Spec B) */}
              <section className="lg:col-span-6 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
                      Specification Sensitivity Comparator
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      Side-by-Side Diff (Pinned A vs. Live B)
                    </h3>
                  </div>
                  {pinnedSpec && (
                    <button
                      type="button"
                      onClick={() => setPinnedSpec(null)}
                      className="text-[11px] font-mono text-[#676056] hover:text-[#b91c1c] cursor-pointer"
                    >
                      Clear Pin
                    </button>
                  )}
                </div>

                {!pinnedSpec ? (
                  <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] leading-relaxed">
                    Click <span className="font-semibold text-[#141312] dark:text-[#f2f1ed]">Pin Spec A for Diff</span> in the left calibration rail, then switch inference (e.g., HC1 → Rubin MI or Conley Spatial) or raise the Splink cutoff to inspect exact parameter drift.
                  </p>
                ) : (() => {
                  const live = wedgeRegressions[0];
                  const aWedge = pinnedSpec.result.coefficients.find((c) => c.term === 'gw_wedge');
                  const bWedge = live.coefficients.find((c) => c.term === 'gw_wedge');
                  const aOp = pinnedSpec.result.coefficients.find((c) => c.term === 'data_opacity');
                  const bOp = live.coefficients.find((c) => c.term === 'data_opacity');
                  return (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-[#c5bdb0] dark:border-[#2a2a31] font-sans text-[10.5px] uppercase text-[#5c554c] dark:text-[#8e8e99]">
                            <th className="py-2 pr-2">Metric</th>
                            <th className="py-2 px-2 text-right">Spec A ({pinnedSpec.label})</th>
                            <th className="py-2 px-2 text-right">Live Spec B</th>
                            <th className="py-2 pl-2 text-right">Δ (B − A)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228]">
                          <tr>
                            <td className="py-2 pr-2 font-sans font-medium">{renderHtmlMath('β(Δ_GW)')}</td>
                            <td className="py-2 px-2 text-right">{formatSciCompact(aWedge?.beta ?? 0, 2, true)}</td>
                            <td className="py-2 px-2 text-right font-semibold">{formatSciCompact(bWedge?.beta ?? 0, 2, true)}</td>
                            <td className="py-2 pl-2 text-right text-[#b91c1c] dark:text-[#ef4444]">
                              {formatSciCompact((bWedge?.beta ?? 0) - (aWedge?.beta ?? 0), 2, true)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-2 font-sans font-medium">{renderHtmlMath('SE(Δ_GW)')}</td>
                            <td className="py-2 px-2 text-right">{formatSciCompact(aWedge?.se ?? 0, 2)}</td>
                            <td className="py-2 px-2 text-right font-semibold">{formatSciCompact(bWedge?.se ?? 0, 2)}</td>
                            <td className="py-2 pl-2 text-right text-[#b91c1c] dark:text-[#ef4444]">
                              {formatSciCompact((bWedge?.se ?? 0) - (aWedge?.se ?? 0), 2, true)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-2 font-sans font-medium">{renderHtmlMath('β(σ_post)')}</td>
                            <td className="py-2 px-2 text-right">{formatSciCompact(aOp?.beta ?? 0, 2, true)}</td>
                            <td className="py-2 px-2 text-right font-semibold">{formatSciCompact(bOp?.beta ?? 0, 2, true)}</td>
                            <td className="py-2 pl-2 text-right">
                              {formatSciCompact((bOp?.beta ?? 0) - (aOp?.beta ?? 0), 2, true)}
                            </td>
                          </tr>
                          <tr>
                            <td className="py-2 pr-2 font-sans font-medium">Adj. R² / N</td>
                            <td className="py-2 px-2 text-right">
                              {formatSciCompact(pinnedSpec.result.adjR2, 3)} / {pinnedSpec.result.nObs}
                            </td>
                            <td className="py-2 px-2 text-right font-semibold">
                              {formatSciCompact(live.adjR2, 3)} / {live.nObs}
                            </td>
                            <td className="py-2 pl-2 text-right">
                              {formatSciCompact(live.adjR2 - pinnedSpec.result.adjR2, 3, true)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}
              </section>

              {/* Right: Saved Scenarios & Team Workspace JSON Snapshot */}
              <section className="lg:col-span-6 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
                      Persistent Research Notebook · Shareable Team Snapshot
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      Saved Scenarios &amp; Analyst Notes
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [
                            JSON.stringify(
                              {
                                schema: 'gg_esg_workspace_snapshot_v2',
                                exportedAt: new Date().toISOString(),
                                scenarios: savedScenarios,
                              },
                              null,
                              2
                            ),
                          ],
                          { type: 'application/json;charset=utf-8' }
                        );
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'gg_esg_workspace_snapshot.json';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        URL.revokeObjectURL(url);
                      }}
                      className="h-7 px-2 text-[10.5px] font-medium bg-[#e8e3dc] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Export JSON
                    </button>
                    <label className="h-7 px-2 text-[10.5px] font-medium bg-[#e8e3dc] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1 cursor-pointer">
                      <Upload className="w-3 h-3" />
                      Import
                      <input
                        type="file"
                        accept=".json"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (!f) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            try {
                              const parsed = JSON.parse(String(reader.result ?? '{}'));
                              if (Array.isArray(parsed?.scenarios)) {
                                setSavedScenarios(parsed.scenarios.slice(0, 8));
                              }
                            } catch {
                              // Ignore malformed snapshot
                            }
                          };
                          reader.readAsText(f);
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={scenarioNote}
                    onChange={(e) => setScenarioNote(e.target.value)}
                    placeholder="Add specification memo (e.g., Referee 2 strict Rubin MI)..."
                    className="flex-1 h-9 px-3 text-xs bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const m1 = wedgeRegressions[0];
                      const cW = m1.coefficients.find((c) => c.term === 'gw_wedge');
                      const item: SavedScenario = {
                        id: `${Date.now()}`,
                        name: `p≥${matchThreshold.toFixed(2)} · ${inferenceMode}`,
                        note: scenarioNote.trim() || 'Saved calibration snapshot',
                        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        matchThreshold,
                        useSplinkWeights,
                        absorbSectorFe,
                        inferenceMode,
                        betaWedge: cW?.beta ?? 0,
                        seWedge: cW?.se ?? 0,
                        adjR2: m1.adjR2,
                        nObs: m1.nObs,
                      };
                      setSavedScenarios((prev) => [item, ...prev].slice(0, 6));
                      setScenarioNote('');
                    }}
                    className="h-9 px-3.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Save Spec
                  </button>
                </div>

                <div className="divide-y divide-[#dfd8cd] dark:divide-[#222228] max-h-36 overflow-y-auto text-xs">
                  {savedScenarios.length === 0 ? (
                    <div className="py-3 text-[#676056] dark:text-[#8a8a95]">
                      No saved scenarios yet. Capture active calibrations above to build an audit log across sessions.
                    </div>
                  ) : (
                    savedScenarios.map((sc) => (
                      <div key={sc.id} className="py-2 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeMatchThreshold(sc.matchThreshold);
                            setUseSplinkWeights(sc.useSplinkWeights);
                            setAbsorbSectorFe(sc.absorbSectorFe);
                            onChangeInferenceMode(sc.inferenceMode);
                          }}
                          className="text-left min-w-0 flex-1 hover:text-[#b91c1c] dark:hover:text-[#ef4444] cursor-pointer"
                        >
                          <div className="font-medium text-[#141312] dark:text-[#f2f1ed] truncate">
                            {sc.note}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#676056] dark:text-[#8a8a95] truncate">
                            {sc.name} · β = {formatSciCompact(sc.betaWedge, 2, true)} ({formatSciCompact(sc.seWedge, 2)}) · N = {sc.nObs}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSavedScenarios((prev) => prev.filter((x) => x.id !== sc.id))
                          }
                          aria-label="Delete saved scenario"
                          className="p-1 text-[#7c7469] hover:text-[#b91c1c] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>

            {/* Staggered Difference-in-Differences Event-Study Plate (Callaway-Sant'Anna / Sun-Abraham) */}
            <EditorialFigureFrame
              kicker="GG-ESG CAUSAL IDENTIFICATION  ·  STAGGERED EVENT-STUDY DiD"
              title="Dynamic Credit-Spread Repricing Around Exogenous Carbon & Audit Shocks"
              subtitle={`${staggeredDid.estimatorName} · Treated N = ${staggeredDid.treatedN}, Control N = ${staggeredDid.controlN} · Post-Shock ATT = ${formatSciCompact(staggeredDid.postAtt, 2, true, 'bps')} · Pre-Trend Wald p = ${formatSciCompact(staggeredDid.preTrendPValue, 3)}`}
              source="Source: GG-ESG Panel Event-Time Decomposition around Regulatory / Carbon-Pricing Audit Shocks."
              methodology="Reference Period t − 1 = 0 · 95% Confidence Intervals (±1.96 SE)"
              exportFilename="fig02b_staggered_did_event_study_300dpi.png"
              width={880}
              plotHeight={270}
              toolbarRight={`Callaway–Sant’Anna / Sun–Abraham ATT = ${formatSciCompact(staggeredDid.postAtt, 2, true, 'bps')} per +1σ Δ_GW · Parallel Pre-Trends p = ${formatSciCompact(staggeredDid.preTrendPValue, 3)}`}
            >
              {(() => {
                const minY = -20;
                const maxY = Math.max(55, ...staggeredDid.points.map((p) => p.ciHigh + 8));
                const toY = (v: number) => 218 - ((v - minY) / (maxY - minY)) * 174;
                const toX = (idx: number) => 116 + idx * 112;
                const zeroY = toY(0);
                const shockX = (toX(2) + toX(3)) / 2;

                return (
                  <g>
                    {/* Post-shock shaded region */}
                    <rect x={shockX} y="36" width={830 - shockX} height="182" fill="rgba(159, 29, 53, 0.04)" />

                    {/* Horizontal Gridlines */}
                    {[-20, 0, 20, 40, 60].filter((t) => t <= maxY).map((tick) => {
                      const y = toY(tick);
                      return (
                        <g key={tick}>
                          <line
                            x1="78"
                            y1={y}
                            x2="830"
                            y2={y}
                            stroke={tick === 0 ? EDITORIAL_PALETTE.spineSlate : EDITORIAL_PALETTE.gridLight}
                            strokeWidth={tick === 0 ? '1' : '0.7'}
                            strokeDasharray={tick === 0 ? '4 3' : undefined}
                          />
                          <text x="70" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.6" fontFamily="'IBM Plex Mono', monospace">
                            {formatSciCompact(tick, 0, tick > 0)}
                          </text>
                        </g>
                      );
                    })}

                    <line x1="78" y1="36" x2="78" y2="218" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
                    <line x1="78" y1="218" x2="830" y2="218" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

                    {/* Shock intervention dashed gold rule */}
                    <line x1={shockX} y1="36" x2={shockX} y2="218" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="1.2" strokeDasharray="3 3" />
                    <text x={shockX + 8} y="50" fill={EDITORIAL_PALETTE.imperialClaret} fontSize="8.4" fontWeight="700" fontFamily="'IBM Plex Sans', sans-serif">
                      Exogenous Carbon / Audit Shock (t = 0)
                    </text>

                    {/* Connecting trajectory line */}
                    <path
                      d={staggeredDid.points
                        .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${toX(idx)},${toY(p.att).toFixed(1)}`)
                        .join(' ')}
                      fill="none"
                      stroke={EDITORIAL_PALETTE.prussianBlue}
                      strokeWidth="2"
                    />

                    {/* Error bars + white-centered markers */}
                    {staggeredDid.points.map((p, idx) => {
                      const x = toX(idx);
                      const y = toY(p.att);
                      const yLo = toY(p.ciLow);
                      const yHi = toY(p.ciHigh);
                      const isPost = p.relPeriod >= 0;
                      const strokeCol = isPost ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.prussianBlue;
                      return (
                        <g key={p.relPeriod}>
                          {p.se > 0 && (
                            <>
                              <line x1={x} y1={yHi} x2={x} y2={yLo} stroke={strokeCol} strokeWidth="1.4" />
                              <line x1={x - 5} y1={yHi} x2={x + 5} y2={yHi} stroke={strokeCol} strokeWidth="1.4" />
                              <line x1={x - 5} y1={yLo} x2={x + 5} y2={yLo} stroke={strokeCol} strokeWidth="1.4" />
                            </>
                          )}
                          <circle
                            cx={x}
                            cy={y}
                            r="4.4"
                            fill="#ffffff"
                            stroke={strokeCol}
                            strokeWidth="1.8"
                          />
                          <text x={x} y="236" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.6" fontWeight="600" fontFamily="'IBM Plex Mono', monospace">
                            {p.label}
                          </text>
                        </g>
                      );
                    })}

                    <text x="454" y="256" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="9.4" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                      Event Time Relative to Regulatory / Carbon-Audit Shock (Quarters)
                    </text>
                    <text
                      x="20"
                      y="128"
                      textAnchor="middle"
                      fill={EDITORIAL_PALETTE.obsidian}
                      fontSize="9.2"
                      fontWeight="600"
                      fontFamily="'IBM Plex Sans', sans-serif"
                      transform="rotate(-90 20 128)"
                    >
                      ATT Credit Spread (bps / +1σ Δ_GW)
                    </text>
                  </g>
                );
              })()}
            </EditorialFigureFrame>

            {/* Wave 2 Frontier Causal Robustness: 32-Spec Specification Curve + 2SLS IV + Oster (2019) + Double ML + Bayesian Prior Sensitivity */}
            <SpecificationCurveSection
              allPanel={allPanel}
              activePanel={activePanel}
              audienceMode={audienceMode}
            />
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODEL 2: MRIO SUPPLY-CHAIN CONTAGION (Leontief L=(I-A)^-1 + PageRank) */}
      {/* ===================================================================== */}
      {activeModel === 'contagion' && (
        <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <aside className="lg:col-span-3 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Upstream Shock Cascade
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5 leading-relaxed">
                Inject single or simultaneous multi-sector upstream carbon shocks and trace propagation across L = (I − A)⁻¹.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="shock-sector" className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99]">
                Primary Shock Sector
              </label>
              <select
                id="shock-sector"
                value={shockSectorIdx}
                onChange={(e) => onChangeShockSectorIdx(Number(e.target.value))}
                className="w-full h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs text-[#141312] dark:text-[#f2f1ed]"
              >
                {MRIO_SECTORS.map((s, idx) => (
                  <option key={s.id} value={idx}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <label htmlFor="shock-pct" className="font-medium text-[#27272a] dark:text-[#e4e4e7]">
                  Primary Intensity Shock (+Δf₁)
                </label>
                <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444] tabular-nums">
                  {formatSciCompact(shockPct, 0, true, '%')}
                </span>
              </div>
              <input
                id="shock-pct"
                type="range"
                min={0}
                max={100}
                step={5}
                value={shockPct}
                onChange={(e) => onChangeShockPct(Number(e.target.value))}
                className="w-full"
              />
            </div>

            {/* Named Real-World Policy Stress-Test Presets */}
            <div className="space-y-1.5 text-xs pt-3 border-t border-[#d9d2c7] dark:border-[#242429]">
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#b91c1c] dark:text-[#ef4444]">
                Real-World Policy Stress Presets
              </div>
              <div className="space-y-1.5">
                {[
                  {
                    label: 'EU CBAM €120/t Border Tariff',
                    s1: 1,
                    p1: 60,
                    s2: 2,
                    p2: 45,
                  },
                  {
                    label: 'Global Methane Pledge Enforcement',
                    s1: 0,
                    p1: 75,
                    s2: 6,
                    p2: 35,
                  },
                  {
                    label: 'ISSB S2 / SEC Scope 3 Mandate',
                    s1: 0,
                    p1: 40,
                    s2: 4,
                    p2: 50,
                  },
                ].map((pol) => (
                  <button
                    key={pol.label}
                    type="button"
                    onClick={() => {
                      onChangeShockSectorIdx(pol.s1);
                      onChangeShockPct(pol.p1);
                      onChangeSecondShockIdx(pol.s2);
                      onChangeSecondShockPct(pol.p2);
                    }}
                    className="w-full text-left px-2.5 py-1.5 text-[11px] font-medium bg-[#e8e3dc] dark:bg-[#101012] hover:bg-[#ddd6cb] dark:hover:bg-[#1e1e24] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#e4e4ec] transition-colors cursor-pointer"
                  >
                    {pol.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Simultaneous Secondary Sector Shock */}
            <div className="space-y-1.5 text-xs pt-3 border-t border-[#d9d2c7] dark:border-[#242429]">
              <label htmlFor="shock-sector-2" className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99]">
                Simultaneous Secondary Shock
              </label>
              <select
                id="shock-sector-2"
                value={secondShockIdx}
                onChange={(e) => onChangeSecondShockIdx(Number(e.target.value))}
                className="w-full h-8 px-2 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs text-[#141312] dark:text-[#f2f1ed]"
              >
                <option value={-1}>None (Single-Sector Shock)</option>
                {MRIO_SECTORS.map((s, idx) => (
                  <option key={s.id} value={idx}>
                    + {s.code} · {s.shortName}
                  </option>
                ))}
              </select>
              {secondShockIdx >= 0 && (
                <div className="space-y-1 pt-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#57524a] dark:text-[#a1a1aa]">Secondary (+Δf₂)</span>
                    <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                      +{secondShockPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={secondShockPct}
                    onChange={(e) => onChangeSecondShockPct(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5 text-xs pt-3 border-t border-[#d9d2c7] dark:border-[#242429]">
              <div className="flex justify-between">
                <label htmlFor="mrio-prune" className="font-medium text-[#27272a] dark:text-[#e4e4e7]">
                  Graph Edge Pruning Threshold
                </label>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f4f4f5] tabular-nums">
                  {formatSciCompact(mrioPrune, 3)}
                </span>
              </div>
              <input
                id="mrio-prune"
                type="range"
                min={0.005}
                max={0.14}
                step={0.005}
                value={mrioPrune}
                onChange={(e) => setMrioPrune(Number(e.target.value))}
                className="w-full"
              />
              <div className="text-[11px] font-mono text-[#57524a] dark:text-[#a1a1aa]">
                Active directed edges: {formatSciCompact(mrioShocked.edges.length, 0)} / {formatSciCompact(56, 0)}
              </div>
            </div>

            <div className="pt-3 border-t border-[#d9d2c7] dark:border-[#242429] space-y-2 text-xs">
              <div className="font-semibold text-[#27272a] dark:text-[#e4e4e7]">
                Contagion Centrality Rank
              </div>
              <div className="divide-y divide-[#ded8cd] dark:divide-[#242429]">
                {MRIO_SECTORS.map((s, idx) => {
                  const baseS3 = mrioBase.scope3Intensity[idx];
                  const shockS3 = mrioShocked.scope3Intensity[idx];
                  const pctJump = baseS3 > 0 ? ((shockS3 - baseS3) / baseS3) * 100 : 0;
                  return (
                    <div key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                      <span className="text-[#27272a] dark:text-[#d4d4d8] truncate">{s.shortName}</span>
                      <div className="font-mono tabular-nums text-[11px] shrink-0">
                        <span className="text-[#18181b] dark:text-[#f4f4f5] font-medium">
                          {formatSciCompact(mrioShocked.contagionWeight[idx], 3)}
                        </span>
                        {pctJump > 0.1 && (
                          <span className="text-[#b91c1c] dark:text-[#ef4444] ml-1.5">
                            {formatSciCompact(pctJump, 1, true, '%')} S3
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Dual-Panel Publication Figure: Network + Leontief Heatmap */}
          <div className="lg:col-span-9 flex flex-col">
            <EditorialFigureFrame
              kicker="GG-ESG FRAMEWORK 02  ·  SUPPLY-CHAIN NETWORK DOUBLE MATERIALITY"
              title="MRIO Embodied-Carbon Contagion Graph and Leontief Upstream Multipliers"
              subtitle={`Shock Origin: ${MRIO_SECTORS[shockSectorIdx].name} (${formatSciCompact(shockPct, 0, true, '%')} direct intensity) · Edge pruning ≥ ${formatSciCompact(mrioPrune, 3)} tCO₂e/$1k`}
              source="Source: GLORIA / EXIOBASE 3 sparse technical coefficient matrix A; Stage B R (Matrix + igraph)."
              methodology="Leontief Inverse L = (I − A)⁻¹ · Directed Weighted PageRank Centrality"
              exportFilename="fig03_mrio_supply_chain_contagion_300dpi.png"
              width={880}
              plotHeight={415}
              className="h-full"
              toolbarRight={`Shocked Sector: ${MRIO_SECTORS[shockSectorIdx].shortName} (${formatSciCompact(shockPct, 0, true, '%')}) · ${formatSciCompact(mrioShocked.edges.length, 0)} directed edges`}
            >
              <defs>
                <marker id="ed-arrow-prussian" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={EDITORIAL_PALETTE.prussianBlue} />
                </marker>
                <marker id="ed-arrow-claret" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={EDITORIAL_PALETTE.imperialClaret} />
                </marker>
                <linearGradient id="mrio-heat-bar" x1="0%" y1="0%" x2="100%" y2="0%">
                  {SEQUENTIAL_RAMP.map((hex, idx) => (
                    <stop key={hex} offset={`${(idx / (SEQUENTIAL_RAMP.length - 1)) * 100}%`} stopColor={hex} />
                  ))}
                </linearGradient>
              </defs>

              {/* PANEL A: Directed Supply-Chain Graph (Left half) */}
              <g>
                <text x="32" y="20" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                  A. Directed Embodied-Carbon Contagion Graph
                </text>

                {(() => {
                  const cx = 228;
                  const cy = 208;
                  const rx = 148;
                  const ry = 128;
                  const coords = MRIO_SECTORS.map((_, idx) => {
                    const angle = (idx / MRIO_SECTORS.length) * Math.PI * 2 - Math.PI / 2;
                    return {
                      x: cx + rx * Math.cos(angle),
                      y: cy + ry * Math.sin(angle),
                    };
                  });
                  const maxEdge = Math.max(0.01, ...mrioShocked.edges.map((e) => e.weight));

                  return (
                    <>
                      {mrioShocked.edges.map((edge) => {
                        const p1 = coords[edge.from];
                        const p2 = coords[edge.to];
                        const isShockOut = shockPct > 0 && edge.from === shockSectorIdx;
                        const isHover =
                          hoveredSectorIdx !== null &&
                          (edge.from === hoveredSectorIdx || edge.to === hoveredSectorIdx);
                        const strokeW = 0.75 + (edge.weight / maxEdge) * 2.8;
                        const dx = p2.x - p1.x;
                        const dy = p2.y - p1.y;
                        const dist = Math.hypot(dx, dy) || 1;
                        const x1 = p1.x + (dx / dist) * 22;
                        const y1 = p1.y + (dy / dist) * 22;
                        const x2 = p2.x - (dx / dist) * 25;
                        const y2 = p2.y - (dy / dist) * 25;

                        return (
                          <line
                            key={`${edge.from}-${edge.to}`}
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={
                              isShockOut
                                ? EDITORIAL_PALETTE.imperialClaret
                                : isHover
                                  ? EDITORIAL_PALETTE.prussianBlue
                                  : '#cbd5e1'
                            }
                            strokeOpacity={isShockOut || isHover ? 0.88 : 0.65}
                            strokeWidth={strokeW}
                            markerEnd={isShockOut ? 'url(#ed-arrow-claret)' : 'url(#ed-arrow-prussian)'}
                          />
                        );
                      })}

                      {MRIO_SECTORS.map((s, idx) => {
                        const pos = coords[idx];
                        const pr = mrioShocked.contagionWeight[idx];
                        const r = 16 + pr * 58;
                        const isShocked = shockPct > 0 && idx === shockSectorIdx;
                        const baseS3 = mrioBase.scope3Intensity[idx];
                        const shockS3 = mrioShocked.scope3Intensity[idx];
                        const pctJump = baseS3 > 0 ? ((shockS3 - baseS3) / baseS3) * 100 : 0;

                        return (
                          <g
                            key={s.id}
                            onMouseEnter={() => setHoveredSectorIdx(idx)}
                            onMouseLeave={() => setHoveredSectorIdx(null)}
                            className="cursor-pointer"
                          >
                            <circle
                              cx={pos.x}
                              cy={pos.y}
                              r={r}
                              fill={isShocked ? '#fff5f5' : EDITORIAL_PALETTE.alabaster}
                              stroke={
                                isShocked
                                  ? EDITORIAL_PALETTE.imperialClaret
                                  : hoveredSectorIdx === idx
                                    ? EDITORIAL_PALETTE.prussianBlue
                                    : EDITORIAL_PALETTE.obsidian
                              }
                              strokeWidth={isShocked || hoveredSectorIdx === idx ? 2 : 1.1}
                            />
                            <text
                              x={pos.x}
                              y={pos.y - 1}
                              textAnchor="middle"
                              fill={EDITORIAL_PALETTE.obsidian}
                              fontSize="8.8"
                              fontWeight="700"
                              fontFamily="'IBM Plex Sans', sans-serif"
                            >
                              {s.shortName}
                            </text>
                            <text
                              x={pos.x}
                              y={pos.y + 10}
                              textAnchor="middle"
                              fill={pctJump > 4 ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.footerSlate}
                              fontSize="7.8"
                              fontFamily="'IBM Plex Mono', monospace"
                            >
                              {formatSciCompact(pr, 3)}
                            </text>
                          </g>
                        );
                      })}
                    </>
                  );
                })()}

                {/* Panel A Legend */}
                <g transform="translate(32, 370)">
                  <rect x="0" y="0" width="388" height="28" rx="3" fill="#ffffff" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.85" />
                  <line x1="12" y1="14" x2="32" y2="14" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="2" />
                  <text x="38" y="17" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontFamily="'IBM Plex Sans', sans-serif">
                    Shocked Cascade Flow
                  </text>
                  <line x1="158" y1="14" x2="178" y2="14" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="1.6" />
                  <text x="184" y="17" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontFamily="'IBM Plex Sans', sans-serif">
                    Baseline Embodied Flow
                  </text>
                  <text x="314" y="17" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
                    r ∝ PageRank
                  </text>
                </g>
              </g>

              {/* PANEL B: Embodied Flow Heatmap (Right half, exact 6-stop sequential ramp) */}
              <g transform="translate(454, 0)">
                <text x="0" y="20" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                  B. Upstream Embodied Flow Matrix (tCO₂e / $1k)
                </text>

                {/* Column labels */}
                {MRIO_SECTORS.map((colS, j) => (
                  <text
                    key={colS.id}
                    x={74 + j * 40 + 19}
                    y={46}
                    textAnchor="middle"
                    fill={EDITORIAL_PALETTE.subtitleSlate}
                    fontSize="7.4"
                    fontWeight="600"
                    fontFamily="'IBM Plex Sans', sans-serif"
                  >
                    {colS.shortName.split(' ')[0]}
                  </text>
                ))}

                {/* Matrix Cells */}
                {MRIO_SECTORS.map((rowS, i) => (
                  <g key={rowS.id}>
                    <text
                      x="68"
                      y={54 + i * 35 + 21}
                      textAnchor="end"
                      fill={i === shockSectorIdx && shockPct > 0 ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.obsidian}
                      fontSize="8.2"
                      fontWeight={i === shockSectorIdx && shockPct > 0 ? '700' : '500'}
                      fontFamily="'IBM Plex Sans', sans-serif"
                    >
                      {rowS.shortName}
                    </text>
                    {MRIO_SECTORS.map((colS, j) => {
                      const val = mrioShocked.embodiedFlow[i][j];
                      const norm = Math.min(1, val / 0.55);
                      const cellBg =
                        i === j
                          ? EDITORIAL_PALETTE.alabaster
                          : val === 0
                            ? '#ffffff'
                            : interpolateEditorialRamp(norm);
                      const darkText = i === j || norm < 0.58;
                      return (
                        <g key={colS.id}>
                          <rect
                            x={74 + j * 40}
                            y={54 + i * 35}
                            width="38"
                            height="33"
                            fill={cellBg}
                            stroke="#ffffff"
                            strokeWidth="1"
                          />
                          <text
                            x={74 + j * 40 + 19}
                            y={54 + i * 35 + 20}
                            textAnchor="middle"
                            fill={darkText ? EDITORIAL_PALETTE.obsidian : '#ffffff'}
                            fontSize="7.8"
                            fontFamily="'IBM Plex Mono', monospace"
                          >
                            {i === j ? '—' : formatSciCompact(val, 2)}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                ))}

                {/* Slim Sequential Colorbar under Heatmap */}
                <g transform="translate(74, 348)">
                  <rect x="0" y="6" width="318" height="9" rx="2" fill="url(#mrio-heat-bar)" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.7" />
                  <text x="0" y="28" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
                    0.00 tCO₂e/$1k
                  </text>
                  <text x="159" y="28" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
                    0.28
                  </text>
                  <text x="318" y="28" textAnchor="end" fill={EDITORIAL_PALETTE.imperialClaret} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
                    0.55+ (Bottleneck)
                  </text>
                </g>
              </g>
            </EditorialFigureFrame>
          </div>
        </div>

        {/* Structural Path Analysis (SPA) 1st/2nd/3rd-Tier Upstream Supply-Chain Paths */}
        <section className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Structural Path Analysis (SPA): Dominant Tier-1, Tier-2 &amp; Tier-3 Carbon Supply Chains
              </h3>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
                Exact power-series decomposition of L = I + A + A² + A³ showing the highest-intensity upstream paths feeding the selected downstream sector.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="spa-target" className="text-[#5c554c] dark:text-[#8e8e99] whitespace-nowrap">
                Downstream Target:
              </label>
              <select
                id="spa-target"
                value={spaTargetIdx}
                onChange={(e) => setSpaTargetIdx(Number(e.target.value))}
                className="h-8 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs text-[#141312] dark:text-[#f2f1ed]"
              >
                {MRIO_SECTORS.map((s, idx) => (
                  <option key={s.id} value={idx}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[10.5px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                  <th className="py-2.5 px-6">Rank</th>
                  <th className="py-2.5 px-3">Supply-Chain Tier</th>
                  <th className="py-2.5 px-4">Upstream Transmission Path (Origin → Target)</th>
                  <th className="py-2.5 px-4 text-right">Embodied Intensity (tCO₂e/$1k)</th>
                  <th className="py-2.5 px-6 text-right">Share of Target Scope 3</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
                {structuralPaths.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-[#ece7df] dark:hover:bg-[#1c1c21]">
                    <td className="py-2.5 px-6 text-[#676056] dark:text-[#8a8a95]">0{idx + 1}</td>
                    <td className="py-2.5 px-3 font-sans font-medium text-[#141312] dark:text-[#f2f1ed]">
                      Tier {p.tier}
                    </td>
                    <td className="py-2.5 px-4 font-sans text-[#2b2824] dark:text-[#d4d4dc]">
                      {p.chainLabels.join(' → ')}
                    </td>
                    <td className="py-2.5 px-4 text-right font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      {formatSciCompact(p.embodiedIntensity, 4)}
                    </td>
                    <td className="py-2.5 px-6 text-right text-[#b91c1c] dark:text-[#ef4444] font-semibold">
                      {formatSciCompact(p.shareOfTargetScope3Pct, 1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODEL 3: STATE-DEPENDENT TAIL-RISK ESG (Convex Insurance Theory)      */}
      {/* ===================================================================== */}
      {activeModel === 'tailrisk' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <aside className="lg:col-span-3 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-6">
              <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Markov Regime Calibration
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5 leading-relaxed">
                Adjust climate-policy uncertainty and crisis transition probability to inspect convex downside protection.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <label htmlFor="m3-unc" className="font-medium text-[#27272a] dark:text-[#e4e4e7]">
                  Climate Policy Uncertainty
                </label>
                <span className="font-mono font-semibold text-[#b91c1c] dark:text-[#ef4444] tabular-nums">
                  {formatSciCompact(uncertaintyIdx, 2)}×
                </span>
              </div>
              <input
                id="m3-unc"
                type="range"
                min={0.5}
                max={2.5}
                step={0.1}
                value={uncertaintyIdx}
                onChange={(e) => setUncertaintyIdx(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <label htmlFor="m3-prob" className="font-medium text-[#27272a] dark:text-[#e4e4e7]">
                  {renderHtmlMath('Crisis Regime Prob. (π_S=1)')}
                </label>
                <span className="font-mono font-semibold text-[#18181b] dark:text-[#f4f4f5] tabular-nums">
                  {formatSciCompact(crisisProb, 2)}
                </span>
              </div>
              <input
                id="m3-prob"
                type="range"
                min={0.05}
                max={0.5}
                step={0.05}
                value={crisisProb}
                onChange={(e) => setCrisisProb(Number(e.target.value))}
                className="w-full"
              />
            </div>

              </div>
              {(() => {
                const leaders = activePanel.filter((r) => r.gwWedge <= -0.5);
                const wash = activePanel.filter((r) => r.gwWedge >= 0.8);
                const leaderVar = mean(leaders.map((r) => r.tailRiskVarPct)) * (0.7 + 0.25 * uncertaintyIdx);
                const washVar = mean(wash.map((r) => r.tailRiskVarPct)) * (0.7 + 0.45 * uncertaintyIdx);
                const compression = washVar - leaderVar;
                const tranquilPremium = -0.35;
                const expectedConvexGain =
                  (1 - crisisProb) * tranquilPremium + crisisProb * compression * 1.45;

                return (
                  <div className="pt-4 border-t border-[#d9d2c7] dark:border-[#242429] space-y-3 text-xs">
                    <div>
                      <div className="text-[#57524a] dark:text-[#a1a1aa]">Tranquil Compliance Carry</div>
                      <div className="font-mono text-base font-semibold tabular-nums text-[#18181b] dark:text-[#f4f4f5]">
                        {formatSci(tranquilPremium, 2, { signed: true, unit: '% · yr⁻¹' })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#57524a] dark:text-[#a1a1aa]">Crisis 95% VaR Compression</div>
                      <div className="font-mono text-base font-semibold tabular-nums text-[#0f766e] dark:text-emerald-400">
                        {formatSci(-compression, 2, { unit: 'pp avoided' })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#57524a] dark:text-[#a1a1aa]">State-Weighted Convex Payoff</div>
                      <div className="font-mono text-base font-semibold tabular-nums text-[#b91c1c] dark:text-[#ef4444]">
                        {formatSci(expectedConvexGain, 2, { signed: true, unit: '% net' })}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </aside>

            <div className="lg:col-span-9 flex flex-col">
              <EditorialFigureFrame
                kicker="GG-ESG FRAMEWORK 03  ·  CONVEX INSURANCE THEORY"
                title="State-Dependent Tail-Risk Protection Across Macro-Climate Regimes"
                subtitle={`Markov-switching payoff spread: Verified Leaders minus High-Wedge Greenwashers (Uncertainty = ${formatSciCompact(uncertaintyIdx, 2)}×, π_Crisis = ${formatSciCompact(crisisProb, 2)})`}
                source="Source: GG-ESG Panel & Macro-Climate Regulatory Uncertainty Local Projections."
                methodology="Markov-Switching VaR / ES · White-centered markers every 0.5σ"
                exportFilename="fig04_convex_tail_risk_insurance_300dpi.png"
                width={880}
                plotHeight={330}
                className="h-full"
                toolbarRight={`Convex Insurance Curve · Uncertainty ${formatSciCompact(uncertaintyIdx, 2)}×`}
              >
              <text x="32" y="18" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.5" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                A. Convex Payoff Spread vs. Linear Fama-French Benchmark
              </text>

              {/* Legend Box (#ffffff, #d6d3cb frame) */}
              <g transform="translate(502, 2)">
                <rect x="0" y="0" width="346" height="26" rx="3" fill="#ffffff" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.85" />
                <line x1="12" y1="13" x2="32" y2="13" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="2.2" />
                <circle cx="22" cy="13" r="3.2" fill="#ffffff" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="1.6" />
                <text x="38" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.5" fontFamily="'IBM Plex Sans', sans-serif">
                  Convex Insurance (Proposed)
                </text>
                <line x1="184" y1="13" x2="204" y2="13" stroke={EDITORIAL_PALETTE.terracotta} strokeWidth="1.6" strokeDasharray="4 3" />
                <text x="210" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.5" fontFamily="'IBM Plex Sans', sans-serif">
                  Linear ESG Alpha Baseline
                </text>
              </g>

              {/* Crisis Regime Shaded Zone */}
              <rect x="466" y="42" width="364" height="236" fill="rgba(159, 29, 53, 0.045)" />

              {/* Gridlines & Left/Bottom Spines */}
              {[-2, 0, 2, 4, 6, 8].map((val) => {
                const y = 278 - ((val + 2) / 10) * 236;
                return (
                  <g key={val}>
                    <line
                      x1="82"
                      y1={y}
                      x2="830"
                      y2={y}
                      stroke={val === 0 ? EDITORIAL_PALETTE.spineSlate : EDITORIAL_PALETTE.gridLight}
                      strokeWidth={val === 0 ? '0.95' : '0.7'}
                      strokeDasharray={val === 0 ? '4 3' : undefined}
                    />
                    <text x="74" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="9.0" fontFamily="'IBM Plex Mono', monospace">
                      {formatSciCompact(val, 0, val > 0, '%')}
                    </text>
                  </g>
                );
              })}

              {[0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0].map((s) => {
                const x = 82 + (s / 3.0) * 748;
                return (
                  <g key={s}>
                    <line x1={x} y1="42" x2={x} y2="278" stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                    <text x={x} y="294" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="9.0" fontFamily="'IBM Plex Mono', monospace">
                      {formatSciCompact(s, 1, false, 'σ')}
                    </text>
                  </g>
                );
              })}

              <line x1="82" y1="42" x2="82" y2="278" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
              <line x1="82" y1="278" x2="830" y2="278" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

              {/* Regime Threshold Line */}
              <line x1="466" y1="42" x2="466" y2="278" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="1" strokeDasharray="3 3" />
              <text
                x="474"
                y="58"
                fill={EDITORIAL_PALETTE.imperialClaret}
                fontSize="8.8"
                fontWeight="700"
                fontFamily="'IBM Plex Sans', sans-serif"
                paintOrder="stroke"
                stroke="#ffffff"
                strokeWidth="3"
              >
                {renderSvgMath('Crisis / Carbon-Pricing Shock Regime (S_t = 1)')}
              </text>
              <text x="96" y="58" fill={EDITORIAL_PALETTE.subtitleSlate} fontSize="8.8" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                {renderSvgMath('Tranquil Regime (S_t = 0)')}
              </text>

              {/* Linear Baseline (Warm Terracotta #c86d2d) */}
              <line x1="82" y1="227" x2="830" y2="215" stroke={EDITORIAL_PALETTE.terracotta} strokeWidth="1.7" strokeDasharray="5 4" />

              {/* Convex Insurance Curve (Royal Prussian Blue #1d4e89 + White-Centered Markers) */}
              {(() => {
                const pts: Array<[number, number]> = [];
                const markers: Array<[number, number]> = [];
                for (let i = 0; i <= 60; i++) {
                  const stress = (i / 60) * 3.0;
                  const payoff =
                    -0.42 +
                    0.15 * stress +
                    Math.pow(Math.max(0, stress - 1.15), 2.15) * (1.25 * uncertaintyIdx);
                  const clamped = Math.min(7.8, Math.max(-1.8, payoff));
                  const x = 82 + (i / 60) * 748;
                  const y = 278 - ((clamped + 2) / 10) * 236;
                  pts.push([x, y]);
                  if (i % 10 === 0) markers.push([x, y]);
                }
                const d = pts
                  .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
                  .join(' ');
                return (
                  <>
                    <path d={d} fill="none" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="2.4" />
                    {markers.map(([mx, my], idx) => (
                      <circle
                        key={idx}
                        cx={mx}
                        cy={my}
                        r="4"
                        fill="#ffffff"
                        stroke={EDITORIAL_PALETTE.prussianBlue}
                        strokeWidth="1.6"
                      />
                    ))}
                  </>
                );
              })()}

              {/* White-bordered Gold Callout Pill in Tranquil Whitespace */}
              <g>
                <line x1="274" y1="146" x2="210" y2="232" stroke={EDITORIAL_PALETTE.hairlineGold} strokeWidth="0.9" />
                <rect x="112" y="114" width="218" height="36" rx="4" fill="#ffffff" stroke={EDITORIAL_PALETTE.hairlineGold} strokeWidth="0.9" />
                <text x="120" y="128" fill={EDITORIAL_PALETTE.kickerGold} fontSize="8" fontWeight="700" fontFamily="'IBM Plex Sans', sans-serif">
                  COMPLIANCE INSURANCE CARRY
                </text>
                <text x="120" y="141" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
                  Modest −35 bps drag buys convex tail hedge
                </text>
              </g>

              <text x="456" y="316" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="10" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                Macro-Climate &amp; Regulatory Uncertainty Index (Standard Deviations)
              </text>
              <text
                x="20"
                y="160"
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="10"
                fontWeight="600"
                fontFamily="'IBM Plex Sans', sans-serif"
                transform="rotate(-90 20 160)"
              >
                Excess Return Spread (%)
              </text>
            </EditorialFigureFrame>
            </div>
          </div>

          {/* Full-Width Empirical Left-Tail Booktabs Table */}
          <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
              <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a]">
                <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                  Empirical Left-Tail VaR (95%) &amp; Expected Shortfall (99%) by Wedge Cohort
                </h3>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                    <th className="py-3 px-6 font-semibold">Entity Cohort</th>
                    <th className="py-3 px-4 text-right font-semibold">Firms (N)</th>
                    <th className="py-3 px-4 text-right font-semibold">Tranquil 95% VaR</th>
                    <th className="py-3 px-4 text-right font-semibold">Crisis 95% VaR</th>
                    <th className="py-3 px-6 text-right font-semibold">Crisis 99% ES</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ded8cd] dark:divide-[#242429] font-mono tabular-nums">
                  {[
                    {
                      label: 'Verified Biophysical Leaders (Δ_GW ≤ −0.6)',
                      rows: activePanel.filter((r) => r.gwWedge <= -0.6),
                      mult: 1.0,
                    },
                    {
                      label: 'Sector-Aligned Entities (−0.6 < Δ_GW < +0.8)',
                      rows: activePanel.filter((r) => r.gwWedge > -0.6 && r.gwWedge < 0.8),
                      mult: 1.15,
                    },
                    {
                      label: 'High-Wedge Greenwashers (Δ_GW ≥ +0.8)',
                      rows: activePanel.filter((r) => r.gwWedge >= 0.8),
                      mult: 1.42,
                    },
                  ].map((cohort) => {
                    const baseVar = mean(cohort.rows.map((r) => r.tailRiskVarPct));
                    const calmVar = baseVar * 0.72;
                    const crisisVar = baseVar * (0.85 + 0.35 * uncertaintyIdx * cohort.mult);
                    const es99 = crisisVar * 1.34;
                    return (
                      <tr key={cohort.label} className="hover:bg-[#ece7df] dark:hover:bg-[#1e1e22]">
                        <td className="py-2.5 px-5 font-sans font-medium text-[#18181b] dark:text-[#f4f4f5]">
                          {renderHtmlMath(cohort.label)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[#57524a] dark:text-[#a1a1aa]">
                          {formatSciCompact(cohort.rows.length, 0)}
                        </td>
                        <td className="py-2.5 px-4 text-right text-[#27272a] dark:text-[#d4d4d8]">
                          {formatSciCompact(-calmVar, 2, false, '%')}
                        </td>
                        <td className="py-2.5 px-4 text-right font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                          {formatSciCompact(-crisisVar, 2, false, '%')}
                        </td>
                        <td className="py-2.5 px-5 text-right font-semibold text-[#991b1b] dark:text-[#f87171]">
                          {formatSciCompact(-es99, 2, false, '%')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

          {/* Out-of-Sample Tail-Risk Portfolio Backtest Metrics */}
          <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Out-of-Sample Risk-Adjusted Backtest (Markov Regime Calibration)
              </h3>
              <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
                Uncertainty {formatSciCompact(uncertaintyIdx, 2)}× · Crisis Prob. {formatSciCompact(crisisProb, 2)}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[10.5px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                    <th className="py-3 px-6">Portfolio Cohort</th>
                    <th className="py-3 px-4 text-right">Ann. Return</th>
                    <th className="py-3 px-4 text-right">Sharpe Ratio</th>
                    <th className="py-3 px-4 text-right">Sortino Ratio</th>
                    <th className="py-3 px-4 text-right">Max Drawdown</th>
                    <th className="py-3 px-6 text-right">Crisis Hit Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ded8cd] dark:divide-[#242429] font-mono tabular-nums">
                  {tailBacktest.map((row) => (
                    <tr key={row.cohort} className="hover:bg-[#ece7df] dark:hover:bg-[#1e1e22]">
                      <td className="py-2.5 px-6 font-sans font-medium text-[#141312] dark:text-[#f2f1ed]">
                        {renderHtmlMath(row.cohort)}
                      </td>
                      <td className="py-2.5 px-4 text-right">{formatSciCompact(row.annualReturnPct, 2, true, '%')}</td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#141312] dark:text-[#f2f1ed]">
                        {formatSciCompact(row.sharpe, 2)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-[#0f766e] dark:text-emerald-400">
                        {formatSciCompact(row.sortino, 2)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-[#b91c1c] dark:text-[#ef4444] font-semibold">
                        {formatSciCompact(row.maxDrawdownPct, 1, false, '%')}
                      </td>
                      <td className="py-2.5 px-6 text-right">{formatSciCompact(row.crisisHitRatePct, 1, false, '%')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODEL 4: STOCHASTIC FRONTIER (sfpanel BC95) & GREENIUM FEEDBACK       */}
      {/* ===================================================================== */}
      {activeModel === 'frontier' && (
        <div className="space-y-6">
          <EditorialFigureFrame
            kicker="GG-ESG FRAMEWORK 04  ·  STOCHASTIC FRONTIER & COST OF CAPITAL"
            title="Eco-Social Technical Efficiency Frontier and Non-Linear Greenium Feedback"
            subtitle={`Battese & Coelli (1995) truncated-normal SFA (N = ${formatSciCompact(activePanel.length, 0)} parent LEIs). Top-quartile frontier leaders unlock cheaper debt financing while laggards face a refinancing cliff.`}
            source="Source: Stage C Stata sfpanel (bc95, tnormal) & reghdfe ib1.eff_quartile."
            methodology="Inefficiency Determinants: emean(Δ_GW, contagion_weight, σ_post)"
            exportFilename="fig05_stochastic_frontier_greenium_300dpi.png"
            width={880}
            plotHeight={388}
            toolbarRight={
              hoveredFrontierFirm
                ? `${hoveredFrontierFirm.ultimateParentName} · η = ${formatSciCompact(hoveredFrontierFirm.ecoTechEff, 3)} (Q${hoveredFrontierFirm.effQuartile}) · Debt ${formatSciCompact(hoveredFrontierFirm.costOfDebtBps, 0, false, 'bps')}`
                : 'Dual-panel SFA Frontier & Greenium Quartile Spread · Hover Panel A points to inspect inefficiency u_it'
            }
          >
            {/* Unified Horizontal Top-Center Legend below Header */}
            <g transform="translate(206, 2)">
              <rect x="0" y="0" width="468" height="24" rx="3" fill="#ffffff" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.85" />
              <circle cx="16" cy="12" r="4" fill={EDITORIAL_PALETTE.emeraldTeal} />
              <text x="25" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
                Q4 Frontier Leaders
              </text>
              <circle cx="144" cy="12" r="4" fill={EDITORIAL_PALETTE.prussianBlue} />
              <text x="153" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
                Q2–Q3 Mid-Tier
              </text>
              <circle cx="248" cy="12" r="4" fill={EDITORIAL_PALETTE.imperialClaret} />
              <text x="257" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
                Q1 Laggards (Cliff)
              </text>
              <line x1="362" y1="12" x2="382" y2="12" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="2" />
              <text x="388" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
                BC95 Envelope
              </text>
            </g>

            {/* PANEL A: Production Frontier Scatter */}
            <g transform="translate(0, 36)">
              <text x="32" y="14" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                A. Joint Eco-Social Production Frontier (BC95)
              </text>

              {[8, 9, 10, 11, 12].map((yVal) => {
                const sy = 292 - ((yVal - 7.8) / 4.8) * 246;
                return (
                  <g key={yVal}>
                    <line x1="74" y1={sy} x2="454" y2={sy} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                    <text x="66" y={sy + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.8" fontFamily="'IBM Plex Mono', monospace">
                      {formatSciCompact(yVal, 0)}
                    </text>
                  </g>
                );
              })}

              <line x1="74" y1="36" x2="74" y2="292" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
              <line x1="74" y1="292" x2="454" y2="292" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

              {/* Frontier Envelope Line */}
              <line x1="82" y1="274" x2="444" y2="52" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="2" />
              <text
                x="306"
                y="74"
                fill={EDITORIAL_PALETTE.emeraldTeal}
                fontSize="8.4"
                fontWeight="700"
                fontFamily="'IBM Plex Mono', monospace"
                paintOrder="stroke"
                stroke="#ffffff"
                strokeWidth="3"
              >
                Frontier (η = 1.00)
              </text>

              {activePanel.map((f) => {
                const logAssets = Math.log(f.totalAssetsUsdM + 1);
                const logEmp = Math.log(f.employees + 1);
                const inputIndex = 0.54 * logAssets + 0.28 * logEmp + 0.085 * f.logCo2eFinal;
                const logRev = Math.log(f.revenueUsdM + 1);

                const sx = Math.max(82, Math.min(444, 82 + ((inputIndex - 8.2) / 3.8) * 362));
                const sy = Math.max(52, Math.min(288, 292 - ((logRev - 7.8) / 4.8) * 246));
                const frontierY = 274 - ((sx - 82) / 362) * (274 - 52);
                const isHover = hoveredFrontierLei === f.ultimateParentLei;
                const color =
                  f.effQuartile === 4
                    ? EDITORIAL_PALETTE.emeraldTeal
                    : f.effQuartile === 1
                      ? EDITORIAL_PALETTE.imperialClaret
                      : EDITORIAL_PALETTE.prussianBlue;

                return (
                  <g
                    key={f.ultimateParentLei}
                    onMouseEnter={() => setHoveredFrontierLei(f.ultimateParentLei)}
                    onMouseLeave={() => setHoveredFrontierLei(null)}
                    className="cursor-crosshair"
                  >
                    {isHover && sy > frontierY && (
                      <line
                        x1={sx}
                        y1={frontierY}
                        x2={sx}
                        y2={sy}
                        stroke={EDITORIAL_PALETTE.imperialClaret}
                        strokeWidth="1.4"
                        strokeDasharray="3 2"
                      />
                    )}
                    <circle
                      cx={sx}
                      cy={sy}
                      r={isHover ? 6.2 : 4.4}
                      fill={color}
                      fillOpacity={0.85}
                      stroke="#ffffff"
                      strokeWidth="1"
                    />
                  </g>
                );
              })}

              <text x="264" y="324" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="9.4" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                Composite Input Index (Assets + Labor + Carbon)
              </text>
              <text
                x="16"
                y="164"
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="9.4"
                fontWeight="600"
                fontFamily="'IBM Plex Sans', sans-serif"
                transform="rotate(-90 16 164)"
              >
                Desirable Output ln(Revenue)
              </text>
            </g>

            {/* PANEL B: Non-Linear Greenium Bar Chart with Multi-Line Tick Labels */}
            <g transform="translate(490, 36)">
              <text x="0" y="14" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                B. Mean Credit Spread by Efficiency Quartile (bps)
              </text>

              {(() => {
                const maxCod = Math.max(200, ...sfaQuartiles.map((q) => q.meanCod)) * 1.15;
                const ticks = [0, 50, 100, 150, 200, 250].filter((t) => t <= maxCod);
                const q1Cod = sfaQuartiles[0]?.meanCod ?? 0;
                const q4Cod = sfaQuartiles[3]?.meanCod ?? 0;
                const spreadDelta = q4Cod - q1Cod;

                return (
                  <>
                    {ticks.map((t) => {
                      const y = 292 - (t / maxCod) * 246;
                      return (
                        <g key={t}>
                          <line x1="54" y1={y} x2="358" y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                          <text x="48" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.6" fontFamily="'IBM Plex Mono', monospace">
                            {formatSciCompact(t, 0)}
                          </text>
                        </g>
                      );
                    })}

                    <line x1="54" y1="36" x2="54" y2="292" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
                    <line x1="54" y1="292" x2="358" y2="292" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

                    {sfaQuartiles.map((q, idx) => {
                      const barW = 46;
                      const x = 70 + idx * 72;
                      const barH = (q.meanCod / maxCod) * 246;
                      const y = 292 - barH;
                      const fill =
                        q.quartile === 1
                          ? EDITORIAL_PALETTE.imperialClaret
                          : q.quartile === 4
                            ? EDITORIAL_PALETTE.emeraldTeal
                            : EDITORIAL_PALETTE.prussianBlue;
                      return (
                        <g key={q.quartile}>
                          <rect x={x} y={y} width={barW} height={barH} rx="2" fill={fill} />
                          <text
                            x={x + barW / 2}
                            y={y - 6}
                            textAnchor="middle"
                            fill={EDITORIAL_PALETTE.obsidian}
                            fontSize="8.6"
                            fontWeight="700"
                            fontFamily="'IBM Plex Mono', monospace"
                          >
                            {formatSciCompact(q.meanCod, 0)}
                          </text>
                          {/* Multi-line human-readable tick labels (never rotated snake_case) */}
                          <text x={x + barW / 2} y="308" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.8" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                            {q.line1}
                          </text>
                          <text x={x + barW / 2} y="320" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8" fontFamily="'IBM Plex Sans', sans-serif">
                            {q.line2}
                          </text>
                        </g>
                      );
                    })}

                    {/* Callout pill in whitespace highlighting Q4-Q1 Greenium */}
                    <rect x="172" y="48" width="182" height="36" rx="4" fill="#ffffff" stroke={EDITORIAL_PALETTE.hairlineGold} strokeWidth="0.9" />
                    <text x="180" y="62" fill={EDITORIAL_PALETTE.emeraldTeal} fontSize="8" fontWeight="700" fontFamily="'IBM Plex Sans', sans-serif">
                      FRONTIER GREENIUM (Q4 − Q1)
                    </text>
                    <text x="180" y="75" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.6" fontWeight="700" fontFamily="'IBM Plex Mono', monospace">
                      {formatSciCompact(spreadDelta, 1, true, 'bps')} savings
                    </text>
                  </>
                );
              })()}
            </g>
          </EditorialFigureFrame>

          {/* Compact Stata reghdfe Greenium Coefficient Ledger */}
          <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[#d8d0c4] dark:border-[#24242a]">
              <h3 className="font-display text-base font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Stage C Stata Estimator: reghdfe cost_of_debt ib1.eff_quartile gw_wedge contagion_weight [aw=link_weight]
              </h3>
              <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
                N = {formatSciCompact(greeniumReg.nObs, 0)} · Adj. R² = {formatSciCompact(greeniumReg.adjR2, 3)} · Sector FE
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-4 font-mono tabular-nums text-xs">
              {greeniumReg.coefficients.map((c) => (
                <div key={c.term}>
                  <div className="font-sans text-[11px] text-[#676056] dark:text-[#8a8a95] truncate">
                    {renderHtmlMath(c.label)}
                  </div>
                  <div className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed] mt-0.5">
                    {formatSciCompact(c.beta, 2, true)}
                    <span className="text-[#b91c1c] dark:text-[#ef4444]">{c.stars}</span>
                  </div>
                  <div className="text-[11px] text-[#676056] dark:text-[#7c7c88]">SE ({formatSciCompact(c.se, 2)})</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODEL 5: HIGH-FREQUENCY "SAY-DO" GAP (Dynamic NLP vs CapEx)           */}
      {/* ===================================================================== */}
      {activeModel === 'saydo' && sayDoFirm && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <aside className="lg:col-span-3 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-6">
            <div className="space-y-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Say-Do Divergence Inspector
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5 leading-relaxed">
                Compare forward-looking LLM commitment vectors from 10-K/20-F filings against verifiable green CapEx reallocation 4–8 quarters ahead.
              </p>
            </div>

            <div className="space-y-1.5 text-xs">
              <label htmlFor="saydo-firm" className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99]">
                Ultimate Parent Entity
              </label>
              <select
                id="saydo-firm"
                value={sayDoFirm.ultimateParentLei}
                onChange={(e) => onChangeSayDoFirmLei(e.target.value)}
                className="w-full h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-xs text-[#141312] dark:text-[#f2f1ed]"
              >
                {allPanel.map((f) => (
                  <option key={f.ultimateParentLei} value={f.ultimateParentLei}>
                    {f.ticker} · {f.ultimateParentName} (ΔGW {formatSciCompact(f.gwWedge, 1, true)})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2 text-xs">
              <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99]">
                CapEx Forward Horizon
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#101012] rounded-[3px] border border-[#d6cfc3] dark:border-[#24242a]">
                {([4, 6, 8] as const).map((lag) => (
                  <button
                    key={lag}
                    type="button"
                    onClick={() => setForwardLagQ(lag)}
                    className={`py-1.5 text-xs font-mono font-medium rounded-[2px] transition-colors cursor-pointer ${
                      forwardLagQ === lag
                        ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white'
                        : 'text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white'
                    }`}
                  >
                    t + {lag}Q
                  </button>
                ))}
              </div>
            </div>

            </div>

            <div className="pt-4 border-t border-[#d9d2c7] dark:border-[#242429] grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[#57524a] dark:text-[#a1a1aa]">Latest Say-Do Gap</div>
                <div
                  className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
                    sayDoFirm.sayDoGapScore > 30
                      ? 'text-[#b91c1c] dark:text-[#ef4444]'
                      : sayDoFirm.sayDoGapScore < 5
                        ? 'text-[#0f766e] dark:text-emerald-400'
                        : 'text-[#18181b] dark:text-[#f4f4f5]'
                  }`}
                >
                  {formatSci(sayDoFirm.sayDoGapScore, 2, { signed: true })}
                </div>
              </div>
              <div>
                <div className="text-[#57524a] dark:text-[#a1a1aa]">
                  {renderHtmlMath(`Corr(Say_t, Do_t+${forwardLagQ})`)}
                </div>
                <div className="font-mono text-base font-semibold tabular-nums text-[#18181b] dark:text-[#f4f4f5] mt-0.5">
                  {formatSci(sayDoLagCorr, 2, { signed: true })}
                </div>
              </div>
              <div>
                <div className="text-[#57524a] dark:text-[#a1a1aa]">Green CapEx (25Q4)</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-[#18181b] dark:text-[#f4f4f5] mt-0.5">
                  {formatSci(sayDoFirm.greenCapexPct, 2, { unit: '%' })}
                </div>
              </div>
              <div>
                <div className="text-[#57524a] dark:text-[#a1a1aa]">4Y Reg. Fines</div>
                <div className="font-mono text-sm font-semibold tabular-nums text-[#18181b] dark:text-[#f4f4f5] mt-0.5">
                  ${formatSci(sayDoFirm.quarterlySayDo.reduce((s, q) => s + q.regFineMillionUsd, 0) * 1e6, 2)}
                </div>
              </div>
            </div>
          </aside>

          <div className="lg:col-span-9 flex flex-col">
            <EditorialFigureFrame
              kicker={`GG-ESG FRAMEWORK 05  ·  HIGH-FREQUENCY SAY-DO GAP (${sayDoFirm.ticker})`}
              title={`${sayDoFirm.ultimateParentName}: Rhetoric vs. Capital Reallocation`}
              subtitle={`Quarterly NLP commitment index (0–100) vs. verified green CapEx share (%), 2022Q1–2025Q4 · Lagged r(t, t+${forwardLagQ}Q) = ${formatSciCompact(sayDoLagCorr, 2, true)}`}
              source="Source: SEC EDGAR / ESEF filings (vLLM NLP scorer), CapEx disclosures, Violation Tracker."
              methodology="White-centered quarterly markers · Shaded region = Say-Do spread"
              exportFilename={`fig06_say_do_gap_${sayDoFirm.ticker.toLowerCase()}_300dpi.png`}
              width={880}
              plotHeight={330}
              className="h-full"
              toolbarRight={`${sayDoFirm.ticker} · Latest Say-Do Gap: ${formatSciCompact(sayDoFirm.sayDoGapScore, 1, true)}`}
            >
              <text x="32" y="18" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.5" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
                A. Dynamic Rhetorical Commitment vs. Verifiable Green CapEx Trajectory
              </text>

              {/* Crisp White Legend Box */}
              <g transform="translate(464, 2)">
                <rect x="0" y="0" width="384" height="26" rx="3" fill="#ffffff" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.85" />
                <line x1="12" y1="13" x2="32" y2="13" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="2.2" />
                <circle cx="22" cy="13" r="3.2" fill="#ffffff" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="1.6" />
                <text x="38" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontFamily="'IBM Plex Sans', sans-serif">
                  NLP Commitment
                </text>
                <line x1="142" y1="13" x2="162" y2="13" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="2" strokeDasharray="4 2" />
                <circle cx="152" cy="13" r="3.2" fill="#ffffff" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="1.6" />
                <text x="168" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontFamily="'IBM Plex Sans', sans-serif">
                  Green CapEx (%)
                </text>
                <line x1="274" y1="7" x2="274" y2="19" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="2.5" />
                <text x="282" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontFamily="'IBM Plex Sans', sans-serif">
                  Regulatory Fine
                </text>
              </g>

              {/* Gridlines & Left/Bottom Spines */}
              {[0, 25, 50, 75, 100].map((v) => {
                const y = 276 - (v / 100) * 230;
                return (
                  <g key={v}>
                    <line x1="74" y1={y} x2="836" y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                    <text x="66" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.8" fontFamily="'IBM Plex Mono', monospace">
                      {formatSciCompact(v, 0)}
                    </text>
                  </g>
                );
              })}
              <line x1="74" y1="46" x2="74" y2="276" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
              <line x1="74" y1="276" x2="836" y2="276" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

              {(() => {
                const pts = sayDoFirm.quarterlySayDo;
                const xFor = (i: number) => 86 + (i / (pts.length - 1)) * 736;
                const yFor = (val: number) => 276 - (Math.min(100, Math.max(0, val)) / 100) * 230;

                const rhetoricLine = pts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.rhetoricCommitment).toFixed(1)}`)
                  .join(' ');
                const capexLine = pts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'}${xFor(i).toFixed(1)},${yFor(p.greenCapexShare).toFixed(1)}`)
                  .join(' ');
                const areaPath = `${rhetoricLine} ${pts
                  .map((_, idx) => {
                    const rev = pts.length - 1 - idx;
                    return `L${xFor(rev).toFixed(1)},${yFor(pts[rev].greenCapexShare).toFixed(1)}`;
                  })
                  .join(' ')} Z`;

                return (
                  <>
                    <path d={areaPath} fill="rgba(29, 78, 137, 0.08)" />
                    <path d={rhetoricLine} fill="none" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="2.2" />
                    <path d={capexLine} fill="none" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="2" strokeDasharray="5 3" />

                    {pts.map((p, i) => {
                      const cx = xFor(i);
                      return (
                        <g key={p.quarter}>
                          <circle cx={cx} cy={yFor(p.rhetoricCommitment)} r="3.8" fill="#ffffff" stroke={EDITORIAL_PALETTE.prussianBlue} strokeWidth="1.6" />
                          <circle cx={cx} cy={yFor(p.greenCapexShare)} r="3.8" fill="#ffffff" stroke={EDITORIAL_PALETTE.emeraldTeal} strokeWidth="1.6" />
                          {p.regFineMillionUsd > 0 && (
                            <g>
                              <line x1={cx} y1="276" x2={cx} y2="250" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="2.5" />
                                <text
                                  x={cx}
                                  y="244"
                                  textAnchor="middle"
                                  fill={EDITORIAL_PALETTE.imperialClaret}
                                  fontSize="7.4"
                                  fontWeight="700"
                                  fontFamily="'IBM Plex Mono', monospace"
                                  paintOrder="stroke"
                                  stroke="#ffffff"
                                  strokeWidth="3"
                                >
                                  ${formatSciCompact(p.regFineMillionUsd * 1e6, 1)}
                                </text>
                              </g>
                            )}
                            {i % 3 === 0 && (
                              <text x={cx} y="294" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.8" fontFamily="'IBM Plex Mono', monospace">
                                {p.quarter}
                              </text>
                            )}
                          </g>
                        );
                      })}
                    </>
                  );
                })()}

                <text x="455" y="316" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="10" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                  Reporting Quarter (2022Q1 – 2025Q4)
                </text>
                <text
                  x="16"
                  y="160"
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontSize="10"
                  fontWeight="600"
                  fontFamily="'IBM Plex Sans', sans-serif"
                  transform="rotate(-90 16 160)"
                >
                  Index / CapEx Share (%)
                </text>
            </EditorialFigureFrame>
          </div>
        </div>
      )}
    </div>
  );
};
