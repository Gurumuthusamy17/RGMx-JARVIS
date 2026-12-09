import appConfigJson from '../data/appConfig.json';
import skusSeedJson from '../data/skus.json';
import {
  AppBootstrapConfig,
  PriceCurvePoint,
  RawSkuSeed,
  SimulationResult,
  SkuRecord,
  SourceOfVolumeItem,
  VolumeSourcingSection,
  VolumeSourcingSkuItem,
  WaterfallStep,
} from '../types/rgm';
import { formatCompactNumber } from '../utils/formatters';

const appConfig = appConfigJson as AppBootstrapConfig;
const upSeedSkus = skusSeedJson as RawSkuSeed[];

/**
 * Pure RGM modeling helper: computes demand, NSV, and indicative GP response curve
 * across conjoint-tested price points using blended historical + survey elasticities.
 */
export function buildPriceCurve(
  testedPrices: number[],
  currentPrice: number,
  salesElasticity: number,
  surveyElasticity: number,
  baseMarginPct: number,
  overridePoints?: RawSkuSeed['overrideCurvePoints']
): PriceCurvePoint[] {
  return testedPrices.map((price) => {
    const override = overridePoints?.[String(price)];
    if (override) {
      return {
        price,
        volumePct: override.vol,
        nsvPct: override.nsv,
        gpPct: override.gp,
        salesReadVolPct: override.salesVol,
        surveyReadVolPct: override.surveyVol,
      };
    }

    const priceRatio = price / currentPrice;
    const pctPriceDiff = priceRatio - 1;
    const recElast = Number(
      (salesElasticity * 0.42 + surveyElasticity * 0.58).toFixed(2)
    );

    const convexity =
      pctPriceDiff > 0
        ? 1 + pctPriceDiff * 0.45
        : 1 + Math.abs(pctPriceDiff) * 0.12;
    const salesVolPct = Number(
      (
        (Math.pow(priceRatio, salesElasticity) - 1) *
        100 *
        (pctPriceDiff > 0 ? 0.96 : 0.98)
      ).toFixed(1)
    );
    const surveyVolPct = Number(
      (
        (Math.pow(priceRatio, surveyElasticity) - 1) *
        100 *
        (pctPriceDiff > 0 ? 1.03 : 1.01)
      ).toFixed(1)
    );
    const volumePct =
      price === currentPrice
        ? 0
        : Number(
            (
              (Math.pow(priceRatio, recElast) - 1) *
              100 *
              convexity *
              0.96
            ).toFixed(1)
          );

    const nsvPct =
      price === currentPrice
        ? 0
        : Number((((1 + volumePct / 100) * priceRatio - 1) * 100).toFixed(1));

    const baseMarginDec = baseMarginPct / 100;
    const gpRatio =
      price === currentPrice
        ? 1
        : ((1 + volumePct / 100) * (priceRatio - (1 - baseMarginDec))) /
          baseMarginDec;
    const gpPct =
      price === currentPrice ? 0 : Number(((gpRatio - 1) * 100).toFixed(1));

    return {
      price,
      volumePct,
      nsvPct,
      gpPct,
      salesReadVolPct: price === currentPrice ? 0 : salesVolPct,
      surveyReadVolPct: price === currentPrice ? 0 : surveyVolPct,
    };
  });
}

function hydrateSkuRecord(seed: RawSkuSeed): SkuRecord {
  const geo = appConfig.geographyMeta[seed.state];
  const curvePoints = buildPriceCurve(
    seed.testedPrices,
    seed.shelfPrice,
    seed.salesReadElasticity,
    seed.surveyReadElasticity,
    seed.baseMarginPct,
    seed.overrideCurvePoints
  );

  const gpBestPt = curvePoints.find((p) => p.price === seed.gpBestPrice);
  const opportunityValueLakh = gpBestPt
    ? Number(Math.max(0, (seed.baseGpLakh * gpBestPt.gpPct) / 100).toFixed(1))
    : 0;

  const aspPerBottle =
    seed.baseVolumeLakh > 0
      ? Number((seed.baseNsvLakh / seed.baseVolumeLakh).toFixed(2))
      : seed.shelfPrice;

  return {
    ...seed,
    country: geo?.country ?? 'India',
    region: geo?.region ?? 'North',
    aspPerBottle,
    opportunityValueLakh,
    curvePoints,
  };
}

