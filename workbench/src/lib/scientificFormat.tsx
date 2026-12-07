import React from 'react';

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '−': '⁻',
  '+': '⁺',
};

export function toSuperscript(value: number | string): string {
  return String(value)
    .split('')
    .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
    .join('');
}

export interface ScientificFormatOptions {
  /** Include leading '+' for positive values */
  signed?: boolean;
  /** Omit spaces around '×' for tight SVG axis ticks or dense table cells */
  compact?: boolean;
  /** Optional SI/metric unit appended after a thin space */
  unit?: string;
}

/**
 * Formats a finite numeric value using Unicode scientific notation (`a.bb × 10ⁿ`)
 * ONLY when |n| > 3 (i.e. n >= 4 or n <= -4, meaning |value| >= 10,000 or 0 < |value| < 0.001).
 * For values with |n| <= 3 (or 0), formats in standard decimal notation with a Unicode minus (`−`).
 *
 *   42300000 -> "4.23 × 10⁷"
 *   0.000001 -> "1.00 × 10⁻⁶"
 *   0.005    -> "0.005"
 *   -1.34    -> "−1.34"
 *   2000     -> "2,000" (when decimals = 0)
 */
export function formatSci(
  value: number,
  decimals = 2,
  options: ScientificFormatOptions = {}
): string {
  if (!Number.isFinite(value)) return '—';
  const { signed = false, compact = false, unit } = options;
  const times = compact ? '×10' : ' × 10';
  const suffix = unit
    ? unit === '%' || unit === 'σ' || unit === '°'
      ? unit
      : ` ${unit}`
    : '';

  if (Math.abs(value) < 1e-15) {
    return `${(0).toFixed(decimals)}${suffix}`;
  }

  const isNeg = value < 0;
  const absVal = Math.abs(value);
  let exp = Math.floor(Math.log10(absVal));
  let mantissa = absVal / Math.pow(10, exp);
  const sciDecimals = decimals === 0 ? 2 : decimals;

  // Guard against floating-point rounding rollover (e.g. 9.999 -> 10.00)
  const rounded = Number(mantissa.toFixed(sciDecimals));
  if (rounded >= 10) {
    mantissa = rounded / 10;
    exp += 1;
  }

  const sign = isNeg ? '−' : signed ? '+' : '';

  if (Math.abs(exp) > 3) {
    return `${sign}${mantissa.toFixed(sciDecimals)}${times}${toSuperscript(exp)}${suffix}`;
  }

  // Standard decimal notation for |n| <= 3, preserving significant digits when exp < 0
  const stdDecimals = exp < 0 ? Math.max(decimals, -exp) : decimals;
  const formatted = absVal.toLocaleString('en-US', {
    minimumFractionDigits: stdDecimals,
    maximumFractionDigits: stdDecimals,
  });
  return `${sign}${formatted}${suffix}`;
}

/**
 * Compact formatter optimized for SVG tick labels & dense table cells.
 * Uses compact scientific notation (`a.bb×10ⁿ`) only when |n| > 3.
 */
export function formatSciCompact(
  value: number,
  decimals = 2,
  signed = false,
  unit?: string
): string {
  return formatSci(value, decimals, { signed, compact: true, unit });
}

/**
 * Renders text containing symbolic subscripts like `Δ_GW`, `σ_post`, `π_S=1`,
 * `Say_t`, `Do_t+4`, `M_up`, `e_S3`, `E_flow`, `u_it`, `v_it`, `X_it`, `Y_it`,
 * `r_it`, `S_t`, `μ_S`, `β_1`, `β_2`, `δ_1`, `δ_2`, `δ_3`, `σ_u`, `I_Shock`,
 * `VaR_α`, `C_it` as clean SVG <tspan> elements with proper baseline shifts.
 */
const MATH_TOKEN_REGEX =
  /(Δ_GW,it|Δ_GW|σ_post|σ_u|π_S=1|π_Crisis|z_disclosed|z_bio|Say_t|Do_t\+\d+|SayDo_it|Commitment_NLP,it|Reallocation_CapEx,i,t\+h|Disclosed_E,it|CO2e_it|Rev_it|e_S3|E_flow|M_up|VaR_α|r_it|S_t|μ_S|β_1|β_2|I_Shock|Y_it|X_it|v_it|u_it|δ_1|δ_2|δ_3|C_it)/g;

function splitToken(token: string): [string, string] {
  const idx = token.indexOf('_');
  if (idx === -1) return [token, ''];
  return [token.slice(0, idx), token.slice(idx + 1)];
}

export function renderSvgMath(text: string): React.ReactNode {
  const parts = text.split(MATH_TOKEN_REGEX);
  if (parts.length === 1) return text;

  return parts.map((part, idx) => {
    if (part.includes('_') && MATH_TOKEN_REGEX.test(part)) {
      MATH_TOKEN_REGEX.lastIndex = 0;
      const [base, sub] = splitToken(part);
      return (
        <React.Fragment key={idx}>
          {base}
          <tspan fontSize="72%" dy="2.2">
            {sub}
          </tspan>
          <tspan dy="-2.2">{'\u200B'}</tspan>
        </React.Fragment>
      );
    }
    MATH_TOKEN_REGEX.lastIndex = 0;
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function renderHtmlMath(text: string): React.ReactNode {
  const parts = text.split(MATH_TOKEN_REGEX);
  if (parts.length === 1) return text;

  return parts.map((part, idx) => {
    if (part.includes('_') && MATH_TOKEN_REGEX.test(part)) {
      MATH_TOKEN_REGEX.lastIndex = 0;
      const [base, sub] = splitToken(part);
      return (
        <React.Fragment key={idx}>
          {base}
          <sub className="text-[0.72em] leading-none">{sub}</sub>
        </React.Fragment>
      );
    }
    MATH_TOKEN_REGEX.lastIndex = 0;
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
