import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Download, Search, Sparkles, X } from 'lucide-react';
import { formatSciCompact } from '../lib/scientificFormat';
import {
  EnrichedFirmRecord,
  ModelId,
  ResearchStoryPreset,
  WorkspaceTab,
} from '../types/esg';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  panel: EnrichedFirmRecord[];
  presets: ResearchStoryPreset[];
  onOpenDossier: (lei: string) => void;
  onSelectTab: (tab: WorkspaceTab) => void;
  onLaunchModel: (modelId: ModelId) => void;
  onApplyPreset: (preset: ResearchStoryPreset) => void;
  onOpenExport: () => void;
}

const MODELS: Array<{ id: ModelId; title: string; subtitle: string }> = [
  { id: 'wedge', title: 'Model 01 · Greenwashing Wedge (reghdfe)', subtitle: 'WLS, Two-Way Cluster, Conley Spatial, Rubin MI & Event Study' },
  { id: 'contagion', title: 'Model 02 · MRIO Supply-Chain Contagion', subtitle: 'Leontief L=(I−A)⁻¹, Multi-Sector Shocks & Structural Path Analysis' },
  { id: 'tailrisk', title: 'Model 03 · State-Dependent Tail-Risk Insurance', subtitle: 'Markov Regime Switching VaR/ES & Out-of-Sample Backtest' },
  { id: 'frontier', title: 'Model 04 · Stochastic Eco-Social Frontier (BC95)', subtitle: 'Battese-Coelli Technical Efficiency & Greenium Spread' },
  { id: 'saydo', title: 'Model 05 · High-Frequency Say-Do Gap NLP', subtitle: '10-K/20-F Commitment Vectors vs. Forward Green CapEx' },
];

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  panel,
  presets,
  onOpenDossier,
  onSelectTab,
  onLaunchModel,
  onApplyPreset,
  onOpenExport,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const q = query.trim().toLowerCase();

  const matchedFirms = useMemo(() => {
    if (!q) return panel.slice(0, 6);
    return panel
      .filter(
        (f) =>
          f.ultimateParentName.toLowerCase().includes(q) ||
          f.ticker.toLowerCase().includes(q) ||
          f.ultimateParentLei.toLowerCase().includes(q) ||
          f.mrioSector.toLowerCase().includes(q) ||
          f.parentCountryIso2.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [panel, q]);

  const matchedModels = useMemo(() => {
    if (!q) return MODELS;
    return MODELS.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q)
    );
  }, [q]);

  const matchedPresets = useMemo(() => {
    if (!q) return presets;
    return presets.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.kicker.toLowerCase().includes(q)
    );
  }, [presets, q]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] bg-black/70 backdrop-blur-xs p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Global research command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2a2a31] border-t-2 border-t-[#b91c1c] dark:border-t-[#dc2626] rounded-[4px] shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-[#d8d0c4] dark:border-[#24242a] flex items-center gap-3">
          <Search className="w-4 h-4 text-[#b91c1c] dark:text-[#ef4444] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to firm (ticker, LEI, country), econometric model, or research story..."
            className="flex-1 bg-transparent text-sm text-[#141312] dark:text-[#f2f1ed] placeholder:text-[#7c7469] dark:placeholder:text-[#747480] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="p-1 text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white rounded-[2px] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-3 space-y-4 text-xs">
          {/* Guided Research Stories */}
          {matchedPresets.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#676056] dark:text-[#8a8a95]">
                Guided Research Stories
              </div>
              <div className="space-y-0.5">
                {matchedPresets.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      onApplyPreset(preset);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-[3px] hover:bg-[#e5dfd6] dark:hover:bg-[#1f1f25] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#141312] dark:text-[#f2f1ed] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444] shrink-0" />
                        <span className="truncate">{preset.title}</span>
                      </div>
                      <div className="text-[11px] text-[#5c554c] dark:text-[#8e8e99] truncate pl-5">
                        {preset.summary}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#7c7469] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Ultimate Parent Entities */}
          {matchedFirms.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#676056] dark:text-[#8a8a95]">
                Ultimate Parent Dossiers ({matchedFirms.length})
              </div>
              <div className="space-y-0.5">
                {matchedFirms.map((firm) => (
                  <button
                    key={firm.ultimateParentLei}
                    type="button"
                    onClick={() => {
                      onOpenDossier(firm.ultimateParentLei);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-[3px] hover:bg-[#e5dfd6] dark:hover:bg-[#1f1f25] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#141312] dark:text-[#f2f1ed] truncate">
                        {firm.ultimateParentName}{' '}
                        <span className="font-mono text-[11px] font-normal text-[#676056] dark:text-[#8a8a95]">
                          ({firm.ticker} · {firm.parentCountryIso2})
                        </span>
                      </div>
                      <div className="font-mono text-[10.5px] text-[#676056] dark:text-[#8a8a95] truncate">
                        {firm.ultimateParentLei} · {firm.mrioSector}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-[11px] shrink-0 text-right">
                      <span
                        className={
                          firm.gwWedge >= 0.8
                            ? 'text-[#b91c1c] dark:text-[#ef4444] font-semibold'
                            : firm.gwWedge <= -0.6
                              ? 'text-[#0f766e] dark:text-emerald-400 font-semibold'
                              : 'text-[#3f3b35] dark:text-[#c4c4cc]'
                        }
                      >
                        Δ_GW {formatSciCompact(firm.gwWedge, 2, true)}σ
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Econometric Models & Workspace Actions */}
          {matchedModels.length > 0 && (
            <div>
              <div className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#676056] dark:text-[#8a8a95]">
                Econometric Models Lab
              </div>
              <div className="space-y-0.5">
                {matchedModels.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onLaunchModel(m.id);
                      onClose();
                    }}
                    className="w-full text-left px-3 py-2 rounded-[3px] hover:bg-[#e5dfd6] dark:hover:bg-[#1f1f25] flex items-center justify-between gap-3 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#141312] dark:text-[#f2f1ed] truncate">
                        {m.title}
                      </div>
                      <div className="text-[11px] text-[#5c554c] dark:text-[#8e8e99] truncate">
                        {m.subtitle}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#7c7469] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Workspace Jumps */}
          <div className="pt-2 border-t border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-2 px-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onSelectTab('databank');
                  onClose();
                }}
                className="px-2.5 py-1 bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] text-[11px] font-medium cursor-pointer"
              >
                Portfolio Auditor &amp; Databank
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectTab('validation');
                  onClose();
                }}
                className="px-2.5 py-1 bg-[#e8e3dc] dark:bg-[#1e1e23] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] border border-[#c9c1b4] dark:border-[#32323a] rounded-[3px] text-[11px] font-medium cursor-pointer"
              >
                Permutation Placebo &amp; Validation
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                onOpenExport();
                onClose();
              }}
              className="px-3 py-1 bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] text-white rounded-[3px] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3 h-3" />
              Export Manuscript Bundle
            </button>
          </div>
        </div>

        <div className="px-4 py-2 bg-[#e8e3dc] dark:bg-[#121215] border-t border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between text-[11px] font-mono text-[#676056] dark:text-[#8a8a95]">
          <span>ESC to close · Click any result to jump</span>
          <span>⌘K / Ctrl+K</span>
        </div>
      </div>
    </div>
  );
};
