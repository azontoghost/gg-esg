import {
  FirmRecord,
  ModelId,
  MrioSectorSpec,
  PhysicalAsset,
  QuarterlySayDoPoint,
  RegionGroup,
} from '../types/esg';

export interface TheoreticalFrameworkSpec {
  id: ModelId;
  index: string;
  title: string;
  shortTitle: string;
  gap: string;
  novelTheory: string;
  mechanism: string;
  hypothesis: string;
  equation: string;
  primaryStage: string;
  packages: string[];
}

export const THEORETICAL_FRAMEWORKS: TheoreticalFrameworkSpec[] = [
  {
    id: 'wedge',
    index: '01',
    title: 'Biophysical "Ground-Truth" ESG & The Greenwashing Wedge',
    shortTitle: 'Greenwashing Wedge',
    gap: 'Traditional "E" scores rely on corporate self-disclosures, creating severe measurement error and rater disagreement across MSCI, Sustainalytics, and LSEG.',
    novelTheory:
      'Define a firm’s true environmental state as a latent biophysical variable observed via remote sensing, formalizing the Greenwashing Wedge (Δ_GW) as the standardized divergence between disclosed sustainability narratives and physically verified footprints.',
    mechanism:
      'Map firm-level physical assets (factories, mines, logistics hubs) via Splink 4 + GLEIF Level 2 roll-ups to satellite telemetry (Climate TRACE, Sentinel-5P CH₄/NO₂ plumes, thermal anomalies, WRI Aqueduct water stress).',
    hypothesis:
      'Markets misprice the Greenwashing Wedge until an exogenous regulatory or NGO audit shock forces convergence, triggering asymmetric downside tail risk.',
    equation: 'Δ_GW,it = z(Disclosed_E,it) − (−z(ln(CO2e_it · Rev_it⁻¹)))',
    primaryStage: 'Python (Splink/DuckDB) → Stata (reghdfe)',
    packages: ['duckdb', 'splink', 'rasterio', 'reghdfe'],
  },
  {
    id: 'contagion',
    index: '02',
    title: 'Supply-Chain ESG Contagion (Network Double Materiality)',
    shortTitle: 'MRIO Contagion',
    gap: 'Standard panel models treat firms as independent observations, ignoring Scope 3 supply-chain dependencies and shared institutional bottlenecks.',
    novelTheory:
      'Reframe ESG as a directed, weighted network process where a firm’s true exposure equals direct operations plus centrality-weighted ESG fragility of Tier-1 to Tier-3 upstream suppliers and downstream customers.',
    mechanism:
      'Invert sparse GLORIA / EXIOBASE 3 MRIO technical coefficient matrices L = (I − A)⁻¹ to extract upstream indirect flows M_up = L − I and compute directed PageRank contagion weights over embodied carbon graphs.',
    hypothesis:
      'ESG shocks propagate non-linearly across network bottlenecks, creating systemic ESG cascades that firm-level disclosure scores completely miss.',
    equation: 'e_S3 = fᵀ(I − A)⁻¹ − fᵀ ,   E_flow = diag(f) · M_up',
    primaryStage: 'R (Matrix, igraph)',
    packages: ['Matrix', 'igraph', 'spatialreg', 'fixest'],
  },
  {
    id: 'tailrisk',
    index: '03',
    title: 'State-Dependent Tail-Risk ESG (Convex Insurance Theory)',
    shortTitle: 'Tail-Risk Insurance',
    gap: 'Linear asset-pricing regressions (ESG-augmented Fama-French) yield mixed results because ESG does not generate constant linear alpha across market states.',
    novelTheory:
      'Model ESG as a state-dependent insurance contract with convex payoffs: high-ESG firms pay a modest compliance premium in tranquil regimes but outperform sharply during carbon-pricing, extreme weather, or labor shocks.',
    mechanism:
      'Estimate Markov-switching and local-projection models conditioned on macro-climate and regulatory uncertainty indices to isolate left-tail Value-at-Risk (VaR) and Expected Shortfall (ES) compression.',
    hypothesis:
      'ESG’s primary financial value is downside tail-risk compression during regime shifts rather than mean-return maximization in calm markets.',
    equation: 'VaR_α(r_it | S_t = Crisis) = μ_S + β_1 Δ_GW + β_2 (Δ_GW × I_Shock)',
    primaryStage: 'R (Markov / brms) → Stata (reghdfe)',
    packages: ['brms', 'Stan', 'fixest', 'reghdfe'],
  },
  {
    id: 'frontier',
    index: '04',
    title: 'ESG-Adjusted Stochastic Frontier & Cost-of-Capital Feedback',
    shortTitle: 'Stochastic Frontier',
    gap: 'Standard panel regressions cannot separate whether superior ESG drives profitability or whether profitable firms simply afford better ESG disclosures.',
    novelTheory:
      'Treat sustainability as a joint production technology producing desirable output (revenue/value added) alongside undesirable carbon output, subject to an endogenous cost-of-capital feedback loop.',
    mechanism:
      'Estimate firm-year Eco-Social Technical Efficiency via Battese-Coelli (1995) time-varying Stochastic Frontier Analysis (sfpanel) with Δ_GW, contagion, and Bayesian opacity in the inefficiency mean.',
    hypothesis:
      'Firms near the eco-social efficiency frontier unlock a self-reinforcing "greenium" (lower credit spreads), while laggards hit a non-linear refinancing cliff.',
    equation: 'ln(Y_it) = X_it β + v_it − u_it ,   u_it ~ N⁺(δ_1 Δ_GW + δ_2 C_it + δ_3 σ_post, σ_u²)',
    primaryStage: 'Stata (sfpanel, reghdfe)',
    packages: ['sfpanel', 'frontier', 'reghdfe', 'ivreghdfe'],
  },
  {
    id: 'saydo',
    index: '05',
    title: 'High-Frequency "Say-Do" Gap Theory (Dynamic NLP vs. CapEx)',
    shortTitle: 'Say-Do Gap',
    gap: 'Annual ESG ratings lag operational and capital-allocation reality by 12–18 months, masking broken climate commitments until long after capital is deployed.',
    novelTheory:
      'Construct a quarterly Say-Do Index measuring the dynamic spread between forward-looking rhetorical commitments (earnings calls, 10-K/20-F) and verifiable capital reallocation (green CapEx, green patents, fines).',
    mechanism:
      'Extract structured commitment vectors from quarterly corporate filings using open-weight LLMs (vLLM / transformers) and test 4–8 quarter forward predictability against actual balance-sheet reallocation.',
    hypothesis:
      'Persistent rhetorical inflation without 4–8 quarter CapEx follow-through predicts subsequent credit spread widening and regulatory enforcement.',
    equation: 'SayDo_it(h) = Commitment_NLP,it − θ · Reallocation_CapEx,i,t+h',
    primaryStage: 'Python (vLLM, transformers) → Stata (csdid)',
    packages: ['transformers', 'vLLM', 'econml', 'csdid'],
  },
];

