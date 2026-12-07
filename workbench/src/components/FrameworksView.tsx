import React, { useMemo, useState } from 'react';
import { ArrowRight, ArrowUpRight, Flame, Search, Sparkles } from 'lucide-react';
import {
  DATA_ARCHITECTURE_LAYERS,
  THEORETICAL_FRAMEWORKS,
} from '../data/ggEsgDataset';
import { EDITORIAL_PALETTE } from '../lib/editorialTheme';
import { formatSci, formatSciCompact, renderHtmlMath, renderSvgMath } from '../lib/scientificFormat';
import {
  AudienceMode,
  EnrichedFirmRecord,
  ModelId,
  MrioResults,
  ResearchStoryPreset,
  WorkspaceTab,
} from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { EqualEarthMapFigure } from './EqualEarthMapFigure';
import { GreenwasherQuizSection } from './GreenwasherQuizSection';
import { LeaderboardSection } from './LeaderboardSection';
import { MethodTooltip } from './MethodTooltip';

interface FrameworksViewProps {
  panel: EnrichedFirmRecord[];
  mrio: MrioResults;
  matchThreshold: number;
  selectedLei: string | null;
  presets: ResearchStoryPreset[];
  audienceMode: AudienceMode;
  onLaunchModel: (modelId: ModelId) => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenDossier: (lei: string) => void;
  onApplyPreset: (preset: ResearchStoryPreset) => void;
  onSimulateEnergyShock: () => void;
}

