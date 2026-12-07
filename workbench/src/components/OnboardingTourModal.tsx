import React, { useState } from 'react';
import { ArrowRight, Check, Compass, X } from 'lucide-react';
import { WorkspaceTab } from '../types/esg';

interface OnboardingTourModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenCommand: () => void;
}

const TOUR_STEPS: Array<{
  step: string;
  title: string;
  body: string;
  actionLabel: string;
  targetTab?: WorkspaceTab;
}> = [
  {
    step: '01 / 04 · Ground-Truth Atlas',
    title: 'Audit Any Company Against Satellite Reality',
    body: 'Use the Natural Earth Equal Earth atlas, the Hero Company Search bar, or press ⌘K anywhere to inspect any parent LEI. Click any firm to open its 300 DPI Scorecard, live GLEIF/Climate TRACE verification, and 1-page print memo.',
    actionLabel: 'Explore Overview & Atlas',
    targetTab: 'frameworks',
  },
  {
    step: '02 / 04 · Frontier Econometrics',
    title: 'Stress-Test Causal Pricing in Real Time',
    body: 'Switch between HC1, Two-Way Clustered, Conley Spatial, and Rubin MI standard errors—then verify robustness across 32 specifications, 2SLS IV, Oster (2019) bounds, Double ML, and multi-sector MRIO carbon shocks.',
    actionLabel: 'Open Econometric Models Lab',
    targetTab: 'models',
  },
  {
    step: '03 / 04 · Portfolio Auditor & Optimizer',
    title: 'Paste Holdings & Optimize Away Greenwashing',
    body: 'Paste tickers or upload a CSV inside Databank & Portfolio Auditor to measure portfolio-weighted Δ_GW and tail-risk VaR, then run the 1-click Minimum-Wedge sector-preserving reweight optimizer.',
    actionLabel: 'Open Portfolio Auditor',
    targetTab: 'databank',
  },
  {
    step: '04 / 04 · One-Click Zenodo Replication',
    title: 'Export 300 DPI Plates, LaTeX, Quarto & ZIP Archives',
    body: 'Every monograph plate supports custom callout annotations, colorblind/grayscale print audits, Vector SVG, and 300 DPI PNG export. Export Bundle packages a full Zenodo-ready .zip archive with SHA-256 checksums.',
    actionLabel: 'Inspect Polyglot Pipeline',
    targetTab: 'pipeline',
  },
];

export const OnboardingTourModal: React.FC<OnboardingTourModalProps> = ({
  isOpen,
  onClose,
  onNavigate,
  onOpenCommand,
}) => {
  const [idx, setIdx] = useState(0);

  if (!isOpen) return null;

  const current = TOUR_STEPS[idx];
  const isLast = idx === TOUR_STEPS.length - 1;

  const handleFinish = () => {
    try {
      localStorage.setItem('gg_esg_tour_seen_v2', '1');
    } catch {
      // Ignore storage restrictions
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-tour-title"
    >
      <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2a2a31] border-t-2 border-t-[#b91c1c] dark:border-t-[#dc2626] rounded-[4px] max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-mono text-[#b91c1c] dark:text-[#ef4444]">
            <Compass className="w-4 h-4" />
            <span>60-SECOND RESEARCH WORKBENCH TOUR</span>
          </div>
          <button
            type="button"
            onClick={handleFinish}
            aria-label="Skip tour"
            className="p-1 text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#676056] dark:text-[#8a8a95]">
            {current.step}
          </div>
          <h2
            id="onboarding-tour-title"
            className="font-display text-2xl font-semibold text-[#141312] dark:text-[#f2f1ed] leading-snug"
          >
            {current.title}
          </h2>
          <p className="text-sm text-[#3f3b35] dark:text-[#b4b4be] leading-relaxed">
            {current.body}
          </p>

          <div className="flex items-center gap-2 pt-2">
            {current.targetTab && (
              <button
                type="button"
                onClick={() => {
                  onNavigate(current.targetTab!);
                  handleFinish();
                }}
                className="text-xs font-medium text-[#b91c1c] dark:text-[#ef4444] hover:underline cursor-pointer"
              >
                {current.actionLabel} →
              </button>
            )}
            <span className="text-[#bfb7aa] dark:text-[#33333b]">·</span>
            <button
              type="button"
              onClick={() => {
                handleFinish();
                onOpenCommand();
              }}
              className="text-xs font-mono text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white cursor-pointer"
            >
              Open ⌘K Search
            </button>
          </div>
        </div>

        <div className="px-6 py-4 bg-[#e8e3dc] dark:bg-[#121215] border-t border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((s, i) => (
              <button
                key={s.step}
                type="button"
                aria-label={`Go to step ${i + 1}`}
                onClick={() => setIdx(i)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  i === idx
                    ? 'w-6 bg-[#b91c1c] dark:bg-[#dc2626]'
                    : 'w-2 bg-[#c5bdb0] dark:bg-[#34343d]'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFinish}
              className="h-8 px-3 text-xs text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={handleFinish}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                Start Researching
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                className="h-8 px-4 text-xs font-semibold text-white bg-[#141312] hover:bg-[#2b2824] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                Next
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
