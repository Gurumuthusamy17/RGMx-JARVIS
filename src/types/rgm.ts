export type StateFilter = 'Telangana';
export type CategoryFilter = 'Sparkling';
export type PackTypeFilter = 'All' | 'PET 750.00ML' | 'PET 2.25L';
export type BrandGroup = 'ALL' | 'CFL' | 'TS';
export type TabId = 'assistant' | 'simulator';

export interface GlobalFilters {
  state: StateFilter;
  category: CategoryFilter;
  packType: PackTypeFilter;
}

export type PackFormat = 'PET 750.00ML' | 'PET 2.25L';
export type AgreementLevel = 'High' | 'Medium' | 'Low';
export type ReadinessStatus = 'Ready' | 'Survey-led';

export interface AppBootstrapConfig {
  appName: string;
  subtitle: string;
  stageBadge: string;
  bottlerLabel: string;
  dataAsOf: string;
  footerDisclaimer: string;
  states: StateFilter[];
  categories: CategoryFilter[];
  packTypes: PackTypeFilter[];
  geographyMeta: Record<
    StateFilter,
    {
      country: string;
      region: string;
      sampleCities: string[];
      surveyRespondents: number;
    }
  >;
  channels: string[];
}

export interface SwitchingRow {
  competitorPct: number;
  ownSkusPct: number;
  leavesCategoryPct: number;
  mainOwnSku: string;
}

export interface SourceOfVolumeItem {
  label: string;
  pct: number;
  volumeLakh: number;
  tone: 'competitor' | 'own' | 'new';
}

export interface PriceCurvePoint {
  price: number;
  volumePct: number;
  nsvPct: number;
  gpPct: number;
  salesReadVolPct: number;
  surveyReadVolPct: number;
}

export interface SkuHhpNielsenMetrics {
  hhPenetrationPct: number;
  repeatRatePct: number;
  nielsenValueSharePct: number;
  numericDistPct: number;
  oosPct: number;
}

export interface RawSkuSeed {
  id: string;
  name: string;
  brand: string;
  subBrand: string;
  subcategory: string;
  packSizeLabel: string;
  sizeLitres: number;
  pack: PackFormat;
  state: StateFilter;
  category: CategoryFilter;
  shelfPrice: number;
  pricePerLitre: number;
  priceChangesInHistory: number;
  surveyRange: string;
  testedPrices: number[];
  salesReadElasticity: number;
  surveyReadElasticity: number;
  recommendedElasticity: number;
  agreement: AgreementLevel;
  status: ReadinessStatus;
  baseVolumeLakh: number;
  lyVolumeLakh: number;
  baseNsvLakh: number;
  lyNsvLakh: number;
  baseGpLakh: number;
  lyGpLakh: number;
  baseMarginPct: number;
  nsvBestPrice: number;
  gpBestPrice: number;
  overrideCurvePoints?: Record<
    string,
    {
      vol: number;
      nsv: number;
      gp: number;
      salesVol: number;
      surveyVol: number;
    }
  >;
  switching: SwitchingRow;
  gainSources: SourceOfVolumeItem[];
  hhpNielsen: SkuHhpNielsenMetrics;
}

export interface SkuRecord extends RawSkuSeed {
  country: string;
  region: string;
  aspPerBottle: number;
  opportunityValueLakh: number;
  curvePoints: PriceCurvePoint[];
}

export interface WaterfallStep {
  label: string;
  value: number;
  type: 'total' | 'negative' | 'positive';
}

export type ChangeType = 'price' | 'packSize';

export type ScenarioPresetId =
  | 'q2-740-price-up'
  | 'q3-740-to-600-all'
  | 'q4-740-to-600-tu-sprite'
  | 'q5-225l-price-up';

export interface ValueChainLineItem {
  label: string;
  entity: 'Market / Case' | 'CCI Operating Unit' | 'Bottler' | 'Total System';
  baseValue: string;
  simValue: string;
  absChange: string;
  pctChange: string;
  changeTone?: 'positive' | 'negative' | 'neutral';
  rowTone?: 'default' | 'cream' | 'blue' | 'subtotal';
}

export interface SimulationInsightItem {
  category:
    | 'KEY PERFORMANCE IMPACT'
    | 'VOLUME MOVEMENT'
    | 'VALUE CHAIN IMPACT'
    | 'RECOMMENDED ACTION';
  summary: string;
  tone: 'positive' | 'negative' | 'neutral';
}

export interface BusinessSummaryItem {
  id: 'gp-impact' | 'key-performance' | 'volume-movement' | 'value-chain';
  heading: string;
  statement: string;
  highlights: string[];
  tone: 'positive' | 'negative' | 'neutral';
}

export interface ExecutiveSummaryData {
  objectiveLabel: string;
  headline: string;
  decisionLabel: string;
  decisionTone: 'positive' | 'negative' | 'neutral';
  keyFinding: string;
  businessImplication: string;
  recommendedAction: string;
}

