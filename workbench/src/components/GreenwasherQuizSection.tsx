import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Check, Copy, RefreshCw, Trophy } from 'lucide-react';
import { formatSciCompact, renderHtmlMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord } from '../types/esg';

interface GreenwasherQuizSectionProps {
  panel: EnrichedFirmRecord[];
  onOpenDossier: (lei: string) => void;
}

interface QuizPair {
  sector: string;
  left: EnrichedFirmRecord;
  right: EnrichedFirmRecord;
}

export const GreenwasherQuizSection: React.FC<GreenwasherQuizSectionProps> = ({
  panel,
  onOpenDossier,
}) => {
  // Build high-contrast same-sector pairs where disclosed E-scores mislead relative to satellite intensity
  const pairs = useMemo<QuizPair[]>(() => {
    const bySector = new Map<string, EnrichedFirmRecord[]>();
    for (const f of panel) {
      const arr = bySector.get(f.mrioSector) ?? [];
      arr.push(f);
      bySector.set(f.mrioSector, arr);
    }

    const list: QuizPair[] = [];
    for (const [sector, firms] of bySector.entries()) {
      if (firms.length < 2) continue;
      const sortedWedge = [...firms].sort((a, b) => b.gwWedge - a.gwWedge);
      const highWedge = sortedWedge[0];
      const lowWedge = sortedWedge[sortedWedge.length - 1];
      if (highWedge.ultimateParentLei !== lowWedge.ultimateParentLei) {
        // Alternate left/right placement deterministically so answer isn't always on one side
        const flip = list.length % 2 === 1;
        list.push({
          sector,
          left: flip ? lowWedge : highWedge,
          right: flip ? highWedge : lowWedge,
        });
      }
    }
    return list;
  }, [panel]);

  const [roundIdx, setRoundIdx] = useState(0);
  const [pickedLei, setPickedLei] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const [copiedResult, setCopiedResult] = useState(false);

  const current = pairs[roundIdx % Math.max(1, pairs.length)];
  if (!current) return null;

  const cleanerFirm =
    current.left.bioCarbonIntensity <= current.right.bioCarbonIntensity
      ? current.left
      : current.right;

  const isAnswered = pickedLei !== null;
  const isCorrect = pickedLei === cleanerFirm.ultimateParentLei;

  const handlePick = (lei: string) => {
    if (isAnswered) return;
    setPickedLei(lei);
    setAttempts((a) => a + 1);
    if (lei === cleanerFirm.ultimateParentLei) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  };

  const handleNext = () => {
    setPickedLei(null);
    setRoundIdx((r) => (r + 1) % pairs.length);
  };

  const handleCopyShare = async () => {
    const pct = attempts > 0 ? Math.round((score / attempts) * 100) : 0;
    const text = `I scored ${score}/${attempts} (${pct}% accuracy, streak ${streak}) on the GG-ESG "Spot the Satellite Reality" benchmark—testing whether self-disclosed ESG scores match real satellite carbon intensity across public companies.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedResult(true);
      setTimeout(() => setCopiedResult(false), 1800);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  const renderCard = (firm: EnrichedFirmRecord, side: 'A' | 'B') => {
    const isChosen = pickedLei === firm.ultimateParentLei;
    const isCleaner = firm.ultimateParentLei === cleanerFirm.ultimateParentLei;

    let borderStyle =
      'border-[#cfc8bc] dark:border-[#26262b] hover:border-[#b91c1c] dark:hover:border-[#dc2626]';
    if (isAnswered) {
      if (isCleaner) {
        borderStyle = 'border-[#0f766e] dark:border-emerald-500 bg-[#0f766e]/5 dark:bg-[#0f766e]/10';
      } else if (isChosen) {
        borderStyle = 'border-[#b91c1c] dark:border-[#ef4444] bg-[#b91c1c]/5 dark:bg-[#b91c1c]/10';
      }
    }

    return (
      <div
        className={`h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border rounded-[4px] p-5 transition-colors ${borderStyle}`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
            <span className="text-[#676056] dark:text-[#8a8a95]">
              CANDIDATE {side} · {firm.parentCountryIso2}
            </span>
            {isAnswered && (
              <span
                className={`font-semibold ${
                  isCleaner
                    ? 'text-[#0f766e] dark:text-emerald-400'
                    : 'text-[#b91c1c] dark:text-[#ef4444]'
                }`}
              >
                {isCleaner ? 'LOWER SATELLITE INTENSITY' : 'HIGHER REAL EMISSIONS'}
              </span>
            )}
          </div>

          <div>
            <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
              {firm.ultimateParentName} ({firm.ticker})
            </h3>
            <div className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
              Revenue: ${formatSciCompact(firm.revenueUsdM, 0)}M · {firm.nAssets} mapped facilities
            </div>
          </div>

          {/* Clue shown BEFORE reveal: Disclosed E-Score */}
          <div className="p-3 bg-[#e8e3dc] dark:bg-[#101012] border border-[#d6cfc3] dark:border-[#26262e] rounded-[3px] flex items-center justify-between">
            <span className="text-xs text-[#4e4840] dark:text-[#a1a1ad]">
              Self-Disclosed Vendor E-Score
            </span>
            <span className="font-mono text-base font-bold tabular-nums text-[#141312] dark:text-[#f2f1ed]">
              {formatSciCompact(firm.disclosedEScore, 1)} / 100
            </span>
          </div>

          {/* Ground-Truth Revealed AFTER guess */}
          {isAnswered && (
            <div className="pt-2 border-t border-[#d8d0c4] dark:border-[#24242a] grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[10px] font-sans uppercase text-[#676056] dark:text-[#8a8a95]">
                  Satellite Intensity
                </div>
                <div className="font-semibold text-[#141312] dark:text-[#f2f1ed] mt-0.5">
                  {formatSciCompact(firm.bioCarbonIntensity, 1)} tCO₂e/$M
                </div>
              </div>
              <div>
                <div className="text-[10px] font-sans uppercase text-[#676056] dark:text-[#8a8a95]">
                  {renderHtmlMath('Greenwashing Δ_GW')}
                </div>
                <div
                  className={`font-semibold mt-0.5 ${
                    firm.gwWedge >= 0.8
                      ? 'text-[#b91c1c] dark:text-[#ef4444]'
                      : firm.gwWedge <= -0.6
                        ? 'text-[#0f766e] dark:text-emerald-400'
                        : 'text-[#141312] dark:text-[#f2f1ed]'
                  }`}
                >
                  {formatSciCompact(firm.gwWedge, 2, true, 'σ')}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[#ddd6cb] dark:border-[#24242a] flex items-center justify-between">
          {!isAnswered ? (
            <button
              type="button"
              onClick={() => handlePick(firm.ultimateParentLei)}
              className="w-full h-9 text-xs font-semibold text-white bg-[#141312] hover:bg-[#b91c1c] dark:bg-[#23232a] dark:hover:bg-[#dc2626] rounded-[3px] transition-colors cursor-pointer"
            >
              Pick {firm.ticker} as Lower Satellite Emitter
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenDossier(firm.ultimateParentLei)}
              className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              Inspect Full 300 DPI Scorecard
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-[#cbc3b7] dark:border-[#242429]">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Interactive Empirical Benchmark Challenge · Round {(roundIdx % pairs.length) + 1} of {pairs.length}
          </div>
          <h2 className="font-display text-2xl sm:text-[28px] font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1">
            Can You Spot Satellite Reality Behind Disclosed ESG Scores?
          </h2>
          <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1 max-w-2xl">
            Both firms operate in <strong className="text-[#141312] dark:text-[#f2f1ed]">{current.sector}</strong>. Based on their self-disclosed E-score and scale, guess which company actually has lower satellite-verified carbon intensity per dollar of revenue.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono shrink-0">
          <div className="flex items-center gap-1.5 text-[#141312] dark:text-[#f2f1ed]">
            <Trophy className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444]" />
            Score: {score}/{attempts} · Streak: {streak}
          </div>
          {attempts > 0 && (
            <button
              type="button"
              onClick={handleCopyShare}
              className="h-8 px-2.5 text-[11px] font-sans font-medium bg-[#f3efe9] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedResult ? (
                <>
                  <Check className="w-3 h-3 text-[#0f766e] dark:text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Share Score
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {renderCard(current.left, 'A')}
        {renderCard(current.right, 'B')}
      </div>

      {isAnswered && (
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] text-xs">
          <div className="text-[#141312] dark:text-[#f2f1ed]">
            <span
              className={`font-semibold mr-2 ${
                isCorrect ? 'text-[#0f766e] dark:text-emerald-400' : 'text-[#b91c1c] dark:text-[#ef4444]'
              }`}
            >
              {isCorrect ? 'Correct.' : 'Caught by the Greenwashing Wedge.'}
            </span>
            <strong>{cleanerFirm.ultimateParentName}</strong> emits{' '}
            <span className="font-mono font-semibold">
              {formatSciCompact(cleanerFirm.bioCarbonIntensity, 1)} tCO₂e/$M
            </span>{' '}
            (satellite verified), proving that high headline ESG narratives often mask carbon-heavy physical assets.
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="h-8 px-3.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Next Sector Matchup
          </button>
        </div>
      )}
    </section>
  );
};