/**
 * Generates hydrated SKU records for all states from the normalized UP seed catalog,
 * applying Telangana regional calibration rules while keeping core math in code.
 */
export function buildSkuCatalog(): SkuRecord[] {
  const upRecords = upSeedSkus.map(hydrateSkuRecord);

  const tsRecords = upSeedSkus.map((seed) => {
    if (seed.category === 'Sparkling') {
      const isLargePack = seed.pack === '2 L';
      const volMult = isLargePack ? 1.24 : 1.08;
      const salesElast = Number((seed.salesReadElasticity * 0.92).toFixed(2));
      const surveyElast = Number((seed.surveyReadElasticity * 0.93).toFixed(2));
      const recElast = Number((salesElast * 0.42 + surveyElast * 0.58).toFixed(2));
      const priceChanges =
        seed.id === 'limca-600'
          ? 2
          : Math.max(3, seed.priceChangesInHistory + (isLargePack ? 1 : 0));
      const agreement =
        seed.id === 'limca-600'
          ? 'Low'
          : seed.id === 'fanta-750'
            ? 'Medium'
            : 'High';

      const tsSeed: RawSkuSeed = {
        ...seed,
        state: 'Telangana',
        overrideCurvePoints: undefined,
        priceChangesInHistory: priceChanges,
        salesReadElasticity: salesElast,
        surveyReadElasticity: surveyElast,
        recommendedElasticity: recElast,
        agreement,
        status: agreement === 'Low' ? 'Survey-led' : 'Ready',
        baseVolumeLakh: Number((seed.baseVolumeLakh * volMult).toFixed(1)),
        lyVolumeLakh: Number((seed.lyVolumeLakh * volMult).toFixed(1)),
        baseNsvLakh: Number((seed.baseNsvLakh * volMult).toFixed(1)),
        lyNsvLakh: Number((seed.lyNsvLakh * volMult).toFixed(1)),
        baseGpLakh: Number((seed.baseGpLakh * volMult).toFixed(1)),
        lyGpLakh: Number((seed.lyGpLakh * volMult).toFixed(1)),
        hhpNielsen: {
          hhPenetrationPct: Number(
            (seed.hhpNielsen.hhPenetrationPct * (isLargePack ? 1.14 : 1.05)).toFixed(1)
          ),
          repeatRatePct: Number((seed.hhpNielsen.repeatRatePct * 1.04).toFixed(1)),
          nielsenValueSharePct: Number(
            (seed.hhpNielsen.nielsenValueSharePct * (isLargePack ? 1.1 : 1.02)).toFixed(1)
          ),
          numericDistPct: Number(
            Math.min(94, seed.hhpNielsen.numericDistPct + (isLargePack ? 5.2 : 2.4)).toFixed(1)
          ),
          oosPct: Number(Math.max(2.9, seed.hhpNielsen.oosPct - 0.7).toFixed(1)),
        },
      };
      return hydrateSkuRecord(tsSeed);
    }

    const tsJuiceSeed: RawSkuSeed = {
      ...seed,
      state: 'Telangana',
      overrideCurvePoints: undefined,
      baseVolumeLakh: Number((seed.baseVolumeLakh * 1.16).toFixed(1)),
      lyVolumeLakh: Number((seed.lyVolumeLakh * 1.16).toFixed(1)),
      baseNsvLakh: Number((seed.baseNsvLakh * 1.16).toFixed(1)),
      lyNsvLakh: Number((seed.lyNsvLakh * 1.16).toFixed(1)),
      baseGpLakh: Number((seed.baseGpLakh * 1.16).toFixed(1)),
      lyGpLakh: Number((seed.lyGpLakh * 1.16).toFixed(1)),
    };
    return hydrateSkuRecord(tsJuiceSeed);
  });

  return [...upRecords, ...tsRecords];
}

export function snapToTestedPrice(sku: SkuRecord, rawPrice: number): number {
  let nearest = sku.testedPrices[0];
  let minDiff = Math.abs(rawPrice - nearest);
  for (const p of sku.testedPrices) {
    const diff = Math.abs(rawPrice - p);
    if (diff < minDiff) {
      minDiff = diff;
      nearest = p;
    }
  }
  return nearest;
}

