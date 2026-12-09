export type StateFilter = 'Telangana' | 'Uttar Pradesh';
export type CategoryFilter = 'Sparkling' | 'Juices & Hydration';
export type PackTypeFilter = 'All' | '600 - 750 ml' | '2 L';
export type TabId = 'assistant' | 'simulator' | 'insights';

export interface GlobalFilters {
  state: StateFilter;
  category: CategoryFilter;
  packType: PackTypeFilter;
}

export type PackFormat = '600 - 750 ml' | '2 L';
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
  volumeSourceTitle: string;
  volumeSourceSubtitle: string;
  volumeSources: SourceOfVolumeItem[];
  volumeSourcingSections: VolumeSourcingSection[];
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
}

export interface BusinessObjective {
  id: string;
  label: string;
  calloutBadge: string;
  calloutBody: string;
  dataNote: string;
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
  };
  openInsights?: boolean;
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
  followUps?: ChatFollowUp[];
  timestamp: string;
}

export interface InsightsDatasetResponse {
  state: StateFilter;
  category: CategoryFilter;
  packType: PackTypeFilter;
  skusInScope: number;
  readyForModelling: number;
  salesHistoryMonths: number;
  surveyRespondents: number;
  skus: SkuRecord[];
  priceLadder: SkuRecord[];
}