export interface DataArchitectureLayer {
  layer: string;
  datasets: string;
  granularity: string;
  signal: string;
}

export const DATA_ARCHITECTURE_LAYERS: DataArchitectureLayer[] = [
  {
    layer: '1. Corporate Spine',
    datasets: 'GLEIF (LEI L1 & L2 trees), OpenCorporates, SEC EDGAR / ESEF, Stooq / WRDS-alt',
    granularity: 'Firm-year & parent-subsidiary',
    signal: 'Ultimate parent mapping, tickers, ISIN, NAICS/ISIC, balance-sheet financials',
  },
  {
    layer: '2. Biophysical "E"',
    datasets: 'Climate TRACE, Global Energy Monitor, Sentinel-5P (NO₂, CH₄), WRI Aqueduct, Global Forest Watch',
    granularity: 'Asset polygon / 1–10 km raster grid',
    signal: 'Satellite-verified emissions, local water stress, deforestation, Greenwashing Wedge',
  },
  {
    layer: '3. Supply-Chain Network',
    datasets: 'GLORIA / EXIOBASE 3 (MRIO tables), Open Supply Hub, UN Comtrade',
    granularity: 'Country-sector & facility-brand',
    signal: 'Scope 3 upstream/downstream footprints & directed PageRank contagion weights',
  },
  {
    layer: '4. "S", "G" & Say-Do NLP',
    datasets: 'GDELT (global news/protests), Violation Tracker / EU ETS, PatentsView / EPO, 10-K / 20-F Transcripts',
    granularity: 'Event-day / firm-quarter',
    signal: 'Labor/rights controversies, regulatory fines, green patents, quarterly Say-Do Gap',
  },
];

export const MRIO_SECTORS: MrioSectorSpec[] = [
  { id: 'power', code: 'D35', name: 'Power Generation & Utilities', shortName: 'Power', directCo2eIntensity: 1.85 },
  { id: 'metals', code: 'C24', name: 'Basic Metals & Steel', shortName: 'Metals', directCo2eIntensity: 1.42 },
  { id: 'cement', code: 'C23', name: 'Cement & Non-Metallic Minerals', shortName: 'Cement', directCo2eIntensity: 1.64 },
  { id: 'oilgas', code: 'B06', name: 'Oil, Gas & Refining', shortName: 'Oil & Gas', directCo2eIntensity: 1.28 },
  { id: 'chem', code: 'C20', name: 'Chemicals & Fertilizers', shortName: 'Chemicals', directCo2eIntensity: 0.94 },
  { id: 'auto', code: 'C29', name: 'Automotive & Heavy Machinery', shortName: 'Auto & Mach', directCo2eIntensity: 0.24 },
  { id: 'logistics', code: 'H50', name: 'Maritime, Aviation & Logistics', shortName: 'Logistics', directCo2eIntensity: 0.88 },
  { id: 'tech', code: 'C26', name: 'Electronics & Cloud Infrastructure', shortName: 'Electronics', directCo2eIntensity: 0.14 },
];

