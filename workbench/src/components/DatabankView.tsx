import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, ArrowUpRight, Check, Copy, Download, Search, ShieldCheck, Terminal, X } from 'lucide-react';
import { MRIO_SECTORS } from '../data/ggEsgDataset';
import { computeSha256Hex, exportPanelToCsv } from '../lib/econometrics';
import { EDITORIAL_PALETTE } from '../lib/editorialTheme';
import { formatSci, formatSciCompact, renderHtmlMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord, RegionGroup } from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { PortfolioAuditorSection } from './PortfolioAuditorSection';

interface DatabankViewProps {
  allPanel: EnrichedFirmRecord[];
  matchThreshold: number;
  onChangeMatchThreshold: (val: number) => void;
  onOpenDossier: (lei: string) => void;
}

type SortField =
  | 'gwWedge'
  | 'logCo2eFinal'
  | 'logCo2ePostSd'
  | 'contagionWeight'
  | 'ecoTechEff'
  | 'costOfDebtBps'
  | 'avgMatchProb';

export const DatabankView: React.FC<DatabankViewProps> = ({
  allPanel,
  matchThreshold,
  onChangeMatchThreshold,
  onOpenDossier,
}) => {
  const [subView, setSubView] = useState<'databank' | 'portfolio'>('databank');
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'All' | RegionGroup>('All');
  const [sourceFilter, setSourceFilter] = useState<'All' | 'Verified' | 'Imputed'>('All');
  const [sectorFilter, setSectorFilter] = useState<string>('All');
  const [sortField, setSortField] = useState<SortField>('gwWedge');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedLei, setSelectedLei] = useState<string | null>(
    allPanel[0]?.ultimateParentLei ?? null
  );
  const [datasetHash, setDatasetHash] = useState<string>('');
  const [snippetLang, setSnippetLang] = useState<'duckdb' | 'r' | 'stata' | 'bibtex'>('duckdb');
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  const accessSnippets = useMemo(
    () => ({
      duckdb: `import duckdb\ndf = duckdb.sql("SELECT * FROM 'data/processed/gg_esg_final_panel.parquet' WHERE link_weight >= ${matchThreshold.toFixed(2)}").df()`,
      r: `library(arrow)\npanel <- read_parquet("data/processed/gg_esg_final_panel.parquet")`,
      stata: `use "data/processed/gg_esg_final_panel.dta", clear\nreghdfe market_credit_spread_bps gw_wedge data_opacity contagion_bps [aw=link_weight], absorb(firm_id sector_id#year country_id#year) vce(cluster firm_id)`,
      bibtex: `@article{sarkodie2026ggesg,\n  author = {Sarkodie, Samuel Asumadu},\n  title  = {Global Ground-Truth ESG Databank (GG-ESG)},\n  year   = {2026},\n  note   = {ORCID: 0000-0001-5035-5983; SHA-256: ${datasetHash || 'verified'}}\n}`,
    }),
    [matchThreshold, datasetHash]
  );

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(accessSnippets[snippetLang]);
      setCopiedSnippet(true);
      setTimeout(() => setCopiedSnippet(false), 1600);
    } catch {
      // Ignore if clipboard blocked
    }
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPanel
      .filter((r) => r.avgMatchProb >= matchThreshold)
      .filter((r) => (regionFilter === 'All' ? true : r.regionGroup === regionFilter))
      .filter((r) =>
        sourceFilter === 'All'
          ? true
          : sourceFilter === 'Imputed'
            ? r.isImputed
            : !r.isImputed
      )
      .filter((r) => (sectorFilter === 'All' ? true : r.mrioSector === sectorFilter))
      .filter((r) => {
        if (!q) return true;
        return (
          r.ultimateParentName.toLowerCase().includes(q) ||
          r.ultimateParentLei.toLowerCase().includes(q) ||
          r.ticker.toLowerCase().includes(q) ||
          r.parentCountryIso2.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const av = a[sortField];
        const bv = b[sortField];
        return sortDir === 'desc' ? bv - av : av - bv;
      });
  }, [
    allPanel,
    matchThreshold,
    regionFilter,
    sourceFilter,
    sectorFilter,
    searchQuery,
    sortField,
    sortDir,
  ]);

  useEffect(() => {
    let active = true;
    computeSha256Hex(exportPanelToCsv(filtered)).then((h) => {
      if (active) setDatasetHash(h.slice(0, 12));
    });
    return () => {
      active = false;
    };
  }, [filtered]);

  const selectedFirm = useMemo(() => {
    if (!selectedLei) return null;
    return (
      filtered.find((f) => f.ultimateParentLei === selectedLei) ??
      allPanel.find((f) => f.ultimateParentLei === selectedLei) ??
      null
    );
  }, [selectedLei, filtered, allPanel]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir('desc');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setRegionFilter('All');
    setSourceFilter('All');
    setSectorFilter('All');
    onChangeMatchThreshold(0.85);
  };

  const handleDownloadCsv = () => {
    const csv = exportPanelToCsv(filtered);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gg_esg_filtered_p${Math.round(matchThreshold * 100)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const posteriorData = useMemo(() => {
    if (!selectedFirm) return { line: '', area: '', minX: 0, maxX: 0 };
    const mu = selectedFirm.logCo2eFinal;
    const sd = Math.max(0.08, selectedFirm.logCo2ePostSd);
    const minX = mu - 1.8;
    const maxX = mu + 1.8;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 72; i++) {
      const xVal = minX + (i / 72) * (maxX - minX);
      const z = (xVal - mu) / sd;
      const pdf = Math.pow(1 + (z * z) / 5, -3);
      const sx = 64 + (i / 72) * 356;
      const sy = 138 - pdf * 98;
      pts.push([sx, sy]);
    }
    const line = pts
      .map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
      .join(' ');
    const area = `${line} L420,138 L64,138 Z`;
    return { line, area, minX, maxX };
  }, [selectedFirm]);

  return (
    <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 space-y-8">
      {/* Editorial Section Masthead */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#cbc3b7] dark:border-[#242429]">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Harmonized Panel · ISO 17442 Legal Entity Crosswalk
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.02em] mt-1">
            Global Entity-to-Pixel Databank
          </h1>
          <p className="text-sm text-[#4e4840] dark:text-[#9898a3] mt-1.5 max-w-2xl">
            Ultimate parent records linking Climate TRACE facilities, GLEIF Level 2 ownership trees, MRIO contagion centrality, and brms posterior uncertainty.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="inline-flex p-1 bg-[#ded7cc] dark:bg-[#17171b] border border-[#c9c1b4] dark:border-[#28282f] rounded-[4px]">
            <button
              type="button"
              onClick={() => setSubView('databank')}
              className={`px-3 py-1 text-xs font-medium rounded-[3px] transition-colors cursor-pointer ${
                subView === 'databank'
                  ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                  : 'text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
              }`}
            >
              Entity Databank
            </button>
            <button
              type="button"
              onClick={() => setSubView('portfolio')}
              className={`px-3 py-1 text-xs font-medium rounded-[3px] transition-colors cursor-pointer ${
                subView === 'portfolio'
                  ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                  : 'text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
              }`}
            >
              Portfolio Auditor &amp; Compare
            </button>
          </div>
          {datasetHash && (
            <span
              title="Cryptographic SHA-256 digest of the filtered CSV slice"
              className="text-[11px] font-mono tabular-nums text-[#5c554c] dark:text-[#8e8e99] inline-flex items-center gap-1"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
              SHA-256: {datasetHash}
            </span>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="h-9 px-4 text-xs font-semibold text-[#141312] dark:text-[#f2f1ed] bg-[#f3efe9] dark:bg-[#161618] border border-[#c5bdb0] dark:border-[#2e2e36] hover:bg-[#e2dcd4] dark:hover:bg-[#1f1f24] rounded-[3px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
            Download CSV ({filtered.length})
          </button>
        </div>
      </div>

      {subView === 'portfolio' ? (
        <PortfolioAuditorSection allPanel={allPanel} onOpenDossier={onOpenDossier} />
      ) : (
      <>
      {/* Zero-Friction Researcher Data Access Bar */}
      <section className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3 shrink-0">
          <Terminal className="w-4 h-4 text-[#b91c1c] dark:text-[#ef4444]" />
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
              Zero-Friction Data Access Snippets
            </div>
            <div className="text-xs text-[#4e4840] dark:text-[#9898a3]">
              Load Parquet / DTA directly in Python, R, Stata, or cite via BibTeX
            </div>
          </div>
        </div>
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="inline-flex p-0.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] shrink-0">
            {(['duckdb', 'r', 'stata', 'bibtex'] as const).map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => setSnippetLang(lang)}
                className={`px-2 py-1 text-[10.5px] font-mono uppercase rounded-[2px] cursor-pointer ${
                  snippetLang === lang
                    ? 'bg-[#141312] dark:bg-[#dc2626] text-white font-semibold'
                    : 'text-[#5c554c] dark:text-[#8e8e99]'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
          <code className="flex-1 min-w-0 px-3 py-1.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#d6cfc3] dark:border-[#24242a] rounded-[3px] font-mono text-[11px] text-[#141312] dark:text-[#e4e4ec] truncate">
            {accessSnippets[snippetLang].replace(/\n/g, ' ; ')}
          </code>
          <button
            type="button"
            onClick={handleCopySnippet}
            className="h-8 px-3 text-[11px] font-medium bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {copiedSnippet ? <Check className="w-3.5 h-3.5 text-[#0f766e]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSnippet ? 'Copied' : 'Copy'}
          </button>
        </div>
      </section>

      {/* Equal-Height Split Console: Calibration Rail + High-Density Data Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Calibration Rail */}
        <aside className="lg:col-span-3 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-6">
          <div className="space-y-5">
            <div>
              <label
                htmlFor="databank-search"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99] mb-2"
              >
                Entity, Ticker, or LEI
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7c7469] dark:text-[#6e6e7a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="databank-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search firm or LEI..."
                  className="w-full h-9 pl-8 pr-3 text-xs bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed] placeholder:text-[#7c7469] dark:placeholder:text-[#6e6e7a] focus:outline-none focus:ring-2 focus:ring-[#b91c1c] dark:focus:ring-[#ef4444]"
                />
              </div>
            </div>

            <div className="pt-5 border-t border-[#ddd6cb] dark:border-[#232329] space-y-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="splink-threshold"
                  className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]"
                >
                  Splink Cutoff
                </label>
                <span className="font-mono text-xs font-semibold tabular-nums text-[#b91c1c] dark:text-[#ef4444]">
                  p ≥ {formatSciCompact(matchThreshold, 2)}
                </span>
              </div>
              <input
                id="splink-threshold"
                type="range"
                min={0.75}
                max={0.97}
                step={0.01}
                value={matchThreshold}
                onChange={(e) => onChangeMatchThreshold(Number(e.target.value))}
                className="w-full"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onChangeMatchThreshold(0.85)}
                  className={`h-8 text-[11px] font-mono font-medium rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                    Math.abs(matchThreshold - 0.85) < 0.005
                      ? 'bg-[#b91c1c] dark:bg-[#dc2626] border-[#b91c1c] dark:border-[#dc2626] text-white'
                      : 'bg-[#e8e3dc] dark:bg-[#101012] border-[#c9c1b4] dark:border-[#2a2a31] text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
                  }`}
                >
                  0.85 Base
                </button>
                <button
                  type="button"
                  onClick={() => onChangeMatchThreshold(0.95)}
                  className={`h-8 text-[11px] font-mono font-medium rounded-[3px] border transition-colors whitespace-nowrap cursor-pointer ${
                    Math.abs(matchThreshold - 0.95) < 0.005
                      ? 'bg-[#b91c1c] dark:bg-[#dc2626] border-[#b91c1c] dark:border-[#dc2626] text-white'
                      : 'bg-[#e8e3dc] dark:bg-[#101012] border-[#c9c1b4] dark:border-[#2a2a31] text-[#4e4840] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-white'
                  }`}
                >
                  0.95 Strict
                </button>
              </div>
            </div>

            <div className="pt-5 border-t border-[#ddd6cb] dark:border-[#232329] space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
                Region Coverage
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#101012] rounded-[3px] border border-[#d6cfc3] dark:border-[#24242a]">
                {(['All', 'Global North', 'Global South'] as const).map((reg) => (
                  <button
                    key={reg}
                    type="button"
                    onClick={() => setRegionFilter(reg)}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-[2px] transition-colors whitespace-nowrap truncate cursor-pointer ${
                      regionFilter === reg
                        ? 'bg-[#f3efe9] dark:bg-[#23232a] text-[#141312] dark:text-white font-semibold'
                        : 'text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white'
                    }`}
                  >
                    {reg === 'All' ? 'All' : reg === 'Global North' ? 'North' : 'South'}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-5 border-t border-[#ddd6cb] dark:border-[#232329] space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
                Emissions Source
              </div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#e8e3dc] dark:bg-[#101012] rounded-[3px] border border-[#d6cfc3] dark:border-[#24242a]">
                {(['All', 'Verified', 'Imputed'] as const).map((src) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setSourceFilter(src)}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-[2px] transition-colors whitespace-nowrap cursor-pointer ${
                      sourceFilter === src
                        ? 'bg-[#f3efe9] dark:bg-[#23232a] text-[#141312] dark:text-white font-semibold'
                        : 'text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white'
                    }`}
                  >
                    {src}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-5 border-t border-[#ddd6cb] dark:border-[#232329] space-y-2">
              <label
                htmlFor="sector-select"
                className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]"
              >
                MRIO Sector (ISIC)
              </label>
              <select
                id="sector-select"
                value={sectorFilter}
                onChange={(e) => setSectorFilter(e.target.value)}
                className="w-full h-9 px-2.5 text-xs bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed] focus:outline-none focus:ring-2 focus:ring-[#b91c1c] dark:focus:ring-[#ef4444]"
              >
                <option value="All">All 8 Industrial Sectors</option>
                {MRIO_SECTORS.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="w-full h-9 text-xs font-medium text-[#141312] dark:text-[#e4e4ec] bg-[#e8e3dc] dark:bg-[#1d1d22] hover:bg-[#ddd6cb] dark:hover:bg-[#26262e] border border-[#c9c1b4] dark:border-[#2f2f38] rounded-[3px] transition-colors cursor-pointer shrink-0"
          >
            Reset Filters
          </button>
        </aside>

        {/* Main High-Density Booktabs Data Grid */}
        <div className="lg:col-span-9 min-w-0 flex flex-col">
          <div className="h-full flex flex-col bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
            {filtered.length === 0 ? (
              <div className="p-12 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
                <p className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                  No parent entities match the active filter calibration.
                </p>
                <p className="text-xs text-[#5c554c] dark:text-[#8e8e99]">
                  Lower the Splink probability threshold or broaden sector and region filters to inspect records.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-9 px-4 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] transition-colors cursor-pointer"
                >
                  Reset Calibration
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto flex-1 max-h-[548px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-[#e8e3dc] dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                    <tr>
                      <th className="py-3 px-4">Ultimate Parent &amp; LEI</th>
                      <th className="py-3 px-3">Country · Sector</th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('avgMatchProb')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          Splink p
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('logCo2eFinal')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          ln(CO₂e)
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('logCo2ePostSd')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          {renderHtmlMath('σ_post')}
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('gwWedge')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          {renderHtmlMath('Δ_GW')}
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('ecoTechEff')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          η BC95
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('costOfDebtBps')}
                          className="inline-flex items-center gap-1 hover:text-[#141312] dark:hover:text-white whitespace-nowrap cursor-pointer"
                        >
                          Debt (bps)
                          <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] text-xs">
                    {filtered.map((firm) => {
                      const isSelected = selectedFirm?.ultimateParentLei === firm.ultimateParentLei;
                      const wedgeClass =
                        firm.gwWedge >= 0.8
                          ? 'text-[#b91c1c] dark:text-[#ef4444] font-semibold'
                          : firm.gwWedge <= -0.6
                            ? 'text-[#0f766e] dark:text-emerald-400 font-semibold'
                            : 'text-[#2b2824] dark:text-[#d4d4dc]';

                      return (
                        <tr
                          key={firm.ultimateParentLei}
                          onClick={() => setSelectedLei(firm.ultimateParentLei)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? 'bg-[#e6dfd5] dark:bg-[#211819]'
                              : 'hover:bg-[#ece7df] dark:hover:bg-[#1b1b20]'
                          }`}
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#141312] dark:text-[#f2f1ed]">
                              {firm.ultimateParentName}
                            </div>
                            <div className="font-mono text-[11px] text-[#676056] dark:text-[#8a8a95] mt-0.5">
                              {firm.ultimateParentLei} · {firm.ticker} · {firm.nAssets} assets
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[#4e4840] dark:text-[#a1a1ad] whitespace-nowrap">
                            <span className="font-mono font-semibold text-[#141312] dark:text-[#ecebe6]">
                              {firm.parentCountryIso2}
                            </span>
                            <span aria-hidden="true" className="mx-1.5 text-[#b5ada1] dark:text-[#44444d]">·</span>
                            <span>{MRIO_SECTORS[firm.mrioSectorIndex]?.shortName}</span>
                            <div className="text-[11px] text-[#7c7469] dark:text-[#747480] mt-0.5">
                              {firm.isImputed ? 'Bayesian Imputed' : 'Satellite Verified'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                            {formatSciCompact(firm.avgMatchProb, 2)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#141312] dark:text-[#f2f1ed]">
                            {formatSciCompact(firm.logCo2eFinal, 2)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#676056] dark:text-[#8e8e99]">
                            {formatSciCompact(firm.logCo2ePostSd, 2)}
                          </td>
                          <td className={`py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap ${wedgeClass}`}>
                            {formatSciCompact(firm.gwWedge, 2, true)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#141312] dark:text-[#f2f1ed]">
                            {formatSciCompact(firm.ecoTechEff, 2)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap text-[#141312] dark:text-[#f2f1ed]">
                            {formatSciCompact(firm.costOfDebtBps, 0)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full-Width Entity-to-Pixel & GLEIF Level 2 Roll-Up Dossier */}
      {selectedFirm && (
        <section className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-7 space-y-7">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#d8d0c4] dark:border-[#24242a]">
            <div>
              <div className="text-xs font-mono text-[#b91c1c] dark:text-[#ef4444]">
                GLEIF Ultimate Parent · {selectedFirm.ultimateParentLei} · {selectedFirm.parentCountryIso2} ({selectedFirm.regionGroup})
              </div>
              <h2 className="font-display text-2xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
                {selectedFirm.ultimateParentName} ({selectedFirm.ticker})
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1">
                {selectedFirm.mrioSector} · Disclosed E-Score: {formatSci(selectedFirm.disclosedEScore, 1)} · Biophysical Intensity: {formatSci(selectedFirm.bioCarbonIntensity, 2, { unit: 'tCO₂e·$M⁻¹' })}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenDossier(selectedFirm.ultimateParentLei)}
                className="h-8 px-3 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                Open Scorecard &amp; Live GLEIF Audit
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedLei(null)}
                aria-label="Close entity inspector"
                className="p-2 text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white rounded-[3px] hover:bg-[#e5dfd6] dark:hover:bg-[#222228] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Equal-Height Metrics Sheet + Pure-White Bayesian Posterior Plate */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
            <div className="xl:col-span-5 h-full bg-[#e8e3dc]/65 dark:bg-[#111113] border border-[#d6cfc3] dark:border-[#24242a] rounded-[4px] p-6 grid grid-cols-2 gap-x-6 gap-y-5 content-between">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  {renderHtmlMath('Greenwashing Wedge (Δ_GW)')}
                </div>
                <div
                  className={`font-display text-xl font-semibold tabular-nums mt-1 ${
                    selectedFirm.gwWedge >= 0.8
                      ? 'text-[#b91c1c] dark:text-[#ef4444]'
                      : selectedFirm.gwWedge <= -0.6
                        ? 'text-[#0f766e] dark:text-emerald-400'
                        : 'text-[#141312] dark:text-[#f2f1ed]'
                  }`}
                >
                  {formatSci(selectedFirm.gwWedge, 2, { signed: true, unit: 'σ' })}
                </div>
                <div className="text-[11px] text-[#676056] dark:text-[#7c7c88] mt-0.5">
                  {selectedFirm.gwWedge >= 0.8
                    ? 'Elevated Wedge'
                    : selectedFirm.gwWedge <= -0.6
                      ? 'Verified Leader'
                      : 'Sector Aligned'}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  MRIO Contagion
                </div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                  {formatSci(selectedFirm.contagionWeight, 2)}
                </div>
                <div className="text-[11px] font-mono text-[#676056] dark:text-[#7c7c88] mt-0.5">
                  Scope 3: {formatSciCompact(selectedFirm.estScope3Co2e, 2, false, 'tCO₂e')}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  Eco-Social Eff. (η)
                </div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                  {formatSci(selectedFirm.ecoTechEff, 2)}
                </div>
                <div className="text-[11px] text-[#676056] dark:text-[#7c7c88] mt-0.5">
                  Battese-Coelli Q{selectedFirm.effQuartile}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  Cost of Debt
                </div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                  {formatSci(selectedFirm.costOfDebtBps, 0, { unit: 'bps' })}
                </div>
                <div className="text-[11px] text-[#676056] dark:text-[#7c7c88] mt-0.5">
                  Observed credit spread
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  95% Left-Tail VaR
                </div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                  {formatSci(-selectedFirm.tailRiskVarPct, 2, { unit: '%' })}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                  Vendor Spread
                </div>
                <div className="font-display text-xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                  ±{formatSci(selectedFirm.proprietaryRaterDispersion, 1)}
                </div>
              </div>
            </div>

            {/* Pure-White Editorial Bayesian Posterior Plate */}
            <div className="xl:col-span-7 flex flex-col">
              <EditorialFigureFrame
                kicker={`GG-ESG BAYESIAN IMPUTATION  ·  ${selectedFirm.ticker}`}
                title={
                  selectedFirm.isImputed
                    ? 'Hierarchical Student-t Posterior Emissions Density'
                    : 'Satellite-Verified Biophysical Emissions Observation'
                }
                subtitle={`Mean μ = ${formatSci(selectedFirm.logCo2eFinal, 2)} ln(tCO₂e) · Posterior uncertainty σ_post = ${formatSci(selectedFirm.logCo2ePostSd, 2)}`}
                source="Source: Stage B R brms (cmdstanr, Student-t family)."
                methodology={selectedFirm.isImputed ? '4 chains · 2,000 iter · Partial pooling' : 'Climate TRACE verified (σ_post = 0.00)'}
                exportFilename={`fig_posterior_${selectedFirm.ticker.toLowerCase()}_300dpi.png`}
                width={468}
                plotHeight={176}
                toolbarRight={`Posterior Density · ${selectedFirm.ticker}`}
                className="h-full"
              >
                {[40, 72, 105, 138].map((gy) => (
                  <line
                    key={gy}
                    x1="64"
                    y1={gy}
                    x2="420"
                    y2={gy}
                    stroke={EDITORIAL_PALETTE.gridLight}
                    strokeWidth="0.7"
                  />
                ))}
                <line x1="64" y1="24" x2="64" y2="138" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
                <line x1="64" y1="138" x2="420" y2="138" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

                <path
                  d={posteriorData.area}
                  fill={selectedFirm.isImputed ? 'rgba(29, 78, 137, 0.14)' : 'rgba(15, 118, 110, 0.14)'}
                />
                <path
                  d={posteriorData.line}
                  fill="none"
                  stroke={selectedFirm.isImputed ? EDITORIAL_PALETTE.prussianBlue : EDITORIAL_PALETTE.emeraldTeal}
                  strokeWidth="2"
                />

                <line
                  x1="242"
                  y1="26"
                  x2="242"
                  y2="138"
                  stroke={EDITORIAL_PALETTE.hairlineGold}
                  strokeWidth="1.1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx="242"
                  cy="40"
                  r="3.8"
                  fill="#ffffff"
                  stroke={selectedFirm.isImputed ? EDITORIAL_PALETTE.prussianBlue : EDITORIAL_PALETTE.emeraldTeal}
                  strokeWidth="1.6"
                />

                <text x="64" y="154" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.0" fontFamily="'IBM Plex Mono', monospace">
                  {formatSciCompact(posteriorData.minX, 2)}
                </text>
                <text x="242" y="154" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.3" fontWeight="600" fontFamily="'IBM Plex Mono', monospace">
                  μ = {formatSciCompact(selectedFirm.logCo2eFinal, 2)}
                </text>
                <text x="420" y="154" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.0" fontFamily="'IBM Plex Mono', monospace">
                  {formatSciCompact(posteriorData.maxX, 2)}
                </text>
                <text x="242" y="168" textAnchor="middle" fill={EDITORIAL_PALETTE.subtitleSlate} fontSize="8.6" fontFamily="'IBM Plex Sans', sans-serif">
                  Log Verified / Imputed Emissions ln(tCO₂e)
                </text>
              </EditorialFigureFrame>
            </div>
          </div>

          {/* Physical Asset Crosswalk Booktabs Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold text-[#5c554c] dark:text-[#8e8e99] uppercase tracking-[0.06em]">
                Mapped Physical Assets &amp; GLEIF Level 2 Roll-Up (IS_ULTIMATELY_CONSOLIDATED_BY)
              </h3>
              <span className="text-xs font-mono tabular-nums text-[#141312] dark:text-[#f2f1ed]">
                Σ(CO₂e × Share) = {formatSci(selectedFirm.assets.reduce((s, a) => s + a.co2eTonnes * a.ownershipShare, 0), 2, { unit: 'tCO₂e' })}
              </span>
            </div>
            <div className="overflow-x-auto border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b border-b-[#c5bdb0] dark:border-b-[#2a2a31]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                    <th className="py-2.5 px-3">Asset ID &amp; Facility</th>
                    <th className="py-2.5 px-3">Subsidiary Entity (GLEIF L2)</th>
                    <th className="py-2.5 px-3 font-mono">WGS84 Coord</th>
                    <th className="py-2.5 px-3 text-right">Share</th>
                    <th className="py-2.5 px-3 text-right">Splink p</th>
                    <th className="py-2.5 px-3 text-right">Sentinel CH₄</th>
                    <th className="py-2.5 px-3 text-right">Water Stress</th>
                    <th className="py-2.5 px-3 text-right">Weighted tCO₂e</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228]">
                  {selectedFirm.assets.map((asset) => (
                    <tr key={asset.assetId} className="hover:bg-[#ece7df] dark:hover:bg-[#1b1b20] transition-colors">
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#141312] dark:text-[#f2f1ed]">
                          {asset.assetName}
                        </div>
                        <div className="font-mono text-[10px] text-[#676056] dark:text-[#8a8a95]">
                          {asset.assetId} · {asset.assetType}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-[#2b2824] dark:text-[#d4d4dc]">
                          {asset.subsidiaryName}
                        </div>
                        <div className="font-mono text-[10px] text-[#676056] dark:text-[#8a8a95]">
                          {asset.subsidiaryLei} · {asset.rolledUpToParent ? 'Rolled up' : 'Standalone'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-[#4e4840] dark:text-[#9898a3] whitespace-nowrap">
                        {asset.lat.toFixed(2)}°, {asset.lon.toFixed(2)}°
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                        {formatSciCompact(asset.ownershipShare, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                        {formatSciCompact(asset.splinkMatchProb, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                        {formatSciCompact(asset.sentinelCh4AnomalyPpb, 2, true, 'ppb')}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                        {formatSciCompact(asset.aqueductWaterStress, 2)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-[#141312] dark:text-[#f2f1ed]">
                        {formatSciCompact(asset.co2eTonnes * asset.ownershipShare, 2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}
      </>
      )}
    </div>
  );
};