export interface BusinessSummaryData {
  brandGroupLabel: string;
  items: BusinessSummaryItem[];
  recommendedAction: {
    statement: string;
    tone: 'positive' | 'negative' | 'neutral';
  };
}

export type VolumeSourcingSectionKey = 'internal' | 'competition' | 'category';

export interface VolumeSourcingSkuItem {
  skuName: string;
  packOrSegment: string;
  pct: number;
  transactions: number;
  volumeUc: number;
}

export interface VolumeSourcingSection {
  key: VolumeSourcingSectionKey;
  title: string;
  pct: number;
  transactions: number;
  volumeUc: number;
  tone: 'own' | 'competitor' | 'new';
  skus: VolumeSourcingSkuItem[];
}

export interface SimulationResult {
  sku: SkuRecord;
  scenarioId?: ScenarioPresetId;
  scenarioTitle: string;
  brandScopeLabel: string;
  brandGroup?: BrandGroup;
  changeType: ChangeType;
  basePackSizeLabel: string;
  simPackSizeLabel: string;
  currentPrice: number;
  newPrice: number;
  priceChangePct: number;
  volumeImpactPct: number;
  volumeDeltaLakh: number;
  baseVolumeLakh: number;
  simVolumeLakh: number;
  lyVolumeLakh: number;
  nsvImpactPct: number;
  nsvDeltaLakh: number;
  baseNsvLakh: number;
  simNsvLakh: number;
  lyNsvLakh: number;
  gpImpactPct: number;
  gpDeltaLakh: number;
  baseGpLakh: number;
  simGpLakh: number;
  lyGpLakh: number;
  marginImpactPts: number;
  baseMarginPct: number;
  simMarginPct: number;

  // 9 Simulator KPIs in raw units (for strict B/M/K formatting)
  baseTransactions: number;
  simTransactions: number;
  lyTransactions: number;
  transactionDelta: number;
  transactionImpactPct: number;

  baseVolumeUc: number;
  simVolumeUc: number;
  lyVolumeUc: number;
  volumeUcDelta: number;
  volumeUcImpactPct: number;

  baseVolumePc: number;
  simVolumePc: number;
  lyVolumePc: number;
  volumePcDelta: number;
  volumePcImpactPct: number;

  baseGsvInr: number;
  simGsvInr: number;
  lyGsvInr: number;
  gsvDeltaInr: number;
  gsvImpactPct: number;

  baseNsvInr: number;
  simNsvInr: number;
  lyNsvInr: number;
  nsvDeltaInr: number;

  baseCciGpInr: number;
  simCciGpInr: number;
  cciGpDeltaInr: number;
  cciGpImpactPct: number;

  baseBottlerGpInr: number;
  simBottlerGpInr: number;
  lyBottlerGpInr: number;
  bottlerGpDeltaInr: number;
  bottlerGpImpactPct: number;

  baseBottlerGmPct: number;
  simBottlerGmPct: number;
  bottlerGmImpactPts: number;

  baseSystemGpInr: number;
  simSystemGpInr: number;
  lySystemGpInr: number;
  systemGpDeltaInr: number;
  systemGpImpactPct: number;

  baseSystemGmPct: number;
  simSystemGmPct: number;
  systemGmImpactPts: number;

  salesReadVolPct: number;
  surveyReadVolPct: number;
  recommendedVolPct: number;
  salesReadElasticity: number;
  surveyReadElasticity: number;
  recommendedElasticity: number;
  confidence: AgreementLevel;
  confidenceNote: string;
  skuWaterfall: WaterfallStep[];
  portfolioWaterfall: WaterfallStep[];
  skuWaterfallInr: WaterfallStep[];
  portfolioWaterfallInr: WaterfallStep[];
  valueChainRows: ValueChainLineItem[];
  insights: SimulationInsightItem[];
  executiveSummary: ExecutiveSummaryData;
  businessSummary: BusinessSummaryData;
  volumeSourceTitle: string;
  volumeSourceSubtitle: string;
  volumeSources: SourceOfVolumeItem[];
  volumeSourcingSections: VolumeSourcingSection[];
  nettedIntraGroupUc?: number;
  curvePoints: PriceCurvePoint[];
  nsvBestPrice: number;
  gpBestPrice: number;
}

export interface SavedScenario {
  id: string;
  name: string;
  owner: string;
  createdAt: string;
  version: string;
  skuId: string;
  skuName: string;
  state: StateFilter;
  category: CategoryFilter;
  currentPrice: number;
  newPrice: number;
  priceChangePct: number;
  volumeImpactPct: number;
  nsvImpactPct: number;
  gpImpactPct: number;
  marginImpactPts: number;
  simNsvLakh: number;
  simGpLakh: number;
  simTransactions?: number;
  simVolumeUc?: number;
  simGsvInr?: number;
  simNsvInr?: number;
  simBottlerGpInr?: number;
  simSystemGpInr?: number;
  systemGpImpactPct?: number;
  confidence: AgreementLevel;
}

