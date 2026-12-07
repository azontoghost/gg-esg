import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { renderHtmlMath } from '../lib/scientificFormat';

export type MethodTermId =
  | 'gw_wedge'
  | 'sigma_post'
  | 'eta_bc95'
  | 'splink_p'
  | 'leontief'
  | 'rubin_mi'
  | 'conley_se'
  | 'twoway_cluster'
  | 'say_do'
  | 'did_event';

const METHOD_GLOSSARY: Record<
  MethodTermId,
  { title: string; formula: string; explanation: string }
> = {
  gw_wedge: {
    title: 'Greenwashing Wedge (Δ_GW)',
    formula: 'Δ_GW = z_disclosed − z_bio',
    explanation:
      'Peer-standardized spread between self-disclosed environmental narrative and satellite-verified biophysical cleanliness. Positive values signal narrative outpacing physical emissions reductions.',
  },
  sigma_post: {
    title: 'Bayesian Opacity (σ_post)',
    formula: 'σ_post = SD[ln(CO₂e) | Data]',
    explanation:
      'Posterior standard deviation from Stage B hierarchical Student-t imputation (brms). Equals 0.00 for satellite-verified entities and rises with disclosure opacity in censored emerging markets.',
  },
  eta_bc95: {
    title: 'Eco-Social Efficiency (η BC95)',
    formula: 'η_it = exp(−u_it) ∈ (0, 1]',
    explanation:
      'Battese & Coelli (1995) truncated-normal stochastic frontier score measuring how close a firm operates to the joint revenue-carbon production envelope.',
  },
  splink_p: {
    title: 'Splink Linkage Probability (p)',
    formula: 'P(Match | Fellegi–Sunter w_k)',
    explanation:
      'Posterior probability that a Climate TRACE physical asset maps to a GLEIF Legal Entity Identifier via Jaro-Winkler name, jurisdiction, and Haversine coordinate matching.',
  },
  leontief: {
    title: 'Leontief Inverse & Contagion',
    formula: 'L = (I − A)⁻¹,  e_S3 = f′(L − I)',
    explanation:
      'Captures infinite-tier upstream supply-chain carbon cascades across GLORIA/EXIOBASE sectors, ranked via directed weighted PageRank centrality.',
  },
  rubin_mi: {
    title: 'Rubin’s Rules Multiple Imputation',
    formula: 'T = W + (1 + 1/M) B  (M = 20)',
    explanation:
      'Propagates Stage B Bayesian emissions uncertainty into Stage C regression standard errors by pooling within-draw variance (W) and between-draw variance (B) across M posterior draws.',
  },
  conley_se: {
    title: 'Conley (1999) Spatial HAC SE',
    formula: 'K(d_ij) = max(0, 1 − d_ij / 1500 km)',
    explanation:
      'Accounts for spatial cross-sectional correlation among corporate asset centroids located within a 1,500 km geodesic Bartlett kernel radius.',
  },
  twoway_cluster: {
    title: 'Two-Way Clustered SE (CGM 2011)',
    formula: 'V_AB = V_Sector + V_Country − V_Intersection',
    explanation:
      'Cameron-Gelbach-Miller (2011) multi-way cluster-robust covariance simultaneously permitting arbitrary correlation within MRIO sectors and parent jurisdictions.',
  },
  say_do: {
    title: 'High-Frequency Say-Do Gap',
    formula: 'Gap_it = Rhetoric_it − GreenCapEx_{i,t+k}',
    explanation:
      'Tracks whether forward-looking 10-K/20-F net-zero rhetoric translates into verifiable green capital expenditure reallocation 4 to 8 quarters ahead.',
  },
  did_event: {
    title: 'Staggered Event-Study DiD',
    formula: 'ATT(g, t) · Callaway–Sant’Anna / Sun–Abraham',
    explanation:
      'Interaction-weighted dynamic treatment effect tracing credit-spread repricing before and after exogenous carbon-pricing or regulatory audit shocks (normalized to t − 1).',
  },
};

interface MethodTooltipProps {
  term: MethodTermId;
  className?: string;
}

export const MethodTooltip: React.FC<MethodTooltipProps> = ({
  term,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const entry = METHOD_GLOSSARY[term];

  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onBlur={() => setOpen(false)}
        aria-label={`Explain ${entry.title}`}
        className="ml-1 text-[#7c7469] dark:text-[#7c7c88] hover:text-[#b91c1c] dark:hover:text-[#ef4444] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#b91c1c]"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className="absolute z-50 bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 p-3.5 rounded-[4px] bg-[#141312] dark:bg-[#1e1e23] text-[#f2f1ed] border border-[#3a3632] dark:border-[#34343e] shadow-xl text-left font-sans font-normal normal-case tracking-normal pointer-events-none"
        >
          <span className="block font-display text-xs font-semibold text-white">
            {renderHtmlMath(entry.title)}
          </span>
          <span className="block font-mono text-[10.5px] text-[#ef4444] mt-1 bg-black/30 px-2 py-1 rounded-[2px]">
            {renderHtmlMath(entry.formula)}
          </span>
          <span className="block text-[11px] text-[#d4d4dc] leading-relaxed mt-1.5">
            {entry.explanation}
          </span>
        </span>
      )}
    </span>
  );
};
