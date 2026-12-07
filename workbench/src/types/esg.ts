export type WorkspaceTab =
  | 'frameworks'
  | 'databank'
  | 'models'
  | 'pipeline'
  | 'validation';

export type ModelId =
  | 'wedge'
  | 'contagion'
  | 'tailrisk'
  | 'frontier'
  | 'saydo';

export type RegionGroup = 'Global North' | 'Global South';

export interface PhysicalAsset {
  assetId: string;
  assetName: string;
  assetType: string;
  countryIso2: string;
  lat: number;
  lon: number;
  ownershipShare: number;
  co2eTonnes: number;
  sentinelCh4AnomalyPpb: number;
  sentinelNo2MolM2: number;
  aqueductWaterStress: number; // 0 to 5
  splinkMatchProb: number;
  subsidiaryName: string;
  subsidiaryLei: string;
  rolledUpToParent: boolean;
}

export interface QuarterlySayDoPoint {
  quarter: string;
  rhetoricCommitment: number; // 0-100 NLP index
  greenCapexShare: number; // % of total CapEx
  greenPatents: number;
  regFineMillionUsd: number;
}

export interface FirmRecord {
  ultimateParentLei: string;
  ultimateParentName: string;
  ticker: string;
  parentCountryIso2: string;
  regionGroup: RegionGroup;
  mrioSector: string;
  mrioSectorIndex: number;
  marketCapDecile: number; // 1 to 10
  year: number;
  nAssets: number;
  avgMatchProb: number;
  rolledUpRatio: number;
  isImputed: boolean;
  verifiedCo2eTonnes: number | null;
  logCo2eFinal: number;
  logCo2ePostSd: number; // 0 if satellite-verified, >0 if Bayesian imputed
  revenueUsdM: number;
  totalAssetsUsdM: number;
  employees: number;
  disclosedEScore: number; // 0-100 self-disclosed / narrative score
  cdpScore: number | null; // 0-100 equivalent
  griDisclosureIndex: number | null; // 0-100
  sbtiAligned: boolean;
  proprietaryRatingAvg: number; // 0-100 opaque vendor mean
  proprietaryRaterDispersion: number; // std dev across MSCI/Sustainalytics/LSEG
  costOfDebtBps: number; // credit spread in bps
  tailRiskVarPct: number; // 95% left-tail VaR loss magnitude (%)
  regShockExposed: boolean;
  greenCapexPct: number;
  sayDoGapScore: number; // Rhetoric - CapEx normalized gap
  assets: PhysicalAsset[];
  quarterlySayDo: QuarterlySayDoPoint[];
}

export interface EnrichedFirmRecord extends FirmRecord {
  bioCarbonIntensity: number;
  logBioIntensity: number;
  zDisclosedE: number;
  zBioClean: number;
  gwWedge: number;
  scope3UpstreamIntensity: number;
  contagionWeight: number;
  estScope3Co2e: number;
  contagionAdjustedCo2e: number;
  ecoTechEff: number; // (0, 1] Battese-Coelli efficiency
  effQuartile: 1 | 2 | 3 | 4;
}

export interface MrioSectorSpec {
  id: string;
  code: string;
  name: string;
  shortName: string;
  directCo2eIntensity: number; // tCO2e per $1k output
}

export interface MrioResults {
  sectors: MrioSectorSpec[];
  leontiefL: number[][];
  upstreamM: number[][];
  embodiedFlow: number[][];
  scope3Intensity: number[];
  contagionWeight: number[];
  edges: Array<{
    from: number;
    to: number;
    weight: number;
  }>;
}

export type InferenceMode =
  | 'hc1'
  | 'twoway_cluster'
  | 'conley_spatial'
  | 'rubin_mi';

export interface RegressionCoefficient {
  term: string;
  label: string;
  beta: number;
  se: number;
  tStat: number;
  pValue: number;
  stars: string;
}