// Technical coefficient matrix A (row i supplies to column j; column sums < 0.72 for productive Leontief stability)
export const MRIO_A_MATRIX: number[][] = [
  // Power  Metals Cement OilGas Chem   Auto   Logist Tech
  [0.08, 0.16, 0.14, 0.09, 0.13, 0.07, 0.06, 0.12], // Power supplies everyone
  [0.03, 0.14, 0.05, 0.04, 0.03, 0.22, 0.06, 0.09], // Basic Metals -> Auto, Electronics, Metals
  [0.02, 0.03, 0.09, 0.02, 0.02, 0.03, 0.02, 0.02], // Cement -> Construction/industrial
  [0.19, 0.08, 0.12, 0.15, 0.24, 0.04, 0.26, 0.03], // Oil & Gas -> Logistics, Chemicals, Power
  [0.02, 0.06, 0.05, 0.07, 0.16, 0.09, 0.03, 0.11], // Chemicals -> Electronics, Auto, Chem
  [0.03, 0.04, 0.04, 0.05, 0.03, 0.15, 0.09, 0.04], // Auto & Machinery -> Logistics, Auto
  [0.04, 0.08, 0.09, 0.07, 0.08, 0.09, 0.11, 0.07], // Logistics -> All industrial chains
  [0.03, 0.02, 0.01, 0.02, 0.03, 0.08, 0.05, 0.16], // Electronics -> Auto, Tech
];