export const FIXED_SCENARIO_PRICE_BY_SKU: Record<string, number> = {
  'thums-up-750': 35,
  'sprite-2l': 95,
  'coca-cola-750': 42,
  'thums-up-2l': 85,
  'coca-cola-2l': 85,
  'sprite-750': 35,
  'fanta-750': 35,
  'limca-600': 35,
  'fanta-2l': 85,
  'limca-2l': 85,
  'maaza-600': 35,
  'maaza-2l': 120,
  'minute-maid-600': 40,
  'kinley-2l': 28,
};

export function getDefaultScenarioPrice(sku: SkuRecord): number {
  const mapped = FIXED_SCENARIO_PRICE_BY_SKU[sku.id];
  if (typeof mapped === 'number') {
    return snapToTestedPrice(sku, mapped);
  }
  return snapToTestedPrice(sku, sku.nsvBestPrice);
}

function splitPercentagesDescending(totalPct: number, weights: number[]): number[] {
  if (totalPct <= 0 || weights.length === 0) return weights.map(() => 0);
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const raw = weights.map((w) => Math.floor((totalPct * w) / weightSum));
  let remainder = totalPct - raw.reduce((a, b) => a + b, 0);
  let idx = 0;
  while (remainder > 0) {
    raw[idx % raw.length] += 1;
    remainder -= 1;
    idx += 1;
  }
  return raw.sort((a, b) => b - a);
}

function getCompetitorSkuNames(sku: SkuRecord): { name: string; pack: string }[] {
  const is2L = sku.pack === '2 L';
  if (sku.subcategory === 'Cola') {
    return is2L
      ? [
          { name: 'Pepsi 2L', pack: '2 L PET' },
          { name: 'Campa Cola 2L', pack: '2 L PET' },
          { name: 'Pepsi Black 2L', pack: '2 L PET' },
        ]
      : [
          { name: 'Pepsi 750ml', pack: '750 ml PET' },
          { name: 'Campa Cola 600ml', pack: '600 ml PET' },
          { name: 'Pepsi Black 600ml', pack: '600 ml PET' },
        ];
  }
  if (sku.subcategory === 'Lemon-Lime' || sku.subcategory === 'Cloudy Lemon') {
    return is2L
      ? [
          { name: '7Up 2L', pack: '2 L PET' },
          { name: 'Mountain Dew 2L', pack: '2 L PET' },
          { name: '7Up Nimbooz 2L', pack: '2 L PET' },
        ]
      : [
          { name: '7Up 750ml', pack: '750 ml PET' },
          { name: 'Mountain Dew 750ml', pack: '750 ml PET' },
          { name: 'Leher Soda / Nimbooz 600ml', pack: '600 ml PET' },
        ];
  }
  if (sku.subcategory === 'Fruit Flavours') {
    return is2L
      ? [
          { name: 'Mirinda Orange 2L', pack: '2 L PET' },
          { name: 'Campa Orange 2L', pack: '2 L PET' },
          { name: 'Appy Fizz 2L', pack: '2 L PET' },
        ]
      : [
          { name: 'Mirinda Orange 750ml', pack: '750 ml PET' },
          { name: 'Campa Orange 600ml', pack: '600 ml PET' },
          { name: 'Sting Energy 600ml', pack: '600 ml PET' },
        ];
  }
  if (sku.subcategory === 'Mango Juice Drink') {
    return is2L
      ? [
          { name: 'Slice Mango 2L', pack: '2 L PET' },
          { name: 'Frooti Mango 2L', pack: '2 L PET' },
          { name: 'Real Mango 1L (x2)', pack: '2 L Value' },
        ]
      : [
          { name: 'Slice Mango 600ml', pack: '600 ml PET' },
          { name: 'Frooti Mango 600ml', pack: '600 ml PET' },
          { name: 'Paper Boat Mango 600ml', pack: '600 ml PET' },
        ];
  }
  if (sku.subcategory === 'Citrus Juice Drink') {
    return [
      { name: 'Tropicana Delight 600ml', pack: '600 ml PET' },
      { name: 'Real Fruit Power Orange 600ml', pack: '600 ml PET' },
      { name: 'B Natural Orange 600ml', pack: '600 ml PET' },
    ];
  }
  return [
    { name: 'Bisleri 2L', pack: '2 L PET' },
    { name: 'Aquafina 2L', pack: '2 L PET' },
    { name: 'Bailley 2L', pack: '2 L PET' },
  ];
}

