import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Check, Command, Compass, Link2 } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { FrameworksView } from './components/FrameworksView';
import { EqualEarthMapFigure } from './components/EqualEarthMapFigure';
import { OnboardingTourModal } from './components/OnboardingTourModal';
import { SpecificationCurveSection } from './components/SpecificationCurveSection';

const DatabankView = lazy(() => import('./components/DatabankView').then((m) => ({ default: m.DatabankView })));
const ModelsLabView = lazy(() => import('./components/ModelsLabView').then((m) => ({ default: m.ModelsLabView })));
const PipelineView = lazy(() => import('./components/PipelineView').then((m) => ({ default: m.PipelineView })));
const ValidationView = lazy(() => import('./components/ValidationView').then((m) => ({ default: m.ValidationView })));
const ExportModal = lazy(() => import('./components/ExportModal').then((m) => ({ default: m.ExportModal })));
const CommandPalette = lazy(() => import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const EntityDossierDrawer = lazy(() => import('./components/EntityDossierDrawer').then((m) => ({ default: m.EntityDossierDrawer })));
import { MRIO_A_MATRIX, MRIO_SECTORS, RAW_GG_ESG_PANEL } from './data/ggEsgDataset';
import {
  REAL_GG_ESG_PANEL,
  REAL_MRIO_A_MATRIX,
  REAL_MRIO_SECTORS,
  REAL_PILOT_PROVENANCE,
} from './data/realPilotDataset';
import {
  computeMrioContagion,
  enrichPanel,
  runWlsRegression,
} from './lib/econometrics';
import {
  AudienceMode,
  InferenceMode,
  ModelId,
  PipelineParams,
  ResearchStoryPreset,
  WorkspaceTab,
} from './types/esg';

const RESEARCH_STORY_PRESETS: ResearchStoryPreset[] = [
  {
    id: 'referee_robustness',
    kicker: 'Story 01 · Peer Review Audit',
    title: 'Referee Robustness & 32-Spec Multiverse',
    summary:
      'Enforces strict Splink linkage (p ≥ 0.95) with Rubin MI (M = 20), opening the staggered DiD event study, 32-spec Specification Curve, 2SLS IV, and Oster bounds.',
    targetTab: 'models',
    targetModel: 'wedge',
    matchThreshold: 0.95,
    inferenceMode: 'rubin_mi',
  },
  {
    id: 'eu_cbam_tariff',
    kicker: 'Story 02 · Named Policy Stress Test',
    title: 'EU CBAM €120/t Border Tariff Shock',
    summary:
      'Injects simultaneous +60% Metals & Mining and +45% Chemicals upstream shocks to trace non-linear Leontief cascades and dominant Tier 1–3 structural paths.',
    targetTab: 'models',
    targetModel: 'contagion',
    matchThreshold: 0.85,
    shockSectorIdx: 1,
    shockPct: 60,
    secondShockIdx: 2,
    secondShockPct: 45,
  },
  {
    id: 'global_south_audit',
    kicker: 'Story 03 · Emerging Market Censoring',
    title: 'Global South Selection Bias Audit',
    summary:
      'Opens the Validation Suite & Fisher Permutation Placebo test to quantify emerging-market Bayesian opacity (σ_post) and right-censoring bias.',
    targetTab: 'validation',
    matchThreshold: 0.85,
  },
];

function readInitialQueryParams() {
  if (typeof window === 'undefined') {
    return {
      tab: 'frameworks' as WorkspaceTab,
      model: 'wedge' as ModelId,
      lei: null as string | null,
      p: 0.85,
      shockSector: 0,
      shockPct: 40,
      inf: 'hc1' as InferenceMode,
      embed: null as string | null,
      plate: null as string | null,
    };
  }
  const sp = new URLSearchParams(window.location.search);
  const validTabs: WorkspaceTab[] = ['frameworks', 'databank', 'models', 'pipeline', 'validation'];
  const validModels: ModelId[] = ['wedge', 'contagion', 'tailrisk', 'frontier', 'saydo'];
  const validInf: InferenceMode[] = ['hc1', 'twoway_cluster', 'conley_spatial', 'rubin_mi'];

  const rawTab = sp.get('tab') as WorkspaceTab | null;
  const rawModel = sp.get('model') as ModelId | null;
  const rawInf = sp.get('inf') as InferenceMode | null;
  const rawP = Number(sp.get('p'));
  const rawShockSector = Number(sp.get('shockSector'));
  const rawShockPct = Number(sp.get('shockPct'));

  return {
    tab: rawTab && validTabs.includes(rawTab) ? rawTab : 'frameworks',
    model: rawModel && validModels.includes(rawModel) ? rawModel : 'wedge',
    lei: sp.get('lei'),
    p: Number.isFinite(rawP) && rawP >= 0.75 && rawP <= 0.97 ? rawP : 0.85,
    shockSector:
      Number.isInteger(rawShockSector) && rawShockSector >= 0 && rawShockSector < MRIO_SECTORS.length
        ? rawShockSector
        : 0,
    shockPct:
      Number.isFinite(rawShockPct) && rawShockPct >= 0 && rawShockPct <= 100
        ? rawShockPct
        : 40,
    inf: rawInf && validInf.includes(rawInf) ? rawInf : 'hc1',
    embed: sp.get('embed'),
    plate: sp.get('plate'),
  };
}

export function App() {
  const init = useMemo(() => readInitialQueryParams(), []);

  // Default: Crisp Light Editorial Theme (#e8e3dc + white figures)
  const [theme, setTheme] = useState<'dark' | 'light'>('light');
  const [dataSource, setDataSource] = useState<'pilot' | 'synthetic'>('pilot');
  const [audienceMode, setAudienceMode] = useState<AudienceMode>('econometrician');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(init.tab);
  const [activeModel, setActiveModel] = useState<ModelId>(init.model);
  const [inferenceMode, setInferenceMode] = useState<InferenceMode>(init.inf);
  const [shockSectorIdx, setShockSectorIdx] = useState<number>(init.shockSector);
  const [shockPct, setShockPct] = useState<number>(init.shockPct);
  const [secondShockIdx, setSecondShockIdx] = useState<number>(-1);
  const [secondShockPct, setSecondShockPct] = useState<number>(25);
  const [dossierLei, setDossierLei] = useState<string | null>(init.lei);
  const [exportOpen, setExportOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [copiedShareUrl, setCopiedShareUrl] = useState(false);

  const [params, setParams] = useState<PipelineParams>({
    matchProbThreshold: init.p,
    brmsChains: 4,
    brmsIter: 2000,
    brmsAdaptDelta: 0.92,
    winsorLowerPct: 1,
    winsorUpperPct: 99,
    mrioPruneThreshold: 1e-6,
    yearStart: 2019,
    yearEnd: 2025,
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Global Cmd+K / Ctrl+K Command Palette Shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Synchronize active workspace parameters into URL query string without page reloads
  useEffect(() => {
    if (init.embed === 'plate') return;
    const url = new URL(window.location.href);
    url.searchParams.set('tab', activeTab);
    if (activeTab === 'models') {
      url.searchParams.set('model', activeModel);
      url.searchParams.set('inf', inferenceMode);
      url.searchParams.set('shockSector', String(shockSectorIdx));
      url.searchParams.set('shockPct', String(shockPct));
    } else {
      url.searchParams.delete('model');
      url.searchParams.delete('inf');
      url.searchParams.delete('shockSector');
      url.searchParams.delete('shockPct');
    }
    url.searchParams.set('p', params.matchProbThreshold.toFixed(2));
    if (dossierLei) {
      url.searchParams.set('lei', dossierLei);
    } else {
      url.searchParams.delete('lei');
    }
    try {
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore if sandboxed history restricts replaceState
    }
  }, [
    activeTab,
    activeModel,
    inferenceMode,
    shockSectorIdx,
    shockPct,
    params.matchProbThreshold,
    dossierLei,
    init.embed,
  ]);

  const activeMrioSectors = dataSource === 'pilot' ? REAL_MRIO_SECTORS : MRIO_SECTORS;
  const activeMrioA = dataSource === 'pilot' ? REAL_MRIO_A_MATRIX : MRIO_A_MATRIX;
  const activeRawPanel = dataSource === 'pilot' ? REAL_GG_ESG_PANEL : RAW_GG_ESG_PANEL;

  const baselineMrio = useMemo(
    () => computeMrioContagion(activeMrioSectors, activeMrioA, 0.005, null, 0),
    [activeMrioSectors, activeMrioA]
  );

  const enrichedPanel = useMemo(
    () => enrichPanel(activeRawPanel, baselineMrio),
    [activeRawPanel, baselineMrio]
  );

  const [sayDoFirmLei, setSayDoFirmLei] = useState<string>(
    () =>
      enrichedPanel.find((f) => f.gwWedge > 1.2)?.ultimateParentLei ??
      enrichedPanel[0]?.ultimateParentLei ??
      ''
  );

  const thresholdFilteredPanel = useMemo(
    () => enrichedPanel.filter((f) => f.avgMatchProb >= params.matchProbThreshold),
    [enrichedPanel, params.matchProbThreshold]
  );

  const activeDossierFirm = useMemo(
    () =>
      dossierLei
        ? enrichedPanel.find((f) => f.ultimateParentLei === dossierLei) ?? null
        : null,
    [dossierLei, enrichedPanel]
  );

  const exportWedgeModels = useMemo(() => {
    const buildCols = (rows: typeof enrichedPanel, withShock: boolean) => {
      const cols = [
        { term: 'gw_wedge', label: 'Greenwashing Wedge (Δ_GW)', values: rows.map((r) => r.gwWedge) },
        { term: 'data_opacity', label: 'Bayesian Opacity (σ_post)', values: rows.map((r) => r.logCo2ePostSd) },
        { term: 'contagion_weight', label: 'MRIO Contagion Weight', values: rows.map((r) => r.contagionWeight) },
        { term: 'log_rev', label: 'ln(Revenue)', values: rows.map((r) => Math.log(r.revenueUsdM + 1)) },
      ];
      if (withShock) {
        cols.push({
          term: 'reg_shock',
          label: 'Audit / Reg. Shock',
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

    const strictRows = enrichedPanel.filter((r) => r.avgMatchProb >= 0.95);
    return [
      runWlsRegression({
        modelName: 'Cost of Debt',
        dependentVar: 'Cost of Debt (bps)',
        y: thresholdFilteredPanel.map((r) => r.costOfDebtBps),
        xCols: buildCols(thresholdFilteredPanel, false),
        weights: thresholdFilteredPanel.map((r) => r.avgMatchProb),
        absorbGroups: thresholdFilteredPanel.map((r) => r.mrioSector),
        fixedEffectsLabel: 'Sector FE',
        weighted: true,
        inferenceMode,
        clusterGroupsA: thresholdFilteredPanel.map((r) => r.mrioSector),
        clusterGroupsB: thresholdFilteredPanel.map((r) => r.parentCountryIso2),
        posteriorSdVec: thresholdFilteredPanel.map((r) => r.logCo2ePostSd),
      }),
      runWlsRegression({
        modelName: 'Tail-Risk VaR',
        dependentVar: '95% VaR (%)',
        y: thresholdFilteredPanel.map((r) => r.tailRiskVarPct),
        xCols: buildCols(thresholdFilteredPanel, true),
        weights: thresholdFilteredPanel.map((r) => r.avgMatchProb),
        absorbGroups: thresholdFilteredPanel.map((r) => r.mrioSector),
        fixedEffectsLabel: 'Sector FE',
        weighted: true,
        inferenceMode,
        clusterGroupsA: thresholdFilteredPanel.map((r) => r.mrioSector),
        clusterGroupsB: thresholdFilteredPanel.map((r) => r.parentCountryIso2),
        posteriorSdVec: thresholdFilteredPanel.map((r) => r.logCo2ePostSd),
      }),
      runWlsRegression({
        modelName: 'Strict p ≥ 0.95',
        dependentVar: 'Cost of Debt (bps)',
        y: strictRows.map((r) => r.costOfDebtBps),
        xCols: buildCols(strictRows, false),
        weights: strictRows.map((r) => r.avgMatchProb),
        absorbGroups: strictRows.map((r) => r.mrioSector),
        fixedEffectsLabel: 'Sector FE',
        weighted: false,
        inferenceMode,
        clusterGroupsA: strictRows.map((r) => r.mrioSector),
        clusterGroupsB: strictRows.map((r) => r.parentCountryIso2),
        posteriorSdVec: strictRows.map((r) => r.logCo2ePostSd),
      }),
    ];
  }, [enrichedPanel, thresholdFilteredPanel, inferenceMode]);

  const handleLaunchModel = (modelId: ModelId) => {
    setActiveModel(modelId);
    setActiveTab('models');
  };

  const handleApplyPreset = (preset: ResearchStoryPreset) => {
    setParams((prev) => ({ ...prev, matchProbThreshold: preset.matchThreshold }));
    if (preset.inferenceMode) setInferenceMode(preset.inferenceMode);
    if (preset.shockSectorIdx !== undefined) setShockSectorIdx(preset.shockSectorIdx);
    if (preset.shockPct !== undefined) setShockPct(preset.shockPct);
    if (preset.secondShockIdx !== undefined) {
      setSecondShockIdx(preset.secondShockIdx);
      setSecondShockPct(preset.secondShockPct ?? 30);
    } else {
      setSecondShockIdx(-1);
    }
    if (preset.targetModel) setActiveModel(preset.targetModel);
    setActiveTab(preset.targetTab);
  };

  const handleSimulateEnergyShock = () => {
    setShockSectorIdx(0);
    setShockPct(50);
    setSecondShockIdx(-1);
    setActiveModel('contagion');
    setActiveTab('models');
  };

  const handleJumpToSayDo = (lei: string) => {
    setSayDoFirmLei(lei);
    setActiveModel('saydo');
    setActiveTab('models');
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedShareUrl(true);
      setTimeout(() => setCopiedShareUrl(false), 1800);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  // True Per-Plate Standalone Embed View (?embed=plate&plate=fig01|fig09|fig02|fig03|fig04|fig05|fig06|fig07|fig08)
  if (init.embed === 'plate') {
    const plateKey = (init.plate ?? 'fig01').toLowerCase();
    if (plateKey.includes('fig09') || plateKey.includes('spec')) {
      return (
        <div className="min-h-screen bg-white p-4">
          <SpecificationCurveSection
            allPanel={enrichedPanel}
            activePanel={thresholdFilteredPanel}
            audienceMode={audienceMode}
          />
        </div>
      );
    }
    if (plateKey.includes('fig07') || plateKey.includes('fig08') || plateKey.includes('placebo')) {
      return (
        <div className="min-h-screen bg-white p-4">
          <ValidationView allPanel={enrichedPanel} />
        </div>
      );
    }
    if (
      plateKey.includes('fig02') ||
      plateKey.includes('fig03') ||
      plateKey.includes('fig04') ||
      plateKey.includes('fig05') ||
      plateKey.includes('fig06')
    ) {
      const embedModel: ModelId = plateKey.includes('fig03')
        ? 'contagion'
        : plateKey.includes('fig04')
          ? 'tailrisk'
          : plateKey.includes('fig05')
            ? 'frontier'
            : plateKey.includes('fig06')
              ? 'saydo'
              : 'wedge';
      return (
        <div className="min-h-screen bg-white p-4">
          <ModelsLabView
            activeModel={embedModel}
            onSelectModel={() => {}}
            allPanel={enrichedPanel}
            matchThreshold={params.matchProbThreshold}
            onChangeMatchThreshold={(val) =>
              setParams((prev) => ({ ...prev, matchProbThreshold: val }))
            }
            inferenceMode={inferenceMode}
            onChangeInferenceMode={setInferenceMode}
            shockSectorIdx={shockSectorIdx}
            onChangeShockSectorIdx={setShockSectorIdx}
            shockPct={shockPct}
            onChangeShockPct={setShockPct}
            secondShockIdx={secondShockIdx}
            onChangeSecondShockIdx={setSecondShockIdx}
            secondShockPct={secondShockPct}
            onChangeSecondShockPct={setSecondShockPct}
            sayDoFirmLei={sayDoFirmLei}
            onChangeSayDoFirmLei={setSayDoFirmLei}
            audienceMode={audienceMode}
            onOpenDossier={setDossierLei}
          />
        </div>
      );
    }
    return (
      <div className="min-h-screen bg-white p-3">
        <EqualEarthMapFigure
          panel={thresholdFilteredPanel}
          matchThreshold={params.matchProbThreshold}
          selectedLei={dossierLei}
          onSelectFirm={setDossierLei}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#e8e3dc] dark:bg-[#0f0f0f] text-[#141312] dark:text-[#f2f1ed] transition-colors duration-200">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenExport={() => setExportOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        dataSource={dataSource}
        onToggleDataSource={() => setDataSource((s) => (s === 'pilot' ? 'synthetic' : 'pilot'))}
        audienceMode={audienceMode}
        onChangeAudienceMode={setAudienceMode}
        pilotInfo={`${REAL_PILOT_PROVENANCE.nFirms} real firms · ${REAL_PILOT_PROVENANCE.nVerifiedAssets} Climate TRACE assets`}
      />

      <main className="flex-1 no-print">
        <Suspense
          fallback={
            <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-16 text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
              Loading module…
            </div>
          }
        >
        {activeTab === 'frameworks' && (
          <FrameworksView
            panel={enrichedPanel}
            mrio={baselineMrio}
            matchThreshold={params.matchProbThreshold}
            selectedLei={dossierLei}
            presets={RESEARCH_STORY_PRESETS}
            audienceMode={audienceMode}
            onLaunchModel={handleLaunchModel}
            onNavigate={setActiveTab}
            onOpenDossier={setDossierLei}
            onApplyPreset={handleApplyPreset}
            onSimulateEnergyShock={handleSimulateEnergyShock}
          />
        )}

        {activeTab === 'databank' && (
          <DatabankView
            allPanel={enrichedPanel}
            matchThreshold={params.matchProbThreshold}
            onChangeMatchThreshold={(val) =>
              setParams((prev) => ({ ...prev, matchProbThreshold: val }))
            }
            onOpenDossier={setDossierLei}
          />
        )}

        {activeTab === 'models' && (
          <ModelsLabView
            activeModel={activeModel}
            onSelectModel={setActiveModel}
            allPanel={enrichedPanel}
            matchThreshold={params.matchProbThreshold}
            onChangeMatchThreshold={(val) =>
              setParams((prev) => ({ ...prev, matchProbThreshold: val }))
            }
            inferenceMode={inferenceMode}
            onChangeInferenceMode={setInferenceMode}
            shockSectorIdx={shockSectorIdx}
            onChangeShockSectorIdx={setShockSectorIdx}
            shockPct={shockPct}
            onChangeShockPct={setShockPct}
            secondShockIdx={secondShockIdx}
            onChangeSecondShockIdx={setSecondShockIdx}
            secondShockPct={secondShockPct}
            onChangeSecondShockPct={setSecondShockPct}
            sayDoFirmLei={sayDoFirmLei}
            onChangeSayDoFirmLei={setSayDoFirmLei}
            audienceMode={audienceMode}
            onOpenDossier={setDossierLei}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelineView
            params={params}
            onChangeParams={setParams}
            panel={enrichedPanel}
          />
        )}

        {activeTab === 'validation' && (
          <ValidationView allPanel={enrichedPanel} />
        )}
        </Suspense>
      </main>

      <footer className="no-print border-t border-[#cbc3b7] dark:border-[#242429] bg-[#e2dcd4] dark:bg-[#121214] mt-16 transition-colors duration-200">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-6 flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-[#5c554c] dark:text-[#8e8e99]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-display font-bold text-sm text-[#141312] dark:text-[#f2f1ed]">
              GG-ESG
            </span>
            <span aria-hidden="true" className="text-[#b5ada1] dark:text-[#3c3c44]">|</span>
            <span>Global Ground-Truth ESG Databank &amp; Empirical Monograph Suite</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {/* Executive vs Econometrician Terminology Toggle */}
            <div className="inline-flex items-center p-0.5 bg-[#d8d1c6] dark:bg-[#1a1a1f] border border-[#c5bdb0] dark:border-[#2c2c34] rounded-[3px]">
              {(
                [
                  { id: 'econometrician', label: 'Econometrician' },
                  { id: 'executive', label: 'Executive' },
                ] as Array<{ id: AudienceMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setAudienceMode(m.id)}
                  className={`px-2 py-0.5 text-[11px] font-medium rounded-[2px] cursor-pointer ${
                    audienceMode === m.id
                      ? 'bg-[#141312] dark:bg-[#dc2626] text-white'
                      : 'text-[#5c554c] dark:text-[#8e8e99]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setTourOpen(true)}
              className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white transition-colors cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
              60s Tour
            </button>

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex items-center gap-1.5 hover:text-[#141312] dark:hover:text-white transition-colors cursor-pointer font-mono"
            >
              <Command className="w-3.5 h-3.5" />
              Search (⌘K)
            </button>
            <button
              type="button"
              onClick={handleCopyShareLink}
              className="inline-flex items-center gap-1.5 hover:text-[#141312] dark:hover:text-white transition-colors cursor-pointer"
            >
              {copiedShareUrl ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
                  Analysis URL Copied
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" />
                  Share URL
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="text-[#b91c1c] dark:text-[#ef4444] font-medium hover:underline cursor-pointer"
            >
              Export ZIP
            </button>
          </div>
        </div>
      </footer>

      <OnboardingTourModal
        isOpen={tourOpen}
        onClose={() => setTourOpen(false)}
        onNavigate={setActiveTab}
        onOpenCommand={() => setCommandOpen(true)}
      />

      <Suspense fallback={null}>
        <CommandPalette
          isOpen={commandOpen}
          onClose={() => setCommandOpen(false)}
          panel={enrichedPanel}
          presets={RESEARCH_STORY_PRESETS}
          onOpenDossier={setDossierLei}
          onSelectTab={setActiveTab}
          onLaunchModel={handleLaunchModel}
          onApplyPreset={handleApplyPreset}
          onOpenExport={() => setExportOpen(true)}
        />

        <EntityDossierDrawer
          firm={activeDossierFirm}
          allPanel={enrichedPanel}
          onClose={() => setDossierLei(null)}
          onJumpToSayDo={handleJumpToSayDo}
        />

        <ExportModal
          isOpen={exportOpen}
          onClose={() => setExportOpen(false)}
          panel={thresholdFilteredPanel}
          params={params}
          wedgeModels={exportWedgeModels}
        />
      </Suspense>
    </div>
  );
}

export default App;

