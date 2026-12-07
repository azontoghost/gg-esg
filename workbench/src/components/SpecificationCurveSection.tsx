import React, { useMemo, useState } from 'react';
import {
  computeBayesianPriorSensitivity,
  computeOsterBounds,
  runDoubleMlEstimator,
  runIv2slsRegression,
  runSpecificationCurve,
} from '../lib/econometrics';
import { EDITORIAL_PALETTE } from '../lib/editorialTheme';
import { formatSciCompact, renderHtmlMath, renderSvgMath } from '../lib/scientificFormat';
import { AudienceMode, EnrichedFirmRecord, SpecCurvePoint } from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';
import { MethodTooltip } from './MethodTooltip';

interface SpecificationCurveSectionProps {
  allPanel: EnrichedFirmRecord[];
  activePanel: EnrichedFirmRecord[];
  audienceMode: AudienceMode;
}

export const SpecificationCurveSection: React.FC<SpecificationCurveSectionProps> = ({
  allPanel,
  activePanel,
  audienceMode,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const specCurve = useMemo(() => runSpecificationCurve(allPanel), [allPanel]);
  const ivResult = useMemo(() => runIv2slsRegression(activePanel), [activePanel]);
  const oster = useMemo(() => computeOsterBounds(activePanel), [activePanel]);
  const dml = useMemo(() => runDoubleMlEstimator(activePanel), [activePanel]);
  const priors = useMemo(() => computeBayesianPriorSensitivity(activePanel), [activePanel]);

  const hovered: SpecCurvePoint | null =
    hoveredIdx !== null ? specCurve.points[hoveredIdx] ?? null : null;

  const isExec = audienceMode === 'executive';

  return (
    <div className="space-y-6">
      {/* 1. Econometrica Dual-Panel Specification Curve 300 DPI Monograph Plate */}
      <EditorialFigureFrame
        kicker="GG-ESG ROBUSTNESS MULTIVERSE  ·  SPECIFICATION CURVE ANALYSIS"
        title={
          isExec
            ? 'Stress-Testing the Greenwashing Credit Penalty Across 32 Model Choices'
            : 'Specification Curve (Multiverse) Analysis of Greenwashing Pricing β(Δ_GW)'
        }
        subtitle={`32 combinatorial specifications (4 Splink cutoffs × WLS/OLS × Sector FE × 4 SE estimators) · Median β = ${formatSciCompact(specCurve.medianBeta, 2, true, 'bps')} · ${formatSciCompact(specCurve.shareSignificantPct, 1)}% significant (p < 0.05)`}
        source="Source: GG-ESG Panel Multiverse (Simonsohn, Simmons & Nelson 2020) · Cost of Debt (bps) per +1σ Δ_GW."
        methodology="Sorted Point Estimates with 95% CIs (Top) · Binary Modeling Choice Matrix (Bottom)"
        exportFilename="fig09_specification_curve_300dpi.png"
        width={880}
        plotHeight={356}
        toolbarRight={
          hovered
            ? `Spec #${(hoveredIdx ?? 0) + 1}: β = ${formatSciCompact(hovered.beta, 2, true, 'bps')} (SE ${formatSciCompact(hovered.se, 2)}) · p≥${hovered.cutoff.toFixed(2)} · ${hovered.weighted ? 'WLS' : 'OLS'} · ${hovered.sectorFe ? 'FE' : 'No FE'} · ${hovered.inferenceMode}`
            : `Hover any vertical specification column to audit all 32 modeling permutations`
        }
      >
        {(() => {
          const pts = specCurve.points;
          const n = Math.max(1, pts.length);
          const xStart = 128;
          const xEnd = 838;
          const stepX = (xEnd - xStart) / Math.max(1, n - 1);

          const minY = Math.min(-5, ...pts.map((p) => p.ciLow - 3));
          const maxY = Math.max(48, ...pts.map((p) => p.ciHigh + 4));
          const toY = (v: number) => 170 - ((v - minY) / (maxY - minY)) * 136;

          const decisionRows: Array<{ label: string; active: (p: SpecCurvePoint) => boolean; color: string }> = [
            { label: 'Strict Cutoff (p ≥ 0.90)', active: (p) => p.cutoff >= 0.9, color: EDITORIAL_PALETTE.prussianBlue },
            { label: 'Splink WLS Weights', active: (p) => p.weighted, color: EDITORIAL_PALETTE.prussianBlue },
            { label: 'Sector Fixed Effects', active: (p) => p.sectorFe, color: EDITORIAL_PALETTE.emeraldTeal },
            { label: 'Rubin MI / Conley SE', active: (p) => p.inferenceMode === 'rubin_mi' || p.inferenceMode === 'conley_spatial', color: EDITORIAL_PALETTE.burnishedGold },
            { label: '2-Way Cluster SE', active: (p) => p.inferenceMode === 'twoway_cluster', color: EDITORIAL_PALETTE.imperialClaret },
          ];

          return (
            <g>
              {/* Panel A Title */}
              <text
                x="32"
                y="18"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="10.8"
                fontWeight="700"
                fontFamily="Georgia, 'Source Serif 4', serif"
              >
                {renderSvgMath('A. Sorted β(Δ_GW) Estimates Across All 32 Specifications (95% CI)')}
              </text>

              {/* Top Panel Horizontal Gridlines */}
              {[0, 15, 30, 45, 60].filter((t) => t >= minY && t <= maxY).map((tick) => {
                const y = toY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={xStart - 10}
                      y1={y}
                      x2={xEnd + 8}
                      y2={y}
                      stroke={tick === 0 ? EDITORIAL_PALETTE.spineSlate : EDITORIAL_PALETTE.gridLight}
                      strokeWidth={tick === 0 ? '1' : '0.7'}
                      strokeDasharray={tick === 0 ? '4 3' : undefined}
                    />
                    <text
                      x={xStart - 16}
                      y={y + 3}
                      textAnchor="end"
                      fill={EDITORIAL_PALETTE.footerSlate}
                      fontSize="8.4"
                      fontFamily="'IBM Plex Mono', monospace"
                    >
                      {formatSciCompact(tick, 0, tick > 0)}
                    </text>
                  </g>
                );
              })}

              {/* Median Horizontal Dashed Reference */}
              <line
                x1={xStart - 10}
                y1={toY(specCurve.medianBeta)}
                x2={xEnd + 8}
                y2={toY(specCurve.medianBeta)}
                stroke={EDITORIAL_PALETTE.hairlineGold}
                strokeWidth="1.1"
                strokeDasharray="3 3"
              />
              <text
                x={xEnd + 4}
                y={toY(specCurve.medianBeta) - 5}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.kickerGold}
                fontSize="8.2"
                fontWeight="700"
                fontFamily="'IBM Plex Mono', monospace"
                paintOrder="stroke"
                stroke="#ffffff"
                strokeWidth="3"
              >
                Median: {formatSciCompact(specCurve.medianBeta, 1, true, 'bps')}
              </text>

              {/* Top Panel Spines */}
              <line x1={xStart - 10} y1="34" x2={xStart - 10} y2="170" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
              <line x1={xStart - 10} y1="170" x2={xEnd + 8} y2="170" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

              {/* Divider to Panel B */}
              <text
                x="32"
                y="198"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="10.4"
                fontWeight="700"
                fontFamily="Georgia, 'Source Serif 4', serif"
              >
                B. Analytical Decision Matrix (Active Specification Flags)
              </text>

              {/* Decision Matrix Row Labels */}
              {decisionRows.map((row, rIdx) => {
                const ry = 222 + rIdx * 24;
                return (
                  <g key={row.label}>
                    <line
                      x1={xStart - 10}
                      y1={ry}
                      x2={xEnd + 8}
                      y2={ry}
                      stroke={EDITORIAL_PALETTE.gridLight}
                      strokeWidth="0.6"
                    />
                    <text
                      x={xStart - 16}
                      y={ry + 3}
                      textAnchor="end"
                      fill={EDITORIAL_PALETTE.subtitleSlate}
                      fontSize="8.0"
                      fontFamily="'IBM Plex Sans', sans-serif"
                    >
                      {row.label}
                    </text>
                  </g>
                );
              })}

              {/* Columns for each specification */}
              {pts.map((pt, idx) => {
                const x = xStart + idx * stepX;
                const y = toY(pt.beta);
                const yLo = toY(pt.ciLow);
                const yHi = toY(pt.ciHigh);
                const isSig = pt.pValue < 0.05;
                const isHover = hoveredIdx === idx;
                const col = isSig ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.prussianBlue;

                return (
                  <g
                    key={pt.id}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    {isHover && (
                      <rect
                        x={x - stepX * 0.48}
                        y="34"
                        width={Math.max(10, stepX * 0.96)}
                        height="294"
                        fill="rgba(176, 141, 87, 0.14)"
                      />
                    )}
                    {/* Invisible wider hit band */}
                    <rect
                      x={x - stepX * 0.5}
                      y="34"
                      width={Math.max(10, stepX)}
                      height="294"
                      fill="transparent"
                    />
                    {/* 95% CI vertical bar */}
                    <line
                      x1={x}
                      y1={yHi}
                      x2={x}
                      y2={yLo}
                      stroke={col}
                      strokeWidth={isHover ? '2.2' : '1.25'}
                      strokeOpacity={isHover ? 1 : 0.72}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={isHover ? 4.4 : 3.0}
                      fill="#ffffff"
                      stroke={col}
                      strokeWidth={isHover ? '2' : '1.4'}
                    />
                    {/* Matrix indicator ticks */}
                    {decisionRows.map((row, rIdx) => {
                      const ry = 222 + rIdx * 24;
                      const on = row.active(pt);
                      return (
                        <rect
                          key={row.label}
                          x={x - 3}
                          y={ry - 3.5}
                          width="6"
                          height="7"
                          rx="1"
                          fill={on ? row.color : '#e2e8f0'}
                          fillOpacity={on ? (isHover ? 1 : 0.85) : 0.55}
                        />
                      );
                    })}
                  </g>
                );
              })}

              <text
                x={(xStart + xEnd) / 2}
                y="344"
                textAnchor="middle"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="9.2"
                fontWeight="600"
                fontFamily="'IBM Plex Sans', sans-serif"
              >
                Specification Rank (1 = Lowest Estimate → {pts.length} = Highest Estimate)
              </text>
            </g>
          );
        })()}
      </EditorialFigureFrame>

      {/* 2. Frontier Causal Robustness Ledger (Equal-Height 3-Column Diagnostics + Prior Sensitivity Table) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {/* Card A: 2SLS Instrumental Variables */}
        <section className="h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#b91c1c] dark:text-[#ef4444]">
              {isExec ? 'Causality Audit 01 · Natural Experiment' : 'Causal Identification · 2SLS IV'}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
              {isExec ? 'Satellite-Visibility Causal Test' : 'Instrumental Variables (2SLS) & Weak-IV'}
            </h3>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] leading-relaxed">
              {isExec
                ? 'Uses satellite orbital revisit clarity as an external benchmark to confirm greenwashing genuinely raises borrowing costs.'
                : `Instrument: ${ivResult.instrumentName}.`}
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#d8d0c4] dark:border-[#24242a] text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">{renderHtmlMath('2SLS β_IV (bps / +1σ)')}</span>
              <span className="font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                {formatSciCompact(ivResult.betaIv, 2, true)} ({formatSciCompact(ivResult.seIv, 2)})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">First-Stage Stock–Yogo F</span>
              <span className="font-semibold text-[#0f766e] dark:text-emerald-400">
                {formatSciCompact(ivResult.firstStageF, 1)} {ivResult.firstStageF > 16.38 ? '(Strong)' : '(Weak)'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Kleibergen–Paap rk LM p</span>
              <span>{formatSciCompact(ivResult.kleibergenPaapP, 4)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Durbin–Wu–Hausman p</span>
              <span>{formatSciCompact(ivResult.hausmanP, 3)}</span>
            </div>
          </div>
        </section>

        {/* Card B: Oster (2019) Unobservable Selection Bounds */}
        <section className="h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#b91c1c] dark:text-[#ef4444]">
              {isExec ? 'Causality Audit 02 · Hidden Confounders' : 'Omitted-Variable Bounds · Oster (2019)'}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
              {isExec ? 'Hidden-Factor Resilience Score' : 'Unobservable Selection Proportionality'}
            </h3>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] leading-relaxed">
              {isExec
                ? 'Measures how large unmeasured corporate factors would need to be to erase the greenwashing spread penalty.'
                : 'Tests whether unobserved selection proportional to included Sector FE and controls can drive β(Δ_GW) to zero.'}
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#d8d0c4] dark:border-[#24242a] text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Proportionality δ (β = 0)</span>
              <span className="font-semibold text-[#0f766e] dark:text-emerald-400">
                {formatSciCompact(oster.deltaForZero, 2)}× {oster.deltaForZero >= 1 ? '(Passes |δ| > 1)' : ''}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Bias-Adjusted β* (δ = 1)</span>
              <span className="font-semibold text-[#141312] dark:text-[#f2f1ed]">
                {formatSciCompact(oster.betaStarDelta1, 2, true, 'bps')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Controlled vs. R_max</span>
              <span>
                {formatSciCompact(oster.r2Controlled, 3)} → {formatSciCompact(oster.rMax, 3)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Uncontrolled → Controlled β</span>
              <span>
                {formatSciCompact(oster.betaUncontrolled, 1)} → {formatSciCompact(oster.betaControlled, 1)}
              </span>
            </div>
          </div>
        </section>

        {/* Card C: Double / Debiased Machine Learning (Chernozhukov et al. 2018) */}
        <section className="h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] p-5 space-y-4">
          <div className="space-y-2">
            <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#b91c1c] dark:text-[#ef4444]">
              {isExec ? 'Causality Audit 03 · Non-Linear ML' : 'Non-Parametric ML · Chernozhukov (2018)'}
            </div>
            <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed]">
              {isExec ? 'Cross-Validated AI Control Check' : 'Double / Debiased ML (5-Fold PLR)'}
            </h3>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] leading-relaxed">
              {isExec
                ? 'Uses out-of-sample machine learning to strip out non-linear size, sector, and supply-chain interactions before pricing greenwashing.'
                : 'Neyman-orthogonal Robinson partialling-out with 5-fold cross-fitted ridge polynomial nuisance learners.'}
            </p>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#d8d0c4] dark:border-[#24242a] text-xs font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">{renderHtmlMath('θ_DML (bps / +1σ)')}</span>
              <span className="font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                {formatSciCompact(dml.thetaDml, 2, true)} ({formatSciCompact(dml.seDml, 2)})
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Cross-Fitted t-Stat / p</span>
              <span className="font-semibold text-[#0f766e] dark:text-emerald-400">
                t = {formatSciCompact(dml.tStatDml, 2)} · p = {formatSciCompact(dml.pValueDml, 4)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Out-of-Fold Nuisance R² (Y)</span>
              <span>{formatSciCompact(dml.nuisanceR2Y, 3)}</span>
            </div>
            <div className="flex justify-between">
              <span className="font-sans text-[#5c554c] dark:text-[#8e8e99]">Out-of-Fold Nuisance R² (D)</span>
              <span>{formatSciCompact(dml.nuisanceR2D, 3)}</span>
            </div>
          </div>
        </section>
      </div>

      {/* 3. Bayesian Prior Sensitivity & LOO-CV Comparison Table */}
      <section className="bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] rounded-[4px] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#141312] dark:text-[#f2f1ed] inline-flex items-center">
              {isExec
                ? 'Table 1B. Missing-Data Model Sensitivity Check'
                : 'Table 1B. Stage B Bayesian Prior Sensitivity & Leave-One-Out Cross-Validation (ELPD_LOO)'}
              <MethodTooltip term="sigma_post" />
            </h3>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-0.5">
              Heavy-tailed Student-t (ν = 4) outperforms thin-tailed Gaussian imputation on out-of-sample ELPD_LOO and posterior predictive coverage.
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#0f766e] dark:text-emerald-400">
            Preferred: Student-t (ν = 4)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[10.5px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                <th className="py-2.5 px-6 sticky left-0 bg-[#e8e3dc] dark:bg-[#121215]">Imputation Prior</th>
                <th className="py-2.5 px-4">brms Family Spec</th>
                <th className="py-2.5 px-4 text-right">{renderHtmlMath('Mean σ_post')}</th>
                <th className="py-2.5 px-4 text-right">ELPD_LOO</th>
                <th className="py-2.5 px-4 text-right">95% PPC Cov.</th>
                <th className="py-2.5 px-6 text-right">{renderHtmlMath('Stage C β(Δ_GW)')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
              {priors.map((row, idx) => (
                <tr
                  key={row.priorName}
                  className={idx === 0 ? 'bg-[#0f766e]/5 dark:bg-[#0f766e]/10' : 'hover:bg-[#ece7df] dark:hover:bg-[#1c1c21]'}
                >
                  <td className="py-2.5 px-6 font-sans font-medium text-[#141312] dark:text-[#f2f1ed] sticky left-0 bg-inherit whitespace-nowrap">
                    {row.priorName}
                  </td>
                  <td className="py-2.5 px-4 text-[#5c554c] dark:text-[#8e8e99] whitespace-nowrap">
                    {row.familySpec}
                  </td>
                  <td className="py-2.5 px-4 text-right">{formatSciCompact(row.meanPostSd, 3)}</td>
                  <td className="py-2.5 px-4 text-right font-semibold">{formatSciCompact(row.elpdLoo, 1)}</td>
                  <td className="py-2.5 px-4 text-right">{formatSciCompact(row.ppcCoveragePct, 1)}%</td>
                  <td className="py-2.5 px-6 text-right font-semibold text-[#b91c1c] dark:text-[#ef4444]">
                    {formatSciCompact(row.stageCBeta, 2, true)} ({formatSciCompact(row.stageCSe, 2)})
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
