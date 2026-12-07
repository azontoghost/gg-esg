import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Printer, Sparkles, Upload } from 'lucide-react';
import { optimizeMinimumWedgePortfolio } from '../lib/econometrics';
import { formatSci, formatSciCompact, renderHtmlMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord, PortfolioHolding } from '../types/esg';

interface PortfolioAuditorSectionProps {
  allPanel: EnrichedFirmRecord[];
  onOpenDossier: (lei: string) => void;
}

export const PortfolioAuditorSection: React.FC<PortfolioAuditorSectionProps> = ({
  allPanel,
  onOpenDossier,
}) => {
  // Default benchmark portfolio built from actual panel tickers
  const presetPortfolios = useMemo(() => {
    const leaders = [...allPanel]
      .sort((a, b) => a.gwWedge - b.gwWedge)
      .slice(0, 6);
    const highCarbon = [...allPanel]
      .sort((a, b) => b.gwWedge - a.gwWedge)
      .slice(0, 6);
    const emSouth = allPanel
      .filter((f) => f.regionGroup === 'Global South')
      .slice(0, 6);
    const cbamSectors = allPanel
      .filter((f) => f.mrioSectorIndex <= 4 && f.regShockExposed)
      .slice(0, 6);

    const toCsv = (rows: EnrichedFirmRecord[]) => {
      const w = (100 / Math.max(1, rows.length)).toFixed(1);
      return rows.map((r) => `${r.ticker}, ${w}`).join('\n');
    };

    return [
      { id: 'cbam_eu', label: 'EU CBAM-Exposed Industrials', csv: toCsv(cbamSectors.length >= 3 ? cbamSectors : highCarbon) },
      { id: 'high_wedge', label: 'Global Heavy Emitters', csv: toCsv(highCarbon) },
      { id: 'em_south', label: 'Global South Infrastructure', csv: toCsv(emSouth) },
      { id: 'leaders', label: 'Verified Frontier Leaders', csv: toCsv(leaders) },
    ];
  }, [allPanel]);

  const [portfolioInput, setPortfolioInput] = useState<string>(
    () => presetPortfolios[0]?.csv ?? ''
  );
  const [uploadNote, setUploadNote] = useState<string | null>(null);

  // Head-to-head peer comparison selectors
  const [firmALei, setFirmALei] = useState<string>(
    () =>
      [...allPanel].sort((a, b) => b.gwWedge - a.gwWedge)[0]?.ultimateParentLei ??
      allPanel[0]?.ultimateParentLei ??
      ''
  );
  const [firmBLei, setFirmBLei] = useState<string>(
    () =>
      [...allPanel].sort((a, b) => a.gwWedge - b.gwWedge)[0]?.ultimateParentLei ??
      allPanel[1]?.ultimateParentLei ??
      ''
  );

  // Parse pasted or uploaded CSV (ticker or LEI, weight)
  const parsedHoldings = useMemo(() => {
    const lines = portfolioInput
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const matched: Array<{ holding: PortfolioHolding; firm: EnrichedFirmRecord }> = [];
    const unmatched: string[] = [];

    for (const line of lines) {
      if (/^(ticker|lei|symbol)/i.test(line)) continue;
      const parts = line.split(/[,\t;]+/).map((p) => p.trim());
      const key = parts[0]?.toUpperCase();
      if (!key) continue;
      const rawWeight = Number(parts[1]);
      const weight = Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 10;

      const firm = allPanel.find(
        (f) =>
          f.ticker.toUpperCase() === key ||
          f.ultimateParentLei.toUpperCase() === key ||
          f.ultimateParentName.toLowerCase().includes(key.toLowerCase())
      );

      if (firm) {
        matched.push({
          holding: {
            lei: firm.ultimateParentLei,
            ticker: firm.ticker,
            name: firm.ultimateParentName,
            weightPct: weight,
          },
          firm,
        });
      } else {
        unmatched.push(parts[0]);
      }
    }

    const totalW = matched.reduce((s, m) => s + m.holding.weightPct, 0) || 1;
    const normalized = matched.map((m) => ({
      ...m,
      normWeight: m.holding.weightPct / totalW,
    }));

    const weightedWedge = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.gwWedge,
      0
    );
    const weightedIntensity = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.bioCarbonIntensity,
      0
    );
    const weightedContagion = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.contagionWeight,
      0
    );
    const weightedVar = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.tailRiskVarPct,
      0
    );
    const weightedEff = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.ecoTechEff,
      0
    );
    const weightedDebtBps = normalized.reduce(
      (s, m) => s + m.normWeight * m.firm.costOfDebtBps,
      0
    );
    const imputedSharePct =
      normalized.reduce(
        (s, m) => s + (m.firm.isImputed ? m.normWeight : 0),
        0
      ) * 100;

    return {
      normalized,
      unmatched,
      weightedWedge,
      weightedIntensity,
      weightedContagion,
      weightedVar,
      weightedEff,
      weightedDebtBps,
      imputedSharePct,
    };
  }, [portfolioInput, allPanel]);

  const optimizedPlan = useMemo(() => {
    const plan = optimizeMinimumWedgePortfolio(
      parsedHoldings.normalized.map((m) => ({ firm: m.firm, normWeight: m.normWeight })),
      allPanel
    );
    const newWedge = plan.reduce((s, p) => s + (p.newWeightPct / 100) * p.firm.gwWedge, 0);
    const newIntensity = plan.reduce((s, p) => s + (p.newWeightPct / 100) * p.firm.bioCarbonIntensity, 0);
    const newVar = plan.reduce((s, p) => s + (p.newWeightPct / 100) * p.firm.tailRiskVarPct, 0);
    return { plan, newWedge, newIntensity, newVar };
  }, [parsedHoldings.normalized, allPanel]);

  const handleApplyOptimized = () => {
    if (optimizedPlan.plan.length === 0) return;
    const csv = optimizedPlan.plan
      .map((p) => `${p.firm.ticker}, ${p.newWeightPct.toFixed(1)}`)
      .join('\n');
    setPortfolioInput(csv);
    setUploadNote('Applied Minimum-Wedge sector-preserving weights');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '');
      setPortfolioInput(text);
      setUploadNote(`Loaded ${file.name} (${text.split(/\r?\n/).filter(Boolean).length} lines)`);
    };
    reader.readAsText(file);
  };

  const firmA = allPanel.find((f) => f.ultimateParentLei === firmALei) ?? allPanel[0];
  const firmB = allPanel.find((f) => f.ultimateParentLei === firmBLei) ?? allPanel[1];

  return (
    <div className="space-y-8">
      {/* PART 1: CUSTOM PORTFOLIO CARBON & WEDGE AUDITOR (Equal-Height 2-Column) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Portfolio Input & Presets */}
        <section className="lg:col-span-5 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-6 space-y-5">
          <div className="space-y-4">
            <div>
              <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
                Custom Holdings Audit · CSV / Ticker Ingestion
              </div>
              <h2 className="font-display text-xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
                Portfolio Ground-Truth Auditor
              </h2>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1 leading-relaxed">
                Paste Ticker or LEI with portfolio weights (e.g., <span className="font-mono">XOM, 25</span>) or upload a CSV to compute portfolio-weighted greenwashing wedge, Scope 1+3 exposure, and crisis tail-risk.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {presetPortfolios.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPortfolioInput(p.csv);
                    setUploadNote(null);
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] text-[#2b2824] dark:text-[#d4d4dc] cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div>
              <label
                htmlFor="portfolio-csv-input"
                className="block text-[11px] font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99] mb-1.5"
              >
                Holdings (Ticker or LEI, Weight %)
              </label>
              <textarea
                id="portfolio-csv-input"
                rows={7}
                value={portfolioInput}
                onChange={(e) => setPortfolioInput(e.target.value)}
                className="w-full p-3 font-mono text-xs bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed] focus:outline-none focus:ring-2 focus:ring-[#b91c1c] dark:focus:ring-[#ef4444]"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="h-9 px-3 text-xs font-medium text-[#141312] dark:text-[#f2f1ed] bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
                Upload CSV
                <input
                  type="file"
                  accept=".csv,.txt"
                  onChange={handleFileUpload}
                  className="sr-only"
                />
              </label>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3 text-xs font-medium text-[#141312] dark:text-[#f2f1ed] bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
                Print Batch Packet
              </button>
            </div>
            <span className="text-[11px] font-mono text-[#676056] dark:text-[#8a8a95]">
              {uploadNote ?? `${parsedHoldings.normalized.length} matched LEIs`}
            </span>
          </div>
        </section>

        {/* Right: Portfolio Telemetry & Holdings Table */}
        <section className="lg:col-span-7 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#d8d0c4] dark:border-[#24242a]">
            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                {renderHtmlMath('Portfolio Δ_GW')}
              </div>
              <div
                className={`font-display text-2xl font-semibold tabular-nums mt-1 ${
                  parsedHoldings.weightedWedge >= 0.5
                    ? 'text-[#b91c1c] dark:text-[#ef4444]'
                    : parsedHoldings.weightedWedge <= -0.3
                      ? 'text-[#0f766e] dark:text-emerald-400'
                      : 'text-[#141312] dark:text-[#f2f1ed]'
                }`}
              >
                {formatSciCompact(parsedHoldings.weightedWedge, 2, true, 'σ')}
              </div>
              <div className="text-[11px] text-[#676056] dark:text-[#8a8a95]">
                Weight-adjusted wedge
              </div>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                Biophysical Intensity
              </div>
              <div className="font-display text-2xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                {formatSciCompact(parsedHoldings.weightedIntensity, 1)}
              </div>
              <div className="text-[11px] text-[#676056] dark:text-[#8a8a95]">
                tCO₂e · $M⁻¹ rev
              </div>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                95% Left-Tail VaR
              </div>
              <div className="font-display text-2xl font-semibold tabular-nums text-[#b91c1c] dark:text-[#ef4444] mt-1">
                {formatSciCompact(-parsedHoldings.weightedVar, 2, false, '%')}
              </div>
              <div className="text-[11px] text-[#676056] dark:text-[#8a8a95]">
                Mean Debt {formatSciCompact(parsedHoldings.weightedDebtBps, 0)} bps
              </div>
            </div>

            <div>
              <div className="text-[10.5px] font-semibold uppercase tracking-[0.05em] text-[#676056] dark:text-[#8a8a95]">
                MRIO Contagion &amp; €120/t CBAM
              </div>
              <div className="font-display text-2xl font-semibold tabular-nums text-[#141312] dark:text-[#f2f1ed] mt-1">
                {formatSciCompact(parsedHoldings.weightedContagion, 3)}
              </div>
              <div className="text-[11px] text-[#676056] dark:text-[#8a8a95]">
                CBAM Rev Shock {formatSciCompact((parsedHoldings.weightedIntensity * 120 * 1.1) / 10000, 2)}% · η {formatSciCompact(parsedHoldings.weightedEff, 2)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[10.5px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                  <th className="py-2 pr-3">Holding</th>
                  <th className="py-2 px-2 text-right">Norm. Wt</th>
                  <th className="py-2 px-2 text-right">{renderHtmlMath('Δ_GW')}</th>
                  <th className="py-2 px-2 text-right">Scope 1+3 (tCO₂e)</th>
                  <th className="py-2 pl-2 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
                {parsedHoldings.normalized.map(({ holding, firm, normWeight }) => (
                  <tr key={holding.lei} className="hover:bg-[#ece7df] dark:hover:bg-[#1c1c21]">
                    <td className="py-2.5 pr-3 font-sans">
                      <span className="font-semibold text-[#141312] dark:text-[#f2f1ed]">
                        {holding.name}
                      </span>{' '}
                      <span className="font-mono text-[10.5px] text-[#676056] dark:text-[#8a8a95]">
                        ({holding.ticker})
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {formatSciCompact(normWeight * 100, 1)}%
                    </td>
                    <td
                      className={`py-2.5 px-2 text-right font-semibold ${
                        firm.gwWedge >= 0.8
                          ? 'text-[#b91c1c] dark:text-[#ef4444]'
                          : firm.gwWedge <= -0.6
                            ? 'text-[#0f766e] dark:text-emerald-400'
                            : 'text-[#141312] dark:text-[#f2f1ed]'
                      }`}
                    >
                      {formatSciCompact(firm.gwWedge, 2, true)}σ
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#4e4840] dark:text-[#c4c4cc]">
                      {formatSci(Math.exp(firm.logCo2eFinal) + firm.estScope3Co2e, 2)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDossier(firm.ultimateParentLei)}
                        className="inline-flex items-center gap-0.5 text-[11px] font-sans font-medium text-[#b91c1c] dark:text-[#ef4444] hover:underline cursor-pointer"
                      >
                        Dossier
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {parsedHoldings.unmatched.length > 0 && (
            <div className="text-[11px] font-mono text-[#b07d2b] dark:text-amber-400">
              Unmatched symbols ignored: {parsedHoldings.unmatched.join(', ')}
            </div>
          )}

          {/* Minimum-Wedge Sector-Preserving Optimizer Ribbon */}
          {optimizedPlan.plan.length > 0 && (
            <div className="pt-4 border-t border-[#d8d0c4] dark:border-[#24242a] flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#e8e3dc]/60 dark:bg-[#111114] p-3.5 rounded-[3px]">
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-[#141312] dark:text-[#f2f1ed] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
                  Minimum-Wedge Sector-Preserving Optimizer (±15% Band)
                </div>
                <div className="font-mono text-[11px] text-[#4e4840] dark:text-[#a1a1ad] tabular-nums">
                  {renderHtmlMath('Δ_GW')}:{' '}
                  <span className="line-through opacity-60">{formatSciCompact(parsedHoldings.weightedWedge, 2, true)}σ</span>{' '}
                  → <span className="font-semibold text-[#0f766e] dark:text-emerald-400">{formatSciCompact(optimizedPlan.newWedge, 2, true)}σ</span>
                  {' · '}VaR:{' '}
                  <span className="font-semibold text-[#0f766e] dark:text-emerald-400">
                    {formatSciCompact(-optimizedPlan.newVar, 2)}%
                  </span>
                  {' · '}Intensity:{' '}
                  <span className="font-semibold">
                    {formatSciCompact(optimizedPlan.newIntensity, 1)} tCO₂e/$M
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={handleApplyOptimized}
                className="h-8 px-3.5 text-xs font-semibold text-white bg-[#0f766e] hover:bg-[#0d655e] rounded-[3px] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Apply Optimized Weights
              </button>
            </div>
          )}
        </section>
      </div>

      {/* PART 2: HEAD-TO-HEAD PEER COMPARATOR */}
      {firmA && firmB && (
        <section className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-6 space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#d8d0c4] dark:border-[#24242a]">
            <div>
              <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
                Side-by-Side Entity Benchmark
              </div>
              <h2 className="font-display text-xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
                Head-to-Head Corporate Peer Comparator
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <select
                aria-label="Select Entity A"
                value={firmA.ultimateParentLei}
                onChange={(e) => setFirmALei(e.target.value)}
                className="h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
              >
                {allPanel.map((f) => (
                  <option key={f.ultimateParentLei} value={f.ultimateParentLei}>
                    A: {f.ticker} · {f.ultimateParentName}
                  </option>
                ))}
              </select>
              <span className="font-mono text-[#676056] dark:text-[#8a8a95]">vs.</span>
              <select
                aria-label="Select Entity B"
                value={firmB.ultimateParentLei}
                onChange={(e) => setFirmBLei(e.target.value)}
                className="h-9 px-2.5 bg-[#e8e3dc] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
              >
                {allPanel.map((f) => (
                  <option key={f.ultimateParentLei} value={f.ultimateParentLei}>
                    B: {f.ticker} · {f.ultimateParentName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                  <th className="py-2.5 pr-4">Audited Biophysical / Financial Metric</th>
                  <th className="py-2.5 px-4 text-right text-[#141312] dark:text-[#f2f1ed]">
                    {firmA.ultimateParentName} ({firmA.ticker})
                  </th>
                  <th className="py-2.5 px-4 text-right text-[#141312] dark:text-[#f2f1ed]">
                    {firmB.ultimateParentName} ({firmB.ticker})
                  </th>
                  <th className="py-2.5 pl-4 text-right">Spread (A − B)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
                {[
                  {
                    label: 'Greenwashing Wedge (Δ_GW)',
                    a: firmA.gwWedge,
                    b: firmB.gwWedge,
                    fmt: (v: number, s = false) => formatSciCompact(v, 2, s, 'σ'),
                  },
                  {
                    label: 'Disclosed E-Score (0–100)',
                    a: firmA.disclosedEScore,
                    b: firmB.disclosedEScore,
                    fmt: (v: number, s = false) => formatSciCompact(v, 1, s),
                  },
                  {
                    label: 'Biophysical Carbon Intensity (tCO₂e·$M⁻¹)',
                    a: firmA.bioCarbonIntensity,
                    b: firmB.bioCarbonIntensity,
                    fmt: (v: number, s = false) => formatSciCompact(v, 1, s),
                  },
                  {
                    label: 'Eco-Social Efficiency (η BC95)',
                    a: firmA.ecoTechEff,
                    b: firmB.ecoTechEff,
                    fmt: (v: number, s = false) => formatSciCompact(v, 3, s),
                  },
                  {
                    label: 'Cost of Debt Spread (bps)',
                    a: firmA.costOfDebtBps,
                    b: firmB.costOfDebtBps,
                    fmt: (v: number, s = false) => formatSciCompact(v, 0, s, 'bps'),
                  },
                  {
                    label: 'Say-Do Divergence Score',
                    a: firmA.sayDoGapScore,
                    b: firmB.sayDoGapScore,
                    fmt: (v: number, s = false) => formatSciCompact(v, 1, s),
                  },
                ].map((row) => {
                  const diff = row.a - row.b;
                  return (
                    <tr key={row.label} className="hover:bg-[#ece7df] dark:hover:bg-[#1c1c21]">
                      <td className="py-2.5 pr-4 font-sans font-medium text-[#141312] dark:text-[#f2f1ed]">
                        {renderHtmlMath(row.label)}
                      </td>
                      <td className="py-2.5 px-4 text-right">{row.fmt(row.a)}</td>
                      <td className="py-2.5 px-4 text-right">{row.fmt(row.b)}</td>
                      <td className="py-2.5 pl-4 text-right font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                        {row.fmt(diff, true)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
