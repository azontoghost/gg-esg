import React, { useId, useRef, useState } from 'react';
import { Check, Code2, Download, Eye, FileCode2, MessageSquarePlus, X } from 'lucide-react';
import {
  EDITORIAL_PALETTE,
  exportSvgTo300DpiPng,
  exportSvgVector,
} from '../lib/editorialTheme';
import { renderHtmlMath, renderSvgMath } from '../lib/scientificFormat';

interface EditorialFigureFrameProps {
  kicker: string;
  title: string;
  subtitle: string;
  source: string;
  methodology: string;
  exportFilename: string;
  /** Inner plot width in logical SVG units (default 880) */
  width?: number;
  /** Inner plot height in logical SVG units (below header, above footer) */
  plotHeight: number;
  /** Optional interactive HUD or caption metadata rendered above the white plate (excluded from 300 DPI PNG) */
  toolbarRight?: React.ReactNode;
  /** Optional wrapper classes (e.g., h-full for equal-height two-column grids) */
  className?: string;
  /** SVG children positioned in coordinate space (0..width, 0..plotHeight) */
  children: React.ReactNode;
}

type VisionAuditMode = 'normal' | 'deuteranopia' | 'protanopia' | 'grayscale';

interface FigureCallout {
  id: string;
  text: string;
  xPct: number;
  yPct: number;
}

const VISION_MATRICES: Record<Exclude<VisionAuditMode, 'normal'>, string> = {
  deuteranopia:
    '0.625 0.375 0 0 0  0.70 0.30 0 0 0  0 0.30 0.70 0 0  0 0 0 1 0',
  protanopia:
    '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
  grayscale:
    '0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0',
};

/**
 * Unified Publication Monograph Plate
 * (Nature / Econometrica / Financial Times style — 300 DPI PNG + Vector SVG + Embed + Annotation Studio + Print Audit)
 */
