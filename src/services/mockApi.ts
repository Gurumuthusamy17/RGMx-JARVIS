import appConfigJson from '../data/appConfig.json';
import objectivesJson from '../data/objectives.json';
import quickScenariosJson from '../data/quickScenarios.json';
import {
  AppBootstrapConfig,
  BusinessObjective,
  CategoryFilter,
  ChatComparisonChart,
  ChatMessage,
  GlobalFilters,
  InsightsDatasetResponse,
  QuickScenarioPreset,
  SavedScenario,
  SimulationResult,
  SkuRecord,
} from '../types/rgm';
import {
  buildSkuCatalog,
  computeSimulation,
  snapToTestedPrice,
} from './simulationEngine';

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
    if (filters.packType === '600 - 750 ml' && sku.pack !== '600 - 750 ml')
      return false;
    if (filters.packType === '2 L' && sku.pack !== '2 L') return false;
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

export async function fetchInsightsData(
  filters: GlobalFilters
): Promise<InsightsDatasetResponse> {
  await delay(140);
  const skus = filterSkus(filters);
  const readyForModelling = skus.filter((s) => s.status === 'Ready').length;
  const priceLadder = [...skus].sort((a, b) => a.pricePerLitre - b.pricePerLitre);
  const geoMeta = appConfig.geographyMeta[filters.state];

  return {
    state: filters.state,
    category: filters.category,
    packType: filters.packType,
    skusInScope: skus.length,
    readyForModelling,
    salesHistoryMonths: 36,
    surveyRespondents: geoMeta?.surveyRespondents ?? 620,
    skus,
    priceLadder,
  };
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

function readStoredScenarios(): SavedScenario[] {
  try {
    const raw = window.localStorage.getItem(SCENARIOS_STORAGE_KEY);
    if (!raw) return inMemoryScenariosFallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const valid = parsed
        .map((item) =>
          item?.state === 'Telengana' ? { ...item, state: 'Telangana' } : item
        )
        .filter(
          (item) =>
            (item?.state === 'Telangana' || item?.state === 'Uttar Pradesh') &&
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
    owner: 'RGM Lead (Sangam Beverages)',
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

function buildSimulationChart(sim: SimulationResult): ChatComparisonChart {
  return {
    title: `Base (₹${sim.currentPrice}) vs Simulated (₹${sim.newPrice}) — ${sim.sku.name}`,
    subtitle: `${sim.sku.state} · per average month · volume loss vs NSV & GP growth`,
    baseLegend: `Base (₹${sim.currentPrice})`,
    simLegend: `Simulated (₹${sim.newPrice})`,
    items: [
      {
        label: 'Volume (lakh)',
        baseValue: sim.baseVolumeLakh,
        simValue: sim.simVolumeLakh,
        baseLabel: `${sim.baseVolumeLakh.toFixed(1)}L`,
        simLabel: `${sim.simVolumeLakh.toFixed(1)}L`,
        deltaPct: sim.volumeImpactPct,
        statusLabel:
          sim.volumeImpactPct < 0
            ? 'Loses vol'
            : sim.volumeImpactPct > 0
              ? 'Gains vol'
              : 'Flat',
        statusTone:
          sim.volumeImpactPct > 0
            ? 'positive'
            : sim.volumeImpactPct < 0
              ? 'negative'
              : 'neutral',
      },
      {
        label: 'NSV (₹ lakh)',
        baseValue: sim.baseNsvLakh,
        simValue: sim.simNsvLakh,
        baseLabel: `₹${sim.baseNsvLakh.toFixed(1)}L`,
        simLabel: `₹${sim.simNsvLakh.toFixed(1)}L`,
        deltaPct: sim.nsvImpactPct,
        statusLabel:
          sim.nsvImpactPct > 0
            ? 'Grows'
            : sim.nsvImpactPct < 0
              ? 'Declines'
              : 'Flat',
        statusTone:
          sim.nsvImpactPct > 0
            ? 'positive'
            : sim.nsvImpactPct < 0
              ? 'negative'
              : 'neutral',
      },
      {
        label: 'Gross profit* (₹ lakh)',
        baseValue: sim.baseGpLakh,
        simValue: sim.simGpLakh,
        baseLabel: `₹${sim.baseGpLakh.toFixed(1)}L`,
        simLabel: `₹${sim.simGpLakh.toFixed(1)}L`,
        deltaPct: sim.gpImpactPct,
        statusLabel:
          sim.gpImpactPct > 0
            ? 'Grows'
            : sim.gpImpactPct < 0
              ? 'Declines'
              : 'Flat',
        statusTone:
          sim.gpImpactPct > 0
            ? 'positive'
            : sim.gpImpactPct < 0
              ? 'negative'
              : 'neutral',
      },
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
  const effectiveFilters: GlobalFilters =
    q.includes('telangana') || q.includes('telengana')
      ? { ...filters, state: 'Telangana' }
      : q.includes('uttar pradesh')
        ? { ...filters, state: 'Uttar Pradesh' }
        : filters;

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
    const lostTotal = Math.abs(sim.volumeDeltaLakh);
    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `At ₹${sim.newPrice} in ${effectiveFilters.state}, ${targetSku.name} loses ${Math.abs(sim.volumeImpactPct)}% volume (${lostTotal.toFixed(1)} lakh bottles/month): ${targetSku.switching.competitorPct}% shifts to competitors, ${targetSku.switching.ownSkusPct}% is recaptured by own SKUs (led by ${targetSku.switching.mainOwnSku}), and ${targetSku.switching.leavesCategoryPct}% leaves the category.`,
      metaLine: `${effectiveFilters.state} · ${targetSku.name} · Conjoint switching model`,
      table: {
        headers: ['Lost volume destination', 'Share', 'Est. volume'],
        rows: [
          [
            'Competitor brands',
            `${targetSku.switching.competitorPct}%`,
            `${((lostTotal * targetSku.switching.competitorPct) / 100).toFixed(2)} lakh`,
          ],
          [
            `Own SKUs (led by ${targetSku.switching.mainOwnSku})`,
            `${targetSku.switching.ownSkusPct}%`,
            `${((lostTotal * targetSku.switching.ownSkusPct) / 100).toFixed(2)} lakh`,
          ],
          [
            'Leaves category altogether',
            `${targetSku.switching.leavesCategoryPct}%`,
            `${((lostTotal * targetSku.switching.leavesCategoryPct) / 100).toFixed(2)} lakh`,
          ],
        ],
      },
      followUps: [
        {
          label: `Open ${targetSku.name} ₹${sim.currentPrice} → ₹${sim.newPrice} in Price Simulator`,
          openSimulator: { skuId: targetSku.id, targetPrice: sim.newPrice },
        },
        {
          label: 'View switching matrix in Data & Price Insights',
          openInsights: true,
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
    const nsvGrows = sim.nsvImpactPct > 0;
    const gpGrows = sim.gpImpactPct > 0;
    const volLostPct = Math.abs(sim.volumeImpactPct).toFixed(1);
    const volLostLakh = Math.abs(sim.volumeDeltaLakh).toFixed(1);

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `Taking ${sprite2l.name} from ₹${sprite2l.shelfPrice} to ₹95 (+${sim.priceChangePct.toFixed(1)}% price) in ${effectiveFilters.state} loses ${volLostPct}% monthly volume (-${volLostLakh} lakh bottles, from ${sim.baseVolumeLakh.toFixed(1)} lakh to ${sim.simVolumeLakh.toFixed(1)} lakh). NSV ${nsvGrows ? `still grows by +${sim.nsvImpactPct.toFixed(1)}% (+₹${sim.nsvDeltaLakh.toFixed(1)} lakh)` : `does not grow — it dips by ${Math.abs(sim.nsvImpactPct).toFixed(1)}% (-₹${Math.abs(sim.nsvDeltaLakh).toFixed(1)} lakh, ₹${sim.baseNsvLakh.toFixed(1)}L → ₹${sim.simNsvLakh.toFixed(1)}L) because volume falls faster than the price increase`}. Indicative Gross Profit ${gpGrows ? `still grows by +${sim.gpImpactPct.toFixed(1)}% (+₹${sim.gpDeltaLakh.toFixed(1)} lakh, ₹${sim.baseGpLakh.toFixed(1)}L → ₹${sim.simGpLakh.toFixed(1)}L)` : `moves by ${sim.gpImpactPct.toFixed(1)}%`}, lifting GP margin by ${sim.marginImpactPts >= 0 ? '+' : ''}${sim.marginImpactPts.toFixed(1)} pts (${sim.baseMarginPct.toFixed(1)}% → ${sim.simMarginPct.toFixed(1)}%; ₹95 is the GP-best price).`,
      metaLine: `${effectiveFilters.state} · ${sprite2l.name} · Conjoint + sales history model (${sim.confidence} confidence)`,
      highlights: [
        {
          label: 'Volume lost',
          value: `${sim.volumeImpactPct.toFixed(1)}% (-${volLostLakh}L)`,
          tone: 'negative',
        },
        {
          label: 'NSV grows?',
          value: `${nsvGrows ? 'Yes' : 'No'} (${sim.nsvImpactPct >= 0 ? '+' : ''}${sim.nsvImpactPct.toFixed(1)}%)`,
          tone: nsvGrows ? 'positive' : 'negative',
        },
        {
          label: 'GP grows?',
          value: `${gpGrows ? 'Yes' : 'No'} (${sim.gpImpactPct >= 0 ? '+' : ''}${sim.gpImpactPct.toFixed(1)}%)`,
          tone: gpGrows ? 'positive' : 'negative',
        },
        {
          label: 'Margin impact',
          value: `${sim.marginImpactPts >= 0 ? '+' : ''}${sim.marginImpactPts.toFixed(1)} pts`,
          tone: sim.marginImpactPts >= 0 ? 'positive' : 'negative',
        },
      ],
      chart: buildSimulationChart(sim),
      table: {
        headers: [
          'Metric (per avg month)',
          `Base (₹${sim.currentPrice})`,
          `Simulated (₹${sim.newPrice})`,
          'Change',
          'Grows?',
        ],
        rows: [
          [
            'Volume (lakh bottles)',
            `${sim.baseVolumeLakh.toFixed(1)}`,
            `${sim.simVolumeLakh.toFixed(1)}`,
            `${sim.volumeImpactPct.toFixed(1)}% (-${volLostLakh}L)`,
            'Loses volume',
          ],
          [
            'NSV (₹ lakh)',
            `₹${sim.baseNsvLakh.toFixed(1)}`,
            `₹${sim.simNsvLakh.toFixed(1)}`,
            `${sim.nsvImpactPct >= 0 ? '+' : ''}${sim.nsvImpactPct.toFixed(1)}% (${sim.nsvDeltaLakh >= 0 ? '+' : '-'}₹${Math.abs(sim.nsvDeltaLakh).toFixed(1)}L)`,
            nsvGrows ? 'Yes' : 'No',
          ],
          [
            'Gross profit* (₹ lakh)',
            `₹${sim.baseGpLakh.toFixed(1)}`,
            `₹${sim.simGpLakh.toFixed(1)}`,
            `${sim.gpImpactPct >= 0 ? '+' : ''}${sim.gpImpactPct.toFixed(1)}% (${sim.gpDeltaLakh >= 0 ? '+' : '-'}₹${Math.abs(sim.gpDeltaLakh).toFixed(1)}L)`,
            gpGrows ? 'Yes' : 'No',
          ],
          [
            'GP margin (% NSV)',
            `${sim.baseMarginPct.toFixed(1)}%`,
            `${sim.simMarginPct.toFixed(1)}%`,
            `${sim.marginImpactPts >= 0 ? '+' : ''}${sim.marginImpactPts.toFixed(1)} pts`,
            sim.marginImpactPts > 0 ? 'Yes' : 'No',
          ],
        ],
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
        {
          label: 'View SKU curve & readiness in Data & Price Insights',
          openInsights: true,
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
      text: `Moving ${targetSku.name} from ₹${sim.currentPrice} to ₹${sim.newPrice} (${sim.priceChangePct > 0 ? '+' : ''}${sim.priceChangePct}% price ${direction}) in ${effectiveFilters.state} shifts monthly volume by ${sim.volumeImpactPct > 0 ? '+' : ''}${sim.volumeImpactPct}% (${sim.volumeDeltaLakh > 0 ? '+' : ''}${sim.volumeDeltaLakh} lakh bottles) and NSV by ${sim.nsvImpactPct > 0 ? '+' : ''}${sim.nsvImpactPct}% (${sim.nsvDeltaLakh > 0 ? '+' : ''}₹${sim.nsvDeltaLakh} lakh). Indicative Gross Profit moves ${sim.gpImpactPct > 0 ? '+' : ''}${sim.gpImpactPct}% (${sim.gpDeltaLakh > 0 ? '+' : ''}₹${sim.gpDeltaLakh} lakh), shifting margin by ${sim.marginImpactPts > 0 ? '+' : ''}${sim.marginImpactPts} pts.`,
      metaLine: `${effectiveFilters.state} · ${targetSku.name} · Base ${sim.baseVolumeLakh} lakh → Sim ${sim.simVolumeLakh} lakh`,
      highlights: [
        {
          label: 'Volume impact',
          value: `${sim.volumeImpactPct > 0 ? '+' : ''}${sim.volumeImpactPct}%`,
          tone: sim.volumeImpactPct >= 0 ? 'positive' : 'negative',
        },
        {
          label: 'NSV impact',
          value: `${sim.nsvImpactPct > 0 ? '+' : ''}${sim.nsvImpactPct}%`,
          tone: sim.nsvImpactPct >= 0 ? 'positive' : 'negative',
        },
        {
          label: 'GP impact (indicative)',
          value: `${sim.gpImpactPct > 0 ? '+' : ''}${sim.gpImpactPct}%`,
          tone: sim.gpImpactPct >= 0 ? 'positive' : 'negative',
        },
        {
          label: 'Margin impact',
          value: `${sim.marginImpactPts > 0 ? '+' : ''}${sim.marginImpactPts} pts`,
          tone: sim.marginImpactPts >= 0 ? 'positive' : 'negative',
        },
      ],
      chart: buildSimulationChart(sim),
      table: {
        headers: [
          'Metric (per avg month)',
          `Base (₹${sim.currentPrice})`,
          `Simulated (₹${sim.newPrice})`,
          'Change',
        ],
        rows: [
          [
            'Volume (lakh bottles)',
            `${sim.baseVolumeLakh}`,
            `${sim.simVolumeLakh}`,
            `${sim.volumeImpactPct > 0 ? '+' : ''}${sim.volumeImpactPct}%`,
          ],
          [
            'NSV (₹ lakh)',
            `₹${sim.baseNsvLakh}`,
            `₹${sim.simNsvLakh}`,
            `${sim.nsvImpactPct > 0 ? '+' : ''}${sim.nsvImpactPct}%`,
          ],
          [
            'Gross profit* (₹ lakh)',
            `₹${sim.baseGpLakh}`,
            `₹${sim.simGpLakh}`,
            `${sim.gpImpactPct > 0 ? '+' : ''}${sim.gpImpactPct}%`,
          ],
          [
            'GP margin (% NSV)',
            `${sim.baseMarginPct}%`,
            `${sim.simMarginPct}%`,
            `${sim.marginImpactPts > 0 ? '+' : ''}${sim.marginImpactPts} pts`,
          ],
        ],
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
        {
          label: 'View SKU readiness & sensitivity',
          openInsights: true,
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
      text: `In ${filters.state} (${filters.category} · ${filters.packType === 'All' ? 'All packs' : filters.packType}), ${top3[0].name} is the most price-sensitive pack (recommended elasticity ${top3[0].recommendedElasticity}), followed by ${top3[1]?.name ?? 'N/A'} (${top3[1]?.recommendedElasticity ?? ''}) and ${top3[2]?.name ?? 'N/A'} (${top3[2]?.recommendedElasticity ?? ''}). Across the portfolio, 600 - 750 ml packs show sharper price sensitivity than 2 L take-home packs such as ${least.name} (${least.recommendedElasticity}).`,
      metaLine: `${filters.state} · Ranked by blended Sales + Conjoint Survey elasticity`,
      highlights: [
        {
          label: 'Most sensitive',
          value: `${top3[0].name} (${top3[0].recommendedElasticity})`,
          tone: 'negative',
        },
        {
          label: 'Least sensitive',
          value: `${least.name} (${least.recommendedElasticity})`,
          tone: 'positive',
        },
        {
          label: 'SKUs in scope',
          value: `${pool.length} packs`,
          tone: 'neutral',
        },
      ],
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
          label: 'View all SKUs in Data & Price Insights',
          openInsights: true,
        },
        {
          label: 'Check HHP penetration & Nielsen share',
          query: `How is our sparkling portfolio doing with shoppers (HHP) and in stores (Nielsen) in ${filters.state}?`,
        },
      ],
    };
  }

  // Q4 or Q5: HHP & Nielsen portfolio / households & repeat
  if (
    questionId === 'q4' ||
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
      metaLine: `${filters.state} · HHP Household Panel & Nielsen Retail Audit (illustrative)`,
      highlights: [
        {
          label: 'Top HH reach',
          value: `${topRecruiter.name} (${topRecruiter.hhpNielsen.hhPenetrationPct}%)`,
          tone: 'positive',
        },
        {
          label: 'Highest repeat',
          value: `${topRepeat.name} (${topRepeat.hhpNielsen.repeatRatePct}%)`,
          tone: 'positive',
        },
        {
          label: 'Watchout OOS',
          value: `${highestOos.name} (${highestOos.hhpNielsen.oosPct}%)`,
          tone: 'negative',
        },
      ],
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
          label: 'Simulate Thums Up 750ml ₹40 → ₹35',
          openSimulator: { skuId: 'thums-up-750', targetPrice: 35 },
        },
        {
          label: 'Open Data & Price Insights',
          openInsights: true,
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
    const gpBestGain =
      gpUpside.curvePoints.find((p) => p.price === gpUpside.gpBestPrice)
        ?.gpPct ?? 0;

    return {
      id: `msg-${Date.now()}`,
      sender: 'jarvis',
      timestamp: nowTime(),
      text: `In ${filters.state}, the ₹/litre price ladder steps cleanly down as pack size increases across 600 - 750 ml and 2 L: 600ml sits at ₹63/L, 750ml at ₹53/L (-16% per litre), and 2 L at ₹45/L (-15% vs 750ml). For Gross Profit expansion, ${gpUpside.name} shows the strongest upside (+${gpBestGain}% GP at ₹${gpUpside.gpBestPrice}, +₹${gpUpside.opportunityValueLakh} lakh indicative opportunity).`,
      metaLine: `${filters.state} · Pack-Price Ladder (600 - 750 ml & 2 L) & Conjoint Optimization`,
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
        {
          label: 'View Price Ladder in Data & Price Insights',
          openInsights: true,
        },
      ],
    };
  }

  // Fallback intelligent summary
  const defaultSku = mentionedSku ?? pool[0];
  return {
    id: `msg-${Date.now()}`,
    sender: 'jarvis',
    timestamp: nowTime(),
    text: `Here is the RGM read for ${defaultSku.name} in ${filters.state} (${filters.category}): current shelf price is ₹${defaultSku.shelfPrice} (₹${defaultSku.pricePerLitre}/L) with blended elasticity of ${defaultSku.recommendedElasticity} (${defaultSku.agreement} agreement between Sales history ${defaultSku.salesReadElasticity} and Conjoint survey ${defaultSku.surveyReadElasticity}). NSV peaks at ₹${defaultSku.nsvBestPrice} while indicative Gross Profit peaks at ₹${defaultSku.gpBestPrice} (+₹${defaultSku.opportunityValueLakh} lakh upside).`,
    metaLine: `${filters.state} · ${defaultSku.name} · Base ${defaultSku.baseVolumeLakh} lakh bottles/mo`,
    highlights: [
      { label: 'Today price', value: `₹${defaultSku.shelfPrice}`, tone: 'neutral' },
      { label: 'NSV-best', value: `₹${defaultSku.nsvBestPrice}`, tone: 'positive' },
      { label: 'GP-best', value: `₹${defaultSku.gpBestPrice}`, tone: 'positive' },
      {
        label: 'HHP penetration',
        value: `${defaultSku.hhpNielsen.hhPenetrationPct}%`,
        tone: 'neutral',
      },
    ],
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
      {
        label: 'View SKU readiness in Data & Price Insights',
        openInsights: true,
      },
    ],
  };
}