export interface QuickScenarioPreset {
  skuId: string;
  label: string;
  targetPrice: number;
  presetId?: ScenarioPresetId;
  changeType?: ChangeType;
  brandScope?: string;
  defaultBrandGroup?: BrandGroup;
  basePackSize?: string;
  simPackSize?: string;
  basePrice?: number;
}

export interface BusinessObjective {
  id: string;
  label: string;
  questions: {
    id: string;
    template: string;
  }[];
}

export interface ChatResponseTable {
  headers: string[];
  rows: string[][];
}

export interface ChatFollowUp {
  label: string;
  query?: string;
  openSimulator?: {
    skuId: string;
    targetPrice: number;
    presetId?: ScenarioPresetId;
    brandGroup?: BrandGroup;
  };
}

export interface ChatComparisonChartItem {
  label: string;
  baseValue: number;
  simValue: number;
  baseLabel: string;
  simLabel: string;
  deltaPct: number;
  statusLabel: string;
  statusTone: 'positive' | 'negative' | 'neutral';
}

export interface ChatComparisonChart {
  title: string;
  subtitle: string;
  baseLegend: string;
  simLegend: string;
  items: ChatComparisonChartItem[];
}

export interface RoleOfPackHhpPeriod {
  periodLabel: string;
  priceTag: string;
  valuePct: number;
}

export interface RoleOfPackHhpFreqCluster {
  region: string;
  values: [number, number, number]; // MAT Aug'23, Aug'24, Aug'25
}

export interface RoleOfPackMarketShareRow {
  state: string;
  isPrimary?: boolean;
  isTotal?: boolean;
  ytd23ValMs: string;
  ytd24ValMs: string;
  ytd24Tone?: 'positive' | 'negative' | 'neutral';
  ytd25ValMs: string;
  ytd25Tone?: 'positive' | 'negative' | 'neutral';
}

export interface RoleOfPackDistRow {
  state: string;
  isPrimary?: boolean;
  isTotal?: boolean;
  cciNdDelta: string;
  cciNdVal?: number;
  cciWdDelta: string;
  cciWdVal?: number;
  compGainer: string;
  compNdDelta: string;
  compNdVal?: number;
  compWdDelta: string;
  compWdVal?: number;
}

export interface RoleOfPackSectionData {
  id: '740ml' | '2.25l';
  packTypeLabel: 'OTG' | 'Party';
  sectionTitle: string;
  mrpDisplay: string;
  roleDescription: string;
  roleOccasions: string;
  txnShareDisplay: string;
  txnShareChgDisplay: string;
  txnShareChgPositive: boolean;
  volumeDisplay: string;
  gpPctDisplay: string;
  gpPerPcDisplay: string;
  hhpPenetrationTitle: string;
  hhpPenetrationPeriods: RoleOfPackHhpPeriod[];
  hhpFrequencyTitle: string;
  hhpFrequencyClusters: RoleOfPackHhpFreqCluster[];
  primaryTxnHeadline: string;
  primaryTxnSeriesLabel?: string;
  primaryTxnMonthly: number[]; // Jan-25..Nov-25
  primaryMatMonthly: number[]; // 12 MAT Txn Gr JAN..NOV
  secondaryBillingHeadline: string;
  secondaryBilling2023: number[]; // K outlets Jan-25..Nov-25
  secondaryBilling2024: number[];
  secondaryBilling2025: number[];
  marketShareBanner: string;
  marketShareFootnote?: string;
  marketShareRows: RoleOfPackMarketShareRow[];
  distributionBanner: string;
  distributionRows: RoleOfPackDistRow[];
  executiveSummary: ExecutiveSummaryData;
  insightsSummary: {
    title: string;
    detail: string;
    highlights?: string[];
    tone?: 'positive' | 'negative' | 'neutral';
  }[];
}

export interface RoleOfPackDashboardData {
  defaultPackTab?: '740ml' | '2.25l';
  sections: [RoleOfPackSectionData, RoleOfPackSectionData];
  executiveSummaryBullets: string[];
}

export interface ChatSimulationPayload {
  presetId: ScenarioPresetId;
  availableBrandGroups: BrandGroup[];
  defaultBrandGroup: BrandGroup;
  initialResult: SimulationResult;
}

export interface ChatMessage {
  id: string;
  sender: 'jarvis' | 'user';
  text: string;
  metaLine?: string;
  highlights?: {
    label: string;
    value: string;
    subtext?: string;
    detail?: string;
    tone?: 'positive' | 'negative' | 'neutral';
  }[];
  chart?: ChatComparisonChart;
  table?: ChatResponseTable;
  roleOfPackDashboard?: RoleOfPackDashboardData;
  simulationCard?: ChatSimulationPayload;
  followUps?: ChatFollowUp[];
  timestamp: string;
}