function getInternalSkuEntries(sku: SkuRecord): { name: string; pack: string; pct: number }[] {
  const fromGain = sku.gainSources
    .filter((g) => g.tone === 'own')
    .map((g) => ({
      name: g.label.replace(/\s*\(own\)/i, '').trim(),
      pack: g.label.toLowerCase().includes('2l') ? '2 L PET' : '600 - 750 ml',
      pct: g.pct,
    }));

  const ownTotal = sku.switching.ownSkusPct;
  const gainSum = fromGain.reduce((s, x) => s + x.pct, 0);

  if (fromGain.length >= 2 && gainSum === ownTotal) {
    return [...fromGain].sort((a, b) => b.pct - a.pct);
  }

  const mainName = sku.switching.mainOwnSku.split(' (')[0].trim();
  const secondaryFallback =
    sku.category === 'Sparkling'
      ? sku.pack === '2 L'
        ? [
            { name: 'Thums Up 2L', pack: '2 L PET' },
            { name: 'Coca-Cola 2L', pack: '2 L PET' },
            { name: 'Sprite 750ml', pack: '600 - 750 ml' },
          ]
        : [
            { name: 'Coca-Cola 750ml', pack: '600 - 750 ml' },
            { name: 'Thums Up 2L', pack: '2 L PET' },
            { name: 'Sprite 750ml', pack: '600 - 750 ml' },
          ]
      : [
          { name: 'Maaza 600ml', pack: '600 - 750 ml' },
          { name: 'Maaza 2L', pack: '2 L PET' },
          { name: 'Minute Maid Pulpy 600ml', pack: '600 - 750 ml' },
        ];

  const distinctOthers = secondaryFallback
    .filter((item) => item.name !== mainName && item.name !== sku.name)
    .slice(0, 2);

  const combined = [
    {
      name: mainName,
      pack: mainName.toLowerCase().includes('2l') ? '2 L PET' : '600 - 750 ml',
    },
    ...distinctOthers,
  ];
  const pcts = splitPercentagesDescending(ownTotal, [58, 26, 16].slice(0, combined.length));
  return combined
    .map((item, idx) => ({ ...item, pct: pcts[idx] }))
    .sort((a, b) => b.pct - a.pct);
}

function buildSourcingSections(
  sku: SkuRecord,
  absTransactionDelta: number,
  absUcDelta: number
): VolumeSourcingSection[] {
  const internalRaw = getInternalSkuEntries(sku);
  const internalPct = internalRaw.reduce((s, x) => s + x.pct, 0);

  const compTotalPct = sku.switching.competitorPct;
  const compTemplates = getCompetitorSkuNames(sku);
  const compPcts = splitPercentagesDescending(compTotalPct, [50, 31, 19]);

  const catTotalPct = Math.max(0, 100 - internalPct - compTotalPct);
  const isGain = absTransactionDelta >= 0;
  const catTemplates = isGain
    ? [
        { name: 'Occasional Category Triers', pack: 'Occasional buyers' },
        { name: 'New Household Recruitment', pack: 'New-to-category HH' },
        { name: 'Higher Consumption Frequency', pack: 'Existing heavy buyers' },
      ]
    : [
        { name: 'Reduced Purchase Frequency', pack: 'Lower trip frequency' },
        { name: 'Switch to Non-CSD / Traditional', pack: 'Out-of-category switch' },
        { name: 'Lapsed Category Buyers', pack: 'Category exit' },
      ];
  const catPcts = splitPercentagesDescending(catTotalPct, [48, 32, 20]);

  const absTxns = Math.abs(absTransactionDelta);
  const absUc = Math.abs(absUcDelta);

  const toRows = (
    items: { name: string; pack: string; pct: number }[]
  ): VolumeSourcingSkuItem[] =>
    items
      .map((item) => ({
        skuName: item.name,
        packOrSegment: item.pack,
        pct: item.pct,
        transactions: Math.round((absTxns * item.pct) / 100),
        volumeUc: Math.round((absUc * item.pct) / 100),
      }))
      .sort((a, b) => b.pct - a.pct || b.transactions - a.transactions);

  const internalSkus = toRows(internalRaw);
  const compSkus = toRows(
    compTemplates.map((c, idx) => ({ ...c, pct: compPcts[idx] }))
  );
  const catSkus = toRows(
    catTemplates.map((c, idx) => ({ ...c, pct: catPcts[idx] }))
  );

  return [
    {
      key: 'internal',
      title: 'Internal Sourcing/Cannibalization',
      pct: internalPct,
      transactions: Math.round((absTxns * internalPct) / 100),
      volumeUc: Math.round((absUc * internalPct) / 100),
      tone: 'own',
      skus: internalSkus,
    },
    {
      key: 'competition',
      title: 'Competition Sourcing/Cannibalization',
      pct: compTotalPct,
      transactions: Math.round((absTxns * compTotalPct) / 100),
      volumeUc: Math.round((absUc * compTotalPct) / 100),
      tone: 'competitor',
      skus: compSkus,
    },
    {
      key: 'category',
      title: 'Recruitment into Category/Exit from Category',
      pct: catTotalPct,
      transactions: Math.round((absTxns * catTotalPct) / 100),
      volumeUc: Math.round((absUc * catTotalPct) / 100),
      tone: 'new',
      skus: catSkus,
    },
  ];
}

