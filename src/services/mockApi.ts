import appConfigJson from '../data/appConfig.json';
import objectivesJson from '../data/objectives.json';
import quickScenariosJson from '../data/quickScenarios.json';
import {
  AppBootstrapConfig,
  BrandGroup,
  BusinessObjective,
  CategoryFilter,
  ChatMessage,
  GlobalFilters,
  QuickScenarioPreset,
  RoleOfPackDashboardData,
  RoleOfPackSectionData,
  SavedScenario,
  ScenarioPresetId,
  SimulationResult,
  SkuRecord,
} from '../types/rgm';
import {
  buildSkuCatalog,
  computePresetScenario,
  computeSimulation,
  snapToTestedPrice,
} from './simulationEngine';
import {
  formatAbsPct,
  formatCompactCurrency,
  formatCompactNumber,
  formatPctLevel,
  formatSignedPct,
  formatSignedPts,
} from '../utils/formatters';

const delay = (ms = 140) => new Promise((resolve) => setTimeout(resolve, ms));

const appConfig = appConfigJson as AppBootstrapConfig;
const businessObjectives = objectivesJson as BusinessObjective[];
const quickScenariosMap = quickScenariosJson as Record<
  string,
  QuickScenarioPreset[]
>;
const SKU_CATALOG: SkuRecord[] = buildSkuCatalog();

const SCENARIOS_STORAGE_KEY = 'rgmx_jarvis_saved_scenarios_v1';
let inMemoryScenariosFallback: SavedScenario[] = [];

export { snapToTestedPrice };

export function filterSkus(filters: GlobalFilters): SkuRecord[] {
  return SKU_CATALOG.filter((sku) => {
    if (sku.state !== filters.state) return false;
    if (sku.category !== filters.category) return false;
    if (filters.packType === 'PET 750.00ML' && sku.pack !== 'PET 750.00ML')
      return false;
    if (filters.packType === 'PET 2.25L' && sku.pack !== 'PET 2.25L')
      return false;
    return true;
  });
}

export async function fetchAppBootstrap(): Promise<AppBootstrapConfig> {
  await delay(60);
  return appConfig;
}

export async function fetchBusinessObjectives(): Promise<BusinessObjective[]> {
  await delay(80);
  return businessObjectives;
}

export async function fetchQuickScenarios(
  category: CategoryFilter
): Promise<QuickScenarioPreset[]> {
  await delay(80);
  return quickScenariosMap[category] ?? quickScenariosMap.Sparkling ?? [];
}

export async function fetchSkus(filters: GlobalFilters): Promise<SkuRecord[]> {
  await delay(100);
  return filterSkus(filters);
}

export async function runPriceSimulation(
  filters: GlobalFilters,
  skuId: string,
  requestedPrice: number
): Promise<SimulationResult> {
  await delay(160);
  const scopedSkus = filterSkus(filters);
  const fallbackPool = SKU_CATALOG.filter(
    (s) => s.state === filters.state && s.category === filters.category
  );
  const sku =
    scopedSkus.find((s) => s.id === skuId) ??
    fallbackPool.find((s) => s.id === skuId) ??
    scopedSkus[0] ??
    fallbackPool[0] ??
    SKU_CATALOG[0];

  return computeSimulation(sku, requestedPrice);
}

export async function runPresetSimulation(
  filters: GlobalFilters,
  presetId: ScenarioPresetId,
  brandGroup?: BrandGroup
): Promise<SimulationResult> {
  await delay(140);
  const stateSkus = SKU_CATALOG.filter((s) => s.state === filters.state);
  return computePresetScenario(
    stateSkus.length > 0 ? stateSkus : SKU_CATALOG,
    presetId,
    brandGroup
  );
}

function readStoredScenarios(): SavedScenario[] {
  try {
    const raw = window.localStorage.getItem(SCENARIOS_STORAGE_KEY);
    if (!raw) return inMemoryScenariosFallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed
        .map((item) =>
          item?.state === 'Telengana' || item?.state === 'Uttar Pradesh'
            ? { ...item, state: 'Telangana' }
            : item
        )
        .filter(
          (item) =>
            item?.state === 'Telangana' &&
            SKU_CATALOG.some((s) => s.id === item?.skuId)
        );
      inMemoryScenariosFallback = valid;
      return valid;
    }
    return inMemoryScenariosFallback;
  } catch {
    return inMemoryScenariosFallback;
  }
}

