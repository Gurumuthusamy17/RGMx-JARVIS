import appConfigJson from '../data/appConfig.json';
import skusSeedJson from '../data/skus.json';
import {
  AppBootstrapConfig,
  ChangeType,
  PriceCurvePoint,
  RawSkuSeed,
  ScenarioPresetId,
  SimulationInsightItem,
  SimulationResult,
  SkuRecord,
  SourceOfVolumeItem,
  ValueChainLineItem,
  VolumeSourcingSection,
  VolumeSourcingSkuItem,
  WaterfallStep,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';

const appConfig = appConfigJson as AppBootstrapConfig;
const telanganaSeedSkus = skusSeedJson as RawSkuSeed[];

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
 * Hydrates Telangana SKU records directly from the normalized backend catalog.
 */
export function buildSkuCatalog(): SkuRecord[] {
  return telanganaSeedSkus.map(hydrateSkuRecord);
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
  'limca-750': 35,
  'fanta-2l': 85,
  'limca-2l': 85,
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
  const is2L = sku.pack === 'PET 2.25L';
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
  return is2L
    ? [
        { name: 'Mirinda Orange 2L', pack: '2 L PET' },
        { name: 'Campa Orange 2L', pack: '2 L PET' },
        { name: 'Pepsi / 7Up 2L', pack: '2 L PET' },
      ]
    : [
        { name: 'Mirinda Orange 750ml', pack: '750 ml PET' },
        { name: 'Campa Orange 500ml', pack: '500 ml PET' },
        { name: 'Sting Energy 500ml', pack: '500 ml PET' },
      ];
}

function getInternalSkuEntries(sku: SkuRecord): { name: string; pack: string; pct: number }[] {
  const fromGain = sku.gainSources
    .filter((g) => g.tone === 'own')
    .map((g) => ({
      name: g.label.replace(/\s*\(own\)/i, '').trim(),
      pack: g.label.includes('2.25L') ? 'PET 2.25L' : 'PET 750.00ML',
      pct: g.pct,
    }));

  const ownTotal = sku.switching.ownSkusPct;
  const gainSum = fromGain.reduce((s, x) => s + x.pct, 0);

  if (fromGain.length >= 2 && gainSum === ownTotal) {
    return [...fromGain].sort((a, b) => b.pct - a.pct);
  }

  const mainName = sku.switching.mainOwnSku.split(' (')[0].trim();
  const secondaryFallback =
    sku.pack === 'PET 2.25L'
      ? [
          { name: 'Thums Up PET 2.25L', pack: 'PET 2.25L' },
          { name: 'Coca-Cola PET 2.25L', pack: 'PET 2.25L' },
          { name: 'Sprite PET 750.00ML', pack: 'PET 750.00ML' },
        ]
      : [
          { name: 'Coca-Cola PET 750.00ML', pack: 'PET 750.00ML' },
          { name: 'Thums Up PET 2.25L', pack: 'PET 2.25L' },
          { name: 'Sprite PET 750.00ML', pack: 'PET 750.00ML' },
        ];

  const distinctOthers = secondaryFallback
    .filter((item) => item.name !== mainName && item.name !== sku.name)
    .slice(0, 2);

  const combined = [
    {
      name: mainName,
      pack: mainName.includes('2.25L') ? 'PET 2.25L' : 'PET 750.00ML',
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
      title: 'Internal Sourcing / Cannibalization',
      pct: internalPct,
      transactions: Math.round((absTxns * internalPct) / 100),
      volumeUc: Math.round((absUc * internalPct) / 100),
      tone: 'own',
      skus: internalSkus,
    },
    {
      key: 'competition',
      title: 'Competition Sourcing / Cannibalization',
      pct: compTotalPct,
      transactions: Math.round((absTxns * compTotalPct) / 100),
      volumeUc: Math.round((absUc * compTotalPct) / 100),
      tone: 'competitor',
      skus: compSkus,
    },
    {
      key: 'category',
      title: isGain
        ? 'Category Recruitment'
        : 'Category Exit / Frequency Drop',
      pct: catTotalPct,
      transactions: Math.round((absTxns * catTotalPct) / 100),
      volumeUc: Math.round((absUc * catTotalPct) / 100),
      tone: 'new',
      skus: catSkus,
    },
  ];
}

function fmtPctDelta(base: number, sim: number): string {
  if (Math.abs(base) < 1e-6) return '0.0%';
  const pct = ((sim - base) / Math.abs(base)) * 100;
  return `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`;
}

function toneForDelta(delta: number, inverseGood = false): 'positive' | 'negative' | 'neutral' {
  if (Math.abs(delta) < 0.01) return 'neutral';
  const effective = inverseGood ? -delta : delta;
  return effective > 0 ? 'positive' : 'negative';
}

function buildValueChainRows(params: {
  caseLot: number;
  currentPrice: number;
  newPrice: number;
  baseSizeLitres: number;
  simSizeLitres: number;
  baseTransactions: number;
  simTransactions: number;
  baseVolumePc: number;
  simVolumePc: number;
  baseNsvInr: number;
  simNsvInr: number;
  baseCciGpInr: number;
  simCciGpInr: number;
  baseBottlerGpInr: number;
  simBottlerGpInr: number;
  baseSystemGpInr: number;
  simSystemGpInr: number;
  baseBottlerGmPct: number;
  simBottlerGmPct: number;
  baseSystemGmPct: number;
  simSystemGmPct: number;
}): ValueChainLineItem[] {
  const {
    caseLot,
    currentPrice,
    newPrice,
    baseSizeLitres,
    simSizeLitres,
    baseVolumePc,
    simVolumePc,
    baseNsvInr,
    simNsvInr,
    baseCciGpInr,
    simCciGpInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    baseSystemGpInr,
    simSystemGpInr,
    baseBottlerGmPct,
    simBottlerGmPct,
    baseSystemGmPct,
    simSystemGmPct,
  } = params;

  const baseNrCase = baseVolumePc > 0 ? baseNsvInr / baseVolumePc : 0;
  const simNrCase = simVolumePc > 0 ? simNsvInr / simVolumePc : 0;

  const exTaxBaseBtl = currentPrice / 1.4;
  const exTaxSimBtl = newPrice / 1.4;
  const baseNrBtl = baseNrCase / caseLot;
  const simNrBtl = simNrCase / caseLot;

  const baseRmDisBtl = Math.max(0.4, exTaxBaseBtl - baseNrBtl);
  const simRmDisBtl = Math.max(0.4, exTaxSimBtl - simNrBtl);
  const baseRmDisPct = exTaxBaseBtl > 0 ? (baseRmDisBtl / exTaxBaseBtl) * 100 : 0;
  const simRmDisPct = exTaxSimBtl > 0 ? (simRmDisBtl / exTaxSimBtl) * 100 : 0;

  const baseBottlerGpCase = baseVolumePc > 0 ? baseBottlerGpInr / baseVolumePc : 0;
  const simBottlerGpCase = simVolumePc > 0 ? simBottlerGpInr / simVolumePc : 0;

  const baseTotalMfgCase = Math.max(20, baseNrCase - baseBottlerGpCase);
  const simTotalMfgCase = Math.max(20, simNrCase - simBottlerGpCase);

  const baseNetConcCase = baseVolumePc > 0 ? baseCciGpInr / baseVolumePc : 0;
  const simNetConcCase = simVolumePc > 0 ? simCciGpInr / simVolumePc : 0;

  const baseConcCost = baseNetConcCase * 1.12;
  const simConcCost = simNetConcCase * 1.12;
  const baseSupport = baseConcCost - baseNetConcCase;
  const simSupport = simConcCost - simNetConcCase;

  const sizeRatio = baseSizeLitres > 0 ? simSizeLitres / baseSizeLitres : 1;
  const baseNonConc = Math.max(15, baseTotalMfgCase - baseNetConcCase);
  const simNonConc = Math.max(15, simTotalMfgCase - simNetConcCase);

  const baseRmExConc = baseNonConc * 0.34;
  const simRmExConc = baseRmExConc * sizeRatio;
  const basePkg = baseNonConc * 0.48;
  const simPkg = basePkg * Math.pow(sizeRatio, 0.72);
  const baseMfgOh = baseNonConc * 0.16;
  const simMfgOh = baseMfgOh * (0.65 + 0.35 * sizeRatio);
  const baseScmSavings = baseNonConc * 0.05;
  const simScmSavings = baseScmSavings;
  const baseSourcing = Math.max(
    1,
    baseTotalMfgCase -
      (baseNetConcCase + baseRmExConc + basePkg + baseMfgOh - baseScmSavings)
  );
  const simSourcing = Math.max(
    1,
    simNonConc - (simRmExConc + simPkg + simMfgOh - simScmSavings)
  );

  const fmtInr1 = (v: number) => `₹${v.toFixed(1)}`;
  const fmtInr0 = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  const fmtInrDelta1 = (d: number) => `${d > 0 ? '+' : d < 0 ? '-' : ''}₹${Math.abs(d).toFixed(1)}`;
  const fmtInrDelta0 = (d: number) =>
    `${d > 0 ? '+' : d < 0 ? '-' : ''}₹${Math.round(Math.abs(d)).toLocaleString('en-IN')}`;

  return [
    {
      label: 'MRP (per Bottle)',
      entity: 'Market / Case',
      baseValue: `₹${currentPrice}`,
      simValue: `₹${newPrice}`,
      absChange: fmtInrDelta0(newPrice - currentPrice),
      pctChange: fmtPctDelta(currentPrice, newPrice),
      changeTone: toneForDelta(newPrice - currentPrice),
      rowTone: 'cream',
    },
    {
      label: 'Case Lot (Bottles / PC)',
      entity: 'Market / Case',
      baseValue: `${caseLot}`,
      simValue: `${caseLot}`,
      absChange: '0',
      pctChange: '0.0%',
      changeTone: 'neutral',
      rowTone: 'cream',
    },
    {
      label: 'RM + Dis % (of Ex-Tax)',
      entity: 'Market / Case',
      baseValue: `${baseRmDisPct.toFixed(1)}%`,
      simValue: `${simRmDisPct.toFixed(1)}%`,
      absChange: `${simRmDisPct - baseRmDisPct > 0 ? '+' : ''}${(simRmDisPct - baseRmDisPct).toFixed(1)} pts`,
      pctChange: fmtPctDelta(baseRmDisPct, simRmDisPct),
      changeTone: toneForDelta(simRmDisPct - baseRmDisPct, true),
      rowTone: 'default',
    },
    {
      label: 'RM + Dis / Bottle',
      entity: 'Market / Case',
      baseValue: fmtInr1(baseRmDisBtl),
      simValue: fmtInr1(simRmDisBtl),
      absChange: fmtInrDelta1(simRmDisBtl - baseRmDisBtl),
      pctChange: fmtPctDelta(baseRmDisBtl, simRmDisBtl),
      changeTone: toneForDelta(simRmDisBtl - baseRmDisBtl, true),
      rowTone: 'default',
    },
    {
      label: 'NR / Case (NSV / PC)',
      entity: 'Bottler',
      baseValue: fmtInr0(baseNrCase),
      simValue: fmtInr0(simNrCase),
      absChange: fmtInrDelta0(simNrCase - baseNrCase),
      pctChange: fmtPctDelta(baseNrCase, simNrCase),
      changeTone: toneForDelta(simNrCase - baseNrCase),
      rowTone: 'cream',
    },
    {
      label: 'Concentrate Cost / Case',
      entity: 'CCI Operating Unit',
      baseValue: fmtInr0(baseConcCost),
      simValue: fmtInr0(simConcCost),
      absChange: fmtInrDelta0(simConcCost - baseConcCost),
      pctChange: fmtPctDelta(baseConcCost, simConcCost),
      changeTone: 'neutral',
      rowTone: 'default',
    },
    {
      label: 'Support / PhC',
      entity: 'CCI Operating Unit',
      baseValue: fmtInr0(baseSupport),
      simValue: fmtInr0(simSupport),
      absChange: fmtInrDelta0(simSupport - baseSupport),
      pctChange: fmtPctDelta(baseSupport, simSupport),
      changeTone: 'neutral',
      rowTone: 'default',
    },
    {
      label: 'Net Concentrate Cost / Case',
      entity: 'CCI Operating Unit',
      baseValue: fmtInr0(baseNetConcCase),
      simValue: fmtInr0(simNetConcCase),
      absChange: fmtInrDelta0(simNetConcCase - baseNetConcCase),
      pctChange: fmtPctDelta(baseNetConcCase, simNetConcCase),
      changeTone: toneForDelta(simNetConcCase - baseNetConcCase),
      rowTone: 'default',
    },
    {
      label: 'Raw Material Cost (ex conc.)',
      entity: 'Bottler',
      baseValue: fmtInr0(baseRmExConc),
      simValue: fmtInr0(simRmExConc),
      absChange: fmtInrDelta0(simRmExConc - baseRmExConc),
      pctChange: fmtPctDelta(baseRmExConc, simRmExConc),
      changeTone: toneForDelta(simRmExConc - baseRmExConc, true),
      rowTone: 'default',
    },
    {
      label: 'Packaging Material Cost',
      entity: 'Bottler',
      baseValue: fmtInr0(basePkg),
      simValue: fmtInr0(simPkg),
      absChange: fmtInrDelta0(simPkg - basePkg),
      pctChange: fmtPctDelta(basePkg, simPkg),
      changeTone: toneForDelta(simPkg - basePkg, true),
      rowTone: 'default',
    },
    {
      label: 'Mfg. Overheads',
      entity: 'Bottler',
      baseValue: fmtInr0(baseMfgOh),
      simValue: fmtInr0(simMfgOh),
      absChange: fmtInrDelta0(simMfgOh - baseMfgOh),
      pctChange: fmtPctDelta(baseMfgOh, simMfgOh),
      changeTone: toneForDelta(simMfgOh - baseMfgOh, true),
      rowTone: 'default',
    },
    {
      label: 'SCM Savings (Credit)',
      entity: 'Bottler',
      baseValue: fmtInr0(baseScmSavings),
      simValue: fmtInr0(simScmSavings),
      absChange: fmtInrDelta0(simScmSavings - baseScmSavings),
      pctChange: fmtPctDelta(baseScmSavings, simScmSavings),
      changeTone: 'neutral',
      rowTone: 'default',
    },
    {
      label: 'Sourcing Cost',
      entity: 'Bottler',
      baseValue: fmtInr0(baseSourcing),
      simValue: fmtInr0(simSourcing),
      absChange: fmtInrDelta0(simSourcing - baseSourcing),
      pctChange: fmtPctDelta(baseSourcing, simSourcing),
      changeTone: toneForDelta(simSourcing - baseSourcing, true),
      rowTone: 'default',
    },
    {
      label: 'Total Manufacturing Cost / Case',
      entity: 'Bottler',
      baseValue: fmtInr0(baseTotalMfgCase),
      simValue: fmtInr0(simTotalMfgCase),
      absChange: fmtInrDelta0(simTotalMfgCase - baseTotalMfgCase),
      pctChange: fmtPctDelta(baseTotalMfgCase, simTotalMfgCase),
      changeTone: toneForDelta(simTotalMfgCase - baseTotalMfgCase, true),
      rowTone: 'subtotal',
    },
    {
      label: 'CCI Operating Unit GP (Total)',
      entity: 'CCI Operating Unit',
      baseValue: formatCompactCurrency(baseCciGpInr),
      simValue: formatCompactCurrency(simCciGpInr),
      absChange: formatCompactCurrency(simCciGpInr - baseCciGpInr, true),
      pctChange: fmtPctDelta(baseCciGpInr, simCciGpInr),
      changeTone: toneForDelta(simCciGpInr - baseCciGpInr),
      rowTone: 'default',
    },
    {
      label: 'Bottler GP / Case (and Total)',
      entity: 'Bottler',
      baseValue: `${fmtInr0(baseBottlerGpCase)} (${formatCompactCurrency(baseBottlerGpInr)})`,
      simValue: `${fmtInr0(simBottlerGpCase)} (${formatCompactCurrency(simBottlerGpInr)})`,
      absChange: formatCompactCurrency(simBottlerGpInr - baseBottlerGpInr, true),
      pctChange: fmtPctDelta(baseBottlerGpInr, simBottlerGpInr),
      changeTone: toneForDelta(simBottlerGpInr - baseBottlerGpInr),
      rowTone: 'cream',
    },
    {
      label: 'Bottler GP Margin %',
      entity: 'Bottler',
      baseValue: `${baseBottlerGmPct.toFixed(1)}%`,
      simValue: `${simBottlerGmPct.toFixed(1)}%`,
      absChange: `${simBottlerGmPct - baseBottlerGmPct > 0 ? '+' : ''}${(simBottlerGmPct - baseBottlerGmPct).toFixed(1)} pts`,
      pctChange: fmtPctDelta(baseBottlerGmPct, simBottlerGmPct),
      changeTone: toneForDelta(simBottlerGmPct - baseBottlerGmPct),
      rowTone: 'blue',
    },
    {
      label: 'System GP (Total)',
      entity: 'Total System',
      baseValue: formatCompactCurrency(baseSystemGpInr),
      simValue: formatCompactCurrency(simSystemGpInr),
      absChange: formatCompactCurrency(simSystemGpInr - baseSystemGpInr, true),
      pctChange: fmtPctDelta(baseSystemGpInr, simSystemGpInr),
      changeTone: toneForDelta(simSystemGpInr - baseSystemGpInr),
      rowTone: 'cream',
    },
    {
      label: 'System GP Margin %',
      entity: 'Total System',
      baseValue: `${baseSystemGmPct.toFixed(1)}%`,
      simValue: `${simSystemGmPct.toFixed(1)}%`,
      absChange: `${simSystemGmPct - baseSystemGmPct > 0 ? '+' : ''}${(simSystemGmPct - baseSystemGmPct).toFixed(1)} pts`,
      pctChange: fmtPctDelta(baseSystemGmPct, simSystemGmPct),
      changeTone: toneForDelta(simSystemGmPct - baseSystemGmPct),
      rowTone: 'blue',
    },
  ];
}

function buildSimulationInsights(sim: {
  scenarioTitle: string;
  brandScopeLabel: string;
  changeType: ChangeType;
  basePackSizeLabel: string;
  simPackSizeLabel: string;
  currentPrice: number;
  newPrice: number;
  transactionDelta: number;
  transactionImpactPct: number;
  volumeUcDelta: number;
  volumeUcImpactPct: number;
  nsvDeltaInr: number;
  nsvImpactPct: number;
  cciGpDeltaInr: number;
  cciGpImpactPct: number;
  bottlerGpDeltaInr: number;
  bottlerGpImpactPct: number;
  bottlerGmImpactPts: number;
  systemGpDeltaInr: number;
  systemGpImpactPct: number;
  systemGmImpactPts: number;
  volumeSourcingSections: VolumeSourcingSection[];
}): SimulationInsightItem[] {
  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  const isGain = sim.transactionDelta >= 0;
  const topDriver = [...sim.volumeSourcingSections].sort((a, b) => b.pct - a.pct)[0];
  const internalSec = sim.volumeSourcingSections.find((s) => s.key === 'internal');
  const compSec = sim.volumeSourcingSections.find((s) => s.key === 'competition');

  const perfSummary =
    sim.changeType === 'packSize'
      ? `Downsizing ${sim.basePackSizeLabel} to ${sim.simPackSizeLabel} at ₹${sim.newPrice} (${sim.brandScopeLabel}) moves transactions by ${fmtSignPct(sim.transactionImpactPct)} (${formatCompactNumber(sim.transactionDelta, true)}), liquid volume (UC) by ${fmtSignPct(sim.volumeUcImpactPct)} (${formatCompactNumber(sim.volumeUcDelta, true)} UC), and NSV by ${fmtSignPct(sim.nsvImpactPct)} (${formatCompactCurrency(sim.nsvDeltaInr, true)}).`
      : `Moving ${sim.basePackSizeLabel} from ₹${sim.currentPrice} to ₹${sim.newPrice} (${sim.brandScopeLabel}) shifts transactions ${fmtSignPct(sim.transactionImpactPct)} (${formatCompactNumber(sim.transactionDelta, true)}), volume ${fmtSignPct(sim.volumeUcImpactPct)} (${formatCompactNumber(sim.volumeUcDelta, true)} UC), and NSV ${fmtSignPct(sim.nsvImpactPct)} (${formatCompactCurrency(sim.nsvDeltaInr, true)}).`;

  const topSkuHint = topDriver?.skus[0]
    ? ` (led by ${topDriver.skus[0].skuName} at ${topDriver.skus[0].pct}%)`
    : '';
  const movementSummary = isGain
    ? `Net volume increases by +${formatCompactNumber(Math.abs(sim.transactionDelta))} txns (+${formatCompactNumber(Math.abs(sim.volumeUcDelta))} UC), led by ${topDriver?.title ?? 'Competition'} (${topDriver?.pct ?? 0}%)${topSkuHint}, while internal cannibalization accounts for ${internalSec?.pct ?? 0}% of gross gains.`
    : `Net volume declines by ${formatCompactNumber(sim.transactionDelta, true)} txns (${formatCompactNumber(sim.volumeUcDelta, true)} UC), with ${compSec?.pct ?? 0}% flowing to competitors and ${internalSec?.pct ?? 0}% recaptured internally across own SKUs${topSkuHint}.`;

  const vcSummary = `CCI Operating Unit GP moves ${fmtSignPct(sim.cciGpImpactPct)} (${formatCompactCurrency(sim.cciGpDeltaInr, true)}), Bottler GP shifts ${fmtSignPct(sim.bottlerGpImpactPct)} (${formatCompactCurrency(sim.bottlerGpDeltaInr, true)}, ${sim.bottlerGmImpactPts >= 0 ? '+' : ''}${sim.bottlerGmImpactPts.toFixed(1)} pts GM), and System GP reaches ${fmtSignPct(sim.systemGpImpactPct)} (${formatCompactCurrency(sim.systemGpDeltaInr, true)}, ${sim.systemGmImpactPts >= 0 ? '+' : ''}${sim.systemGmImpactPts.toFixed(1)} pts GM).`;

  let recAction = '';
  let recTone: 'positive' | 'negative' | 'neutral' = 'neutral';
  if (sim.changeType === 'packSize') {
    if (sim.bottlerGpDeltaInr >= -150_000 || sim.bottlerGmImpactPts >= 4.0) {
      recAction = `Selectively deploy ${sim.simPackSizeLabel} @ ₹${sim.newPrice} for high-equity brands (${sim.brandScopeLabel}) to capture +${sim.bottlerGmImpactPts.toFixed(1)} pts Bottler GM% expansion, while defending ₹20/₹40 price-sensitive outlets against competitor switching.`;
      recTone = sim.bottlerGpDeltaInr >= 0 ? 'positive' : 'neutral';
    } else {
      recAction = `Avoid blanket downsizing across all brands; restrict ${sim.simPackSizeLabel} @ ₹${sim.newPrice} to Thums-Up and Sprite where stronger brand equity preserves NSV and lifts System GM% (+${sim.systemGmImpactPts.toFixed(1)} pts).`;
      recTone = 'negative';
    }
  } else if (sim.systemGpDeltaInr > 0 && sim.nsvDeltaInr >= 0) {
    recAction = `Proceed with ₹${sim.currentPrice} → ₹${sim.newPrice} realization across ${sim.brandScopeLabel}: both NSV (${fmtSignPct(sim.nsvImpactPct)}) and System GP (${fmtSignPct(sim.systemGpImpactPct)}) expand cleanly with manageable competitive leakage.`;
    recTone = 'positive';
  } else if (sim.bottlerGpDeltaInr > 0 && sim.nsvDeltaInr < 0) {
    recAction = `Execute targeted price-up on ₹${sim.newPrice} only in low-elasticity outlets; protect share-at-risk accounts with selective trade promos so NSV (${fmtSignPct(sim.nsvImpactPct)}) does not erode overall franchise reach.`;
    recTone = 'neutral';
  } else {
    recAction = `Hold ₹${sim.currentPrice} or deploy tactical promotion on high-elasticity SKUs; broad pricing to ₹${sim.newPrice} contracts both NSV (${fmtSignPct(sim.nsvImpactPct)}) and System GP (${fmtSignPct(sim.systemGpImpactPct)}).`;
    recTone = 'negative';
  }

  return [
    {
      category: 'KEY PERFORMANCE IMPACT',
      summary: perfSummary,
      tone: toneForDelta(sim.nsvDeltaInr),
    },
    {
      category: 'VOLUME MOVEMENT',
      summary: movementSummary,
      tone: isGain ? 'positive' : 'negative',
    },
    {
      category: 'VALUE CHAIN IMPACT',
      summary: vcSummary,
      tone: toneForDelta(sim.systemGpDeltaInr),
    },
    {
      category: 'RECOMMENDED ACTION',
      summary: recAction,
      tone: recTone,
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

  const baseVolumeLakh = sku.baseVolumeLakh;
  const simVolumeLakh = Number(
    (baseVolumeLakh * (1 + point.volumePct / 100)).toFixed(1)
  );
  const volumeDeltaLakh = Number((simVolumeLakh - baseVolumeLakh).toFixed(1));

  const baseNsvLakh = sku.baseNsvLakh;
  const simNsvLakh = Number(
    (baseNsvLakh * (1 + point.nsvPct / 100)).toFixed(1)
  );
  const nsvDeltaLakh = Number((simNsvLakh - baseNsvLakh).toFixed(1));

  const baseGpLakh = sku.baseGpLakh;
  const simGpLakh = Number(
    (baseGpLakh * (1 + point.gpPct / 100)).toFixed(1)
  );
  const gpDeltaLakh = Number((simGpLakh - baseGpLakh).toFixed(1));

  const baseMarginPct = sku.baseMarginPct;
  const simMarginPct =
    simNsvLakh > 0
      ? Number(((simGpLakh / simNsvLakh) * 100).toFixed(1))
      : baseMarginPct;
  const marginImpactPts = Number((simMarginPct - baseMarginPct).toFixed(1));

  const priceRealisationImpact = Number(
    (baseNsvLakh * ((newPrice - currentPrice) / currentPrice)).toFixed(1)
  );
  const volumeElasticityImpact = Number(
    (gpDeltaLakh - priceRealisationImpact).toFixed(1)
  );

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
  const bottlesPerPc = sku.pack === 'PET 2.25L' ? 9 : 24;
  const GSV_TO_NSV_RATIO = 1.16;

  // 1. Transaction (consumer unit transactions)
  const baseTransactions = Math.round(baseVolumeLakh * LAKH);
  const simTransactions = Math.round(
    baseVolumeLakh * LAKH * (1 + point.volumePct / 100)
  );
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
    volumeSources = sku.gainSources.map((src) => ({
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

  const cciGpDeltaInr = simConcGpInr - baseConcGpInr;
  const cciGpImpactPct =
    baseConcGpInr > 0
      ? Number(((cciGpDeltaInr / baseConcGpInr) * 100).toFixed(1))
      : 0;

  const valueChainRows = buildValueChainRows({
    caseLot: bottlesPerPc,
    currentPrice,
    newPrice,
    baseSizeLitres: sku.sizeLitres,
    simSizeLitres: sku.sizeLitres,
    baseTransactions,
    simTransactions,
    baseVolumePc,
    simVolumePc,
    baseNsvInr,
    simNsvInr,
    baseCciGpInr: baseConcGpInr,
    simCciGpInr: simConcGpInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    baseSystemGpInr,
    simSystemGpInr,
    baseBottlerGmPct,
    simBottlerGmPct,
    baseSystemGmPct,
    simSystemGmPct,
  });

  const scenarioTitle = `${sku.name}: ₹${currentPrice} → ₹${newPrice}`;
  const insights = buildSimulationInsights({
    scenarioTitle,
    brandScopeLabel: sku.name,
    changeType: 'price',
    basePackSizeLabel: sku.packSizeLabel,
    simPackSizeLabel: sku.packSizeLabel,
    currentPrice,
    newPrice,
    transactionDelta,
    transactionImpactPct,
    volumeUcDelta,
    volumeUcImpactPct,
    nsvDeltaInr,
    nsvImpactPct: point.nsvPct,
    cciGpDeltaInr,
    cciGpImpactPct,
    bottlerGpDeltaInr,
    bottlerGpImpactPct,
    bottlerGmImpactPts,
    systemGpDeltaInr,
    systemGpImpactPct,
    systemGmImpactPts,
    volumeSourcingSections,
  });

  const confidenceNote =
    sku.agreement === 'High'
      ? 'both methods agree closely'
      : sku.agreement === 'Medium'
        ? 'moderate spread between sales history and survey'
        : 'thin historical price changes · survey-led read';

  return {
    sku,
    scenarioTitle,
    brandScopeLabel: sku.name,
    changeType: 'price',
    basePackSizeLabel: sku.packSizeLabel,
    simPackSizeLabel: sku.packSizeLabel,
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

    baseCciGpInr: baseConcGpInr,
    simCciGpInr: simConcGpInr,
    cciGpDeltaInr,
    cciGpImpactPct,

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
    valueChainRows,
    insights,
    volumeSourceTitle,
    volumeSourceSubtitle,
    volumeSources,
    volumeSourcingSections,
    curvePoints: sku.curvePoints,
    nsvBestPrice: sku.nsvBestPrice,
    gpBestPrice: sku.gpBestPrice,
  };
}

/**
 * Computes portfolio-calibrated scenario simulations for Q2, Q3, Q4, and Q5
 * strictly from the prototype's underlying SKU elasticities and P&L model.
 */
export function computePresetScenario(
  stateSkus: SkuRecord[],
  presetId: ScenarioPresetId,
  selectedBrands?: string[]
): SimulationResult {
  const sparkling = stateSkus.filter((s) => s.category === 'Sparkling');
  const midSkus = sparkling.filter((s) => s.pack === 'PET 750.00ML');
  const largeSkus = sparkling.filter((s) => s.pack === 'PET 2.25L');

  const packPool = presetId === 'q5-225l-price-up' ? largeSkus : midSkus;
  const fallbackBrand =
    presetId === 'q4-740-to-600-tu-sprite' ? 'Thums Up' : 'Coca-Cola';
  const requestedBrand =
    selectedBrands && selectedBrands.length > 0
      ? selectedBrands[0]
      : fallbackBrand;

  const brandMatch =
    packPool.find((s) => s.brand === requestedBrand) ??
    packPool.find((s) => s.brand === fallbackBrand) ??
    packPool[0];
  const targetSkus = brandMatch ? [brandMatch] : [];

  const anchorSku = targetSkus[0] ?? stateSkus[0];
  const isPackSizePreset =
    presetId === 'q3-740-to-600-all' ||
    presetId === 'q4-740-to-600-tu-sprite';
  const changeType: ChangeType = isPackSizePreset ? 'packSize' : 'price';

  const currentPrice =
    presetId === 'q5-225l-price-up' ? 90 : 35;
  const newPrice =
    presetId === 'q5-225l-price-up'
      ? 100
      : presetId === 'q2-740-price-up'
        ? 40
        : 35;
  const basePackSizeLabel = presetId === 'q5-225l-price-up' ? '2.25L' : '740ml';
  const simPackSizeLabel =
    presetId === 'q3-740-to-600-all' || presetId === 'q4-740-to-600-tu-sprite'
      ? '600ml'
      : basePackSizeLabel;
  const uniqueSelectedBrands = [anchorSku.brand];
  const brandScopeLabel = anchorSku.brand;

  const baseSizeLitres = presetId === 'q5-225l-price-up' ? 2.25 : 0.74;
  const simSizeLitres = isPackSizePreset ? 0.6 : baseSizeLitres;
  const caseLot = presetId === 'q5-225l-price-up' ? 9 : 24;
  const LITRES_PER_UC = 5.67812;
  const GSV_TO_NSV_RATIO = 1.16;
  const LAKH = 100_000;

  let baseTransactions = 0;
  let simTransactions = 0;
  let lyTransactions = 0;
  let baseNsvInr = 0;
  let simNsvInr = 0;
  let lyNsvInr = 0;
  let baseCciGpInr = 0;
  let simCciGpInr = 0;
  let baseBottlerGpInr = 0;
  let simBottlerGpInr = 0;
  let lyBottlerGpInr = 0;
  let lySystemGpInr = 0;

  let weightedSalesElast = 0;
  let weightedSurveyElast = 0;
  let weightedRecElast = 0;
  let weightedCompPct = 0;
  let weightedOwnPct = 0;

  const skuBaseAndSimPairs = targetSkus.map((sku) => {
    const baseAtPrice = computeSimulation(sku, currentPrice);
    let bTxns = baseAtPrice.simTransactions;
    let sTxns = 0;
    let bNsv = baseAtPrice.simNsvInr;
    let sNsv = 0;
    let bCci = baseAtPrice.simCciGpInr;
    let sCci = 0;
    let bGp = baseAtPrice.simBottlerGpInr;
    let sGp = 0;

    if (isPackSizePreset) {
      // Base is 740ml at Rs.35; Simulated is 600ml at Rs.35
      const effectivePerLitreRatio = baseSizeLitres / simSizeLitres; // 0.74 / 0.60 = 1.2333
      // Unchanged Rs.35 shelf price softens transaction shock vs explicit price hike
      const effectivePriceFactor = 1 + (effectivePerLitreRatio - 1) * 0.42;
      const txnRatio = Math.pow(effectivePriceFactor, sku.recommendedElasticity);
      sTxns = Math.round(bTxns * txnRatio);
      sNsv = Math.round(bNsv * txnRatio);

      // Variable packaging + liquid raw material share (~58% of Bottler mfg cost) scales down cleanly with 600ml vs 740ml
      const baseTotalMfgInr = Math.max(0, bNsv - bGp);
      const bPc = Math.max(1, Math.round(bTxns / caseLot));
      const sPc = Math.max(1, Math.round(sTxns / caseLot));
      const unitCostRatio = 0.42 + 0.58 * (simSizeLitres / baseSizeLitres);
      const simTotalMfgInr = Math.round((baseTotalMfgInr / bPc) * unitCostRatio * sPc);
      sGp = sNsv - simTotalMfgInr;
      sCci = Math.round(bCci * txnRatio * 0.96);
    } else {
      const simAtNewPrice = computeSimulation(sku, newPrice);
      sTxns = simAtNewPrice.simTransactions;
      sNsv = simAtNewPrice.simNsvInr;
      sGp = simAtNewPrice.simBottlerGpInr;
      sCci = simAtNewPrice.simCciGpInr;
    }

    baseTransactions += bTxns;
    simTransactions += sTxns;
    lyTransactions += baseAtPrice.lyTransactions;
    baseNsvInr += bNsv;
    simNsvInr += sNsv;
    lyNsvInr += baseAtPrice.lyNsvInr;
    baseCciGpInr += bCci;
    simCciGpInr += sCci;
    baseBottlerGpInr += bGp;
    simBottlerGpInr += sGp;
    lyBottlerGpInr += baseAtPrice.lyBottlerGpInr;
    lySystemGpInr += baseAtPrice.lySystemGpInr;

    weightedSalesElast += sku.salesReadElasticity * bTxns;
    weightedSurveyElast += sku.surveyReadElasticity * bTxns;
    weightedRecElast += sku.recommendedElasticity * bTxns;
    weightedCompPct += sku.switching.competitorPct * bTxns;
    weightedOwnPct += sku.switching.ownSkusPct * bTxns;

    return { sku, bTxns, sTxns };
  });

  const baseVolumeUc = Math.round((baseTransactions * baseSizeLitres) / LITRES_PER_UC);
  const simVolumeUc = Math.round((simTransactions * simSizeLitres) / LITRES_PER_UC);
  const lyVolumeUc = Math.round((lyTransactions * baseSizeLitres) / LITRES_PER_UC);
  const volumeUcDelta = simVolumeUc - baseVolumeUc;
  const volumeUcImpactPct =
    baseVolumeUc > 0
      ? Number(((volumeUcDelta / baseVolumeUc) * 100).toFixed(1))
      : 0;

  const baseVolumePc = Math.round(baseTransactions / caseLot);
  const simVolumePc = Math.round(simTransactions / caseLot);
  const lyVolumePc = Math.round(lyTransactions / caseLot);
  const volumePcDelta = simVolumePc - baseVolumePc;
  const volumePcImpactPct =
    baseVolumePc > 0
      ? Number(((volumePcDelta / baseVolumePc) * 100).toFixed(1))
      : 0;

  const transactionDelta = simTransactions - baseTransactions;
  const transactionImpactPct =
    baseTransactions > 0
      ? Number(((transactionDelta / baseTransactions) * 100).toFixed(1))
      : 0;

  const baseGsvInr = Math.round(baseNsvInr * GSV_TO_NSV_RATIO);
  const simGsvInr = Math.round(simNsvInr * GSV_TO_NSV_RATIO);
  const lyGsvInr = Math.round(lyNsvInr * GSV_TO_NSV_RATIO);
  const gsvDeltaInr = simGsvInr - baseGsvInr;
  const gsvImpactPct =
    baseGsvInr > 0
      ? Number(((gsvDeltaInr / baseGsvInr) * 100).toFixed(1))
      : 0;

  const nsvDeltaInr = simNsvInr - baseNsvInr;
  const nsvImpactPct =
    baseNsvInr > 0
      ? Number(((nsvDeltaInr / baseNsvInr) * 100).toFixed(1))
      : 0;

  const cciGpDeltaInr = simCciGpInr - baseCciGpInr;
  const cciGpImpactPct =
    baseCciGpInr > 0
      ? Number(((cciGpDeltaInr / baseCciGpInr) * 100).toFixed(1))
      : 0;

  const bottlerGpDeltaInr = simBottlerGpInr - baseBottlerGpInr;
  const bottlerGpImpactPct =
    baseBottlerGpInr > 0
      ? Number(((bottlerGpDeltaInr / baseBottlerGpInr) * 100).toFixed(1))
      : 0;

  const baseBottlerGmPct =
    baseNsvInr > 0 ? Number(((baseBottlerGpInr / baseNsvInr) * 100).toFixed(1)) : 0;
  const simBottlerGmPct =
    simNsvInr > 0 ? Number(((simBottlerGpInr / simNsvInr) * 100).toFixed(1)) : 0;
  const bottlerGmImpactPts = Number((simBottlerGmPct - baseBottlerGmPct).toFixed(1));

  const baseSystemGpInr = baseBottlerGpInr + baseCciGpInr;
  const simSystemGpInr = simBottlerGpInr + simCciGpInr;
  const systemGpDeltaInr = simSystemGpInr - baseSystemGpInr;
  const systemGpImpactPct =
    baseSystemGpInr > 0
      ? Number(((systemGpDeltaInr / baseSystemGpInr) * 100).toFixed(1))
      : 0;

  const baseSystemGmPct =
    baseNsvInr > 0 ? Number(((baseSystemGpInr / baseNsvInr) * 100).toFixed(1)) : 0;
  const simSystemGmPct =
    simNsvInr > 0 ? Number(((simSystemGpInr / simNsvInr) * 100).toFixed(1)) : 0;
  const systemGmImpactPts = Number((simSystemGmPct - baseSystemGmPct).toFixed(1));

  const compPct = baseTransactions > 0 ? Math.round(weightedCompPct / baseTransactions) : 40;
  const internalPct = baseTransactions > 0 ? Math.round(weightedOwnPct / baseTransactions) : 28;
  const catPct = Math.max(0, 100 - compPct - internalPct);
  const absTxns = Math.abs(transactionDelta);
  const absUc = Math.abs(volumeUcDelta);

  // Build single-brand 3-row descending internal sourcing table summing to internalPct
  const anchorInternalEntries = getInternalSkuEntries(anchorSku);
  const internalPcts = splitPercentagesDescending(
    internalPct,
    anchorInternalEntries.length >= 3
      ? [54, 28, 18]
      : anchorInternalEntries.length === 2
        ? [62, 38]
        : [100]
  );
  const internalSkus: VolumeSourcingSkuItem[] = anchorInternalEntries
    .slice(0, 3)
    .map((entry, idx) => {
      const pct = internalPcts[idx] ?? 0;
      return {
        skuName: entry.name,
        packOrSegment: entry.pack,
        pct,
        transactions: Math.round((absTxns * pct) / 100),
        volumeUc: Math.round((absUc * pct) / 100),
      };
    });

  const compPcts = splitPercentagesDescending(compPct, [48, 32, 20]);
  const compRowsTemplate =
    presetId === 'q5-225l-price-up'
      ? [
          { name: 'Pepsi 2L', pack: '2 L PET' },
          { name: 'Campa Cola 2L', pack: '2 L PET' },
          { name: '7Up / Mirinda 2L', pack: '2 L PET' },
        ]
      : presetId === 'q4-740-to-600-tu-sprite'
        ? [
            { name: 'Pepsi / 7Up 750ml', pack: '750 ml PET' },
            { name: 'Campa Cola 500ml', pack: '500 ml PET' },
            { name: 'Mountain Dew 750ml', pack: '750 ml PET' },
          ]
        : [
            { name: 'Pepsi / 7Up 750ml', pack: '750 ml PET' },
            { name: 'Campa 500ml @ ₹20', pack: '500 ml PET' },
            { name: 'Mirinda / Rival Flavours', pack: '750 ml PET' },
          ];
  const compSkus: VolumeSourcingSkuItem[] = compRowsTemplate.map((c, idx) => ({
    skuName: c.name,
    packOrSegment: c.pack,
    pct: compPcts[idx],
    transactions: Math.round((absTxns * compPcts[idx]) / 100),
    volumeUc: Math.round((absUc * compPcts[idx]) / 100),
  }));

  const catPcts = splitPercentagesDescending(catPct, [48, 32, 20]);
  const isGain = transactionDelta >= 0;
  const catRowsTemplate = isGain
    ? [
        { name: 'Occasional Category Triers', pack: 'Occasional buyers' },
        { name: 'New Household Recruitment', pack: 'New-to-category HH' },
        { name: 'Higher Consumption Frequency', pack: 'Heavy buyers' },
      ]
    : [
        { name: 'Reduced Purchase Frequency', pack: 'Lower trip frequency' },
        { name: 'Switch to Non-CSD / Traditional', pack: 'Out-of-category' },
        { name: 'Lapsed Category Buyers', pack: 'Category exit' },
      ];
  const catSkus: VolumeSourcingSkuItem[] = catRowsTemplate.map((c, idx) => ({
    skuName: c.name,
    packOrSegment: c.pack,
    pct: catPcts[idx],
    transactions: Math.round((absTxns * catPcts[idx]) / 100),
    volumeUc: Math.round((absUc * catPcts[idx]) / 100),
  }));

  const volumeSourcingSections: VolumeSourcingSection[] = [
    {
      key: 'internal',
      title: 'Internal Sourcing / Cannibalization',
      pct: internalPct,
      transactions: Math.round((absTxns * internalPct) / 100),
      volumeUc: Math.round((absUc * internalPct) / 100),
      tone: 'own',
      skus: internalSkus,
    },
    {
      key: 'competition',
      title: 'Competition Sourcing / Cannibalization',
      pct: compPct,
      transactions: Math.round((absTxns * compPct) / 100),
      volumeUc: Math.round((absUc * compPct) / 100),
      tone: 'competitor',
      skus: compSkus,
    },
    {
      key: 'category',
      title: isGain ? 'Category Recruitment' : 'Category Exit / Frequency Drop',
      pct: catPct,
      transactions: Math.round((absTxns * catPct) / 100),
      volumeUc: Math.round((absUc * catPct) / 100),
      tone: 'new',
      skus: catSkus,
    },
  ];

  const scenarioTitle = isPackSizePreset
    ? `${brandScopeLabel} · ${basePackSizeLabel} @ ₹${currentPrice} → ${simPackSizeLabel} @ ₹${newPrice}`
    : `${brandScopeLabel} · ${basePackSizeLabel}: ₹${currentPrice} → ₹${newPrice}`;

  const valueChainRows = buildValueChainRows({
    caseLot,
    currentPrice,
    newPrice,
    baseSizeLitres,
    simSizeLitres,
    baseTransactions,
    simTransactions,
    baseVolumePc,
    simVolumePc,
    baseNsvInr,
    simNsvInr,
    baseCciGpInr,
    simCciGpInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    baseSystemGpInr,
    simSystemGpInr,
    baseBottlerGmPct,
    simBottlerGmPct,
    baseSystemGmPct,
    simSystemGmPct,
  });

  const insights = buildSimulationInsights({
    scenarioTitle,
    brandScopeLabel,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    transactionDelta,
    transactionImpactPct,
    volumeUcDelta,
    volumeUcImpactPct,
    nsvDeltaInr,
    nsvImpactPct,
    cciGpDeltaInr,
    cciGpImpactPct,
    bottlerGpDeltaInr,
    bottlerGpImpactPct,
    bottlerGmImpactPts,
    systemGpDeltaInr,
    systemGpImpactPct,
    systemGmImpactPts,
    volumeSourcingSections,
  });

  const priceChangePct =
    currentPrice > 0
      ? Number((((newPrice - currentPrice) / currentPrice) * 100).toFixed(1))
      : 0;

  return {
    sku: {
      ...anchorSku,
      name: scenarioTitle,
      packSizeLabel: basePackSizeLabel,
      shelfPrice: currentPrice,
    },
    scenarioId: presetId,
    scenarioTitle,
    brandScopeLabel,
    selectedBrands: uniqueSelectedBrands,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    priceChangePct,
    volumeImpactPct: volumeUcImpactPct,
    volumeDeltaLakh: Number(((simTransactions - baseTransactions) / LAKH).toFixed(1)),
    baseVolumeLakh: Number((baseTransactions / LAKH).toFixed(1)),
    simVolumeLakh: Number((simTransactions / LAKH).toFixed(1)),
    lyVolumeLakh: Number((lyTransactions / LAKH).toFixed(1)),
    nsvImpactPct,
    nsvDeltaLakh: Number((nsvDeltaInr / LAKH).toFixed(1)),
    baseNsvLakh: Number((baseNsvInr / LAKH).toFixed(1)),
    simNsvLakh: Number((simNsvInr / LAKH).toFixed(1)),
    lyNsvLakh: Number((lyNsvInr / LAKH).toFixed(1)),
    gpImpactPct: bottlerGpImpactPct,
    gpDeltaLakh: Number((bottlerGpDeltaInr / LAKH).toFixed(1)),
    baseGpLakh: Number((baseBottlerGpInr / LAKH).toFixed(1)),
    simGpLakh: Number((simBottlerGpInr / LAKH).toFixed(1)),
    lyGpLakh: Number((lyBottlerGpInr / LAKH).toFixed(1)),
    marginImpactPts: bottlerGmImpactPts,
    baseMarginPct: baseBottlerGmPct,
    simMarginPct: simBottlerGmPct,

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

    baseCciGpInr,
    simCciGpInr,
    cciGpDeltaInr,
    cciGpImpactPct,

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

    salesReadVolPct: transactionImpactPct,
    surveyReadVolPct: transactionImpactPct,
    recommendedVolPct: transactionImpactPct,
    salesReadElasticity:
      baseTransactions > 0 ? Number((weightedSalesElast / baseTransactions).toFixed(2)) : anchorSku.salesReadElasticity,
    surveyReadElasticity:
      baseTransactions > 0 ? Number((weightedSurveyElast / baseTransactions).toFixed(2)) : anchorSku.surveyReadElasticity,
    recommendedElasticity:
      baseTransactions > 0 ? Number((weightedRecElast / baseTransactions).toFixed(2)) : anchorSku.recommendedElasticity,
    confidence: 'High',
    confidenceNote: 'portfolio-weighted sales history & conjoint read',
    skuWaterfall: [],
    portfolioWaterfall: [],
    skuWaterfallInr: [],
    portfolioWaterfallInr: [],
    valueChainRows,
    insights,
    volumeSourceTitle:
      transactionDelta < 0
        ? 'Where does the lost volume go?'
        : 'Where does the extra volume come from?',
    volumeSourceSubtitle: `${formatCompactNumber(Math.abs(transactionDelta))} transactions (${formatCompactNumber(Math.abs(volumeUcDelta))} UC) ${transactionDelta < 0 ? 'lost' : 'gained'} per month · 3 sourcing components totaling 100%`,
    volumeSources: [],
    volumeSourcingSections,
    curvePoints: anchorSku.curvePoints,
    nsvBestPrice: anchorSku.nsvBestPrice,
    gpBestPrice: anchorSku.gpBestPrice,
  };
}
