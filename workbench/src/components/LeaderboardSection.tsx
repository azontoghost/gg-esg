import React, { useMemo, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { MRIO_SECTORS } from '../data/ggEsgDataset';
import { formatSciCompact, renderHtmlMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord } from '../types/esg';
import { MethodTooltip } from './MethodTooltip';

interface LeaderboardSectionProps {
  panel: EnrichedFirmRecord[];
  onOpenDossier: (lei: string) => void;
}

export const LeaderboardSection: React.FC<LeaderboardSectionProps> = ({
  panel,
  onOpenDossier,
}) => {
  const [sectorFilter, setSectorFilter] = useState<string>('All');

  const scopedPanel = useMemo(() => {
    if (sectorFilter === 'All') return panel;
    return panel.filter((f) => f.mrioSector === sectorFilter);
  }, [panel, sectorFilter]);

  const topDivergers = useMemo(
    () => [...scopedPanel].sort((a, b) => b.gwWedge - a.gwWedge).slice(0, 5),
    [scopedPanel]
  );

  const topLeaders = useMemo(
    () => [...scopedPanel].sort((a, b) => a.gwWedge - b.gwWedge).slice(0, 5),
    [scopedPanel]
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#cbc3b7] dark:border-[#242429]">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Public Accountability Index · Peer-Standardized Rankings
          </div>
          <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1 flex items-center">
            Greenwashing Leaderboard &amp; Sector Benchmarks
            <MethodTooltip term="gw_wedge" />
          </h2>
        </div>

        <div className="flex items-center gap-3">
          <label
            htmlFor="leaderboard-sector"
            className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99] whitespace-nowrap"
          >
            Sector Benchmark
          </label>
          <select
            id="leaderboard-sector"
            value={sectorFilter}
            onChange={(e) => setSectorFilter(e.target.value)}
            className="h-9 px-3 text-xs bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
          >
            <option value="All">All 8 MRIO Sectors ({panel.length} LEIs)</option>
            {MRIO_SECTORS.map((s) => (
              <option key={s.id} value={s.name}>
                {s.code} · {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Equal-Height 2-Column Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Column 1: Highest Greenwashing Wedges */}
        <div className="lg:col-span-6 h-full flex flex-col bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#b91c1c] dark:border-t-[#dc2626] rounded-[4px] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Highest Positive Divergence ({renderHtmlMath('Δ_GW')})
              </h3>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99]">
                Firms whose environmental narrative most exceeds satellite biophysical performance.
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#b91c1c] dark:text-[#ef4444] shrink-0">
              Top {topDivergers.length}
            </span>
          </div>

          <div className="divide-y divide-[#dfd8cd] dark:divide-[#222228] flex-1">
            {topDivergers.map((firm, idx) => (
              <button
                key={firm.ultimateParentLei}
                type="button"
                onClick={() => onOpenDossier(firm.ultimateParentLei)}
                className="w-full text-left px-6 py-3.5 hover:bg-[#e8e3dc] dark:hover:bg-[#1c1c21] transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#b91c1c] dark:text-[#ef4444] w-5 shrink-0 tabular-nums">
                    0{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#141312] dark:text-[#f2f1ed] truncate">
                      {firm.ultimateParentName}
                    </div>
                    <div className="text-[11px] font-mono text-[#676056] dark:text-[#8a8a95] truncate">
                      {firm.ticker} · {firm.parentCountryIso2} · Debt {formatSciCompact(firm.costOfDebtBps, 0)} bps · Say-Do {formatSciCompact(firm.sayDoGapScore, 1, true)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-bold text-[#b91c1c] dark:text-[#ef4444]">
                      {formatSciCompact(firm.gwWedge, 2, true, 'σ')}
                    </div>
                    <div className="text-[10.5px] text-[#676056] dark:text-[#8a8a95]">
                      Scorecard
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#7c7469]" />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Column 2: Verified Biophysical Leaders */}
        <div className="lg:col-span-6 h-full flex flex-col bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#0f766e] dark:border-t-emerald-500 rounded-[4px] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
                Verified Biophysical Leaders (Lowest {renderHtmlMath('Δ_GW')})
              </h3>
              <p className="text-xs text-[#5c554c] dark:text-[#8e8e99]">
                Firms whose verified satellite emissions efficiency outpaces conservative disclosure narratives.
              </p>
            </div>
            <span className="font-mono text-[11px] text-[#0f766e] dark:text-emerald-400 shrink-0">
              Top {topLeaders.length}
            </span>
          </div>

          <div className="divide-y divide-[#dfd8cd] dark:divide-[#222228] flex-1">
            {topLeaders.map((firm, idx) => (
              <button
                key={firm.ultimateParentLei}
                type="button"
                onClick={() => onOpenDossier(firm.ultimateParentLei)}
                className="w-full text-left px-6 py-3.5 hover:bg-[#e8e3dc] dark:hover:bg-[#1c1c21] transition-colors flex items-center justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-baseline gap-3 min-w-0">
                  <span className="font-mono text-xs font-semibold text-[#0f766e] dark:text-emerald-400 w-5 shrink-0 tabular-nums">
                    0{idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#141312] dark:text-[#f2f1ed] truncate">
                      {firm.ultimateParentName}
                    </div>
                    <div className="text-[11px] font-mono text-[#676056] dark:text-[#8a8a95] truncate">
                      {firm.ticker} · {firm.parentCountryIso2} · BC95 η {formatSciCompact(firm.ecoTechEff, 2)} · Green CapEx {formatSciCompact(firm.greenCapexPct, 1)}%
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-sm font-bold text-[#0f766e] dark:text-emerald-400">
                      {formatSciCompact(firm.gwWedge, 2, true, 'σ')}
                    </div>
                    <div className="text-[10.5px] text-[#676056] dark:text-[#8a8a95]">
                      Scorecard
                    </div>
                  </div>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#7c7469]" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