export const EditorialFigureFrame: React.FC<EditorialFigureFrameProps> = ({
  kicker,
  title,
  subtitle,
  source,
  methodology,
  exportFilename,
  width = 880,
  plotHeight,
  toolbarRight,
  className = '',
  children,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const filterUid = useId().replace(/:/g, '');
  const [exporting, setExporting] = useState(false);
  const [copiedEmbed, setCopiedEmbed] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [visionMode, setVisionMode] = useState<VisionAuditMode>('normal');
  const [callouts, setCallouts] = useState<FigureCallout[]>([]);
  const [draftText, setDraftText] = useState('');
  const [draftX, setDraftX] = useState(68);
  const [draftY, setDraftY] = useState(22);

  const marginX = 32;
  const headerHeight = 96;
  const footerHeight = 36;
  const totalHeight = headerHeight + plotHeight + footerHeight;

  const handleExport300Dpi = async () => {
    if (!svgRef.current || exporting) return;
    setExporting(true);
    try {
      await exportSvgTo300DpiPng(svgRef.current, exportFilename);
    } finally {
      setExporting(false);
    }
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    exportSvgVector(svgRef.current, exportFilename);
  };

  const handleCopyEmbed = async () => {
    const url = new URL(window.location.href);
    url.searchParams.set('embed', 'plate');
    url.searchParams.set('plate', exportFilename.replace(/_300dpi\.png$/i, ''));
    const snippet = `<iframe src="${url.toString()}" title="${title.replace(/"/g, '&quot;')}" width="100%" height="${Math.round(totalHeight * 0.92)}" style="border:1px solid #d6d3cb;border-radius:4px;background:#ffffff;" loading="lazy"></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopiedEmbed(true);
      setTimeout(() => setCopiedEmbed(false), 1800);
    } catch {
      // Ignore if clipboard unavailable
    }
  };

  const handleAddCallout = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) return;
    setCallouts((prev) => [
      ...prev.slice(-3),
      {
        id: `${Date.now()}`,
        text: trimmed.slice(0, 60),
        xPct: draftX,
        yPct: draftY,
      },
    ]);
    setDraftText('');
  };

  const filterId = `vision-${filterUid}`;

  return (
    <figure
      className={`rounded-[4px] border border-[#c9c1b4] dark:border-[#2a2a31] bg-[#f3efe9] dark:bg-[#161618] shadow-[0_2px_8px_rgba(20,19,18,0.05),0_14px_34px_-16px_rgba(20,19,18,0.14)] dark:shadow-[0_18px_48px_-16px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col ${className}`}
    >
      {/* Theme-harmonized archival plate header (never included in 300 DPI PNG) */}
      <div className="px-4 py-2.5 bg-[#ebe6de] dark:bg-[#18181c] border-b border-[#d5cec2] dark:border-[#26262c] flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 no-print">
        <div className="text-[#4e4840] dark:text-[#a1a1ad] font-mono text-[11px] truncate max-w-full sm:max-w-[46%]">
          {typeof toolbarRight === 'string'
            ? renderHtmlMath(toolbarRight)
            : (toolbarRight ?? 'Monograph Plate · Pure White Canvas · 300 DPI Vector')}
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setStudioOpen((o) => !o)}
            title="Toggle Annotation Studio & Colorblind/Grayscale Print Audit"
            className={`px-2 py-1 text-[11px] font-medium rounded-[3px] border inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              studioOpen || visionMode !== 'normal' || callouts.length > 0
                ? 'bg-[#b91c1c] dark:bg-[#dc2626] border-[#b91c1c] dark:border-[#dc2626] text-white'
                : 'text-[#3f3b35] dark:text-[#c4c4cc] bg-[#f9f8f4] dark:bg-[#222228] hover:bg-white dark:hover:bg-[#2c2c34] border-[#ccc4b7] dark:border-[#34343e]'
            }`}
          >
            <Eye className="w-3 h-3" />
            Studio{callouts.length > 0 ? ` (${callouts.length})` : ''}
          </button>
          <button
            type="button"
            onClick={handleCopyEmbed}
            title="Copy embeddable iframe HTML snippet"
            className="px-2 py-1 text-[11px] font-medium text-[#3f3b35] dark:text-[#c4c4cc] bg-[#f9f8f4] dark:bg-[#222228] hover:bg-white dark:hover:bg-[#2c2c34] border border-[#ccc4b7] dark:border-[#34343e] rounded-[3px] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedEmbed ? (
              <>
                <Check className="w-3 h-3 text-[#0f766e] dark:text-emerald-400" />
                Embed Copied
              </>
            ) : (
              <>
                <Code2 className="w-3 h-3" />
                Embed
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            title="Download crisp publication Vector SVG"
            className="px-2 py-1 text-[11px] font-medium text-[#3f3b35] dark:text-[#c4c4cc] bg-[#f9f8f4] dark:bg-[#222228] hover:bg-white dark:hover:bg-[#2c2c34] border border-[#ccc4b7] dark:border-[#34343e] rounded-[3px] inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileCode2 className="w-3 h-3" />
            SVG
          </button>
          <button
            type="button"
            onClick={handleExport300Dpi}
            disabled={exporting}
            className="px-2.5 py-1 text-[11px] font-medium text-[#141312] dark:text-[#ecebe6] bg-[#f9f8f4] dark:bg-[#222228] hover:bg-white dark:hover:bg-[#2c2c34] border border-[#ccc4b7] dark:border-[#34343e] rounded-[3px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3 h-3 text-[#b91c1c] dark:text-[#ef4444]" />
            {exporting ? 'Rendering…' : '300 DPI PNG'}
          </button>
        </div>
      </div>

      {/* Collapsible Annotation Studio & Colorblind / Grayscale Print Audit Ribbon */}
      {studioOpen && (
        <div className="px-4 py-3 bg-[#e2dcd4] dark:bg-[#131317] border-b border-[#d5cec2] dark:border-[#26262c] space-y-2.5 text-[11px] no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold uppercase tracking-[0.05em] text-[#5c554c] dark:text-[#8e8e99] mr-1">
                Print / CVD Audit:
              </span>
              {(
                [
                  { id: 'normal', label: 'Normal RGB' },
                  { id: 'deuteranopia', label: 'Deuteranopia' },
                  { id: 'protanopia', label: 'Protanopia' },
                  { id: 'grayscale', label: 'Grayscale Print' },
                ] as Array<{ id: VisionAuditMode; label: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setVisionMode(m.id)}
                  className={`px-2 py-0.5 rounded-[2px] font-mono border cursor-pointer ${
                    visionMode === m.id
                      ? 'bg-[#141312] dark:bg-[#dc2626] border-[#141312] dark:border-[#dc2626] text-white'
                      : 'bg-[#f3efe9] dark:bg-[#1d1d22] border-[#c9c1b4] dark:border-[#32323a] text-[#4e4840] dark:text-[#a1a1ad]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {callouts.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {callouts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCallouts((prev) => prev.filter((x) => x.id !== c.id))}
                    className="px-2 py-0.5 bg-[#f3efe9] dark:bg-[#1e1e24] border border-[#c9c1b4] dark:border-[#32323a] rounded-[2px] inline-flex items-center gap-1 text-[#141312] dark:text-[#e4e4ec] cursor-pointer"
                    title="Click to remove callout from SVG"
                  >
                    <span className="max-w-[120px] truncate">{c.text}</span>
                    <X className="w-2.5 h-2.5 text-[#b91c1c]" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handleAddCallout} className="flex flex-wrap items-center gap-2">
            <MessageSquarePlus className="w-3.5 h-3.5 text-[#b91c1c] dark:text-[#ef4444] shrink-0" />
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Add custom editorial callout onto exported 300 DPI canvas..."
              className="flex-1 min-w-[200px] h-7 px-2.5 bg-[#f9f8f4] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
            />
            <label className="inline-flex items-center gap-1 font-mono text-[#5c554c] dark:text-[#8e8e99]">
              X%
              <input
                type="number"
                min={8}
                max={74}
                value={draftX}
                onChange={(e) => setDraftX(Number(e.target.value))}
                className="w-12 h-7 px-1.5 bg-[#f9f8f4] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
              />
            </label>
            <label className="inline-flex items-center gap-1 font-mono text-[#5c554c] dark:text-[#8e8e99]">
              Y%
              <input
                type="number"
                min={8}
                max={86}
                value={draftY}
                onChange={(e) => setDraftY(Number(e.target.value))}
                className="w-12 h-7 px-1.5 bg-[#f9f8f4] dark:bg-[#101012] border border-[#c9c1b4] dark:border-[#2a2a31] rounded-[3px] text-[#141312] dark:text-[#f2f1ed]"
              />
            </label>
            <button
              type="submit"
              className="h-7 px-3 font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] cursor-pointer"
            >
              Add Note
            </button>
          </form>
        </div>
      )}

      {/* Pure White (#ffffff) Self-Contained Publication SVG — responsive scaling with zero clipping */}
      <div className="bg-[#ffffff] p-2.5 sm:p-4 flex-1 flex items-center justify-center overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${totalHeight}`}
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-auto block select-none"
          role="img"
          aria-label={title}
        >
          {visionMode !== 'normal' && (
            <defs>
              <filter id={filterId}>
                <feColorMatrix type="matrix" values={VISION_MATRICES[visionMode]} />
              </filter>
            </defs>
          )}

          <g filter={visionMode !== 'normal' ? `url(#${filterId})` : undefined}>
            {/* Explicit Pure White Background */}
            <rect x="0" y="0" width={width} height={totalHeight} fill={EDITORIAL_PALETTE.canvas} />

            {/* ================= TOP HEADER BAND (Explicit Spacing) ================= */}
            <g>
              <text
                x={marginX}
                y={24}
                fill={EDITORIAL_PALETTE.kickerGold}
                fontSize="9.2"
                fontWeight="700"
                letterSpacing="1.8"
                fontFamily="'IBM Plex Sans', 'Segoe UI', 'DejaVu Sans', sans-serif"
              >
                {kicker.toUpperCase()}
              </text>

              <text
                x={marginX}
                y={49}
                fill={EDITORIAL_PALETTE.obsidian}
                fontSize={width < 560 ? '16.5' : '18.5'}
                fontWeight="700"
                fontFamily="Georgia, 'Source Serif 4', 'DejaVu Serif', serif"
              >
                {renderSvgMath(title)}
              </text>

              <line
                x1={marginX}
                y1={60}
                x2={width - marginX}
                y2={60}
                stroke={EDITORIAL_PALETTE.hairlineGold}
                strokeWidth="0.95"
                strokeOpacity="0.65"
              />

              <text
                x={marginX}
                y={77}
                fill={EDITORIAL_PALETTE.subtitleSlate}
                fontSize={width < 560 ? '9.6' : '10.2'}
                fontFamily="'IBM Plex Sans', 'Segoe UI', 'DejaVu Sans', sans-serif"
              >
                {renderSvgMath(subtitle)}
              </text>
            </g>

            {/* ================= MAIN PLOT VIEWPORT ================= */}
            <g transform={`translate(0, ${headerHeight})`}>
              {children}

              {/* Custom User Editorial Callout Notes (exported cleanly into 300 DPI PNG & SVG) */}
              {callouts.map((note) => {
                const bx = (note.xPct / 100) * width;
                const by = (note.yPct / 100) * plotHeight;
                const boxW = Math.min(240, Math.max(118, note.text.length * 5.6 + 22));
                return (
                  <g key={note.id} transform={`translate(${bx}, ${by})`}>
                    <rect
                      x="0"
                      y="0"
                      width={boxW}
                      height="24"
                      rx="3"
                      fill="#ffffff"
                      fillOpacity="0.96"
                      stroke={EDITORIAL_PALETTE.hairlineGold}
                      strokeWidth="1.0"
                    />
                    <circle cx="9" cy="12" r="2.6" fill={EDITORIAL_PALETTE.imperialClaret} />
                    <text
                      x="17"
                      y="15.2"
                      fill={EDITORIAL_PALETTE.obsidian}
                      fontSize="8.3"
                      fontWeight="600"
                      fontFamily="'IBM Plex Sans', sans-serif"
                    >
                      {note.text}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* ================= BOTTOM MICRO-FOOTER ================= */}
            <g transform={`translate(0, ${headerHeight + plotHeight})`}>
              <line
                x1={marginX}
                y1={6}
                x2={width - marginX}
                y2={6}
                stroke={EDITORIAL_PALETTE.gridLight}
                strokeWidth="0.8"
              />
              <text
                x={marginX}
                y={23}
                fill={EDITORIAL_PALETTE.footerSlate}
                fontSize="8.2"
                fontFamily="'IBM Plex Sans', 'Segoe UI', 'DejaVu Sans', sans-serif"
              >
                {renderSvgMath(source)}
              </text>
              <text
                x={width - marginX}
                y={23}
                textAnchor="end"
                fill={EDITORIAL_PALETTE.footerSlate}
                fontSize="8.2"
                fontFamily="'IBM Plex Sans', 'Segoe UI', 'DejaVu Sans', sans-serif"
              >
                {renderSvgMath(methodology)}
              </text>
            </g>
          </g>
        </svg>
      </div>
    </figure>
  );
};

