import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { AudienceMode, WorkspaceTab } from '../types/esg';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenExport: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  dataSource: 'pilot' | 'synthetic';
  onToggleDataSource: () => void;
  audienceMode: AudienceMode;
  onChangeAudienceMode: (mode: AudienceMode) => void;
  pilotInfo?: string;
}

const NAV_ITEMS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'frameworks', label: 'Frameworks' },
  { id: 'databank', label: 'Databank' },
  { id: 'models', label: 'Models Lab' },
  { id: 'pipeline', label: 'Pipeline' },
  { id: 'validation', label: 'Validation' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenExport,
  theme,
  onToggleTheme,
  dataSource,
  onToggleDataSource,
  audienceMode,
  onChangeAudienceMode,
  pilotInfo,
}) => {
  return (
    <header className="no-print sticky top-0 z-30 border-t-2 border-t-[#b91c1c] dark:border-t-[#dc2626] bg-[#e8e3dc]/95 dark:bg-[#0f0f0f]/95 backdrop-blur-md border-b border-[#cbc3b7] dark:border-[#242429] transition-colors duration-200">
      <div className="max-w-[1440px] mx-auto px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Clean single-line editorial masthead wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('frameworks')}
          className="font-display text-[21px] font-bold tracking-[-0.02em] text-[#141312] dark:text-[#f2f1ed] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b91c1c] dark:focus-visible:ring-[#ef4444] rounded-xs cursor-pointer"
        >
          GG-ESG
        </button>

        {/* Zone 2: 5 clean single-line navigation links */}
        <nav
          aria-label="Primary workspace navigation"
          className="flex items-center gap-7 lg:gap-9 overflow-x-auto h-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative h-full flex items-center text-[13px] tracking-[0.01em] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b91c1c] dark:focus-visible:ring-[#ef4444] ${
                  isActive
                    ? 'font-semibold text-[#141312] dark:text-[#ffffff]'
                    : 'font-medium text-[#5c554c] dark:text-[#9898a3] hover:text-[#141312] dark:hover:text-[#f2f1ed]'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#b91c1c] dark:bg-[#dc2626]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Audience switch, dataset switch, theme switch + single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:inline-flex items-center p-0.5 bg-[#dfd8cd] dark:bg-[#1a1a1f] border border-[#c8c0b3] dark:border-[#2a2a31] rounded-[3px]">
            {(
              [
                { id: 'econometrician', label: 'Referees' },
                { id: 'executive', label: 'Exec' },
              ] as Array<{ id: AudienceMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeAudienceMode(m.id)}
                className={`px-2 py-1 text-[10.5px] font-medium rounded-[2px] cursor-pointer transition-colors ${
                  audienceMode === m.id
                    ? 'bg-[#141312] dark:bg-[#dc2626] text-white'
                    : 'text-[#5c554c] dark:text-[#9898a3]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleDataSource}
            title={
              dataSource === 'pilot'
                ? `Real Empirical Pilot (${pilotInfo ?? 'GLEIF + Climate TRACE'}) — click to compare with Synthetic Benchmark`
                : 'Synthetic Benchmark — click to switch back to Real Empirical Pilot'
            }
            className={`h-9 px-2.5 text-[11px] font-medium border rounded-[3px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              dataSource === 'pilot'
                ? 'border-[#0f766e]/50 bg-[#0f766e]/10 text-[#0f766e] dark:text-emerald-400'
                : 'border-[#c8c0b3] dark:border-[#2a2a31] text-[#3f3b35] dark:text-[#b4b4be]'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                dataSource === 'pilot' ? 'bg-[#0f766e] dark:bg-emerald-400' : 'bg-[#9a7332]'
              }`}
            />
            <span>{dataSource === 'pilot' ? 'Real Pilot' : 'Benchmark'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={
              theme === 'dark'
                ? 'Switch to Editorial Cream Light Theme'
                : 'Switch to Charcoal Dark Theme'
            }
            aria-label={
              theme === 'dark'
                ? 'Switch to Editorial Cream Light Theme'
                : 'Switch to Charcoal Dark Theme'
            }
            className="h-9 px-2.5 text-xs font-medium text-[#3f3b35] dark:text-[#b4b4be] hover:text-[#141312] dark:hover:text-white bg-transparent hover:bg-[#ddd6cb] dark:hover:bg-[#1c1c20] border border-[#c8c0b3] dark:border-[#2a2a31] rounded-[3px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-[#ef4444]" />
                <span className="hidden sm:inline">Cream</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#b91c1c]" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            className="h-9 px-4 text-xs font-semibold tracking-[0.01em] text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ef4444] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#0f0f0f]"
          >
            Export Bundle
          </button>
        </div>
      </div>
    </header>
  );
};