// Seeded deterministic PRNG (Mulberry32) so panel metrics are 100% reproducible across sessions
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNorm(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

interface FirmSeedSpec {
  name: string;
  ticker: string;
  country: string;
  region: RegionGroup;
  sectorIdx: number;
  baseLat: number;
  baseLon: number;
  revUsdM: number;
  archetype: 'leader' | 'greenwasher' | 'laggard' | 'opaque';
}

const FIRM_SEEDS: FirmSeedSpec[] = [
  // Power Generation (0)
  { name: 'Nordic Hydro & Grid ASA', ticker: 'NHGR', country: 'SE', region: 'Global North', sectorIdx: 0, baseLat: 59.3, baseLon: 18.0, revUsdM: 18400, archetype: 'leader' },
  { name: 'RheinEnergie Verbund AG', ticker: 'REVA', country: 'DE', region: 'Global North', sectorIdx: 0, baseLat: 50.9, baseLon: 6.9, revUsdM: 34200, archetype: 'greenwasher' },
  { name: 'Midwest Basin Power Corp', ticker: 'MBPC', country: 'US', region: 'Global North', sectorIdx: 0, baseLat: 39.8, baseLon: -86.1, revUsdM: 28900, archetype: 'greenwasher' },
  { name: 'Iberia Solar & Thermal SA', ticker: 'ISTS', country: 'FR', region: 'Global North', sectorIdx: 0, baseLat: 48.8, baseLon: 2.3, revUsdM: 41600, archetype: 'leader' },
  { name: 'Deccan Thermal Utilities Ltd', ticker: 'DTUL', country: 'IN', region: 'Global South', sectorIdx: 0, baseLat: 19.0, baseLon: 72.8, revUsdM: 14200, archetype: 'opaque' },
  { name: 'Huadong Power Holdings Ltd', ticker: 'HDPH', country: 'CN', region: 'Global South', sectorIdx: 0, baseLat: 31.2, baseLon: 121.4, revUsdM: 52100, archetype: 'laggard' },
  { name: 'Highveld Generation SOC', ticker: 'HVGS', country: 'ZA', region: 'Global South', sectorIdx: 0, baseLat: -26.2, baseLon: 28.0, revUsdM: 11800, archetype: 'opaque' },
  { name: 'Sul America Energia SA', ticker: 'SAEN', country: 'BR', region: 'Global South', sectorIdx: 0, baseLat: -23.5, baseLon: -46.6, revUsdM: 16500, archetype: 'leader' },

  // Basic Metals & Steel (1)
  { name: 'Scandia Green Steel AB', ticker: 'SGST', country: 'SE', region: 'Global North', sectorIdx: 1, baseLat: 65.5, baseLon: 22.1, revUsdM: 12900, archetype: 'leader' },
  { name: 'Ruhr Stahlwerke GmbH', ticker: 'RSWG', country: 'DE', region: 'Global North', sectorIdx: 1, baseLat: 51.4, baseLon: 7.0, revUsdM: 29400, archetype: 'greenwasher' },
  { name: 'Nippon Alloy & Foundry KK', ticker: 'NAFK', country: 'JP', region: 'Global North', sectorIdx: 1, baseLat: 35.6, baseLon: 139.7, revUsdM: 44800, archetype: 'leader' },
  { name: 'Great Lakes Smelting Inc', ticker: 'GLSI', country: 'US', region: 'Global North', sectorIdx: 1, baseLat: 41.5, baseLon: -81.7, revUsdM: 21300, archetype: 'greenwasher' },
  { name: 'Pilbara Iron & Bauxite Ltd', ticker: 'PIBL', country: 'AU', region: 'Global North', sectorIdx: 1, baseLat: -22.7, baseLon: 117.8, revUsdM: 37600, archetype: 'laggard' },
  { name: 'Hebei Integrated Steel Co', ticker: 'HISC', country: 'CN', region: 'Global South', sectorIdx: 1, baseLat: 38.0, baseLon: 114.5, revUsdM: 48200, archetype: 'laggard' },
  { name: 'Jharkhand Ferroalloys Ltd', ticker: 'JFAL', country: 'IN', region: 'Global South', sectorIdx: 1, baseLat: 22.8, baseLon: 86.2, revUsdM: 15900, archetype: 'opaque' },
  { name: 'Minas Gerais Ore Corp', ticker: 'MGOC', country: 'BR', region: 'Global South', sectorIdx: 1, baseLat: -19.9, baseLon: -43.9, revUsdM: 26700, archetype: 'greenwasher' },

  // Cement & Minerals (2)
  { name: 'Helvetia Clinker & Materials AG', ticker: 'HCMA', country: 'CH', region: 'Global North', sectorIdx: 2, baseLat: 47.3, baseLon: 8.5, revUsdM: 25400, archetype: 'greenwasher' },
  { name: 'Bavaria Aggregate Works AG', ticker: 'BAWA', country: 'DE', region: 'Global North', sectorIdx: 2, baseLat: 49.4, baseLon: 8.7, revUsdM: 19800, archetype: 'leader' },
  { name: 'Laurentian Cement Group', ticker: 'LCGR', country: 'CA', region: 'Global North', sectorIdx: 2, baseLat: 45.5, baseLon: -73.5, revUsdM: 11200, archetype: 'leader' },
  { name: 'Sunbelt Quarries & Lime Inc', ticker: 'SQLI', country: 'US', region: 'Global North', sectorIdx: 2, baseLat: 32.7, baseLon: -96.8, revUsdM: 14600, archetype: 'laggard' },
  { name: 'Monterrey Cementos SA', ticker: 'MCSA', country: 'MX', region: 'Global South', sectorIdx: 2, baseLat: 25.6, baseLon: -100.3, revUsdM: 17100, archetype: 'greenwasher' },
  { name: 'Nusantara Semen Tbk', ticker: 'NSTK', country: 'ID', region: 'Global South', sectorIdx: 2, baseLat: -6.2, baseLon: 106.8, revUsdM: 8400, archetype: 'opaque' },
  { name: 'Anhui Kiln Materials Group', ticker: 'AKMG', country: 'CN', region: 'Global South', sectorIdx: 2, baseLat: 31.8, baseLon: 117.2, revUsdM: 22900, archetype: 'laggard' },
  { name: 'Rajasthan Portland Ltd', ticker: 'RPLD', country: 'IN', region: 'Global South', sectorIdx: 2, baseLat: 26.9, baseLon: 75.7, revUsdM: 9600, archetype: 'opaque' },

  // Oil, Gas & Refining (3)
  { name: 'North Sea Hydrocarbons PLC', ticker: 'NSHP', country: 'GB', region: 'Global North', sectorIdx: 3, baseLat: 57.1, baseLon: -2.1, revUsdM: 142000, archetype: 'greenwasher' },
  { name: 'Permian Integrated Energy Corp', ticker: 'PIEC', country: 'US', region: 'Global North', sectorIdx: 3, baseLat: 31.9, baseLon: -102.1, revUsdM: 168000, archetype: 'greenwasher' },
  { name: 'Rotterdam Refining NV', ticker: 'RRNV', country: 'NL', region: 'Global North', sectorIdx: 3, baseLat: 51.9, baseLon: 4.4, revUsdM: 118000, archetype: 'greenwasher' },
  { name: 'Alberta Bitumen & Pipeline Ltd', ticker: 'ABPL', country: 'CA', region: 'Global North', sectorIdx: 3, baseLat: 56.7, baseLon: -111.3, revUsdM: 54000, archetype: 'laggard' },
  { name: 'Arabian Gulf Petrochem SJSC', ticker: 'AGPS', country: 'SA', region: 'Global South', sectorIdx: 3, baseLat: 26.3, baseLon: 50.1, revUsdM: 194000, archetype: 'laggard' },
  { name: 'Santos Basin Offshore SA', ticker: 'SBOS', country: 'BR', region: 'Global South', sectorIdx: 3, baseLat: -22.9, baseLon: -43.1, revUsdM: 88500, archetype: 'greenwasher' },
  { name: 'Kalimantan Upstream Energi', ticker: 'KUEI', country: 'ID', region: 'Global South', sectorIdx: 3, baseLat: -1.2, baseLon: 116.8, revUsdM: 31200, archetype: 'opaque' },
  { name: 'Veracruz Refining Holdings', ticker: 'VRHD', country: 'MX', region: 'Global South', sectorIdx: 3, baseLat: 19.1, baseLon: -96.1, revUsdM: 46800, archetype: 'opaque' },

  // Chemicals & Fertilizers (4)
  { name: 'Ludwigshafen Synthetics SE', ticker: 'LSYN', country: 'DE', region: 'Global North', sectorIdx: 4, baseLat: 49.4, baseLon: 8.4, revUsdM: 68400, archetype: 'leader' },
  { name: 'Basel Specialty Polymers AG', ticker: 'BSPA', country: 'CH', region: 'Global North', sectorIdx: 4, baseLat: 47.5, baseLon: 7.5, revUsdM: 31800, archetype: 'leader' },
  { name: 'Gulf Coast Olefins Inc', ticker: 'GCOI', country: 'US', region: 'Global North', sectorIdx: 4, baseLat: 29.7, baseLon: -95.0, revUsdM: 42500, archetype: 'greenwasher' },
  { name: 'Antwerp Ammonia & Nitrogen NV', ticker: 'AANN', country: 'NL', region: 'Global North', sectorIdx: 4, baseLat: 51.2, baseLon: 4.4, revUsdM: 19200, archetype: 'greenwasher' },
  { name: 'Ulsan Petrochemical Corp', ticker: 'UPCC', country: 'KR', region: 'Global North', sectorIdx: 4, baseLat: 35.5, baseLon: 129.3, revUsdM: 36100, archetype: 'laggard' },
  { name: 'Jubail Basic Chemicals Co', ticker: 'JBCC', country: 'SA', region: 'Global South', sectorIdx: 4, baseLat: 27.0, baseLon: 49.6, revUsdM: 44700, archetype: 'laggard' },
  { name: 'Gujarat Agro-Chem Industries', ticker: 'GACI', country: 'IN', region: 'Global South', sectorIdx: 4, baseLat: 22.3, baseLon: 73.1, revUsdM: 13400, archetype: 'opaque' },
  { name: 'Secunda Coal-to-Liquids Ltd', ticker: 'SCTL', country: 'ZA', region: 'Global South', sectorIdx: 4, baseLat: -26.5, baseLon: 29.2, revUsdM: 18900, archetype: 'laggard' },

  // Automotive & Heavy Machinery (5)
  { name: 'Stuttgart Mobility Systems AG', ticker: 'SMSA', country: 'DE', region: 'Global North', sectorIdx: 5, baseLat: 48.7, baseLon: 9.1, revUsdM: 152000, archetype: 'greenwasher' },
  { name: 'Aichi Precision Motors KK', ticker: 'APMK', country: 'JP', region: 'Global North', sectorIdx: 5, baseLat: 35.1, baseLon: 137.1, revUsdM: 214000, archetype: 'leader' },
  { name: 'Gothenburg Electric Transport AB', ticker: 'GETA', country: 'SE', region: 'Global North', sectorIdx: 5, baseLat: 57.7, baseLon: 11.9, revUsdM: 46200, archetype: 'leader' },
  { name: 'Detroit Heavy Powertrain Corp', ticker: 'DHPC', country: 'US', region: 'Global North', sectorIdx: 5, baseLat: 42.3, baseLon: -83.0, revUsdM: 138000, archetype: 'greenwasher' },
  { name: 'Incheon Robotics & Drives Co', ticker: 'IRDC', country: 'KR', region: 'Global North', sectorIdx: 5, baseLat: 37.4, baseLon: 126.7, revUsdM: 84500, archetype: 'leader' },
  { name: 'Shenzhen Battery & EV Group', ticker: 'SBEV', country: 'CN', region: 'Global South', sectorIdx: 5, baseLat: 22.5, baseLon: 114.0, revUsdM: 96400, archetype: 'leader' },
  { name: 'Pune Commercial Vehicles Ltd', ticker: 'PCVL', country: 'IN', region: 'Global South', sectorIdx: 5, baseLat: 18.5, baseLon: 73.8, revUsdM: 28700, archetype: 'opaque' },
  { name: 'Puebla Assembly & Parts SA', ticker: 'PAPS', country: 'MX', region: 'Global South', sectorIdx: 5, baseLat: 19.0, baseLon: -98.2, revUsdM: 17300, archetype: 'opaque' },

  // Maritime, Aviation & Logistics (6)
  { name: 'Copenhagen Container Line A/S', ticker: 'CCLA', country: 'NL', region: 'Global North', sectorIdx: 6, baseLat: 52.3, baseLon: 4.9, revUsdM: 56200, archetype: 'leader' },
  { name: 'Marseille Maritime Freight SA', ticker: 'MMFS', country: 'FR', region: 'Global North', sectorIdx: 6, baseLat: 43.3, baseLon: 5.3, revUsdM: 47800, archetype: 'greenwasher' },
  { name: 'Thames Global Aviation PLC', ticker: 'TGAP', country: 'GB', region: 'Global North', sectorIdx: 6, baseLat: 51.4, baseLon: -0.4, revUsdM: 34900, archetype: 'greenwasher' },
  { name: 'Memphis Express Air Cargo Inc', ticker: 'MEAC', country: 'US', region: 'Global North', sectorIdx: 6, baseLat: 35.1, baseLon: -90.0, revUsdM: 87400, archetype: 'laggard' },
  { name: 'Busan Bulk Shipping Corp', ticker: 'BBSC', country: 'KR', region: 'Global North', sectorIdx: 6, baseLat: 35.1, baseLon: 129.0, revUsdM: 22600, archetype: 'laggard' },
  { name: 'Shanghai Ocean Carriers Ltd', ticker: 'SOCL', country: 'CN', region: 'Global South', sectorIdx: 6, baseLat: 31.2, baseLon: 121.5, revUsdM: 61500, archetype: 'laggard' },
  { name: 'Durban Port & Rail Logistics', ticker: 'DPRL', country: 'ZA', region: 'Global South', sectorIdx: 6, baseLat: -29.8, baseLon: 31.0, revUsdM: 9800, archetype: 'opaque' },
  { name: 'Jakarta Interisland Shipping', ticker: 'JISH', country: 'ID', region: 'Global South', sectorIdx: 6, baseLat: -6.1, baseLon: 106.8, revUsdM: 7200, archetype: 'opaque' },

  // Electronics & Cloud Infrastructure (7)
  { name: 'Eindhoven Lithography Systems NV', ticker: 'ELSN', country: 'NL', region: 'Global North', sectorIdx: 7, baseLat: 51.4, baseLon: 5.4, revUsdM: 31200, archetype: 'leader' },
  { name: 'Pacific Cloud & Silicon Corp', ticker: 'PCSC', country: 'US', region: 'Global North', sectorIdx: 7, baseLat: 37.3, baseLon: -122.0, revUsdM: 184000, archetype: 'greenwasher' },
  { name: 'Osaka Photonic Devices KK', ticker: 'OPDK', country: 'JP', region: 'Global North', sectorIdx: 7, baseLat: 34.6, baseLon: 135.5, revUsdM: 49200, archetype: 'leader' },
  { name: 'Suwon Semiconductor Foundry', ticker: 'SSFD', country: 'KR', region: 'Global North', sectorIdx: 7, baseLat: 37.2, baseLon: 127.0, revUsdM: 162000, archetype: 'greenwasher' },
  { name: 'Munich Industrial Sensors AG', ticker: 'MISA', country: 'DE', region: 'Global North', sectorIdx: 7, baseLat: 48.1, baseLon: 11.5, revUsdM: 58400, archetype: 'leader' },
  { name: 'Suzhou Microelectronics Group', ticker: 'SMGR', country: 'CN', region: 'Global South', sectorIdx: 7, baseLat: 31.3, baseLon: 120.6, revUsdM: 43200, archetype: 'laggard' },
  { name: 'Bengaluru Cloud & Silicon Ltd', ticker: 'BCSL', country: 'IN', region: 'Global South', sectorIdx: 7, baseLat: 12.9, baseLon: 77.5, revUsdM: 19600, archetype: 'opaque' },
  { name: 'Campinas Hardware Assembly SA', ticker: 'CHAS', country: 'BR', region: 'Global South', sectorIdx: 7, baseLat: -22.9, baseLon: -47.0, revUsdM: 11400, archetype: 'opaque' },
];

const ASSET_TYPES_BY_SECTOR: string[][] = [
  ['CCGT Power Plant', 'Coal Thermal Unit', 'Grid Substation', 'Hydro Turbine Station'],
  ['Blast Furnace Mill', 'Electric Arc Smelter', 'Iron Ore Concentrator', 'Rolling Mill'],
  ['Dry-Process Kiln', 'Limestone Quarry', 'Clinker Grinding Plant', 'Aggregate Terminal'],
  ['Hydrocracking Refinery', 'Offshore Platform', 'LNG Liquefaction Train', 'Tank Farm Hub'],
  ['Steam Cracker Complex', 'Haber-Bosch Ammonia Unit', 'Polymer Synthesis Plant', 'Chlor-Alkali Facility'],
  ['Body-in-White Foundry', 'Battery Pack Gigafactory', 'Powertrain Assembly', 'Stamping Works'],
  ['Deepwater Container Hub', 'LNG Bunkering Terminal', 'Air Freight Sort Center', 'Intermodal Rail Yard'],
  ['300mm Wafer Fab', 'Hyperscale Data Center', 'OSAT Packaging Plant', 'Cleanroom Assembly'],
];

const QUARTERS = [
  '2022Q1', '2022Q2', '2022Q3', '2022Q4',
  '2023Q1', '2023Q2', '2023Q3', '2023Q4',
  '2024Q1', '2024Q2', '2024Q3', '2024Q4',
  '2025Q1', '2025Q2', '2025Q3', '2025Q4',
];

function makeLei(country: string, idx: number, suffix = '00'): string {
  const prefix = `${(5493 + idx * 17) % 9000 + 1000}`;
  const mid = `${country}${(idx * 7919 + 104729).toString(36).toUpperCase().padStart(10, '0').slice(0, 10)}`;
  const check = `${((idx * 37 + 11) % 89) + 10}`;
  return `${prefix}${mid}${suffix}${check}`.slice(0, 20);
}

function buildDataset(): FirmRecord[] {
  const rng = createRng(42);
  const sectorIntensities = MRIO_SECTORS.map((s) => s.directCo2eIntensity);

  return FIRM_SEEDS.map((seed, idx) => {
    const parentLei = makeLei(seed.country, idx + 1, '00');
    const sector = MRIO_SECTORS[seed.sectorIdx];
    const baseSectorIntensity = sectorIntensities[seed.sectorIdx];

    // Right-censored missingness in Global South / opaque firms
    const isImputed =
      seed.archetype === 'opaque' ||
      (seed.region === 'Global South' && rng() < 0.22);

    // Physical intensity multiplier relative to sector peer mean
    let intensityMult = 1.0;
    if (seed.archetype === 'leader') intensityMult = 0.42 + rng() * 0.28;
    else if (seed.archetype === 'greenwasher') intensityMult = 1.48 + rng() * 0.65;
    else if (seed.archetype === 'laggard') intensityMult = 1.35 + rng() * 0.55;
    else intensityMult = 1.15 + rng() * 0.5;

    // Total verified/latent CO2e (tonnes/yr): revUsdM * 1000 ($k) * tCO2e/$k * mult
    const trueCo2eTonnes =
      seed.revUsdM * 1000 * baseSectorIntensity * intensityMult * (0.88 + rng() * 0.24);

    // Build physical assets whose ownership-weighted emissions sum EXACTLY to trueCo2eTonnes (conservation invariant!)
    const nAssets = isImputed ? Math.max(1, Math.floor(1 + rng() * 2)) : Math.floor(4 + rng() * 6);
    const rawWeights = Array.from({ length: nAssets }, () => 0.35 + rng());
    const sumW = rawWeights.reduce((a, b) => a + b, 0);
    const assetTypes = ASSET_TYPES_BY_SECTOR[seed.sectorIdx];

    const assets: PhysicalAsset[] = rawWeights.map((w, aIdx) => {
      const share = Number((0.55 + rng() * 0.45).toFixed(2));
      const ownershipShare = aIdx === 0 ? 1.0 : share;
      const weightedTarget = (w / sumW) * trueCo2eTonnes;
      const rawAssetCo2e = weightedTarget / ownershipShare;
      const rolledUp = aIdx > 0 || rng() > 0.2;
      const subName = rolledUp
        ? `${seed.name.split(' ')[0]} ${assetTypes[aIdx % assetTypes.length].split(' ')[0]} Operating Sub ${aIdx + 1}`
        : seed.name;
      const subLei = rolledUp ? makeLei(seed.country, idx * 10 + aIdx + 100, '91') : parentLei;

      // Splink match probability: slightly lower in Global South / opaque entities
      const baseProb =
        seed.region === 'Global North'
          ? 0.89 + rng() * 0.1
          : 0.79 + rng() * 0.17;

      return {
        assetId: `CT-${sector.code}-${String(idx + 1).padStart(2, '0')}-${String(aIdx + 1).padStart(2, '0')}`,
        assetName: `${seed.name.split(' ')[0]} ${assetTypes[aIdx % assetTypes.length]} #${aIdx + 1}`,
        assetType: assetTypes[aIdx % assetTypes.length],
        countryIso2: seed.country,
        lat: Number((seed.baseLat + (rng() - 0.5) * 4.2).toFixed(4)),
        lon: Number((seed.baseLon + (rng() - 0.5) * 5.4).toFixed(4)),
        ownershipShare,
        co2eTonnes: rawAssetCo2e,
        sentinelCh4AnomalyPpb: Number(
          (
            (seed.sectorIdx === 3 || seed.sectorIdx === 0 ? 28 : 8) *
            intensityMult *
            (0.7 + rng() * 0.6)
          ).toFixed(1)
        ),
        sentinelNo2MolM2: Number(
          (
            (0.65 + baseSectorIntensity * 0.45) *
            intensityMult *
            (0.75 + rng() * 0.5) *
            1e-4
          ).toExponential(2)
        ),
        aqueductWaterStress: Number((1.1 + rng() * 3.7).toFixed(2)),
        splinkMatchProb: Number(Math.min(0.996, baseProb).toFixed(3)),
        subsidiaryName: subName,
        subsidiaryLei: subLei,
        rolledUpToParent: rolledUp,
      };
    });

    const verifiedSum = assets.reduce((acc, a) => acc + a.co2eTonnes * a.ownershipShare, 0);
    const avgMatchProb = Number(
      (assets.reduce((acc, a) => acc + a.splinkMatchProb, 0) / assets.length).toFixed(3)
    );
    const rolledUpRatio = Number(
      (assets.filter((a) => a.rolledUpToParent).length / assets.length).toFixed(2)
    );

    const logCo2eFinal = Math.log(Math.max(1, verifiedSum));
    const logCo2ePostSd = isImputed
      ? Number((0.28 + rng() * 0.44).toFixed(3))
      : 0.0;

    // Disclosed E-score: greenwashers inflate self-disclosures despite dirty footprints!
    let disclosedEScore = 62;
    if (seed.archetype === 'leader') disclosedEScore = 74 + rng() * 18;
    else if (seed.archetype === 'greenwasher') disclosedEScore = 79 + rng() * 16;
    else if (seed.archetype === 'laggard') disclosedEScore = 36 + rng() * 20;
    else disclosedEScore = 42 + rng() * 22;

    // Proprietary vendor ratings (noisy, correlated with disclosed rhetoric, high rater dispersion)
    const proprietaryRatingAvg = Number(
      Math.min(96, Math.max(18, disclosedEScore * 0.82 + (100 - intensityMult * 22) * 0.18 + randNorm(rng) * 7)).toFixed(1)
    );
    const proprietaryRaterDispersion = Number(
      (
        (seed.archetype === 'greenwasher' ? 19.5 : seed.archetype === 'opaque' ? 22.0 : 11.5) +
        rng() * 7.5
      ).toFixed(1)
    );

    const cdpScore =
      seed.archetype === 'opaque' && rng() < 0.65
        ? null
        : Number(Math.min(98, Math.max(20, disclosedEScore * 0.78 + (1 / intensityMult) * 14 + randNorm(rng) * 6)).toFixed(1));
    const griDisclosureIndex =
      seed.archetype === 'opaque' && rng() < 0.55
        ? null
        : Number(Math.min(99, Math.max(22, disclosedEScore * 0.88 + randNorm(rng) * 5)).toFixed(1));
    const sbtiAligned =
      seed.archetype === 'leader'
        ? rng() < 0.88
        : seed.archetype === 'greenwasher'
          ? rng() < 0.72
          : rng() < 0.18;

    const totalAssetsUsdM = Math.round(seed.revUsdM * (1.25 + rng() * 1.15));
    const employees = Math.round((seed.revUsdM / (0.28 + rng() * 0.35)) * 10);
    const marketCapDecile = Math.min(
      10,
      Math.max(1, Math.round(Math.log10(seed.revUsdM / 4500) * 5.2 + (seed.region === 'Global North' ? 2.2 : 0.8)))
    );

    // Exogenous audit/regulatory shock exposure (e.g., EU ETS Phase 4 / CBAM / methane audit)
    const regShockExposed =
      seed.sectorIdx <= 4 ? rng() < 0.52 : rng() < 0.38;

    // Realistic Greenwashing Wedge proxy for DGP of cost of debt & tail risk
    const wedgeProxy =
      seed.archetype === 'greenwasher'
        ? 1.65 + rng() * 0.9
        : seed.archetype === 'leader'
          ? -1.15 - rng() * 0.6
          : seed.archetype === 'laggard'
            ? 0.25 + rng() * 0.55
            : 0.45 + rng() * 0.65;

    // Cost of debt (bps): increases with wedge, Bayesian opacity, sector carbon risk, decreases with size
    const costOfDebtBps = Number(
      Math.max(
        58,
        132 +
          26.5 * wedgeProxy +
          78.0 * logCo2ePostSd +
          22.0 * baseSectorIntensity -
          9.5 * Math.log(seed.revUsdM / 10000) +
          randNorm(rng) * 14
      ).toFixed(1)
    );

    // 95% Left-Tail VaR (%): asymmetric jump when regShockExposed AND high wedge
    const tailRiskVarPct = Number(
      Math.max(
        2.1,
        4.6 +
          0.95 * Math.max(-1.2, wedgeProxy) +
          (regShockExposed ? 2.45 * Math.max(0, wedgeProxy + 0.4) : 0) +
          2.1 * logCo2ePostSd +
          0.65 * baseSectorIntensity +
          randNorm(rng) * 0.55
      ).toFixed(2)
    );

    // Quarterly Say-Do series (2022Q1 - 2025Q4)
    const baseRhetoric =
      seed.archetype === 'greenwasher'
        ? 76
        : seed.archetype === 'leader'
          ? 70
          : seed.archetype === 'laggard'
            ? 38
            : 44;
    const baseCapex =
      seed.archetype === 'leader'
        ? 29
        : seed.archetype === 'greenwasher'
          ? 7.5
          : seed.archetype === 'laggard'
            ? 5.5
            : 9.0;

    const quarterlySayDo: QuarterlySayDoPoint[] = QUARTERS.map((q, qIdx) => {
      const trend = qIdx / 15;
      const rhetoric = Math.min(
        98,
        Math.max(
          15,
          baseRhetoric +
            (seed.archetype === 'greenwasher' ? 14 * trend : 8 * trend) +
            randNorm(rng) * 3.2
        )
      );
      // Leaders convert rhetoric to CapEx 4-6 quarters later; greenwashers stall
      const capex = Math.min(
        62,
        Math.max(
          1.2,
          baseCapex +
            (seed.archetype === 'leader'
              ? 16 * Math.max(0, (qIdx - 3) / 12)
              : seed.archetype === 'greenwasher'
                ? 1.8 * trend
                : 3.5 * trend) +
            randNorm(rng) * 1.4
        )
      );
      const greenPatents = Math.max(
        0,
        Math.round(
          (seed.archetype === 'leader' ? 14 : seed.archetype === 'greenwasher' ? 3 : 2) *
            (0.6 + rng() * 0.9)
        )
      );
      const regFine =
        seed.archetype === 'greenwasher' && qIdx >= 10 && rng() < 0.35
          ? Number((18 + rng() * 95).toFixed(1))
          : seed.archetype === 'laggard' && rng() < 0.22
            ? Number((12 + rng() * 60).toFixed(1))
            : 0;

      return {
        quarter: q,
        rhetoricCommitment: Number(rhetoric.toFixed(1)),
        greenCapexShare: Number(capex.toFixed(1)),
        greenPatents,
        regFineMillionUsd: regFine,
      };
    });

    const latestQ = quarterlySayDo[quarterlySayDo.length - 1];
    const greenCapexPct = latestQ.greenCapexShare;
    const sayDoGapScore = Number(
      (latestQ.rhetoricCommitment - latestQ.greenCapexShare * 2.1).toFixed(1)
    );

    return {
      ultimateParentLei: parentLei,
      ultimateParentName: seed.name,
      ticker: seed.ticker,
      parentCountryIso2: seed.country,
      regionGroup: seed.region,
      mrioSector: sector.name,
      mrioSectorIndex: seed.sectorIdx,
      marketCapDecile,
      year: 2025,
      nAssets: assets.length,
      avgMatchProb,
      rolledUpRatio,
      isImputed,
      verifiedCo2eTonnes: isImputed ? null : verifiedSum,
      logCo2eFinal: Number(logCo2eFinal.toFixed(4)),
      logCo2ePostSd,
      revenueUsdM: seed.revUsdM,
      totalAssetsUsdM,
      employees,
      disclosedEScore: Number(disclosedEScore.toFixed(1)),
      cdpScore,
      griDisclosureIndex,
      sbtiAligned,
      proprietaryRatingAvg,
      proprietaryRaterDispersion,
      costOfDebtBps,
      tailRiskVarPct,
      regShockExposed,
      greenCapexPct,
      sayDoGapScore,
      assets,
      quarterlySayDo,
    };
  });
}

export const RAW_GG_ESG_PANEL: FirmRecord[] = buildDataset();