export interface RegressionResult {
  modelName: string;
  dependentVar: string;
  nObs: number;
  adjR2: number;
  weighted: boolean;
  fixedEffects: string;
  inferenceLabel?: string;
  miDraws?: number;
  coefficients: RegressionCoefficient[];
}

export interface EventStudyPoint {
  relPeriod: number; // -3 .. +3
  label: string;
  att: number;
  se: number;
  ciLow: number;
  ciHigh: number;
}

export interface StaggeredDiDResult {
  estimatorName: string;
  points: EventStudyPoint[];
  postAtt: number;
  postSe: number;
  preTrendPValue: number;
  treatedN: number;
  controlN: number;
}

export interface StructuralPath {
  id: string;
  tier: 1 | 2 | 3;
  chainIndices: number[];
  chainLabels: string[];
  embodiedIntensity: number; // tCO2e per $1k output
  shareOfTargetScope3Pct: number;
}

export interface PlaceboResult {
  observedBeta: number;
  nullMean: number;
  nullSd: number;
  pPerm: number;
  iterations: number;
  bins: Array<{ center: number; count: number; isExtreme: boolean }>;
}

export interface BacktestMetrics {
  cohort: string;
  annualReturnPct: number;
  sharpe: number;
  sortino: number;
  maxDrawdownPct: number;
  crisisHitRatePct: number;
}

export interface PortfolioHolding {
  lei: string;
  ticker: string;
  name: string;
  weightPct: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  note: string;
  createdAt: string;
  matchThreshold: number;
  useSplinkWeights: boolean;
  absorbSectorFe: boolean;
  inferenceMode: InferenceMode;
  betaWedge: number;
  seWedge: number;
  adjR2: number;
  nObs: number;
}

export interface ResearchStoryPreset {
  id: string;
  kicker: string;
  title: string;
  summary: string;
  targetTab: WorkspaceTab;
  targetModel?: ModelId;
  matchThreshold: number;
  shockSectorIdx?: number;
  shockPct?: number;
  secondShockIdx?: number;
  secondShockPct?: number;
  inferenceMode?: InferenceMode;
}

export interface SpecCurvePoint {
  id: string;
  beta: number;
  se: number;
  ciLow: number;
  ciHigh: number;
  pValue: number;
  nObs: number;
  cutoff: number;
  weighted: boolean;
  sectorFe: boolean;
  inferenceMode: InferenceMode;
}

export interface SpecCurveResult {
  points: SpecCurvePoint[];
  medianBeta: number;
  shareSignificantPct: number;
  sharePositivePct: number;
}

export interface Iv2slsResult {
  betaIv: number;
  seIv: number;
  pValueIv: number;
  betaOls: number;
  firstStageF: number;
  firstStageCoef: number;
  kleibergenPaapP: number;
  hausmanP: number;
  instrumentName: string;
  nObs: number;
}

export interface OsterBoundsResult {
  betaUncontrolled: number;
  r2Uncontrolled: number;
  betaControlled: number;
  r2Controlled: number;
  rMax: number;
  deltaForZero: number;
  betaStarDelta1: number;
  robustToOmittedBias: boolean;
}

export interface DoubleMlResult {
  thetaDml: number;
  seDml: number;
  tStatDml: number;
  pValueDml: number;
  folds: number;
  nuisanceR2Y: number;
  nuisanceR2D: number;
}

export interface PriorSensitivityRow {
  priorName: string;
  familySpec: string;
  meanPostSd: number;
  elpdLoo: number;
  ppcCoveragePct: number;
  stageCBeta: number;
  stageCSe: number;
}

export type AudienceMode = 'econometrician' | 'executive';

export interface PipelineParams {
  matchProbThreshold: number;
  brmsChains: number;
  brmsIter: number;
  brmsAdaptDelta: number;
  winsorLowerPct: number;
  winsorUpperPct: number;
  mrioPruneThreshold: number;
  yearStart: number;
  yearEnd: number;
}