export const FrameworksView: React.FC<FrameworksViewProps> = ({
  panel,
  mrio,
  matchThreshold,
  selectedLei,
  presets,
  audienceMode,
  onLaunchModel,
  onNavigate,
  onOpenDossier,
  onApplyPreset,
  onSimulateEnergyShock,
}) => {
  const [selectedId, setSelectedId] = useState<ModelId>('wedge');
  const [heroQuery, setHeroQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const isExec = audienceMode === 'executive';

  const heroMatches = useMemo(() => {
    const q = heroQuery.trim().toLowerCase();
    if (!q) return panel.slice(0, 5);
    return panel
      .filter(
        (f) =>
          f.ultimateParentName.toLowerCase().includes(q) ||
          f.ticker.toLowerCase().includes(q) ||
          f.ultimateParentLei.toLowerCase().includes(q) ||
          f.mrioSector.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [heroQuery, panel]);
  const activeFramework =
    THEORETICAL_FRAMEWORKS.find((f) => f.id === selectedId) ??
    THEORETICAL_FRAMEWORKS[0];

  const totalAssets = panel.reduce((sum, f) => sum + f.nAssets, 0);
  const imputedCount = panel.filter((f) => f.isImputed).length;
  const meanWedgeGreenwash =
    panel.filter((f) => f.gwWedge > 0.75).reduce((s, f) => s + f.gwWedge, 0) /
    Math.max(1, panel.filter((f) => f.gwWedge > 0.75).length);
  const countriesCount = new Set(panel.map((f) => f.parentCountryIso2)).size;

  return (
    <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 lg:py-14 space-y-16">
      {/* ==================== HERO: BROADSHEET EDITORIAL BRIEF + ARCHITECTURE PLATE ==================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between space-y-8">
          <div className="space-y-5">
            <div className="flex items-center gap-3 text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
              <span className="h-[1px] w-6 bg-[#b91c1c] dark:bg-[#ef4444]" aria-hidden="true" />
              <span>Open-Access Research Monograph · Scientific Data &amp; Empirical Finance</span>
            </div>

            <h1 className="font-display text-4xl sm:text-[42px] lg:text-[48px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.025em] leading-[1.08] max-w-3xl [text-wrap:balance]">
              Global Ground-Truth ESG Databank &amp; Frontier Econometrics
            </h1>

            <p className="text-[16px] text-[#3f3b35] dark:text-[#b4b4be] leading-[1.68] max-w-[62ch]">
              {isExec
                ? 'Standard ESG ratings rely on voluntary corporate disclosures. GG-ESG audits public companies against satellite-observed carbon plumes, parent-subsidiary ownership trees, and supply-chain contagion to expose hidden credit and climate tail risk.'
                : 'Conventional ESG finance regresses stock returns against noisy, self-reported vendor scores. GG-ESG replaces subjective ratings with satellite-verified biophysical footprints, GLEIF Level 2 corporate ownership trees, and sparse multi-regional input-output supply graphs across an audited Python, R, and Stata stack.'}
            </p>

            {/* Instant "Audit Any Public Company" Hero Autocomplete Bar */}
            <div className="relative max-w-xl">
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-[#676056] dark:text-[#8a8a95] absolute left-3.5 pointer-events-none" />
                <input
                  type="text"
                  value={heroQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setHeroQuery(e.target.value)}
                  placeholder="Audit any public company by name, ticker (e.g. XOM, TSLA, SHE), or LEI..."
                  className="w-full h-11 pl-10 pr-4 text-sm bg-[#f3efe9] dark:bg-[#161618] border border-[#bfb7aa] dark:border-[#2e2e36] focus:border-[#b91c1c] dark:focus:border-[#ef4444] rounded-[3px] text-[#141312] dark:text-[#f2f1ed] placeholder:text-[#7c7469] dark:placeholder:text-[#747480] focus:outline-none"
                />
              </div>
              {searchFocused && heroMatches.length > 0 && (
                <div className="absolute left-0 right-0 top-12 z-30 bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2c2c34] rounded-[4px] shadow-xl divide-y divide-[#dfd8cd] dark:divide-[#24242a] overflow-hidden">
                  {heroMatches.map((f) => (
                    <button
                      key={f.ultimateParentLei}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setHeroQuery('');
                        setSearchFocused(false);
                        onOpenDossier(f.ultimateParentLei);
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#e8e3dc] dark:hover:bg-[#1f1f25] flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#141312] dark:text-[#f2f1ed] truncate">
                          {f.ultimateParentName}{' '}
                          <span className="font-mono text-[#676056] dark:text-[#8a8a95]">
                            ({f.ticker})
                          </span>
                        </div>
                        <div className="text-[10.5px] font-mono text-[#676056] dark:text-[#8a8a95] truncate">
                          {f.parentCountryIso2} · {f.mrioSector}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-mono font-semibold tabular-nums shrink-0 ${
                          f.gwWedge >= 0.8
                            ? 'text-[#b91c1c] dark:text-[#ef4444]'
                            : f.gwWedge <= -0.6
                              ? 'text-[#0f766e] dark:text-emerald-400'
                              : 'text-[#141312] dark:text-[#e4e4ec]'
                        }`}
                      >
                        {formatSciCompact(f.gwWedge, 2, true)}σ
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onLaunchModel('wedge')}
                className="h-11 px-5 text-sm font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {isExec ? 'Open Financial Risk Lab' : 'Open Econometric Simulator'}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onSimulateEnergyShock}
                className="h-11 px-4 text-sm font-medium text-[#141312] dark:text-[#f2f1ed] bg-[#f3efe9] dark:bg-[#1a1a1f] hover:bg-[#e2dcd4] dark:hover:bg-[#23232a] border border-[#c5bdb0] dark:border-[#32323c] rounded-[3px] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Flame className="w-4 h-4 text-[#b91c1c] dark:text-[#ef4444]" />
                Simulate +50% Energy Shock
              </button>
              <button
                type="button"
                onClick={() => onNavigate('databank')}
                className="h-11 px-4 text-sm font-medium text-[#141312] dark:text-[#e8e7e3] bg-transparent hover:bg-[#ddd6cb] dark:hover:bg-[#1a1a1f] border border-[#bfb7aa] dark:border-[#2e2e36] rounded-[3px] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                Audit Portfolio / Databank
                <ArrowUpRight className="w-3.5 h-3.5 text-[#676056] dark:text-[#8a8a95]" />
              </button>
            </div>

            <div className="pt-5 border-t border-[#cbc3b7] dark:border-[#242429] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#5c554c] dark:text-[#8e8e99]">
              <span>Climate TRACE Assets</span>
              <span aria-hidden="true" className="text-[#bfb7aa] dark:text-[#33333b]">·</span>
              <span>GLEIF L1/L2 Consolidation</span>
              <span aria-hidden="true" className="text-[#bfb7aa] dark:text-[#33333b]">·</span>
              <span>GLORIA / EXIOBASE MRIO</span>
              <span aria-hidden="true" className="text-[#bfb7aa] dark:text-[#33333b]">·</span>
              <span>Sentinel-5P Methane</span>
            </div>
          </div>
        </div>

        {/* Right Focal Anchor: Zero-Overflow Pure-White Archival Architecture Plate */}
        <div className="lg:col-span-5 flex flex-col">
          <EditorialFigureFrame
            kicker="GG-ESG ARCHITECTURE  ·  POLYGLOT STACK"
            title="Entity-to-Pixel & Network Crosswalk"
            subtitle="Zero-copy Apache Parquet data bus across Python, R, and Stata"
            source="Source: GG-ESG Open Pipeline Spec."
            methodology="Deterministic Makefile DAG · Seed 42"
            exportFilename="fig00_polyglot_architecture_300dpi.png"
            width={520}
            plotHeight={242}
            toolbarRight="Plate 00 · Architecture Schematic"
            className="h-full"
          >
            {/* Stage A: Python */}
            <rect
              x="32"
              y="10"
              width="456"
              height="56"
              rx="3"
              fill={EDITORIAL_PALETTE.alabaster}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth="0.95"
            />
            <text
              x="46"
              y="30"
              fill={EDITORIAL_PALETTE.prussianBlue}
              fontSize="9.2"
              fontWeight="700"
              fontFamily="'IBM Plex Mono', monospace"
            >
              A. STAGE 1 · PYTHON + DUCKDB + SPLINK 4
            </text>
            <text
              x="46"
              y="49"
              fill={EDITORIAL_PALETTE.obsidian}
              fontSize="10.8"
              fontFamily="Georgia, 'Source Serif 4', serif"
            >
              Climate TRACE Assets → GLEIF L1/L2 Parent Roll-Up
            </text>

            {/* Arrow A -> B */}
            <line
              x1="260"
              y1="66"
              x2="260"
              y2="92"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="1.1"
            />
            <polygon points="256,88 264,88 260,95" fill={EDITORIAL_PALETTE.hairlineGold} />
            <text
              x="272"
              y="83"
              fill={EDITORIAL_PALETTE.footerSlate}
              fontSize="8.2"
              fontFamily="'IBM Plex Mono', monospace"
            >
              parent_verified_emissions.parquet
            </text>

            {/* Stage B: R */}
            <rect
              x="32"
              y="96"
              width="456"
              height="56"
              rx="3"
              fill={EDITORIAL_PALETTE.alabaster}
              stroke={EDITORIAL_PALETTE.alabasterBorder}
              strokeWidth="0.95"
            />
            <text
              x="46"
              y="116"
              fill={EDITORIAL_PALETTE.emeraldTeal}
              fontSize="9.2"
              fontWeight="700"
              fontFamily="'IBM Plex Mono', monospace"
            >
              B. STAGE 2 · R + MATRIX + IGRAPH + BRMS
            </text>
            <text
              x="46"
              y="135"
              fill={EDITORIAL_PALETTE.obsidian}
              fontSize="10.8"
              fontFamily="Georgia, 'Source Serif 4', serif"
            >
              Leontief L = (I − A)⁻¹ Contagion &amp; Student-t Imputation
            </text>

            {/* Arrow B -> C */}
            <line
              x1="260"
              y1="152"
              x2="260"
              y2="178"
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="1.1"
            />
            <polygon points="256,174 264,174 260,181" fill={EDITORIAL_PALETTE.hairlineGold} />
            <text
              x="272"
              y="169"
              fill={EDITORIAL_PALETTE.footerSlate}
              fontSize="8.2"
              fontFamily="'IBM Plex Mono', monospace"
            >
              esg_panel_imputed.parquet
            </text>

            {/* Stage C: Stata */}
            <rect
              x="32"
              y="182"
              width="456"
              height="52"
              rx="3"
              fill={EDITORIAL_PALETTE.alabaster}
              stroke={EDITORIAL_PALETTE.hairlineGold}
              strokeWidth="1.05"
            />
            <text
              x="46"
              y="202"
              fill={EDITORIAL_PALETTE.imperialClaret}
              fontSize="9.2"
              fontWeight="700"
              fontFamily="'IBM Plex Mono', monospace"
            >
              C. STAGE 3 · STATA + REGHDFE + SFPANEL
            </text>
            <text
              x="46"
              y="220"
              fill={EDITORIAL_PALETTE.obsidian}
              fontSize="10.8"
              fontFamily="Georgia, 'Source Serif 4', serif"
            >
              {renderSvgMath('Greenwashing Wedge (Δ_GW) & Eco-Social Frontier')}
            </text>
          </EditorialFigureFrame>
        </div>
      </section>

      {/* ==================== BROADSHEET DOUBLE-RULE EMPIRICAL RIBBON ==================== */}
      <section
        aria-label="Key databank summary statistics"
        className="border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b border-b-[#c5bdb0] dark:border-b-[#2a2a31] py-7 grid grid-cols-2 lg:grid-cols-4 gap-y-6 lg:gap-y-0 lg:divide-x divide-[#cdc5b9] dark:divide-[#26262c]"
      >
        <div className="lg:pr-8">
          <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#676056] dark:text-[#8a8a95]">
            Ultimate Parent LEIs
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl sm:text-[28px] font-semibold tabular-nums tracking-tight text-[#141312] dark:text-[#f2f1ed]">
              {formatSci(panel.length, 0)}
            </span>
            <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
              {formatSci(countriesCount, 0)} nations
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#5c554c] dark:text-[#8e8e99]">
            {formatSci(totalAssets, 0)} physical facilities linked via Splink 4
          </p>
        </div>

        <div className="lg:px-8">
          <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#676056] dark:text-[#8a8a95] inline-flex items-center">
            Bayesian Imputed Share
            <MethodTooltip term="sigma_post" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl sm:text-[28px] font-semibold tabular-nums tracking-tight text-[#141312] dark:text-[#f2f1ed]">
              {formatSci((imputedCount / Math.max(1, panel.length)) * 100, 1, { unit: '%' })}
            </span>
            <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
              ({formatSci(imputedCount, 0)} LEIs)
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#5c554c] dark:text-[#8e8e99]">
            {renderHtmlMath('Explicit posterior uncertainty σ_post retained')}
          </p>
        </div>

        <div className="lg:px-8">
          <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#676056] dark:text-[#8a8a95] inline-flex items-center">
            MRIO Supply-Chain Graph
            <MethodTooltip term="leontief" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl sm:text-[28px] font-semibold tabular-nums tracking-tight text-[#141312] dark:text-[#f2f1ed]">
              {formatSci(mrio.edges.length, 0)}
            </span>
            <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
              directed edges
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#5c554c] dark:text-[#8e8e99]">
            Sparse Leontief inverse L = (I − A)⁻¹ ({mrio.sectors.length}×{mrio.sectors.length})
          </p>
        </div>

        <div className="lg:pl-8">
          <div className="text-[11px] font-semibold tracking-[0.06em] uppercase text-[#b91c1c] dark:text-[#ef4444] inline-flex items-center">
            {renderHtmlMath('Top-Quartile Wedge (Δ_GW)')}
            <MethodTooltip term="gw_wedge" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-display text-2xl sm:text-[28px] font-semibold tabular-nums tracking-tight text-[#b91c1c] dark:text-[#ef4444]">
              {formatSci(meanWedgeGreenwash, 2, { signed: true, unit: 'σ' })}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#5c554c] dark:text-[#8e8e99]">
            Disclosed vs. satellite biophysical divergence
          </p>
        </div>
      </section>

      {/* ==================== GUIDED RESEARCH STORY PRESETS ==================== */}
      <section aria-label="Guided Research Story Presets" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase tracking-[0.07em] text-[#5c554c] dark:text-[#8e8e99] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
            One-Click Guided Research Stories
          </div>
          <span className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
            Press ⌘K / Ctrl+K anywhere to jump to any LEI or specification
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="text-left h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] hover:bg-[#ebe5dc] dark:hover:bg-[#1c1c21] border border-[#cfc8bc] dark:border-[#26262b] hover:border-[#b91c1c] dark:hover:border-[#dc2626] rounded-[4px] p-5 transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#b91c1c] dark:text-[#ef4444]">
                  {preset.kicker}
                </div>
                <h3 className="font-display text-base font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
                  {preset.title}
                </h3>
                <p className="text-xs text-[#4e4840] dark:text-[#9898a3] mt-1.5 leading-relaxed">
                  {preset.summary}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#ddd6cb] dark:border-[#24242a] flex items-center justify-between text-[11px] font-mono text-[#5c554c] dark:text-[#8e8e99]">
                <span>p ≥ {preset.matchThreshold.toFixed(2)}</span>
                <span className="inline-flex items-center gap-1 text-[#b91c1c] dark:text-[#ef4444] font-semibold group-hover:translate-x-0.5 transition-transform">
                  Launch Story
                  <ArrowRight className="w-3 h-3" />
                </span>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* ==================== SECTION I: FLAGSHIP NATURAL EARTH BIOPHYSICAL ATLAS ==================== */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
              Section I · Global Spatial Footprint
            </div>
            <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1">
              Natural Earth Biophysical Atlas
            </h2>
          </div>
          <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] max-w-md md:text-right">
            Ownership-weighted asset clusters projected in Equal Earth (EPSG:8857). Click any corporate bubble to open its Audit Dossier &amp; 300 DPI Scorecard.
          </p>
        </div>

        <EqualEarthMapFigure
          panel={panel}
          matchThreshold={matchThreshold}
          selectedLei={selectedLei}
          onSelectFirm={onOpenDossier}
        />
      </section>

      {/* ==================== GREENWASHING LEADERBOARD & SECTOR BENCHMARKS ==================== */}
      <LeaderboardSection panel={panel} onOpenDossier={onOpenDossier} />

      {/* ==================== INTERACTIVE "SPOT THE SATELLITE REALITY" QUIZ ==================== */}
      <GreenwasherQuizSection panel={panel} onOpenDossier={onOpenDossier} />

      {/* ==================== SECTION II: FIVE FRONTIER FRAMEWORKS LEDGER ==================== */}
      <section className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 pb-4 border-b border-[#cbc3b7] dark:border-[#242429]">
          <div>
            <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
              Section II · Theoretical Foundations
            </div>
            <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1">
              Five Frontier Econometric Paradigms
            </h2>
          </div>
          <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] max-w-md md:text-right">
            Select any modeling framework to inspect its identification strategy, mathematical form, and open-source estimation engine.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left selector ledger */}
          <div className="lg:col-span-5 h-full flex flex-col bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] divide-y divide-[#ddd6cb] dark:divide-[#222228]">
            {THEORETICAL_FRAMEWORKS.map((fw) => {
              const active = fw.id === selectedId;
              return (
                <button
                  key={fw.id}
                  type="button"
                  onClick={() => setSelectedId(fw.id)}
                  className={`flex-1 w-full text-left px-6 py-4 flex flex-col justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b91c1c] dark:focus-visible:ring-[#ef4444] ${
                    active
                      ? 'bg-[#e8e3dc] dark:bg-[#1e1819]'
                      : 'hover:bg-[#ece7df] dark:hover:bg-[#1b1b1f]'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="flex items-baseline gap-2.5 min-w-0">
                      <span
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          active
                            ? 'text-[#b91c1c] dark:text-[#ef4444]'
                            : 'text-[#7c7469] dark:text-[#6e6e7a]'
                        }`}
                      >
                        {fw.index}
                      </span>
                      <span
                        className={`font-display text-[15px] font-semibold truncate ${
                          active
                            ? 'text-[#141312] dark:text-white'
                            : 'text-[#2b2824] dark:text-[#d6d6de]'
                        }`}
                      >
                        {fw.shortTitle}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono text-[#676056] dark:text-[#8a8a95] shrink-0">
                      {fw.primaryStage.split(' ')[0]}
                    </span>
                  </div>
                  <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1.5 pl-6 line-clamp-2 leading-relaxed">
                    {fw.title}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right monograph specification sheet */}
          <div className="lg:col-span-7 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-7 lg:p-8 space-y-7">
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#d8d0c4] dark:border-[#24242a]">
                <div className="space-y-1.5 max-w-xl">
                  <div className="text-xs font-mono text-[#b91c1c] dark:text-[#ef4444]">
                    Paradigm {activeFramework.index} · {activeFramework.primaryStage}
                  </div>
                  <h3 className="font-display text-2xl font-semibold text-[#141312] dark:text-[#f2f1ed] leading-snug">
                    {activeFramework.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onLaunchModel(activeFramework.id)}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Simulate Model
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                <div>
                  <h4 className="text-[11px] font-semibold text-[#676056] dark:text-[#8a8a95] uppercase tracking-[0.07em]">
                    The Theoretical Gap
                  </h4>
                  <p className="text-sm text-[#2b2824] dark:text-[#cfcfd7] mt-2 leading-[1.65]">
                    {renderHtmlMath(activeFramework.gap)}
                  </p>
                </div>
                <div>
                  <h4 className="text-[11px] font-semibold text-[#676056] dark:text-[#8a8a95] uppercase tracking-[0.07em]">
                    The Novel Theory
                  </h4>
                  <p className="text-sm text-[#2b2824] dark:text-[#cfcfd7] mt-2 leading-[1.65]">
                    {renderHtmlMath(activeFramework.novelTheory)}
                  </p>
                </div>
                <div>
                  <h4 className="text-[11px] font-semibold text-[#676056] dark:text-[#8a8a95] uppercase tracking-[0.07em]">
                    Empirical Mechanism
                  </h4>
                  <p className="text-sm text-[#2b2824] dark:text-[#cfcfd7] mt-2 leading-[1.65]">
                    {renderHtmlMath(activeFramework.mechanism)}
                  </p>
                </div>
                <div>
                  <h4 className="text-[11px] font-semibold text-[#b91c1c] dark:text-[#ef4444] uppercase tracking-[0.07em]">
                    Testable Hypothesis
                  </h4>
                  <p className="text-sm text-[#141312] dark:text-[#f2f1ed] font-medium mt-2 leading-[1.65]">
                    {renderHtmlMath(activeFramework.hypothesis)}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-5 border-t border-[#d8d0c4] dark:border-[#24242a] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#676056] dark:text-[#8a8a95] mb-2">
                  Formal Specification
                </div>
                <div className="font-mono text-xs sm:text-[13px] text-[#141312] dark:text-[#f2f1ed] bg-[#e8e3dc] dark:bg-[#111113] border border-[#cfc8bc] dark:border-[#2a2a31] rounded-[3px] px-3.5 py-2.5 overflow-x-auto">
                  {renderHtmlMath(activeFramework.equation)}
                </div>
              </div>
              <div className="text-xs text-[#5c554c] dark:text-[#8e8e99] shrink-0 sm:pb-1">
                <span className="font-medium text-[#141312] dark:text-[#e8e7e3]">Packages:</span>{' '}
                <span className="font-mono">{activeFramework.packages.join(' · ')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ==================== SECTION III: BOOKTABS FOUR-LAYER ARCHITECTURE TABLE ==================== */}
      <section className="space-y-5">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
              Section III · Open Data Schema
            </div>
            <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1">
              Four-Layer Global Open-Access Architecture
            </h2>
          </div>
          <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] max-w-md md:text-right">
            Public biophysical, financial, network, and NLP repositories harmonized via ISO 17442 Legal Entity Identifiers.
          </p>
        </div>

        <div className="overflow-x-auto border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b-2 border-b-[#141312] dark:border-b-[#e8e7e3] bg-[#f3efe9]/60 dark:bg-[#161618]/60">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#bfb7aa] dark:border-[#2e2e36] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
                <th className="py-3.5 px-5">Architecture Layer</th>
                <th className="py-3.5 px-5">Core Open-Source Datasets</th>
                <th className="py-3.5 px-5">Granularity</th>
                <th className="py-3.5 px-5">Target ESG Signal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dad3c7] dark:divide-[#232329] text-sm">
              {DATA_ARCHITECTURE_LAYERS.map((row) => (
                <tr
                  key={row.layer}
                  className="hover:bg-[#e8e3dc]/70 dark:hover:bg-[#1b1b1f] transition-colors"
                >
                  <td className="py-4 px-5 font-display font-semibold text-[#141312] dark:text-[#f2f1ed] whitespace-nowrap">
                    {row.layer}
                  </td>
                  <td className="py-4 px-5 text-[#2b2824] dark:text-[#cfcfd7]">
                    {row.datasets}
                  </td>
                  <td className="py-4 px-5 font-mono text-xs text-[#5c554c] dark:text-[#9898a3] whitespace-nowrap">
                    {row.granularity}
                  </td>
                  <td className="py-4 px-5 text-[#2b2824] dark:text-[#cfcfd7]">
                    {row.signal}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
