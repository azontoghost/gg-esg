/**
 * Unified Publication Figure Palette and Typography Tokens
 * (Nature / Econometrica / Financial Times monograph style — 300 DPI)
 */

export const EDITORIAL_PALETTE = {
  canvas: '#ffffff',
  alabaster: '#f9f8f4',
  alabasterBorder: '#d6d3cb',
  kickerGold: '#9a7332',
  hairlineGold: '#b08d57',
  obsidian: '#0f172a',
  subtitleSlate: '#475569',
  footerSlate: '#64748b',
  spineSlate: '#94a3b8',
  gridLight: '#e2e8f0',

  // Harmonized Publication Series Colors (zero default rainbow)
  groundTruth: '#0f172a', // Deep Obsidian
  prussianBlue: '#1d4e89', // Proposed / Primary Series
  emeraldTeal: '#0f766e', // Secondary Proposed Series
  burnishedGold: '#b07d2b', // Highlight / Accent Series
  terracotta: '#c86d2d', // Alternative / Unconstrained Baseline
  imperialClaret: '#9f1d35', // Naive / Shock / Warning Series
  velvetPlum: '#6b3fa0', // ML / Tree Baseline

  // Equal Earth Map Specifics
  oceanPearl: '#eef4f8',
  graticule: '#cbd5e1',
  landBase: '#f2efe9',
  landStroke: '#ffffff',
} as const;

export const SEQUENTIAL_RAMP = [
  '#efeae0',
  '#e5cca3',
  '#d99252',
  '#b5383c',
  '#7a1632',
  '#3b0a1c',
] as const;

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

/**
 * Smoothly interpolate a [0, 1] normalized risk/heat scalar along the
 * 6-stop sequential editorial ramp (#efeae0 -> #3b0a1c).
 */
export function interpolateEditorialRamp(tRaw: number): string {
  const t = Math.max(0, Math.min(1, tRaw));
  const scaled = t * (SEQUENTIAL_RAMP.length - 1);
  const idx = Math.min(SEQUENTIAL_RAMP.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const c0 = hexToRgb(SEQUENTIAL_RAMP[idx]);
  const c1 = hexToRgb(SEQUENTIAL_RAMP[idx + 1]);
  const r = Math.round(c0[0] + (c1[0] - c0[0]) * frac);
  const g = Math.round(c0[1] + (c1[1] - c0[1]) * frac);
  const b = Math.round(c0[2] + (c1[2] - c0[2]) * frac);
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Exact Equal Earth (EPSG:8857) map projection — Šavrič, Patterson & Jenny (2018).
 * Input: (lonDeg, latDeg) in WGS84 degrees.
 * Output: normalized planar (x, y) in radians.
 */
const A1 = 1.340264;
const A2 = -0.081106;
const A3 = 0.000893;
const A4 = 0.003796;
const M_CONST = Math.sqrt(3) / 2;

export function projectEqualEarth(lonDeg: number, latDeg: number): [number, number] {
  const lon = (lonDeg * Math.PI) / 180;
  const lat = (Math.max(-85, Math.min(85, latDeg)) * Math.PI) / 180;
  const theta = Math.asin(M_CONST * Math.sin(lat));
  const t2 = theta * theta;
  const t6 = t2 * t2 * t2;
  const x =
    (2 * Math.sqrt(3) * lon * Math.cos(theta)) /
    (3 * (A1 + 3 * A2 * t2 + t6 * (7 * A3 + 9 * A4 * t2)));
  const y = theta * (A1 + A2 * t2 + t6 * (A3 + A4 * t2));
  return [x, y];
}

/**
 * Export any self-contained SVG element to a pure white (#ffffff) 300 DPI PNG file.
 * Assumes logical SVG viewBox uses ~96 DPI layout units; scales by 300/96 = 3.125x.
 */
export async function exportSvgTo300DpiPng(
  svgEl: SVGSVGElement,
  filename: string
): Promise<void> {
  const viewBox = svgEl.viewBox.baseVal;
  const logicalW = viewBox?.width || svgEl.clientWidth || 960;
  const logicalH = viewBox?.height || svgEl.clientHeight || 540;

  // 300 DPI scaling factor relative to standard 96 CSS px/inch
  const scale = 300 / 96;
  const pixelW = Math.round(logicalW * scale);
  const pixelH = Math.round(logicalH * scale);

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(pixelW));
  clone.setAttribute('height', String(pixelH));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = (err) => reject(err);
      img.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = pixelW;
    canvas.height = pixelH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Guarantee pure white (#ffffff) monograph background for LaTeX PDF embedding
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pixelW, pixelH);
    ctx.drawImage(img, 0, 0, pixelW, pixelH);

    const pngUrl = canvas.toDataURL('image/png', 1.0);
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = filename.endsWith('.png') ? filename : `${filename}_300dpi.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Export any self-contained SVG element as a crisp publication-ready Vector SVG file
 * suitable for direct LaTeX/Illustrator embedding.
 */
export function exportSvgVector(svgEl: SVGSVGElement, filename: string): void {
  const viewBox = svgEl.viewBox.baseVal;
  const logicalW = viewBox?.width || svgEl.clientWidth || 960;
  const logicalH = viewBox?.height || svgEl.clientHeight || 540;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(logicalW));
  clone.setAttribute('height', String(logicalH));

  const serializer = new XMLSerializer();
  const svgString = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(clone)}`;
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  const baseName = filename.replace(/_300dpi\.png$/i, '').replace(/\.png$/i, '').replace(/\.svg$/i, '');
  link.download = `${baseName}.svg`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

