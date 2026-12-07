import React, { useMemo, useState } from 'react';
import { MRIO_SECTORS } from '../data/ggEsgDataset';
import {
  mean,
  pearsonCorrelation,
  runPermutationPlacebo,
  runWlsRegression,
} from '../lib/econometrics';
import {
  EDITORIAL_PALETTE,
  SEQUENTIAL_RAMP,
  interpolateEditorialRamp,
} from '../lib/editorialTheme';
import { formatSci, formatSciCompact, renderHtmlMath, renderSvgMath } from '../lib/scientificFormat';
import { EnrichedFirmRecord } from '../types/esg';
import { EditorialFigureFrame } from './EditorialFigureFrame';

interface ValidationViewProps {
  allPanel: EnrichedFirmRecord[];
}

export const ValidationView: React.FC<ValidationViewProps> = ({ allPanel }) => {
  const [permDraws, setPermDraws] = useState<100 | 200 | 400>(200);
  const placebo = useMemo(
    () => runPermutationPlacebo(allPanel, permDraws),
    [allPanel, permDraws]
  );

  const validityMatrix = useMemo(() => {
    const metrics = [
      { id: 'bio', label: 'GG-ESG Biophysical Cleanliness', short: 'GG-ESG Bio', values: allPanel.map((r) => r.zBioClean) },
      { id: 'cdp', label: 'CDP Climate Disclosure', short: 'CDP Score', values: allPanel.map((r) => r.cdpScore ?? Number.NaN) },
      { id: 'gri', label: 'GRI Sustainability Index', short: 'GRI Index', values: allPanel.map((r) => r.griDisclosureIndex ?? Number.NaN) },
      { id: 'sbti', label: 'SBTi Target Alignment', short: 'SBTi Flag', values: allPanel.map((r) => (r.sbtiAligned ? 1 : 0)) },
      { id: 'vendor', label: 'Proprietary Vendor Mean', short: 'Vendor ESG', values: allPanel.map((r) => r.proprietaryRatingAvg) },
      { id: 'wedge', label: 'Greenwashing Wedge (Δ_GW)', short: 'Δ_GW Wedge', values: allPanel.map((r) => r.gwWedge) },
    ];
    const matrix = metrics.map((mRow) =>
      metrics.map((mCol) => pearsonCorrelation(mRow.values, mCol.values))
    );
    return { metrics, matrix };
  }, [allPanel]);

  const regionAudit = useMemo(() => {
    return (['Global North', 'Global South'] as const).map((region) => {
      const rows = allPanel.filter((r) => r.regionGroup === region);
      const imputed = rows.filter((r) => r.isImputed).length;
      const cdpCov = rows.filter((r) => r.cdpScore !== null).length;
      return {
        region,
        n: rows.length,
        verifiedPct: ((rows.length - imputed) / Math.max(1, rows.length)) * 100,
        imputedPct: (imputed / Math.max(1, rows.length)) * 100,
        meanOpacity: mean(rows.map((r) => r.logCo2ePostSd)),
        cdpCoveragePct: (cdpCov / Math.max(1, rows.length)) * 100,
      };
    });
  }, [allPanel]);

  const sectorAudit = useMemo(() => {
    return MRIO_SECTORS.map((s) => {
      const rows = allPanel.filter((r) => r.mrioSector === s.name);
      const imputed = rows.filter((r) => r.isImputed).length;
      return {
        shortLine1: s.shortName.split(' ')[0],
        shortLine2: s.code,
        n: rows.length,
        verified: rows.length - imputed,
        imputed,
        verifiedPct: ((rows.length - imputed) / Math.max(1, rows.length)) * 100,
        imputedPct: (imputed / Math.max(1, rows.length)) * 100,
      };
    });
  }, [allPanel]);

  const sensitivity = useMemo(() => {
    const runFor = (cutoff: number) => {
      const rows = allPanel.filter((r) => r.avgMatchProb >= cutoff);
      return runWlsRegression({
        modelName: `p ≥ ${formatSciCompact(cutoff, 2)}`,
        dependentVar: 'Cost of Debt (bps)',
        y: rows.map((r) => r.costOfDebtBps),
        xCols: [
          { term: 'gw_wedge', label: 'Greenwashing Wedge (Δ_GW)', values: rows.map((r) => r.gwWedge) },
          { term: 'data_opacity', label: 'Bayesian Opacity (σ_post)', values: rows.map((r) => r.logCo2ePostSd) },
          { term: 'contagion_weight', label: 'MRIO Contagion Weight', values: rows.map((r) => r.contagionWeight) },
        ],
        weights: rows.map((r) => r.avgMatchProb),
        absorbGroups: rows.map((r) => r.mrioSector),
        fixedEffectsLabel: 'Sector FE',
        weighted: true,
      });
    };
    return [runFor(0.85), runFor(0.90), runFor(0.95)];
  }, [allPanel]);

  return (
    <div className="max-w-[1440px] mx-auto px-6 lg:px-8 py-10 space-y-10">
      {/* Editorial Section Masthead */}
      <div className="pb-6 border-b border-[#cbc3b7] dark:border-[#242429] flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
            Empirical Verification · Convergent &amp; Divergent Diagnostics
          </div>
          <h1 className="font-display text-3xl font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.02em] mt-1">
            Validation Suite &amp; Selection Bias Audit
          </h1>
          <p className="text-sm text-[#4e4840] dark:text-[#9898a3] mt-1.5 max-w-2xl">
            Publication-grade 300 DPI convergent validity heatmaps, emerging-market coverage audits, and Splink threshold sensitivity benchmarks.
          </p>
        </div>
        <div className="text-xs font-mono text-[#676056] dark:text-[#8a8a95]">
          Validation Bundle · N = {formatSci(allPanel.length, 0)} LEIs
        </div>
      </div>

      {/* Flagship Dual-Panel Validation Plate */}
      <EditorialFigureFrame
        kicker="GG-ESG VALIDATION SUITE  ·  CONVERGENCE & SELECTION BIAS AUDIT"
        title="Disclosure Divergence Matrix and Sectoral Imputation Coverage"
        subtitle={`Left: Pearson correlation matrix across biophysical truth vs. CDP, GRI, SBTi, and vendor scores. Right: Satellite-verified vs. Bayesian-imputed shares across 8 MRIO sectors (N = ${formatSci(allPanel.length, 0)}).`}
        source="Source: GG-ESG Validation Suite (CDP, GRI, SBTi public benchmarks & Climate TRACE)."
        methodology="Divergent Ramp: #efeae0 → #3b0a1c · Scientific notation for |n| > 3"
        exportFilename="fig07_validation_validity_coverage_300dpi.png"
        width={880}
        plotHeight={390}
        toolbarRight="Plate 07 · Convergent Validity & Selection Bias Audit"
      >
        <defs>
          <linearGradient id="val-risk-bar" x1="0%" y1="0%" x2="100%" y2="0%">
            {SEQUENTIAL_RAMP.map((hex, idx) => (
              <stop key={hex} offset={`${(idx / (SEQUENTIAL_RAMP.length - 1)) * 100}%`} stopColor={hex} />
            ))}
          </linearGradient>
        </defs>

        {/* Single Unified Horizontal Top-Center Legend below Header */}
        <g transform="translate(182, 2)">
          <rect x="0" y="0" width="516" height="24" rx="3" fill="#ffffff" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.85" />
          <rect x="12" y="7" width="12" height="10" rx="1.5" fill={EDITORIAL_PALETTE.prussianBlue} />
          <text x="30" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
            Satellite Verified (%)
          </text>
          <rect x="150" y="7" width="12" height="10" rx="1.5" fill={EDITORIAL_PALETTE.burnishedGold} />
          <text x="168" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
            Bayesian Imputed (brms, %)
          </text>
          <rect x="318" y="7" width="12" height="10" rx="1.5" fill={EDITORIAL_PALETTE.imperialClaret} />
          <text x="336" y="15" fill={EDITORIAL_PALETTE.obsidian} fontSize="8.4" fontFamily="'IBM Plex Sans', sans-serif">
            Negative / Divergent Correlation
          </text>
        </g>

        {/* PANEL A: Correlation Matrix Heatmap */}
        <g transform="translate(0, 36)">
          <text x="32" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
            A. Convergent &amp; Divergent Validity (Pearson r)
          </text>

          {validityMatrix.metrics.map((m, j) => (
            <text
              key={m.id}
              x={116 + j * 53 + 25}
              y={42}
              textAnchor="middle"
              fill={EDITORIAL_PALETTE.subtitleSlate}
              fontSize="7.6"
              fontWeight="600"
              fontFamily="'IBM Plex Sans', sans-serif"
            >
              {renderSvgMath(m.short)}
            </text>
          ))}

          {validityMatrix.metrics.map((rowM, i) => (
            <g key={rowM.id}>
              <text
                x="110"
                y={50 + i * 42 + 25}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize="8.3"
                fontWeight="600"
                fontFamily="'IBM Plex Sans', sans-serif"
              >
                {renderSvgMath(rowM.short)}
              </text>
              {validityMatrix.metrics.map((colM, j) => {
                const r = validityMatrix.matrix[i][j];
                const absR = Math.abs(r);
                const bg =
                  i === j
                    ? EDITORIAL_PALETTE.alabaster
                    : r >= 0
                      ? `rgba(29, 78, 137, ${0.08 + absR * 0.58})`
                      : interpolateEditorialRamp(0.15 + absR * 0.85);
                const useLightText = i !== j && ((r >= 0 && absR > 0.62) || (r < 0 && absR > 0.52));
                return (
                  <g key={colM.id}>
                    <rect
                      x={116 + j * 53}
                      y={50 + i * 42}
                      width="51"
                      height="40"
                      fill={bg}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                    <text
                      x={116 + j * 53 + 25.5}
                      y={50 + i * 42 + 24}
                      textAnchor="middle"
                      fill={i === j ? EDITORIAL_PALETTE.footerSlate : useLightText ? '#ffffff' : EDITORIAL_PALETTE.obsidian}
                      fontSize="8.4"
                      fontWeight={i === j ? '500' : '700'}
                      fontFamily="'IBM Plex Mono', monospace"
                    >
                      {i === j ? '1.00' : formatSciCompact(r, 2, true)}
                    </text>
                  </g>
                );
              })}
            </g>
          ))}

          <g transform="translate(116, 314)">
            <rect x="0" y="2" width="318" height="8" rx="2" fill="url(#val-risk-bar)" stroke={EDITORIAL_PALETTE.alabasterBorder} strokeWidth="0.7" />
            <text x="0" y="22" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
              0.00 Orthogonal
            </text>
            <text x="318" y="22" textAnchor="end" fill={EDITORIAL_PALETTE.imperialClaret} fontSize="8" fontFamily="'IBM Plex Mono', monospace">
              −1.00 Strong Greenwashing Divergence
            </text>
          </g>
        </g>

        {/* PANEL B: Sectoral Coverage Stacked Bar Chart */}
        <g transform="translate(468, 36)">
          <text x="0" y="16" fill={EDITORIAL_PALETTE.obsidian} fontSize="11.2" fontWeight="700" fontFamily="Georgia, 'Source Serif 4', serif">
            B. Verification vs. Imputation by MRIO Sector
          </text>

          {[0, 25, 50, 75, 100].map((pct) => {
            const y = 286 - (pct / 100) * 234;
            return (
              <g key={pct}>
                <line x1="46" y1={y} x2="380" y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                <text x="40" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.4" fontFamily="'IBM Plex Mono', monospace">
                  {formatSciCompact(pct, 0, false, '%')}
                </text>
              </g>
            );
          })}

          <line x1="46" y1="52" x2="46" y2="286" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
          <line x1="46" y1="286" x2="380" y2="286" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

          {sectorAudit.map((s, idx) => {
            const barW = 26;
            const x = 48 + idx * 41.5;
            const verH = (s.verifiedPct / 100) * 234;
            const impH = (s.imputedPct / 100) * 234;
            return (
              <g key={s.shortLine2}>
                <rect x={x} y={286 - verH} width={barW} height={verH} fill={EDITORIAL_PALETTE.prussianBlue} />
                {impH > 0 && (
                  <rect x={x} y={286 - verH - impH} width={barW} height={impH} fill={EDITORIAL_PALETTE.burnishedGold} />
                )}
                <text x={x + barW / 2} y="302" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="7.6" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                  {s.shortLine1}
                </text>
                <text x={x + barW / 2} y="313" textAnchor="middle" fill={EDITORIAL_PALETTE.footerSlate} fontSize="7.4" fontFamily="'IBM Plex Mono', monospace">
                  {s.shortLine2}
                </text>
              </g>
            );
          })}
        </g>
      </EditorialFigureFrame>

      {/* Bottom 2-Column Analytical Booktabs Tables (Exact Equal Height) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-6 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-7 space-y-5">
          <div>
            <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
              Table 1 · Selection Bias Audit
            </div>
            <h2 className="font-display text-xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
              Regional Coverage &amp; Imputation Incidence
            </h2>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1 leading-relaxed">
              {renderHtmlMath('Quantifies emerging-market right-censoring so researchers explicitly control for disclosure selection bias using σ_post and is_imputed.')}
            </p>
          </div>

          <div className="overflow-x-auto border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b border-b-[#c5bdb0] dark:border-b-[#2a2a31]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                  <th className="py-3 px-3 font-semibold">Region</th>
                  <th className="py-3 px-3 text-right font-semibold">Firms</th>
                  <th className="py-3 px-3 text-right font-semibold">Verified</th>
                  <th className="py-3 px-3 text-right font-semibold">Imputed</th>
                  <th className="py-3 px-3 text-right font-semibold">{renderHtmlMath('Mean σ_post')}</th>
                  <th className="py-3 px-3 text-right font-semibold">CDP Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
                {regionAudit.map((row) => (
                  <tr key={row.region}>
                    <td className="py-3.5 px-3 font-sans font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      {row.region}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-[#2b2824] dark:text-[#d4d4dc]">
                      {formatSciCompact(row.n, 0)}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-[#0f766e] dark:text-emerald-400 font-medium">
                      {formatSciCompact(row.verifiedPct, 1, false, '%')}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-[#b07d2b] dark:text-amber-400 font-medium">
                      {formatSciCompact(row.imputedPct, 1, false, '%')}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-[#141312] dark:text-[#f2f1ed]">
                      {formatSciCompact(row.meanOpacity, 2)}
                    </td>
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-[#676056] dark:text-[#8a8a95]">
                      {formatSciCompact(row.cdpCoveragePct, 1, false, '%')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-6 h-full flex flex-col justify-between bg-[#f3efe9] dark:bg-[#161618] border border-[#cfc8bc] dark:border-[#26262b] rounded-[4px] p-7 space-y-5">
          <div>
            <div className="text-[11px] font-mono text-[#b91c1c] dark:text-[#ef4444]">
              Table 2 · Robustness Check
            </div>
            <h2 className="font-display text-xl font-semibold text-[#141312] dark:text-[#f2f1ed] mt-1">
              Splink Threshold Sensitivity (0.85 / 0.90 / 0.95)
            </h2>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1 leading-relaxed">
              Confirms parameter stability of Greenwashing Wedge and Bayesian Opacity effects on Cost of Debt (bps) under strict linkage cutoffs.
            </p>
          </div>

          <div className="overflow-x-auto border-t-2 border-t-[#141312] dark:border-t-[#e8e7e3] border-b border-b-[#c5bdb0] dark:border-b-[#2a2a31]">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#e8e3dc]/70 dark:bg-[#121215] border-b border-[#c5bdb0] dark:border-[#2a2a31] text-[11px] uppercase tracking-[0.04em] text-[#5c554c] dark:text-[#8e8e99]">
                  <th className="py-3 px-3 font-semibold">Estimator Term</th>
                  {sensitivity.map((m) => (
                    <th key={m.modelName} className="py-3 px-3 text-right font-semibold whitespace-nowrap">
                      {m.modelName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#dfd8cd] dark:divide-[#222228] font-mono tabular-nums">
                {['gw_wedge', 'data_opacity', 'contagion_weight'].map((term) => {
                  const label =
                    term === 'gw_wedge'
                      ? 'Greenwashing Wedge (Δ_GW)'
                      : term === 'data_opacity'
                        ? 'Bayesian Opacity (σ_post)'
                        : 'MRIO Contagion Weight';
                  return (
                    <tr key={term}>
                      <td className="py-2.5 px-3 font-sans font-medium text-[#141312] dark:text-[#f2f1ed]">
                        {renderHtmlMath(label)}
                      </td>
                      {sensitivity.map((m) => {
                        const c = m.coefficients.find((x) => x.term === term);
                        return (
                          <td key={m.modelName} className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="font-semibold text-[#141312] dark:text-[#f2f1ed]">
                              {c ? formatSciCompact(c.beta, 2, true) : '—'}
                              <span className="text-[#b91c1c] dark:text-[#ef4444]">{c?.stars}</span>
                            </div>
                            <div className="text-[11px] text-[#676056] dark:text-[#8a8a95]">
                              {c ? `(${formatSciCompact(c.se, 2)})` : ''}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
                <tr className="bg-[#e8e3dc]/60 dark:bg-[#121215]">
                  <td className="py-2.5 px-3 font-sans font-medium text-[#5c554c] dark:text-[#8e8e99]">
                    Retained Firms (N)
                  </td>
                  {sensitivity.map((m) => (
                    <td key={m.modelName} className="py-2.5 px-3 text-right font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      {formatSciCompact(m.nObs, 0)}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[#e8e3dc]/60 dark:bg-[#121215]">
                  <td className="py-2.5 px-3 font-sans font-medium text-[#5c554c] dark:text-[#8e8e99]">
                    Adjusted R²
                  </td>
                  {sensitivity.map((m) => (
                    <td key={m.modelName} className="py-2.5 px-3 text-right font-semibold text-[#141312] dark:text-[#f2f1ed]">
                      {formatSciCompact(m.adjR2, 2)}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* ==================== PERMUTATION PLACEBO TEST (RANDOMIZATION INFERENCE) ==================== */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444]">
              Falsification &amp; Randomization Inference · Fisher Exact Null
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#141312] dark:text-[#f2f1ed] tracking-[-0.015em] mt-1">
              Permutation Placebo Test ({renderHtmlMath('Δ_GW')} Shuffled Across Peers)
            </h2>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-[#5c554c] dark:text-[#8e8e99]">Permutations (B):</span>
            <div className="inline-flex p-0.5 bg-[#ded7cc] dark:bg-[#17171b] border border-[#c9c1b4] dark:border-[#28282f] rounded-[3px]">
              {([100, 200, 400] as const).map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setPermDraws(b)}
                  className={`px-2.5 py-1 font-mono text-[11px] rounded-[2px] cursor-pointer ${
                    permDraws === b
                      ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                      : 'text-[#5c554c] dark:text-[#8e8e99]'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        </div>

        <EditorialFigureFrame
          kicker="GG-ESG FALSIFICATION SUITE  ·  PERMUTATION PLACEBO DISTRIBUTION"
          title="Exact Randomization Null vs. Observed Greenwashing Credit Spread Penalty"
          subtitle={`B = ${formatSciCompact(placebo.iterations, 0)} random shuffles of Δ_GW holding sector FE and covariates fixed · Observed β_obs = ${formatSciCompact(placebo.observedBeta, 2, true, 'bps')} · Two-sided p_perm = ${formatSciCompact(placebo.pPerm, 4)}`}
          source="Source: GG-ESG Stage C Falsification Engine (Deterministic Seed 4242)."
          methodology="Null Distribution: Shuffled Δ_GW WLS · Vertical Crimson Rule = Observed β_obs"
          exportFilename="fig08_permutation_placebo_test_300dpi.png"
          width={880}
          plotHeight={280}
          toolbarRight={`Observed β_obs = ${formatSciCompact(placebo.observedBeta, 2, true, 'bps')} · Null Mean = ${formatSciCompact(placebo.nullMean, 2, true)} · p_perm = ${formatSciCompact(placebo.pPerm, 4)}`}
        >
          {(() => {
            const maxCount = Math.max(1, ...placebo.bins.map((b) => b.count));
            const minX = Math.min(...placebo.bins.map((b) => b.center), -20);
            const maxX = Math.max(...placebo.bins.map((b) => b.center), placebo.observedBeta * 1.15);
            const spanX = Math.max(1, maxX - minX);
            const toX = (val: number) => 76 + ((val - minX) / spanX) * 754;
            const obsX = toX(placebo.observedBeta);
            const zeroX = toX(0);

            return (
              <g>
                {/* Gridlines */}
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = 228 - frac * 176;
                  const countVal = Math.round(frac * maxCount);
                  return (
                    <g key={frac}>
                      <line x1="76" y1={y} x2="830" y2={y} stroke={EDITORIAL_PALETTE.gridLight} strokeWidth="0.7" />
                      <text x="68" y={y + 3} textAnchor="end" fill={EDITORIAL_PALETTE.footerSlate} fontSize="8.4" fontFamily="'IBM Plex Mono', monospace">
                        {formatSciCompact(countVal, 0)}
                      </text>
                    </g>
                  );
                })}

                <line x1="76" y1="42" x2="76" y2="228" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />
                <line x1="76" y1="228" x2="830" y2="228" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.85" />

                {/* Zero reference line */}
                <line x1={zeroX} y1="42" x2={zeroX} y2="228" stroke={EDITORIAL_PALETTE.spineSlate} strokeWidth="0.9" strokeDasharray="3 3" />

                {/* Histogram bars */}
                {placebo.bins.map((bin, idx) => {
                  const barW = Math.max(12, (754 / placebo.bins.length) - 4);
                  const x = toX(bin.center) - barW / 2;
                  const h = (bin.count / maxCount) * 176;
                  return (
                    <rect
                      key={idx}
                      x={Math.max(77, Math.min(829 - barW, x))}
                      y={228 - h}
                      width={barW}
                      height={h}
                      rx="1.5"
                      fill={bin.isExtreme ? EDITORIAL_PALETTE.imperialClaret : EDITORIAL_PALETTE.prussianBlue}
                      fillOpacity={bin.isExtreme ? 0.85 : 0.62}
                    />
                  );
                })}

                {/* Observed beta vertical line & callout pill */}
                <line x1={obsX} y1="36" x2={obsX} y2="228" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="2" />
                <circle cx={obsX} cy="48" r="4" fill="#ffffff" stroke={EDITORIAL_PALETTE.imperialClaret} strokeWidth="1.8" />
                <rect
                  x={Math.min(612, Math.max(92, obsX - 208))}
                  y="32"
                  width="196"
                  height="38"
                  rx="4"
                  fill="#ffffff"
                  stroke={EDITORIAL_PALETTE.hairlineGold}
                  strokeWidth="0.95"
                />
                <text
                  x={Math.min(620, Math.max(100, obsX - 200))}
                  y="47"
                  fill={EDITORIAL_PALETTE.imperialClaret}
                  fontSize="8.2"
                  fontWeight="700"
                  fontFamily="'IBM Plex Sans', sans-serif"
                >
                  {renderSvgMath(`OBSERVED β_obs = ${formatSciCompact(placebo.observedBeta, 2, true, 'bps')}`)}
                </text>
                <text
                  x={Math.min(620, Math.max(100, obsX - 200))}
                  y="60"
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontSize="8.2"
                  fontFamily="'IBM Plex Mono', monospace"
                >
                  {renderSvgMath(`Exact Fisher p_perm = ${formatSciCompact(placebo.pPerm, 4)} (B = ${placebo.iterations})`)}
                </text>

                {/* X-axis ticks */}
                {[minX, 0, placebo.observedBeta / 2, placebo.observedBeta].map((tickVal, i) => (
                  <text
                    key={i}
                    x={toX(tickVal)}
                    y="244"
                    textAnchor="middle"
                    fill={EDITORIAL_PALETTE.footerSlate}
                    fontSize="8.6"
                    fontFamily="'IBM Plex Mono', monospace"
                  >
                    {formatSciCompact(tickVal, 1, tickVal > 0)}
                  </text>
                ))}

                <text x="453" y="264" textAnchor="middle" fill={EDITORIAL_PALETTE.obsidian} fontSize="9.6" fontWeight="600" fontFamily="'IBM Plex Sans', sans-serif">
                  {renderSvgMath('Placebo Slope β(Δ_GW → Cost of Debt, bps)')}
                </text>
                <text
                  x="20"
                  y="136"
                  textAnchor="middle"
                  fill={EDITORIAL_PALETTE.obsidian}
                  fontSize="9.4"
                  fontWeight="600"
                  fontFamily="'IBM Plex Sans', sans-serif"
                  transform="rotate(-90 20 136)"
                >
                  Permutations (Count)
                </text>
              </g>
            );
          })()}
        </EditorialFigureFrame>
      </section>
    </div>
  );
};
