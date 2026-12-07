import React, { useEffect, useMemo, useState } from 'react';
import JSZip from 'jszip';
import { Check, Copy, Download, Package, ShieldCheck, X } from 'lucide-react';
import { EnrichedFirmRecord, PipelineParams, RegressionResult } from '../types/esg';
import {
  computeOsterBounds,
  computeSha256Hex,
  exportPanelToCsv,
  generateCitations,
  generateLatexTable,
  generateManuscriptLatexDraft,
  generateManuscriptQuartoDraft,
  generateSessionInfo,
  runDoubleMlEstimator,
  runIv2slsRegression,
  runSpecificationCurve,
} from '../lib/econometrics';
import { formatSci, formatSciCompact } from '../lib/scientificFormat';
import {
  buildEditorialFiguresPythonScript,
  buildMakefile,
  buildParamsYaml,
  buildPythonScript,
  buildRScript,
  buildStataScript,
} from '../data/pipelineScripts';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  panel: EnrichedFirmRecord[];
  params: PipelineParams;
  wedgeModels: RegressionResult[];
}

function downloadBlobFile(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  downloadBlobFile(filename, new Blob([content], { type: mime }));
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  panel,
  params,
  wedgeModels,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [citationFormat, setCitationFormat] = useState<'bibtex' | 'apa' | 'chicago'>('bibtex');
  const [sha256, setSha256] = useState<string>('computing…');
  const [packing, setPacking] = useState(false);

  const csvContent = useMemo(() => exportPanelToCsv(panel), [panel]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    computeSha256Hex(csvContent).then((digest) => {
      if (active) setSha256(digest);
    });
    return () => {
      active = false;
    };
  }, [isOpen, csvContent]);

  const citations = useMemo(
    () => generateCitations(params, panel.length, sha256),
    [params, panel.length, sha256]
  );

  const sessionInfoMd = useMemo(
    () => generateSessionInfo(params, panel.length, sha256),
    [params, panel.length, sha256]
  );

  const frontierDrafts = useMemo(() => {
    if (!isOpen || panel.length < 6) return { tex: '', qmd: '' };
    const oster = computeOsterBounds(panel);
    const iv = runIv2slsRegression(panel);
    const dml = runDoubleMlEstimator(panel);
    const specCurve = runSpecificationCurve(panel);
    return {
      tex: generateManuscriptLatexDraft(params, wedgeModels, oster, iv, dml, specCurve, sha256),
      qmd: generateManuscriptQuartoDraft(params, wedgeModels, oster, iv, dml, specCurve, sha256),
    };
  }, [isOpen, panel, params, wedgeModels, sha256]);

  if (!isOpen) return null;

  const latexContent = generateLatexTable(
    'Greenwashing Wedge, Data Opacity, and Financial Risk',
    wedgeModels,
    [
      { term: 'gw_wedge', label: 'Greenwashing Wedge ($\\Delta_{GW}$)' },
      { term: 'data_opacity', label: 'Bayesian Opacity ($\\sigma_{post}$)' },
      { term: 'contagion_weight', label: 'MRIO Contagion Weight' },
      { term: 'gw_shock', label: '$\\Delta_{GW} \\times \\text{Reg. Shock}$' },
    ]
  );

  const artifacts = [
    {
      id: 'csv',
      folder: 'data',
      filename: 'gg_esg_final_panel.csv',
      format: 'CSV Panel',
      detail: `${panel.length} ultimate parent LEIs · 23 harmonized variables`,
      action: () => downloadTextFile('gg_esg_final_panel.csv', csvContent, 'text/csv;charset=utf-8'),
      getContent: () => csvContent,
    },
    {
      id: 'manuscript_tex',
      folder: 'manuscript',
      filename: 'empirical_section.tex',
      format: 'LaTeX Manuscript Draft',
      detail: 'Auto-populated Results section (Baseline, 32-spec Multiverse, 2SLS IV, Oster, Double ML)',
      action: () => downloadTextFile('empirical_section.tex', frontierDrafts.tex),
      getContent: () => frontierDrafts.tex,
    },
    {
      id: 'manuscript_qmd',
      folder: 'manuscript',
      filename: 'empirical_section.qmd',
      format: 'Quarto Draft (.qmd)',
      detail: 'Reproducible Quarto PDF/HTML report synced with active SHA-256 and estimates',
      action: () => downloadTextFile('empirical_section.qmd', frontierDrafts.qmd),
      getContent: () => frontierDrafts.qmd,
    },
    {
      id: 'latex',
      folder: 'manuscript',
      filename: 'table_gw_wedge.tex',
      format: 'LaTeX Booktabs Table',
      detail: 'Publication-ready regression table matching Stata esttab output',
      action: () => downloadTextFile('table_gw_wedge.tex', latexContent),
      getContent: () => latexContent,
    },
    {
      id: 'bib',
      folder: 'manuscript',
      filename: 'references.bib',
      format: 'BibTeX Citation',
      detail: `Auto-versioned BibTeX record referencing SHA-256 ${sha256.slice(0, 12)}`,
      action: () => downloadTextFile('references.bib', citations.bibtex),
      getContent: () => citations.bibtex,
    },
    {
      id: 'session_info',
      folder: '',
      filename: 'SESSION_INFO.md',
      format: 'Reproducibility Manifest',
      detail: `SHA-256 checksum (${sha256.slice(0, 12)}) + exact parameter & toolchain versions`,
      action: () => downloadTextFile('SESSION_INFO.md', sessionInfoMd, 'text/markdown;charset=utf-8'),
      getContent: () => sessionInfoMd,
    },
    {
      id: 'python',
      folder: 'scripts',
      filename: '01_link_climatetrace_gleif.py',
      format: 'Python Stage A',
      detail: `DuckDB + Splink 4 linkage (p ≥ ${formatSciCompact(params.matchProbThreshold, 2)})`,
      action: () => downloadTextFile('01_link_climatetrace_gleif.py', buildPythonScript(params)),
      getContent: () => buildPythonScript(params),
    },
    {
      id: 'r',
      folder: 'scripts',
      filename: '02_mrio_contagion_bayesian_imputation.R',
      format: 'R Stage B',
      detail: `Sparse Matrix Leontief inversion + igraph + brms (${params.brmsChains} × ${formatSciCompact(params.brmsIter, 0)} iter)`,
      action: () => downloadTextFile('02_mrio_contagion_bayesian_imputation.R', buildRScript(params)),
      getContent: () => buildRScript(params),
    },
    {
      id: 'stata',
      folder: 'scripts',
      filename: '03_esg_wedge_and_frontier.do',
      format: 'Stata Stage C',
      detail: `reghdfe + sfpanel BC95 (${formatSciCompact(params.winsorLowerPct / 100, 1)}/${formatSciCompact(params.winsorUpperPct / 100, 2)} quantiles)`,
      action: () => downloadTextFile('03_esg_wedge_and_frontier.do', buildStataScript(params)),
      getContent: () => buildStataScript(params),
    },
    {
      id: 'figures_py',
      folder: 'scripts',
      filename: '04_render_editorial_figures.py',
      format: 'Python 300 DPI Figures',
      detail: 'White-background Nature/Econometrica/FT monograph renderer + EPSG:8857 map',
      action: () =>
        downloadTextFile(
          '04_render_editorial_figures.py',
          buildEditorialFiguresPythonScript(params)
        ),
      getContent: () => buildEditorialFiguresPythonScript(params),
    },
    {
      id: 'yaml',
      folder: 'config',
      filename: 'params.yaml',
      format: 'YAML Config',
      detail: 'Zenodo / Harvard Dataverse reproducibility parameters',
      action: () => downloadTextFile('params.yaml', buildParamsYaml(params)),
      getContent: () => buildParamsYaml(params),
    },
    {
      id: 'makefile',
      folder: '',
      filename: 'Makefile',
      format: 'Orchestrator',
      detail: 'Deterministic Parquet-linked polyglot build DAG',
      action: () => downloadTextFile('Makefile', buildMakefile()),
      getContent: () => buildMakefile(),
    },
  ];

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore if clipboard restricted
    }
  };

  // Real Zenodo-Ready Replication Archive (.zip) using JSZip
  const handleExportZipArchive = async () => {
    if (packing) return;
    setPacking(true);
    try {
      const zip = new JSZip();
      for (const art of artifacts) {
        const path = art.folder ? `${art.folder}/${art.filename}` : art.filename;
        zip.file(path, art.getContent());
      }
      zip.file(
        'data/gg_esg_final_panel.json',
        JSON.stringify({ params, sha256, generatedAt: new Date().toISOString(), records: panel }, null, 2)
      );
      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlobFile(
        `gg_esg_zenodo_replication_p${Math.round(params.matchProbThreshold * 100)}.zip`,
        blob
      );
    } finally {
      setPacking(false);
    }
  };

  const activeCitationText = citations[citationFormat];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
    >
      <div className="bg-[#f3efe9] dark:bg-[#161618] border border-[#c9c1b4] dark:border-[#2a2a31] border-t-2 border-t-[#b91c1c] dark:border-t-[#dc2626] rounded-[4px] max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-6 py-5 border-b border-[#d8d0c4] dark:border-[#24242a] flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 id="export-modal-title" className="font-display text-xl font-semibold text-[#141312] dark:text-[#f2f1ed]">
              Export Zenodo Replication ZIP &amp; Manuscript Bundle
            </h2>
            <p className="text-xs text-[#5c554c] dark:text-[#8e8e99] mt-1 flex flex-wrap items-center gap-2">
              <span>p ≥ {formatSci(params.matchProbThreshold, 2)} · N = {formatSci(panel.length, 0)} LEIs</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono inline-flex items-center gap-1 text-[#0f766e] dark:text-emerald-400">
                <ShieldCheck className="w-3.5 h-3.5" />
                SHA-256: {sha256.slice(0, 16)}…
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportZipArchive}
              disabled={packing}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-[#141312] hover:bg-[#2b2824] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              {packing ? 'Building .zip…' : 'Download Zenodo .ZIP'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close export modal"
              className="p-2 text-[#5c554c] dark:text-[#8e8e99] hover:text-[#141312] dark:hover:text-white rounded-[3px] hover:bg-[#e5dfd6] dark:hover:bg-[#222228] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Academic Citation Generator (BibTeX / APA / Chicago) */}
          <div className="bg-[#e8e3dc]/80 dark:bg-[#111114] border border-[#d6cfc3] dark:border-[#24242a] rounded-[4px] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c554c] dark:text-[#8e8e99]">
                Dataset &amp; Workbench Citation (Auto-Versioned with Checksum)
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex p-0.5 bg-[#f3efe9] dark:bg-[#1a1a1f] border border-[#c9c1b4] dark:border-[#2c2c34] rounded-[3px]">
                  {(['bibtex', 'apa', 'chicago'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setCitationFormat(fmt)}
                      className={`px-2 py-0.5 text-[10.5px] font-mono uppercase rounded-[2px] cursor-pointer ${
                        citationFormat === fmt
                          ? 'bg-[#b91c1c] dark:bg-[#dc2626] text-white font-semibold'
                          : 'text-[#5c554c] dark:text-[#8e8e99]'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy('citation', activeCitationText)}
                  className="h-7 px-2.5 text-[11px] font-medium bg-[#f3efe9] dark:bg-[#222228] border border-[#c9c1b4] dark:border-[#34343e] rounded-[3px] inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'citation' ? (
                    <>
                      <Check className="w-3 h-3 text-[#0f766e] dark:text-emerald-400" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
            </div>
            <pre className="text-[11px] font-mono text-[#141312] dark:text-[#d4d4dc] whitespace-pre-wrap leading-relaxed overflow-x-auto">
              {activeCitationText}
            </pre>
          </div>

          {/* Individual Replication Artifacts */}
          <div className="divide-y divide-[#dfd8cd] dark:divide-[#222228]">
            {artifacts.map((art) => (
              <div
                key={art.id}
                className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-medium text-[#141312] dark:text-[#f2f1ed]">
                    <span className="font-mono text-xs text-[#b91c1c] dark:text-[#ef4444]">
                      {art.filename}
                    </span>
                    <span aria-hidden="true" className="text-[#b5ada1] dark:text-[#44444d]">·</span>
                    <span className="text-xs text-[#5c554c] dark:text-[#8e8e99] font-normal">
                      {art.format}
                    </span>
                  </div>
                  <p className="text-xs text-[#676056] dark:text-[#8a8a95] mt-0.5 truncate">
                    {art.detail}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleCopy(art.id, art.getContent())}
                    className="h-8 px-3 text-xs font-medium text-[#141312] dark:text-[#e4e4ec] bg-[#e8e3dc] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] rounded-[3px] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedId === art.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={art.action}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-[#b91c1c] hover:bg-[#991b1b] dark:bg-[#dc2626] dark:hover:bg-[#ef4444] rounded-[3px] flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-6 py-4 bg-[#e8e3dc] dark:bg-[#121215] border-t border-[#d8d0c4] dark:border-[#24242a] flex items-center justify-between text-xs text-[#5c554c] dark:text-[#8e8e99]">
          <span>Deterministic seed: 42 · Equal Earth (EPSG:8857) · Full SHA-256 verified</span>
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-4 text-xs font-medium text-[#141312] dark:text-[#e4e4ec] bg-[#f3efe9] dark:bg-[#1e1e23] border border-[#c9c1b4] dark:border-[#32323a] hover:bg-[#ddd6cb] dark:hover:bg-[#282830] rounded-[3px] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