function writeStoredScenarios(items: SavedScenario[]): void {
  inMemoryScenariosFallback = items;
  try {
    window.localStorage.setItem(SCENARIOS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Fallback to in-memory store if storage is restricted
  }
}

export async function listSavedScenarios(): Promise<SavedScenario[]> {
  await delay(60);
  return readStoredScenarios();
}

export async function saveScenario(
  sim: SimulationResult
): Promise<SavedScenario[]> {
  await delay(100);
  const current = readStoredScenarios();
  if (current.length >= 3) return current;

  const duplicate = current.some(
    (s) =>
      s.skuId === sim.sku.id &&
      s.newPrice === sim.newPrice &&
      s.state === sim.sku.state
  );
  if (duplicate) return current;

  const entry: SavedScenario = {
    id: `${sim.sku.id}-${sim.newPrice}-${Date.now()}`,
    name: `${sim.sku.name} ₹${sim.currentPrice} → ₹${sim.newPrice}`,
    owner: 'RGM Lead (Telangana)',
    createdAt: new Date().toISOString().slice(0, 10),
    version: `v${current.length + 1}.0`,
    skuId: sim.sku.id,
    skuName: sim.sku.name,
    state: sim.sku.state,
    category: sim.sku.category,
    currentPrice: sim.currentPrice,
    newPrice: sim.newPrice,
    priceChangePct: sim.priceChangePct,
    volumeImpactPct: sim.volumeImpactPct,
    nsvImpactPct: sim.nsvImpactPct,
    gpImpactPct: sim.gpImpactPct,
    marginImpactPts: sim.marginImpactPts,
    simNsvLakh: sim.simNsvLakh,
    simGpLakh: sim.simGpLakh,
    simTransactions: sim.simTransactions,
    simVolumeUc: sim.simVolumeUc,
    simGsvInr: sim.simGsvInr,
    simNsvInr: sim.simNsvInr,
    simBottlerGpInr: sim.simBottlerGpInr,
    simSystemGpInr: sim.simSystemGpInr,
    systemGpImpactPct: sim.systemGpImpactPct,
    confidence: sim.confidence,
  };

  const next = [...current, entry];
  writeStoredScenarios(next);
  return next;
}

export async function deleteScenario(id: string): Promise<SavedScenario[]> {
  await delay(80);
  const next = readStoredScenarios().filter((item) => item.id !== id);
  writeStoredScenarios(next);
  return next;
}

export async function clearSavedScenarios(): Promise<SavedScenario[]> {
  await delay(80);
  writeStoredScenarios([]);
  return [];
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toneOf(val: number | null): 'positive' | 'negative' | 'neutral' {
  if (val === null || !Number.isFinite(val)) return 'neutral';
  if (val > 0) return 'positive';
  if (val < 0) return 'negative';
  return 'neutral';
}

function buildSimulationKpiHighlights(
  sim: SimulationResult
): NonNullable<ChatMessage['highlights']> {
  return [
    {
      label: 'Transaction',
      value: formatSignedPct(sim.transactionImpactPct),
      subtext: `${formatCompactNumber(sim.transactionDelta, true)} txns`,
      detail: `${formatCompactNumber(sim.baseTransactions)} → ${formatCompactNumber(sim.simTransactions)}`,
      tone: toneOf(sim.transactionImpactPct),
    },
    {
      label: 'Volume UC',
      value: formatSignedPct(sim.volumeUcImpactPct),
      subtext: `${formatCompactNumber(sim.volumeUcDelta, true)} UC`,
      detail: `${formatCompactNumber(sim.baseVolumeUc)} → ${formatCompactNumber(sim.simVolumeUc)} UC`,
      tone: toneOf(sim.volumeUcImpactPct),
    },
    {
      label: 'Volume PC',
      value: formatSignedPct(sim.volumePcImpactPct),
      subtext: `${formatCompactNumber(sim.volumePcDelta, true)} PC`,
      detail: `${formatCompactNumber(sim.baseVolumePc)} → ${formatCompactNumber(sim.simVolumePc)} PC`,
      tone: toneOf(sim.volumePcImpactPct),
    },
    {
      label: 'GSV',
      value: formatSignedPct(sim.gsvImpactPct),
      subtext: formatCompactCurrency(sim.gsvDeltaInr, true),
      detail: `${formatCompactCurrency(sim.baseGsvInr)} → ${formatCompactCurrency(sim.simGsvInr)}`,
      tone: toneOf(sim.gsvImpactPct),
    },
    {
      label: 'NSV',
      value: formatSignedPct(sim.nsvImpactPct),
      subtext: formatCompactCurrency(sim.nsvDeltaInr, true),
      detail: `${formatCompactCurrency(sim.baseNsvInr)} → ${formatCompactCurrency(sim.simNsvInr)}`,
      tone: toneOf(sim.nsvImpactPct),
    },
    {
      label: 'Bottler GP',
      value: formatSignedPct(sim.bottlerGpImpactPct),
      subtext: formatCompactCurrency(sim.bottlerGpDeltaInr, true),
      detail: `${formatCompactCurrency(sim.baseBottlerGpInr)} → ${formatCompactCurrency(sim.simBottlerGpInr)}`,
      tone: toneOf(sim.bottlerGpImpactPct),
    },
    {
      label: 'Bottler GM%',
      value: formatSignedPts(sim.bottlerGmImpactPts),
      subtext: 'Bottler GP / NSV',
      detail: `${formatPctLevel(sim.baseBottlerGmPct)} → ${formatPctLevel(sim.simBottlerGmPct)}`,
      tone: toneOf(sim.bottlerGmImpactPts),
    },
    {
      label: 'System GP',
      value: formatSignedPct(sim.systemGpImpactPct),
      subtext: formatCompactCurrency(sim.systemGpDeltaInr, true),
      detail: `${formatCompactCurrency(sim.baseSystemGpInr)} → ${formatCompactCurrency(sim.simSystemGpInr)}`,
      tone: toneOf(sim.systemGpImpactPct),
    },
    {
      label: 'System GM%',
      value: formatSignedPts(sim.systemGmImpactPts),
      subtext: 'System GP / NSV',
      detail: `${formatPctLevel(sim.baseSystemGmPct)} → ${formatPctLevel(sim.simSystemGmPct)}`,
      tone: toneOf(sim.systemGmImpactPts),
    },
  ];
}

function buildPortfolioBaselineKpis(
  skus: SkuRecord[]
): NonNullable<ChatMessage['highlights']> {
  const sims = skus.map((s) => computeSimulation(s, s.shelfPrice));
  const totalTxns = sims.reduce((a, b) => a + b.baseTransactions, 0);
  const lyTxns = sims.reduce((a, b) => a + b.lyTransactions, 0);
  const totalUc = sims.reduce((a, b) => a + b.baseVolumeUc, 0);
  const lyUc = sims.reduce((a, b) => a + b.lyVolumeUc, 0);
  const totalPc = sims.reduce((a, b) => a + b.baseVolumePc, 0);
  const lyPc = sims.reduce((a, b) => a + b.lyVolumePc, 0);
  const totalGsv = sims.reduce((a, b) => a + b.baseGsvInr, 0);
  const lyGsv = sims.reduce((a, b) => a + b.lyGsvInr, 0);
  const totalNsv = sims.reduce((a, b) => a + b.baseNsvInr, 0);
  const lyNsv = sims.reduce((a, b) => a + b.lyNsvInr, 0);
  const totalBottlerGp = sims.reduce((a, b) => a + b.baseBottlerGpInr, 0);
  const lyBottlerGp = sims.reduce((a, b) => a + b.lyBottlerGpInr, 0);
  const totalSystemGp = sims.reduce((a, b) => a + b.baseSystemGpInr, 0);
  const lySystemGp = sims.reduce((a, b) => a + b.lySystemGpInr, 0);

  const bottlerGmPct = totalNsv > 0 ? (totalBottlerGp / totalNsv) * 100 : null;
  const lyBottlerGmPct = lyNsv > 0 ? (lyBottlerGp / lyNsv) * 100 : null;
  const bottlerGmVsLy =
    bottlerGmPct !== null && lyBottlerGmPct !== null
      ? bottlerGmPct - lyBottlerGmPct
      : null;

  const systemGmPct = totalNsv > 0 ? (totalSystemGp / totalNsv) * 100 : null;
  const lySystemGmPct = lyNsv > 0 ? (lySystemGp / lyNsv) * 100 : null;
  const systemGmVsLy =
    systemGmPct !== null && lySystemGmPct !== null
      ? systemGmPct - lySystemGmPct
      : null;

  const scopeDetail =
    skus.length === 1
      ? `${skus[0].name} · avg month`
      : `${skus.length} SKUs in scope · avg month`;

  return [
    {
      label: 'Transaction',
      value: formatCompactNumber(totalTxns),
      subtext: `LY ${formatCompactNumber(lyTxns)}`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'Volume UC',
      value: `${formatCompactNumber(totalUc)} UC`,
      subtext: `LY ${formatCompactNumber(lyUc)} UC`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'Volume PC',
      value: `${formatCompactNumber(totalPc)} PC`,
      subtext: `LY ${formatCompactNumber(lyPc)} PC`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'GSV',
      value: formatCompactCurrency(totalGsv),
      subtext: `LY ${formatCompactCurrency(lyGsv)}`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'NSV',
      value: formatCompactCurrency(totalNsv),
      subtext: `LY ${formatCompactCurrency(lyNsv)}`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'Bottler GP',
      value: formatCompactCurrency(totalBottlerGp),
      subtext: `LY ${formatCompactCurrency(lyBottlerGp)}`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'Bottler GM%',
      value: formatPctLevel(bottlerGmPct),
      subtext: `${formatSignedPts(bottlerGmVsLy)} vs LY`,
      detail: 'Bottler GP / NSV',
      tone: toneOf(bottlerGmVsLy),
    },
    {
      label: 'System GP',
      value: formatCompactCurrency(totalSystemGp),
      subtext: `LY ${formatCompactCurrency(lySystemGp)}`,
      detail: scopeDetail,
      tone: 'neutral',
    },
    {
      label: 'System GM%',
      value: formatPctLevel(systemGmPct),
      subtext: `${formatSignedPts(systemGmVsLy)} vs LY`,
      detail: 'System GP / NSV',
      tone: toneOf(systemGmVsLy),
    },
  ];
}

function buildSimulationTableRows(
  sim: SimulationResult,
  includeStatusCol = false
): string[][] {
  const growLabel = (delta: number | null, isVol = false) =>
    delta === null || !Number.isFinite(delta)
      ? 'N/A'
      : delta > 0
        ? 'Yes'
        : delta < 0
          ? isVol
            ? 'Loses volume'
            : 'No'
          : 'Flat';

  const rows: {
    metric: string;
    base: string;
    simulated: string;
    change: string;
    status: string;
  }[] = [
    {
      metric: 'Transaction',
      base: formatCompactNumber(sim.baseTransactions),
      simulated: formatCompactNumber(sim.simTransactions),
      change: `${formatSignedPct(sim.transactionImpactPct)} (${formatCompactNumber(sim.transactionDelta, true)})`,
      status: growLabel(sim.transactionDelta, true),
    },
    {
      metric: 'Volume UC',
      base: `${formatCompactNumber(sim.baseVolumeUc)} UC`,
      simulated: `${formatCompactNumber(sim.simVolumeUc)} UC`,
      change: `${formatSignedPct(sim.volumeUcImpactPct)} (${formatCompactNumber(sim.volumeUcDelta, true)} UC)`,
      status: growLabel(sim.volumeUcDelta, true),
    },
    {
      metric: 'Volume PC',
      base: `${formatCompactNumber(sim.baseVolumePc)} PC`,
      simulated: `${formatCompactNumber(sim.simVolumePc)} PC`,
      change: `${formatSignedPct(sim.volumePcImpactPct)} (${formatCompactNumber(sim.volumePcDelta, true)} PC)`,
      status: growLabel(sim.volumePcDelta, true),
    },
    {
      metric: 'GSV',
      base: formatCompactCurrency(sim.baseGsvInr),
      simulated: formatCompactCurrency(sim.simGsvInr),
      change: `${formatSignedPct(sim.gsvImpactPct)} (${formatCompactCurrency(sim.gsvDeltaInr, true)})`,
      status: growLabel(sim.gsvDeltaInr),
    },
    {
      metric: 'NSV',
      base: formatCompactCurrency(sim.baseNsvInr),
      simulated: formatCompactCurrency(sim.simNsvInr),
      change: `${formatSignedPct(sim.nsvImpactPct)} (${formatCompactCurrency(sim.nsvDeltaInr, true)})`,
      status: growLabel(sim.nsvDeltaInr),
    },
    {
      metric: 'Bottler GP',
      base: formatCompactCurrency(sim.baseBottlerGpInr),
      simulated: formatCompactCurrency(sim.simBottlerGpInr),
      change: `${formatSignedPct(sim.bottlerGpImpactPct)} (${formatCompactCurrency(sim.bottlerGpDeltaInr, true)})`,
      status: growLabel(sim.bottlerGpDeltaInr),
    },
    {
      metric: 'Bottler GM%',
      base: formatPctLevel(sim.baseBottlerGmPct),
      simulated: formatPctLevel(sim.simBottlerGmPct),
      change: formatSignedPts(sim.bottlerGmImpactPts),
      status: growLabel(sim.bottlerGmImpactPts),
    },
    {
      metric: 'System GP',
      base: formatCompactCurrency(sim.baseSystemGpInr),
      simulated: formatCompactCurrency(sim.simSystemGpInr),
      change: `${formatSignedPct(sim.systemGpImpactPct)} (${formatCompactCurrency(sim.systemGpDeltaInr, true)})`,
      status: growLabel(sim.systemGpDeltaInr),
    },
    {
      metric: 'System GM%',
      base: formatPctLevel(sim.baseSystemGmPct),
      simulated: formatPctLevel(sim.simSystemGmPct),
      change: formatSignedPts(sim.systemGmImpactPts),
      status: growLabel(sim.systemGmImpactPts),
    },
  ];

  return rows.map((r) =>
    includeStatusCol
      ? [r.metric, r.base, r.simulated, r.change, r.status]
      : [r.metric, r.base, r.simulated, r.change]
  );
}

function buildTelanganaRoleOfPackDashboard(
  defaultPackTab: '740ml' | '2.25l' = '740ml'
): RoleOfPackDashboardData {
  const secA: RoleOfPackSectionData = {
    id: '740ml',
    packTypeLabel: 'OTG',
    sectionTitle: '740ml at INR 40 (OTG)',
    mrpDisplay: 'INR 40',
    roleDescription: 'Upsize pack for on-the-go & solus consumption',
    roleOccasions: 'Individual / duo refreshment, immediate & solus at-home',
    txnShareDisplay: '64.9%',
    txnShareChgDisplay: '(-4.6%)',
    txnShareChgPositive: false,
    volumeDisplay: '75M UC',
    gpPctDisplay: '29.6%',
    gpPerPcDisplay: 'INR 151',
    hhpPenetrationTitle: 'Stable despite pack price changes',
    hhpPenetrationPeriods: [
      { periodLabel: "MAT Aug'23", priceTag: '750 at 40', valuePct: 14 },
      { periodLabel: "MAT Aug'24", priceTag: '600 at 40', valuePct: 15 },
      { periodLabel: "MAT Aug'25", priceTag: '740 at 40', valuePct: 15 },
    ],
    hhpFrequencyTitle: 'Telangana HH purchase frequency rising (2.4 → 3.3)',
    hhpFrequencyClusters: [
      { region: 'Telangana', values: [2.4, 3.0, 3.3] },
    ],
    primaryTxnHeadline: '',
    primaryTxnSeriesLabel: 'Change to 740ml',
    primaryTxnMonthly: [-9, 5, 7, -10, -10, -14, 13, 13, -3, 3, -8],
    primaryMatMonthly: [-3, -3, -2, -4, -6, -7, -5, -4, -3, -2, -3],
    secondaryBillingHeadline: '',
    secondaryBilling2023: [338, 409, 492, 480, 487, 535, 461, 416, 455, 396, 364],
    secondaryBilling2024: [252, 318, 389, 385, 394, 418, 336, 322, 349, 304, 281],
    secondaryBilling2025: [197, 247, 307, 323, 333, 311, 252, 246, 278, 250, 229],
    marketShareBanner: 'Telangana share loss: 94.7% (YTD\'24) to 91.3% (YTD\'25)',
    marketShareRows: [
      {
        state: 'Telangana (TLG)',
        isPrimary: true,
        ytd23ValMs: '91.9%',
        ytd24ValMs: '94.7%',
        ytd24Tone: 'positive',
        ytd25ValMs: '91.3%',
        ytd25Tone: 'negative',
      },
    ],
    distributionBanner: 'Telangana: CCI drops WD (-4.1)',
    distributionRows: [
      {
        state: 'Telangana (TLG)',
        isPrimary: true,
        cciNdDelta: '1.6',
        cciNdVal: 1.6,
        cciWdDelta: '-4.1',
        cciWdVal: -4.1,
        compGainer: 'Campa',
        compNdDelta: '7.4',
        compNdVal: 7.4,
        compWdDelta: '12.2',
        compWdVal: 12.2,
      },
    ],
    executiveSummary: {
      objectiveLabel: 'Pack Performance · OTG (740ml)',
      headline:
        'Household demand stays loyal, but outlet erosion and value-tier expansion are driving share loss.',
      decisionLabel: 'Defend & Rebuild',
      decisionTone: 'negative',
      keyFinding:
        'Repeat frequency rose strongly (2.4x → 3.3x) with steady penetration, yet secondary billed outlets dropped sharply alongside declining value share.',
      businessImplication:
        'Loss of weighted distribution leaves price-sensitive impulse occasions exposed to faster-expanding lower-price competitors.',
      recommendedAction:
        'Prioritize outlet reactivation in high-velocity territories and deploy targeted trade defense where lower-price rivals are gaining weighted distribution.',
    },
    insightsSummary: [
      {
        title: '1. Household Penetration',
        highlights: ["Aug'23 14%", "Aug'25 15%", '+1 pt'],
        detail:
          "Held stable at 15% (+1 pt vs MAT Aug'23) despite pack transitions across 750ml, 600ml, and 740ml at ₹40.",
        tone: 'positive',
      },
      {
        title: '2. Purchase Frequency',
        highlights: ["Aug'23 2.4x", "Aug'25 3.3x", '+0.9 trips'],
        detail:
          "Increased steadily from 2.4x (Aug'23) to 3.3x (Aug'25), confirming resilient repeat buying among retained households.",
        tone: 'positive',
      },
      {
        title: '3. Secondary Outlets & Primary Txns',
        highlights: ["Jun'23 535K", "Jun'25 311K", "YTD'25 Txns -2.5%"],
        detail:
          "Secondary billed outlets contracted from 2023 to 2025 (Jun peak 535K → 311K), alongside a -2.5% YTD Nov'25 primary txn decline.",
        tone: 'negative',
      },
      {
        title: '4. Share & Competitive Distribution',
        highlights: ["YTD'24 94.7%", "YTD'25 91.3%", 'CCI WD -4.1', 'Campa WD +12.2'],
        detail:
          "Telangana value share shifted from 94.7% (YTD'24) to 91.3% (YTD'25) as CCI WD dropped -4.1 while Campa expanded +12.2 WD.",
        tone: 'negative',
      },
    ],
  };

  const secB: RoleOfPackSectionData = {
    id: '2.25l',
    packTypeLabel: 'Party',
    sectionTitle: '2.25L at INR 100 (Party)',
    mrpDisplay: 'INR 100',
    roleDescription: 'Upsize pack – At Home sharing',
    roleOccasions: 'Family meals, home gatherings & multi-occasion stock-up',
    txnShareDisplay: '72.5%',
    txnShareChgDisplay: '(+0.9%)',
    txnShareChgPositive: true,
    volumeDisplay: '134M UC',
    gpPctDisplay: '30.5%',
    gpPerPcDisplay: 'INR 145',
    hhpPenetrationTitle: 'Stable across price ranges',
    hhpPenetrationPeriods: [
      { periodLabel: "MAT Aug'23", priceTag: '2.25 at 99', valuePct: 17 },
      { periodLabel: "MAT Aug'24", priceTag: '2.25 at 100', valuePct: 18 },
      { periodLabel: "MAT Aug'25", priceTag: '2.25 at 100', valuePct: 17 },
    ],
    hhpFrequencyTitle: 'Telangana HH purchase frequency growing (3.4 → 3.9)',
    hhpFrequencyClusters: [
      { region: 'Telangana', values: [3.4, 3.6, 3.9] },
    ],
    primaryTxnHeadline: '',
    primaryTxnSeriesLabel: 'Party',
    primaryTxnMonthly: [-25, 29, 18, 1, 0, -15, 7, 4, -6, -18, -20],
    primaryMatMonthly: [9, 10, 11, 7, 4, 2, 3, 3, 2, -1, -2],
    secondaryBillingHeadline: '',
    secondaryBilling2023: [288, 324, 389, 383, 398, 440, 350, 324, 357, 312, 279],
    secondaryBilling2024: [226, 268, 329, 324, 336, 348, 271, 258, 304, 259, 236],
    secondaryBilling2025: [179, 228, 290, 279, 291, 268, 210, 213, 275, 222, 205],
    marketShareBanner: 'Telangana share strengthens to 99.1% in YTD\'25',
    marketShareRows: [
      {
        state: 'Telangana (TLG)',
        isPrimary: true,
        ytd23ValMs: '98.0%',
        ytd24ValMs: '98.7%',
        ytd24Tone: 'positive',
        ytd25ValMs: '99.1%',
        ytd25Tone: 'positive',
      },
    ],
    distributionBanner:
      'Telangana: CCI loses WD (-3.5) despite ND gain (+5.7)',
    distributionRows: [
      {
        state: 'Telangana (TLG)',
        isPrimary: true,
        cciNdDelta: '5.7',
        cciNdVal: 5.7,
        cciWdDelta: '-3.5',
        cciWdVal: -3.5,
        compGainer: 'Campa',
        compNdDelta: '-0.1',
        compNdVal: -0.1,
        compWdDelta: '0.8',
        compWdVal: 0.8,
      },
    ],
    executiveSummary: {
      objectiveLabel: 'Pack Performance · Party (2.25L)',
      headline:
        'Dominant share and higher repeat buying validate the ₹100 price point, though outlet contraction caps upside.',
      decisionLabel: 'Protect & Scale',
      decisionTone: 'positive',
      keyFinding:
        'Value share strengthened to 99.1% and household frequency climbed to 3.9x, while billed outlets declined from 2023 peaks.',
      businessImplication:
        'Strong at-home brand equity sustains pricing power, but shrinking retail reach restricts incremental household recruitment and volume growth.',
      recommendedAction:
        'Hold the ₹100 price anchor and run pre-season outlet recovery drives across lapsed general-trade and grocery accounts.',
    },
    insightsSummary: [
      {
        title: '1. Household Penetration',
        highlights: ["Aug'23 17%", "Aug'25 17%", '0 pt'],
        detail:
          "Held steady at 17% from MAT Aug'23 to MAT Aug'25, sustaining household reach across the ₹99 → ₹100 price transition.",
        tone: 'positive',
      },
      {
        title: '2. Purchase Frequency',
        highlights: ["Aug'23 3.4x", "Aug'25 3.9x", '+0.5 trips'],
        detail:
          "Grew steadily from 3.4x (Aug'23) to 3.9x (Aug'25), reinforcing strong at-home sharing and repeat stock-up behavior.",
        tone: 'positive',
      },
      {
        title: '3. Secondary Outlets & Primary Txns',
        highlights: ["Jun'23 440K", "Jun'25 268K", "YTD'25 Txns -3.0%"],
        detail:
          "Secondary billed outlets contracted from 2023 to 2025 (Jun peak 440K → 268K), contributing to -3.0% YTD Nov'25 primary txn decline.",
        tone: 'negative',
      },
      {
        title: '4. Share & Competitive Distribution',
        highlights: ["YTD'23 98.0%", "YTD'25 99.1%", 'CCI WD -3.5', 'Campa WD +0.8'],
        detail:
          "Value share strengthened consistently from 98.0% (YTD'23) to 99.1% (YTD'25) despite a -3.5 CCI WD loss and +0.8 Campa WD gain.",
        tone: 'positive',
      },
    ],
  };

  return {
    defaultPackTab,
    sections: [secA, secB],
    executiveSummaryBullets: [
      'In Telangana, 740ml at INR 40 serves as the upsize on-the-go & solus at-home engine (64.9% txn share, -4.6%; 75M UC; 29.6% GP%, INR 151 GP/PC).',
      'In Telangana, 2.25L at INR 100 anchors at-home sharing (72.5% txn share, +0.9%; 134M UC; 30.5% GP%, INR 145 GP/PC).',
      "From MAT Aug'23 to MAT Aug'25, Telangana HHP penetration held steady at 15% (740ml) and 17% (2.25L), while frequency climbed to 3.3x and 3.9x.",
      "Telangana primary transactions dipped YTD Nov'25 (-2.5% on 740ml; -3.0% on 2.25L) alongside secondary outlet contraction from 2023 to 2025.",
      'In Telangana, 740ml value share dropped from 94.7% to 91.3% as CCI WD fell -4.1 pts and Campa expanded +12.2 pts WD.',
      '2.25L strengthened Telangana value share to 99.1% (+0.4 pts YoY) despite a -3.5 pt CCI WD dip.',
    ],
  };
}

export async function askJarvisAssistant(
  filters: GlobalFilters,
  rawQuery: string,
  questionId?: string
): Promise<ChatMessage> {
  await delay(240);
  const q = rawQuery.toLowerCase();
  const effectiveFilters: GlobalFilters = { ...filters, state: 'Telangana' };

  const skus = filterSkus(effectiveFilters);
  const allStateSkus = SKU_CATALOG.filter(
    (s) =>
      s.state === effectiveFilters.state &&
      s.category === effectiveFilters.category
  );
  const pool = skus.length > 0 ? skus : allStateSkus;

  const mentionedSku =
    pool.find((s) => q.includes(s.name.toLowerCase())) ??
    allStateSkus.find((s) => q.includes(s.name.toLowerCase())) ??
    pool.find(
      (s) =>
        q.includes(s.brand.toLowerCase()) &&
        (q.includes(s.packSizeLabel.toLowerCase()) ||
          q.includes(s.packSizeLabel.replace('ml', '').toLowerCase()))
    ) ??
    pool.find((s) => q.includes(s.brand.toLowerCase()));

  const priceMatches = rawQuery.match(/\d+/g)?.map(Number) ?? [];
  const candidatePrices = priceMatches.filter(
    (n) =>
      n >= 12 &&
      n <= 130 &&
      n !== 750 &&
      n !== 250 &&
      n !== 600 &&
      n !== 400
  );

  // Follow-up: explicit lost-volume switching breakdown
  if (
    !questionId &&
    q.includes('where') &&
    (q.includes('go') || q.includes('switch'))
  ) {
    const targetSku =
      mentionedSku ?? allStateSkus.find((s) => s.id === 'sprite-2l') ?? pool[0];
    const targetPrice =
      candidatePrices.length > 0
        ? candidatePrices[candidatePrices.length - 1]
        : targetSku.id === 'sprite-2l'
          ? 95
          : targetSku.gpBestPrice;
    const sim = await runPriceSimulation(
      effectiveFilters,
      targetSku.id,
      targetPrice
    );
    const absTxns = Math.abs(sim.transactionDelta);
    const absUc = Math.abs(sim.volumeUcDelta);
    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `At ₹${sim.newPrice} in ${effectiveFilters.state}, ${targetSku.name} loses ${formatAbsPct(sim.transactionImpactPct)} volume (${formatCompactNumber(absTxns)} transactions / ${formatCompactNumber(absUc)} UC per month): ${targetSku.switching.competitorPct}% shifts to competitors, ${targetSku.switching.ownSkusPct}% is recaptured by own SKUs (led by ${targetSku.switching.mainOwnSku}), and ${targetSku.switching.leavesCategoryPct}% exits the category.`,
      metaLine: `${effectiveFilters.state} · ${targetSku.name} · Conjoint switching model`,
      highlights: buildSimulationKpiHighlights(sim),
      table: {
        headers: ['Lost volume destination', 'Share', 'Transactions', 'Volume UC'],
        rows: [
          [
            'Competition Sourcing/Cannibalization',
            `${targetSku.switching.competitorPct}%`,
            formatCompactNumber(Math.round((absTxns * targetSku.switching.competitorPct) / 100)),
            `${formatCompactNumber(Math.round((absUc * targetSku.switching.competitorPct) / 100))} UC`,
          ],
          [
            `Internal Sourcing/Cannibalization (led by ${targetSku.switching.mainOwnSku})`,
            `${targetSku.switching.ownSkusPct}%`,
            formatCompactNumber(Math.round((absTxns * targetSku.switching.ownSkusPct) / 100)),
            `${formatCompactNumber(Math.round((absUc * targetSku.switching.ownSkusPct) / 100))} UC`,
          ],
          [
            'Others',
            `${targetSku.switching.leavesCategoryPct}%`,
            formatCompactNumber(Math.round((absTxns * targetSku.switching.leavesCategoryPct) / 100)),
            `${formatCompactNumber(Math.round((absUc * targetSku.switching.leavesCategoryPct) / 100))} UC`,
          ],
        ],
      },
      followUps: [
        {
          label: `Open ${targetSku.name} ₹${sim.currentPrice} → ₹${sim.newPrice} in Price Simulator`,
          openSimulator: { skuId: targetSku.id, targetPrice: sim.newPrice },
        },
      ],
    };
  }

  // Q3: Sprite 2L ₹90 -> ₹95 — how much volume do we lose, and do NSV and GP still grow?
  if (
    questionId === 'q3' ||
    (q.includes('sprite') &&
      q.includes('2l') &&
      (q.includes('95') || (q.includes('lose') && q.includes('grow'))))
  ) {
    const sprite2l =
      allStateSkus.find((s) => s.id === 'sprite-2l') ?? pool[0];
    const sim = await runPriceSimulation(effectiveFilters, sprite2l.id, 95);
    const nsvGrows = sim.nsvDeltaInr > 0;
    const bottlerGpGrows = sim.bottlerGpDeltaInr > 0;
    const systemGpGrows = sim.systemGpDeltaInr > 0;
    const volLostPct = formatAbsPct(sim.volumeUcImpactPct);

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `Taking ${sprite2l.name} from ₹${sprite2l.shelfPrice} to ₹95 (${formatSignedPct(sim.priceChangePct)} price) in ${effectiveFilters.state} loses ${volLostPct} monthly volume (${formatCompactNumber(sim.transactionDelta, true)} transactions / ${formatCompactNumber(sim.volumeUcDelta, true)} UC / ${formatCompactNumber(sim.volumePcDelta, true)} PC). GSV and NSV ${nsvGrows ? `grow by ${formatSignedPct(sim.nsvImpactPct)} (+${formatCompactCurrency(sim.nsvDeltaInr)})` : `dip by ${formatAbsPct(sim.nsvImpactPct)} (${formatCompactCurrency(sim.nsvDeltaInr, true)}, ${formatCompactCurrency(sim.baseNsvInr)} → ${formatCompactCurrency(sim.simNsvInr)}) because volume falls faster than the price increase`}. Bottler GP ${bottlerGpGrows ? `grows ${formatSignedPct(sim.bottlerGpImpactPct)} (${formatCompactCurrency(sim.bottlerGpDeltaInr, true)}, Bottler GM% ${formatSignedPts(sim.bottlerGmImpactPts)})` : `moves ${formatSignedPct(sim.bottlerGpImpactPct)}`} and System GP ${systemGpGrows ? `grows ${formatSignedPct(sim.systemGpImpactPct)} (${formatCompactCurrency(sim.systemGpDeltaInr, true)}, System GM% ${formatSignedPts(sim.systemGmImpactPts)})` : `moves ${formatSignedPct(sim.systemGpImpactPct)} (${formatCompactCurrency(sim.systemGpDeltaInr, true)})`}.`,
      metaLine: `${effectiveFilters.state} · ${sprite2l.name} · Conjoint + sales history model (${sim.confidence} confidence)`,
      highlights: buildSimulationKpiHighlights(sim),
      table: {
        headers: [
          'Metric (per avg month)',
          `Base (₹${sim.currentPrice})`,
          `Simulated (₹${sim.newPrice})`,
          'Change',
          'Grows?',
        ],
        rows: buildSimulationTableRows(sim, true),
      },
      followUps: [
        {
          label: `Open ${sprite2l.name} ₹${sprite2l.shelfPrice} → ₹95 in Price Simulator`,
          openSimulator: { skuId: sprite2l.id, targetPrice: 95 },
        },
        {
          label: `Test NSV-best price (₹${sprite2l.nsvBestPrice}) for ${sprite2l.name}`,
          query: `What happens to volume, NSV and GP if ${sprite2l.name} goes from ₹${sprite2l.shelfPrice} to ₹${sprite2l.nsvBestPrice} in ${effectiveFilters.state}?`,
        },
        {
          label: `Where does the lost ${sprite2l.name} volume go?`,
          query: `Where does the lost ${sprite2l.name} volume go at ₹95 in ${effectiveFilters.state}?`,
        },
      ],
    };
  }

  // Q2 or direct price query e.g. "Thums Up 35"
  if (
    questionId === 'q2' ||
    questionId === 'q-ladder-5' ||
    questionId === 'q-ladder-2' ||
    (mentionedSku && candidatePrices.length > 0)
  ) {
    const targetSku = mentionedSku ?? allStateSkus[0];
    const targetPriceRaw =
      candidatePrices.length > 0
        ? candidatePrices[candidatePrices.length - 1]
        : questionId === 'q-ladder-5'
          ? 85
          : questionId === 'q-ladder-2'
            ? 45
            : targetSku.id === 'thums-up-750'
              ? 35
              : targetSku.nsvBestPrice;
    const sim = await runPriceSimulation(
      effectiveFilters,
      targetSku.id,
      targetPriceRaw
    );
    const direction =
      sim.newPrice < sim.currentPrice
        ? 'cuts'
        : sim.newPrice > sim.currentPrice
          ? 'increases'
          : 'holds';
    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `Moving ${targetSku.name} from ₹${sim.currentPrice} to ₹${sim.newPrice} (${formatSignedPct(sim.priceChangePct)} price ${direction}) in ${effectiveFilters.state} shifts monthly volume by ${formatSignedPct(sim.volumeUcImpactPct)} (${formatCompactNumber(sim.transactionDelta, true)} txns / ${formatCompactNumber(sim.volumeUcDelta, true)} UC / ${formatCompactNumber(sim.volumePcDelta, true)} PC). GSV moves ${formatSignedPct(sim.gsvImpactPct)} (${formatCompactCurrency(sim.gsvDeltaInr, true)}) and NSV moves ${formatSignedPct(sim.nsvImpactPct)} (${formatCompactCurrency(sim.nsvDeltaInr, true)}), while Bottler GP moves ${formatSignedPct(sim.bottlerGpImpactPct)} (${formatCompactCurrency(sim.bottlerGpDeltaInr, true)}, GM ${formatSignedPts(sim.bottlerGmImpactPts)}) and System GP moves ${formatSignedPct(sim.systemGpImpactPct)} (${formatCompactCurrency(sim.systemGpDeltaInr, true)}, GM ${formatSignedPts(sim.systemGmImpactPts)}).`,
      metaLine: `${effectiveFilters.state} · ${targetSku.name} · Base ${formatCompactNumber(sim.baseVolumeUc)} UC → Sim ${formatCompactNumber(sim.simVolumeUc)} UC`,
      highlights: buildSimulationKpiHighlights(sim),
      table: {
        headers: [
          'Metric (per avg month)',
          `Base (₹${sim.currentPrice})`,
          `Simulated (₹${sim.newPrice})`,
          'Change',
        ],
        rows: buildSimulationTableRows(sim, false),
      },
      followUps: [
        {
          label: `Open ${targetSku.name} ₹${sim.currentPrice} → ₹${sim.newPrice} in Price Simulator`,
          openSimulator: { skuId: targetSku.id, targetPrice: sim.newPrice },
        },
        {
          label: `Test GP-best price (₹${sim.gpBestPrice}) for ${targetSku.name}`,
          query: `What happens if ${targetSku.name} goes to ₹${sim.gpBestPrice}?`,
        },
      ],
    };
  }

  // Q1: Most price sensitive packs
  if (
    questionId === 'q1' ||
    q.includes('most price sensitive') ||
    q.includes('elastic') ||
    q.includes('sensitivity')
  ) {
    const sorted = [...pool].sort(
      (a, b) => a.recommendedElasticity - b.recommendedElasticity
    );
    const top3 = sorted.slice(0, 3);
    const least = sorted[sorted.length - 1];
    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `In ${filters.state} (${filters.category} · ${filters.packType === 'All' ? 'All packs' : filters.packType}), ${top3[0].name} is the most price-sensitive pack (recommended elasticity ${top3[0].recommendedElasticity}), followed by ${top3[1]?.name ?? 'N/A'} (${top3[1]?.recommendedElasticity ?? ''}) and ${top3[2]?.name ?? 'N/A'} (${top3[2]?.recommendedElasticity ?? ''}). Across the portfolio, PET 750.00ML packs show sharper price sensitivity than PET 2.25L take-home packs such as ${least.name} (${least.recommendedElasticity}).`,
      metaLine: `${filters.state} · Ranked by blended Sales + Conjoint Survey elasticity · Baseline KPIs shown for ${pool.length} packs in scope`,
      highlights: buildPortfolioBaselineKpis(pool),
      table: {
        headers: [
          'SKU',
          'Pack',
          'Shelf price',
          'Sales read',
          'Survey read',
          'Agreement',
        ],
        rows: sorted.slice(0, 6).map((s) => [
          s.name,
          s.pack,
          `₹${s.shelfPrice}`,
          `${s.salesReadElasticity.toFixed(2)}`,
          `${s.surveyReadElasticity.toFixed(2)}`,
          s.agreement,
        ]),
      },
      followUps: [
        {
          label: `Simulate ${top3[0].name} at ₹${top3[0].nsvBestPrice} (NSV-best)`,
          openSimulator: { skuId: top3[0].id, targetPrice: top3[0].nsvBestPrice },
        },
        {
          label: 'Check HHP penetration & Nielsen share',
          query: `How is our sparkling portfolio doing with shoppers (HHP) and in stores (Nielsen) in ${filters.state}?`,
        },
      ],
    };
  }

  // New Q1: Pack Performance / Penetration Analysis — "How is my OTG (or Party) pack performing?"
  if (
    questionId === 'q1-pack-perf' ||
    questionId === 'q4' ||
    q.includes('otg') ||
    (q.includes('party') && q.includes('performing')) ||
    (q.includes('pack') && q.includes('performing')) ||
    q.includes('2.25l at inr 100') ||
    (q.includes('distinct roles') && q.includes('performing'))
  ) {
    const defaultPack: '740ml' | '2.25l' =
      q.includes('party') && !q.includes('otg') ? '2.25l' : '740ml';
    const dashboard = buildTelanganaRoleOfPackDashboard(defaultPack);

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `Telangana Sparkling Pack Performance — switch between OTG (740ml at INR 40) and Party (2.25L at INR 100) below.`,
      metaLine: 'Telangana · Sparkling Portfolio',
      roleOfPackDashboard: dashboard,
      followUps: [
        {
          label: 'Simulate Q2: 740ml ₹35 → ₹40 (ALL)',
          openSimulator: {
            skuId: 'coca-cola-750',
            targetPrice: 40,
            presetId: 'q2-740-price-up',
            brandGroup: 'ALL',
          },
        },
        {
          label: 'Simulate Q5: 2.25L ₹90 → ₹100 (ALL)',
          openSimulator: {
            skuId: 'coca-cola-2l',
            targetPrice: 100,
            presetId: 'q5-225l-price-up',
            brandGroup: 'ALL',
          },
        },
      ],
    };
  }

  // New Q2–Q5: Predefined Simulation Questions
  const detectedPresetId: ScenarioPresetId | undefined =
    questionId === 'q2-740-price-up' ||
    questionId === 'q3-740-to-600-all' ||
    questionId === 'q4-740-to-600-tu-sprite' ||
    questionId === 'q5-225l-price-up'
      ? questionId
      : q.includes('740ml') && q.includes('600ml') && (q.includes('thums') || q.includes('sprite'))
        ? 'q4-740-to-600-tu-sprite'
        : q.includes('740ml') && q.includes('600ml')
          ? 'q3-740-to-600-all'
          : q.includes('740ml') && q.includes('35') && q.includes('40')
            ? 'q2-740-price-up'
            : q.includes('2.25l') && q.includes('90') && q.includes('100')
              ? 'q5-225l-price-up'
              : undefined;

  if (detectedPresetId) {
    const availableBrandGroups: BrandGroup[] = ['ALL', 'CFL', 'TS'];
    const defaultBrandGroup: BrandGroup =
      detectedPresetId === 'q4-740-to-600-tu-sprite' ? 'TS' : 'ALL';
    const sim = await runPresetSimulation(
      effectiveFilters,
      detectedPresetId,
      defaultBrandGroup
    );
    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `${sim.changeType === 'packSize' ? 'Pack size change' : 'Price change'} simulation in ${effectiveFilters.state}. Select a Brand Grouping (ALL, CFL, TS) below to inspect the scenario summary, KPI tiles, volume sourcing, and value chain.`,
      metaLine: `${effectiveFilters.state} · Brand Grouping Granularity (ALL / CFL / TS)`,
      simulationCard: {
        presetId: detectedPresetId,
        availableBrandGroups,
        defaultBrandGroup,
        initialResult: sim,
      },
      followUps: [
        {
          label: `Open "${sim.scenarioTitle}" in Price Simulator`,
          openSimulator: {
            skuId: sim.sku.id,
            targetPrice: sim.newPrice,
            presetId: detectedPresetId,
            brandGroup: defaultBrandGroup,
          },
        },
      ],
    };
  }

  // Q5, q-hhp-3, q-hhp-4 or general HHP & Nielsen portfolio queries
  if (
    questionId === 'q5' ||
    questionId === 'q-hhp-3' ||
    questionId === 'q-hhp-4' ||
    q.includes('hhp') ||
    q.includes('nielsen') ||
    q.includes('shopper') ||
    q.includes('household') ||
    q.includes('repeat') ||
    q.includes('penetration') ||
    q.includes('share') ||
    q.includes('store')
  ) {
    const byPen = [...pool].sort(
      (a, b) => b.hhpNielsen.hhPenetrationPct - a.hhpNielsen.hhPenetrationPct
    );
    const byRepeat = [...pool].sort(
      (a, b) => b.hhpNielsen.repeatRatePct - a.hhpNielsen.repeatRatePct
    );
    const topRecruiter = byPen[0];
    const topRepeat = byRepeat[0];
    const highestOos = [...pool].sort(
      (a, b) => b.hhpNielsen.oosPct - a.hhpNielsen.oosPct
    )[0];

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `Across ${filters.state} (${filters.category}), ${topRecruiter.name} leads household reach at ${topRecruiter.hhpNielsen.hhPenetrationPct}% HHP penetration, while ${topRepeat.name} drives the strongest loyalty (${topRepeat.hhpNielsen.repeatRatePct}% repeat rate) with relatively low price sensitivity (${topRepeat.recommendedElasticity}). In Nielsen retail audit, 750ml PET packs carry highest value share while ${highestOos.name} shows the highest store out-of-stock at ${highestOos.hhpNielsen.oosPct}% (illustrative HHP & Nielsen placeholders).`,
      metaLine: `${filters.state} · HHP Household Panel & Nielsen Retail Audit · Baseline KPIs for ${pool.length} packs in scope`,
      highlights: buildPortfolioBaselineKpis(pool),
      table: {
        headers: [
          'SKU',
          'HHP Penetration',
          'Repeat Rate',
          'Nielsen Share',
          'Numeric Dist.',
          'OOS %',
          'Elasticity',
        ],
        rows: byPen.slice(0, 6).map((s) => [
          s.name,
          `${s.hhpNielsen.hhPenetrationPct}%`,
          `${s.hhpNielsen.repeatRatePct}%`,
          `${s.hhpNielsen.nielsenValueSharePct}%`,
          `${s.hhpNielsen.numericDistPct}%`,
          `${s.hhpNielsen.oosPct}%`,
          `${s.recommendedElasticity.toFixed(2)}`,
        ]),
      },
      followUps: [
        {
          label: `Simulate price drop on ${topRecruiter.name}`,
          openSimulator: {
            skuId: topRecruiter.id,
            targetPrice: topRecruiter.nsvBestPrice,
          },
        },
        {
          label: 'Simulate Thums Up PET 750.00ML ₹40 → ₹35',
          openSimulator: { skuId: 'thums-up-750', targetPrice: 35 },
        },
      ],
    };
  }

  // Price ladder / GP upside / agreement queries
  if (
    questionId === 'q-ladder-1' ||
    questionId === 'q-ladder-3' ||
    questionId === 'q-ladder-4' ||
    q.includes('ladder') ||
    q.includes('litre') ||
    q.includes('upside') ||
    q.includes('agreement')
  ) {
    const ladder = [...pool].sort((a, b) => a.pricePerLitre - b.pricePerLitre);
    const gpUpside = [...pool].sort((a, b) => {
      const aBest =
        a.curvePoints.find((p) => p.price === a.gpBestPrice)?.gpPct ?? 0;
      const bBest =
        b.curvePoints.find((p) => p.price === b.gpBestPrice)?.gpPct ?? 0;
      return bBest - aBest;
    })[0];
    const upsideSim = await runPriceSimulation(
      effectiveFilters,
      gpUpside.id,
      gpUpside.gpBestPrice
    );
    const isUpsideQuery = questionId === 'q-ladder-3' || q.includes('upside');

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `In ${filters.state}, the ₹/litre price ladder steps cleanly down as pack size increases across PET 750.00ML and PET 2.25L: PET 750.00ML sits at ₹53/L, while PET 2.25L sits at ₹40/L (-25% vs PET 750.00ML). For Gross Profit expansion, ${gpUpside.name} shows the strongest upside (${formatSignedPct(upsideSim.bottlerGpImpactPct)} Bottler GP / ${formatCompactCurrency(upsideSim.bottlerGpDeltaInr, true)} and ${formatSignedPct(upsideSim.systemGpImpactPct)} System GP at ₹${gpUpside.gpBestPrice}).`,
      metaLine: isUpsideQuery
        ? `${filters.state} · Top GP-upside scenario: ${gpUpside.name} ₹${gpUpside.shelfPrice} → ₹${gpUpside.gpBestPrice}`
        : `${filters.state} · Pack-Price Ladder (PET 750.00ML & PET 2.25L) · Baseline KPIs for ${pool.length} packs in scope`,
      highlights: isUpsideQuery
        ? buildSimulationKpiHighlights(upsideSim)
        : buildPortfolioBaselineKpis(pool),
      table: {
        headers: [
          'Pack format',
          'Shelf price',
          '₹ / Litre',
          'NSV-best price',
          'GP-best price',
        ],
        rows: ladder.slice(0, 6).map((s) => [
          s.name,
          `₹${s.shelfPrice}`,
          `₹${s.pricePerLitre}/L`,
          `₹${s.nsvBestPrice}`,
          `₹${s.gpBestPrice}`,
        ]),
      },
      followUps: [
        {
          label: `Open ${gpUpside.name} at ₹${gpUpside.gpBestPrice} in Price Simulator`,
          openSimulator: {
            skuId: gpUpside.id,
            targetPrice: gpUpside.gpBestPrice,
          },
        },
      ],
    };
  }

  // Fallback intelligent summary
  const defaultSku = mentionedSku ?? pool[0];
  const baseSim = computeSimulation(defaultSku, defaultSku.shelfPrice);
  const upsideSim = computeSimulation(defaultSku, defaultSku.gpBestPrice);
  return {
    id: `msg-${Date.now()}`,
    sender: 'jarvis',
    timestamp: nowTime(),
    text: `Here is the RGM read for ${defaultSku.name} in ${filters.state} (${filters.category}): current shelf price is ₹${defaultSku.shelfPrice} (₹${defaultSku.pricePerLitre}/L) with blended elasticity of ${defaultSku.recommendedElasticity} (${defaultSku.agreement} agreement between Sales history ${defaultSku.salesReadElasticity} and Conjoint survey ${defaultSku.surveyReadElasticity}). NSV peaks at ₹${defaultSku.nsvBestPrice} while Bottler GP peaks at ₹${defaultSku.gpBestPrice} (${formatCompactCurrency(upsideSim.bottlerGpDeltaInr, true)} / mo).`,
    metaLine: `${filters.state} · ${defaultSku.name} · Base ${formatCompactNumber(baseSim.baseTransactions)} txns (${formatCompactNumber(baseSim.baseVolumeUc)} UC) / mo`,
    highlights: buildPortfolioBaselineKpis([defaultSku]),
    followUps: [
      {
        label: `Simulate ${defaultSku.name} at ₹${defaultSku.nsvBestPrice} in Price Simulator`,
        openSimulator: {
          skuId: defaultSku.id,
          targetPrice: defaultSku.nsvBestPrice,
        },
      },
      {
        label: `Simulate ${defaultSku.name} at ₹${defaultSku.gpBestPrice} (GP-best)`,
        openSimulator: {
          skuId: defaultSku.id,
          targetPrice: defaultSku.gpBestPrice,
        },
      },
    ],
  };
}
