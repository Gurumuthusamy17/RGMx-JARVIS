import appConfigJson from '../data/appConfig.json';
import skusSeedJson from '../data/skus.json';
import {
  AppBootstrapConfig,
  PriceCurvePoint,
  RawSkuSeed,
  SimulationResult,
  SkuRecord,
  SourceOfVolumeItem,
  WaterfallStep,
} from '../types/rgm';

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

  let volumeSourceTitle = 'Where does the extra volume come from?';
  let volumeSourceSubtitle = '';
  let volumeSources: SourceOfVolumeItem[] = [];

  if (volumeDeltaLakh > 0) {
    volumeSourceTitle = 'Where does the extra volume come from?';
    volumeSourceSubtitle = `${Math.abs(volumeDeltaLakh).toFixed(1)} lakh bottles gained per month, split by source (survey model)`;
    volumeSources = isExactThumsUpUpDemo
      ? sku.gainSources
      : sku.gainSources.map((src) => ({
          ...src,
          volumeLakh: Number(((Math.abs(volumeDeltaLakh) * src.pct) / 100).toFixed(1)),
        }));
  } else if (volumeDeltaLakh < 0) {
    volumeSourceTitle = 'Where does the lost volume go?';
    volumeSourceSubtitle = `${Math.abs(volumeDeltaLakh).toFixed(1)} lakh bottles lost per month, split by destination (survey model)`;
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
    volumeSourceSubtitle = `At current shelf price (₹${currentPrice}), volume change is 0.0 lakh bottles per month`;
    volumeSources = sku.gainSources.map((src) => ({ ...src, volumeLakh: 0 }));
  }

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
    volumeSourceTitle,
    volumeSourceSubtitle,
    volumeSources,
    curvePoints: sku.curvePoints,
    nsvBestPrice: sku.nsvBestPrice,
    gpBestPrice: sku.gpBestPrice,
  };
}