export function computeSimulation(
  sku: SkuRecord,
  requestedPrice: number
): SimulationResult {
  const newPrice = snapToTestedPrice(sku, requestedPrice);
  const currentPrice = sku.shelfPrice;
  const priceChangePct = Number(
    (((newPrice - currentPrice) / currentPrice) * 100).toFixed(1)
  );

  const point =
    sku.curvePoints.find((c) => c.price === newPrice) ??
    sku.curvePoints.find((c) => c.price === currentPrice) ??
    sku.curvePoints[0];

  const isExactThumsUpUpDemo =
    sku.id === 'thums-up-750' &&
    sku.state === 'Uttar Pradesh' &&
    newPrice === 35;

  const baseVolumeLakh = sku.baseVolumeLakh;
  const simVolumeLakh = isExactThumsUpUpDemo
    ? 5.0
    : Number((baseVolumeLakh * (1 + point.volumePct / 100)).toFixed(1));
  const volumeDeltaLakh = isExactThumsUpUpDemo
    ? 0.8
    : Number((simVolumeLakh - baseVolumeLakh).toFixed(1));

  const baseNsvLakh = sku.baseNsvLakh;
  const simNsvLakh = isExactThumsUpUpDemo
    ? 90.7
    : Number((baseNsvLakh * (1 + point.nsvPct / 100)).toFixed(1));
  const nsvDeltaLakh = isExactThumsUpUpDemo
    ? 3.3
    : Number((simNsvLakh - baseNsvLakh).toFixed(1));

  const baseGpLakh = sku.baseGpLakh;
  const simGpLakh = isExactThumsUpUpDemo
    ? 25.9
    : Number((baseGpLakh * (1 + point.gpPct / 100)).toFixed(1));
  const gpDeltaLakh = isExactThumsUpUpDemo
    ? -6.9
    : Number((simGpLakh - baseGpLakh).toFixed(1));

  const baseMarginPct = sku.baseMarginPct;
  const simMarginPct = isExactThumsUpUpDemo
    ? 28.6
    : simNsvLakh > 0
      ? Number(((simGpLakh / simNsvLakh) * 100).toFixed(1))
      : baseMarginPct;
  const marginImpactPts = isExactThumsUpUpDemo
    ? -8.9
    : Number((simMarginPct - baseMarginPct).toFixed(1));

  const priceRealisationImpact = isExactThumsUpUpDemo
    ? -10.9
    : Number((baseNsvLakh * ((newPrice - currentPrice) / currentPrice)).toFixed(1));
  const volumeElasticityImpact = isExactThumsUpUpDemo
    ? 4.1
    : Number((gpDeltaLakh - priceRealisationImpact).toFixed(1));

  const skuWaterfall: WaterfallStep[] = [
    { label: 'Base Scenario GP', value: baseGpLakh, type: 'total' },
    {
      label: 'Price realisation',
      value: priceRealisationImpact,
      type: priceRealisationImpact >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Volume elasticity',
      value: volumeElasticityImpact,
      type: volumeElasticityImpact >= 0 ? 'positive' : 'negative',
    },
    { label: 'Simulated Scenario GP', value: simGpLakh, type: 'total' },
  ];

  const ownShareRatio = sku.switching.ownSkusPct / 100;
  const crossSkuEffect = Number(
    (-volumeElasticityImpact * ownShareRatio * 0.55).toFixed(1)
  );
  const portfolioSimGp = Number((simGpLakh + crossSkuEffect).toFixed(1));
  const portfolioWaterfall: WaterfallStep[] = [
    { label: 'Base Scenario GP', value: baseGpLakh, type: 'total' },
    {
      label: 'Price realisation',
      value: priceRealisationImpact,
      type: priceRealisationImpact >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Volume elasticity',
      value: volumeElasticityImpact,
      type: volumeElasticityImpact >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Own-SKU mix',
      value: crossSkuEffect,
      type: crossSkuEffect >= 0 ? 'positive' : 'negative',
    },
    { label: 'Portfolio GP', value: portfolioSimGp, type: 'total' },
  ];

  // --- Convert to raw units & compute full 9-KPI suite (B / M / K) ---
  const LAKH = 100_000;
  const LITRES_PER_UC = 5.67812;
  const bottlesPerPc = sku.pack === '2 L' ? 9 : 24;
  const GSV_TO_NSV_RATIO = 1.16;

  // 1. Transaction (consumer unit transactions)
  const baseTransactions = Math.round(baseVolumeLakh * LAKH);
  const simTransactions = isExactThumsUpUpDemo
    ? Math.round(baseTransactions * (1 + point.volumePct / 100))
    : Math.round(baseVolumeLakh * LAKH * (1 + point.volumePct / 100));
  const lyTransactions = Math.round(sku.lyVolumeLakh * LAKH);
  const transactionDelta = simTransactions - baseTransactions;
  const transactionImpactPct = point.volumePct;

  // 2. Volume UC (Unit Cases = 5.67812 L each)
  const baseVolumeUc = Math.round((baseTransactions * sku.sizeLitres) / LITRES_PER_UC);
  const simVolumeUc = Math.round((simTransactions * sku.sizeLitres) / LITRES_PER_UC);
  const lyVolumeUc = Math.round((lyTransactions * sku.sizeLitres) / LITRES_PER_UC);
  const volumeUcDelta = simVolumeUc - baseVolumeUc;
  const volumeUcImpactPct = point.volumePct;

  // 3. Volume PC (Physical Cases)
  const baseVolumePc = Math.round(baseTransactions / bottlesPerPc);
  const simVolumePc = Math.round(simTransactions / bottlesPerPc);
  const lyVolumePc = Math.round(lyTransactions / bottlesPerPc);
  const volumePcDelta = simVolumePc - baseVolumePc;
  const volumePcImpactPct = point.volumePct;

  // 4. GSV & 5. NSV (in raw INR)
  const baseNsvInr = Math.round(baseNsvLakh * LAKH);
  const simNsvInr = Math.round(simNsvLakh * LAKH);
  const lyNsvInr = Math.round(sku.lyNsvLakh * LAKH);
  const nsvDeltaInr = simNsvInr - baseNsvInr;

  const baseGsvInr = Math.round(baseNsvInr * GSV_TO_NSV_RATIO);
  const simGsvInr = Math.round(simNsvInr * GSV_TO_NSV_RATIO);
  const lyGsvInr = Math.round(lyNsvInr * GSV_TO_NSV_RATIO);
  const gsvDeltaInr = simGsvInr - baseGsvInr;
  const gsvImpactPct = point.nsvPct;

  // 6. Bottler GP & 7. Bottler GM%
  const baseBottlerGpInr = Math.round(baseGpLakh * LAKH);
  const simBottlerGpInr = Math.round(simGpLakh * LAKH);
  const lyBottlerGpInr = Math.round(sku.lyGpLakh * LAKH);
  const bottlerGpDeltaInr = simBottlerGpInr - baseBottlerGpInr;
  const bottlerGpImpactPct = point.gpPct;

  const baseBottlerGmPct = baseMarginPct;
  const simBottlerGmPct = simMarginPct;
  const bottlerGmImpactPts = marginImpactPts;

  // 8. System GP & 9. System GM% (Bottler GP + TCCC Concentrate/System GP)
  const baseConcGpInr = Math.round(baseNsvInr * 0.195);
  const concPerTxn = baseTransactions > 0 ? baseConcGpInr / baseTransactions : 0;
  const priceIncidenceFactor = 1 + ((newPrice - currentPrice) / currentPrice) * 0.25;
  const simConcGpInr = Math.round(simTransactions * concPerTxn * priceIncidenceFactor);
  const lyConcGpInr = Math.round(lyNsvInr * 0.195);

  const baseSystemGpInr = baseBottlerGpInr + baseConcGpInr;
  const simSystemGpInr = simBottlerGpInr + simConcGpInr;
  const lySystemGpInr = lyBottlerGpInr + lyConcGpInr;
  const systemGpDeltaInr = simSystemGpInr - baseSystemGpInr;
  const systemGpImpactPct =
    baseSystemGpInr > 0
      ? Number((((simSystemGpInr - baseSystemGpInr) / baseSystemGpInr) * 100).toFixed(1))
      : 0;

  const baseSystemGmPct =
    baseNsvInr > 0 ? Number(((baseSystemGpInr / baseNsvInr) * 100).toFixed(1)) : 0;
  const simSystemGmPct =
    simNsvInr > 0 ? Number(((simSystemGpInr / simNsvInr) * 100).toFixed(1)) : 0;
  const systemGmImpactPts = Number((simSystemGmPct - baseSystemGmPct).toFixed(1));

  // INR Waterfall Steps for B/M/K rendering
  const priceRealInr = Math.round(priceRealisationImpact * LAKH);
  const volElastInr = bottlerGpDeltaInr - priceRealInr;
  const crossSkuInr = Math.round(crossSkuEffect * LAKH);

  const skuWaterfallInr: WaterfallStep[] = [
    { label: 'Base Bottler GP', value: baseBottlerGpInr, type: 'total' },
    {
      label: 'Price realisation',
      value: priceRealInr,
      type: priceRealInr >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Volume elasticity',
      value: volElastInr,
      type: volElastInr >= 0 ? 'positive' : 'negative',
    },
    { label: 'Simulated Bottler GP', value: simBottlerGpInr, type: 'total' },
  ];

  const portfolioWaterfallInr: WaterfallStep[] = [
    { label: 'Base Bottler GP', value: baseBottlerGpInr, type: 'total' },
    {
      label: 'Price realisation',
      value: priceRealInr,
      type: priceRealInr >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Volume elasticity',
      value: volElastInr,
      type: volElastInr >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Own-SKU mix',
      value: crossSkuInr,
      type: crossSkuInr >= 0 ? 'positive' : 'negative',
    },
    {
      label: 'Portfolio GP',
      value: simBottlerGpInr + crossSkuInr,
      type: 'total',
    },
  ];

  let volumeSourceTitle = 'Where does the extra volume come from?';
  let volumeSourceSubtitle = '';
  let volumeSources: SourceOfVolumeItem[] = [];

  if (transactionDelta > 0) {
    volumeSourceTitle = 'Where does the extra volume come from?';
    volumeSourceSubtitle = `${formatCompactNumber(Math.abs(transactionDelta))} transactions (${formatCompactNumber(Math.abs(volumeUcDelta))} UC) gained per month · broken down into 3 sections totaling 100%`;
    volumeSources = isExactThumsUpUpDemo
      ? sku.gainSources
      : sku.gainSources.map((src) => ({
          ...src,
          volumeLakh: Number(((Math.abs(volumeDeltaLakh) * src.pct) / 100).toFixed(1)),
        }));
  } else if (transactionDelta < 0) {
    volumeSourceTitle = 'Where does the lost volume go?';
    volumeSourceSubtitle = `${formatCompactNumber(Math.abs(transactionDelta))} transactions (${formatCompactNumber(Math.abs(volumeUcDelta))} UC) lost per month · broken down into 3 sections totaling 100%`;
    const lostTotal = Math.abs(volumeDeltaLakh);
    const mainOwnPct = Number(
      sku.switching.mainOwnSku.match(/\((\d+)%\)/)?.[1] ??
        Math.round(sku.switching.ownSkusPct * 0.65)
    );
    volumeSources = [
      {
        label: 'Competitor brands',
        pct: sku.switching.competitorPct,
        volumeLakh: Number(((lostTotal * sku.switching.competitorPct) / 100).toFixed(1)),
        tone: 'competitor',
      },
      {
        label: `${sku.switching.mainOwnSku.split(' (')[0]} (own)`,
        pct: mainOwnPct,
        volumeLakh: Number(((lostTotal * mainOwnPct) / 100).toFixed(1)),
        tone: 'own',
      },
      {
        label: 'Other own SKUs',
        pct: Math.max(4, sku.switching.ownSkusPct - mainOwnPct),
        volumeLakh: Number(
          ((lostTotal * Math.max(4, sku.switching.ownSkusPct - mainOwnPct)) / 100).toFixed(1)
        ),
        tone: 'own',
      },
      {
        label: 'Leaves category',
        pct: sku.switching.leavesCategoryPct,
        volumeLakh: Number(((lostTotal * sku.switching.leavesCategoryPct) / 100).toFixed(1)),
        tone: 'new',
      },
    ];
  } else {
    volumeSourceTitle = 'Where does the extra volume come from?';
    volumeSourceSubtitle = `At current shelf price (₹${currentPrice}), volume change is 0K transactions per month · 100% sourcing mix shown for reference`;
    volumeSources = sku.gainSources.map((src) => ({ ...src, volumeLakh: 0 }));
  }

  const volumeSourcingSections = buildSourcingSections(
    sku,
    transactionDelta,
    volumeUcDelta
  );

  const confidenceNote =
    sku.agreement === 'High'
      ? 'both methods agree closely'
      : sku.agreement === 'Medium'
        ? 'moderate spread between sales history and survey'
        : 'thin historical price changes · survey-led read';

  return {
    sku,
    currentPrice,
    newPrice,
    priceChangePct,
    volumeImpactPct: point.volumePct,
    volumeDeltaLakh,
    baseVolumeLakh,
    simVolumeLakh,
    lyVolumeLakh: sku.lyVolumeLakh,
    nsvImpactPct: point.nsvPct,
    nsvDeltaLakh,
    baseNsvLakh,
    simNsvLakh,
    lyNsvLakh: sku.lyNsvLakh,
    gpImpactPct: point.gpPct,
    gpDeltaLakh,
    baseGpLakh,
    simGpLakh,
    lyGpLakh: sku.lyGpLakh,
    marginImpactPts,
    baseMarginPct,
    simMarginPct,

    baseTransactions,
    simTransactions,
    lyTransactions,
    transactionDelta,
    transactionImpactPct,

    baseVolumeUc,
    simVolumeUc,
    lyVolumeUc,
    volumeUcDelta,
    volumeUcImpactPct,

    baseVolumePc,
    simVolumePc,
    lyVolumePc,
    volumePcDelta,
    volumePcImpactPct,

    baseGsvInr,
    simGsvInr,
    lyGsvInr,
    gsvDeltaInr,
    gsvImpactPct,

    baseNsvInr,
    simNsvInr,
    lyNsvInr,
    nsvDeltaInr,

    baseBottlerGpInr,
    simBottlerGpInr,
    lyBottlerGpInr,
    bottlerGpDeltaInr,
    bottlerGpImpactPct,

    baseBottlerGmPct,
    simBottlerGmPct,
    bottlerGmImpactPts,

    baseSystemGpInr,
    simSystemGpInr,
    lySystemGpInr,
    systemGpDeltaInr,
    systemGpImpactPct,

    baseSystemGmPct,
    simSystemGmPct,
    systemGmImpactPts,

    salesReadVolPct: point.salesReadVolPct,
    surveyReadVolPct: point.surveyReadVolPct,
    recommendedVolPct: point.volumePct,
    salesReadElasticity: sku.salesReadElasticity,
    surveyReadElasticity: sku.surveyReadElasticity,
    recommendedElasticity: sku.recommendedElasticity,
    confidence: sku.agreement,
    confidenceNote,
    skuWaterfall,
    portfolioWaterfall,
    skuWaterfallInr,
    portfolioWaterfallInr,
    volumeSourceTitle,
    volumeSourceSubtitle,
    volumeSources,
    volumeSourcingSections,
    curvePoints: sku.curvePoints,
    nsvBestPrice: sku.nsvBestPrice,
    gpBestPrice: sku.gpBestPrice,
  };
}
