import appConfigJson from '../data/appConfig.json';
import skusSeedJson from '../data/skus.json';
import {
  AppBootstrapConfig,
  BrandGroup,
  BusinessSummaryData,
  BusinessSummaryItem,
  ChangeType,
  ExecutiveSummaryData,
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

function allocateExactInteger(total: number, weights: number[]): number[] {
  if (weights.length === 0) return [];
  if (total <= 0) return weights.map(() => 0);
  const sum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (sum <= 0) {
    return weights.map((_, i) => (i === 0 ? total : 0));
  }
  const exact = weights.map((w) => (Math.max(0, w) / sum) * total);
  const floored = exact.map((v) => Math.floor(v));
  let remainder = total - floored.reduce((s, v) => s + v, 0);
  const order = exact
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < order.length && remainder > 0; i++) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }
  return floored;
}

function extractBrandFromSkuName(skuName: string): string {
  const knownBrands = ['Coca-Cola', 'Thums Up', 'Sprite', 'Limca', 'Fanta'];
  return (
    knownBrands.find((b) => skuName.toLowerCase().startsWith(b.toLowerCase())) ??
    skuName.split(' ')[0]
  );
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

  const absTxns = Math.abs(absTransactionDelta);
  const absUc = Math.abs(absUcDelta);

  const [secInternalTxns, secCompTxns, secCatTxns] = allocateExactInteger(
    absTxns,
    [internalPct, compTotalPct, catTotalPct]
  );
  const [secInternalUc, secCompUc, secCatUc] = allocateExactInteger(
    absUc,
    [internalPct, compTotalPct, catTotalPct]
  );

  const toRows = (
    items: { name: string; pack: string; pct: number }[],
    sectionTxns: number,
    sectionUc: number
  ): VolumeSourcingSkuItem[] => {
    const sorted = [...items].sort((a, b) => b.pct - a.pct);
    const weights = sorted.map((x) => x.pct);
    const rowTxns = allocateExactInteger(sectionTxns, weights);
    const rowUcs = allocateExactInteger(sectionUc, weights);
    return sorted.map((item, idx) => ({
      skuName: item.name,
      packOrSegment: item.pack,
      pct: item.pct,
      transactions: rowTxns[idx] ?? 0,
      volumeUc: rowUcs[idx] ?? 0,
    }));
  };

  const internalSkus = toRows(internalRaw, secInternalTxns, secInternalUc);
  const compSkus = toRows(
    compTemplates.map((c, idx) => ({ ...c, pct: compPcts[idx] })),
    secCompTxns,
    secCompUc
  );

  return [
    {
      key: 'internal',
      title: 'Internal Sourcing / Cannibalization',
      pct: internalPct,
      transactions: secInternalTxns,
      volumeUc: secInternalUc,
      tone: 'own',
      skus: internalSkus,
    },
    {
      key: 'competition',
      title: 'Competition Sourcing / Cannibalization',
      pct: compTotalPct,
      transactions: secCompTxns,
      volumeUc: secCompUc,
      tone: 'competitor',
      skus: compSkus,
    },
    {
      key: 'category',
      title: 'Other',
      pct: catTotalPct,
      transactions: secCatTxns,
      volumeUc: secCatUc,
      tone: 'new',
      skus: [],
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

function buildBusinessSummary(params: {
  brandScopeLabel: string;
  brandGroup?: BrandGroup;
  changeType: ChangeType;
  basePackSizeLabel: string;
  simPackSizeLabel: string;
  currentPrice: number;
  newPrice: number;
  caseLot: number;
  baseTransactions: number;
  simTransactions: number;
  baseVolumeUc: number;
  simVolumeUc: number;
  baseVolumePc: number;
  simVolumePc: number;
  baseGsvInr: number;
  simGsvInr: number;
  baseNsvInr: number;
  simNsvInr: number;
  baseBottlerGpInr: number;
  simBottlerGpInr: number;
  bottlerGmImpactPts: number;
  baseSystemGpInr: number;
  simSystemGpInr: number;
  systemGmImpactPts: number;
  volumeSourcingSections: VolumeSourcingSection[];
  nettedIntraGroupUc?: number;
}): BusinessSummaryData {
  const {
    brandScopeLabel,
    brandGroup,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    caseLot,
    baseTransactions,
    simTransactions,
    baseVolumeUc,
    simVolumeUc,
    baseVolumePc,
    simVolumePc,
    baseGsvInr,
    simGsvInr,
    baseNsvInr,
    simNsvInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    bottlerGmImpactPts,
    baseSystemGpInr,
    simSystemGpInr,
    systemGmImpactPts,
    volumeSourcingSections,
    nettedIntraGroupUc = 0,
  } = params;

  const pctChange = (simVal: number, baseVal: number): number | null => {
    if (baseVal <= 0) return null;
    return Number((((simVal / baseVal) - 1) * 100).toFixed(1));
  };

  const fmtSignedPct = (val: number | null): string =>
    val === null ? 'N/A' : `${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  const fmtAbsPct = (val: number | null): string =>
    val === null ? 'N/A' : `${Math.abs(val).toFixed(1)}%`;
  const fmtSignedPts = (val: number): string =>
    `${val > 0 ? '+' : ''}${val.toFixed(1)} pts`;

  const groupDescMap: Record<BrandGroup, string> = {
    ALL: 'All Brands',
    CFL: 'CFL (Coca-Cola, Fanta, Limca)',
    TS: 'TS (Thums Up, Sprite)',
  };
  const brandGroupLabel = brandGroup
    ? groupDescMap[brandGroup]
    : brandScopeLabel;

  // Group-level GP/PC = Total Bottler GP / Total Physical Cases (never averaged across brands)
  const baseGpPerPc = baseVolumePc > 0 ? baseBottlerGpInr / baseVolumePc : null;
  const simGpPerPc = simVolumePc > 0 ? simBottlerGpInr / simVolumePc : null;
  const gpPcChangePct =
    baseGpPerPc !== null && baseGpPerPc > 0 && simGpPerPc !== null
      ? Number((((simGpPerPc / baseGpPerPc) - 1) * 100).toFixed(1))
      : null;

  const txnChangePct = pctChange(simTransactions, baseTransactions);
  const volumeUcChangePct = pctChange(simVolumeUc, baseVolumeUc);
  const volumePcChangePct = pctChange(simVolumePc, baseVolumePc);
  const gsvChangePct = pctChange(simGsvInr, baseGsvInr);
  const nsvChangePct = pctChange(simNsvInr, baseNsvInr);
  const netBottlerGpChangePct = pctChange(simBottlerGpInr, baseBottlerGpInr);
  const systemGpChangePct = pctChange(simSystemGpInr, baseSystemGpInr);

  const txnDelta = simTransactions - baseTransactions;
  const isAllGroup = brandGroup === 'ALL' || !brandGroup;
  const scopePrefix = isAllGroup
    ? 'Across the total ALL-brand portfolio'
    : `For the ${brandGroup} group (distinct from total portfolio)`;

  // 1. GP IMPACT (Bottler Profitability)
  let gpStatement = '';
  if (netBottlerGpChangePct === null || gpPcChangePct === null || txnChangePct === null) {
    gpStatement = `${scopePrefix}, GP/PC change is ${fmtSignedPct(gpPcChangePct)} and Net Bottler GP change is ${fmtSignedPct(netBottlerGpChangePct)} (insufficient base denominator for full comparison).`;
  } else if (changeType === 'packSize') {
    if (txnChangePct < 0 && gpPcChangePct > 0 && netBottlerGpChangePct > 0) {
      gpStatement = `Despite a ${fmtAbsPct(txnChangePct)} transaction decline (${fmtSignedPct(volumePcChangePct)} physical cases at ${caseLot} bottles/PC), downsizing to ${simPackSizeLabel} improves Bottler GP/PC by ${fmtSignedPct(gpPcChangePct)}, resulting in a ${fmtSignedPct(netBottlerGpChangePct)} increase in Net Bottler GP.`;
    } else if (txnChangePct < 0 && gpPcChangePct > 0 && netBottlerGpChangePct <= 0) {
      gpStatement = `Although downsizing to ${simPackSizeLabel} improves Bottler GP/PC by ${fmtSignedPct(gpPcChangePct)}, it does not offset the ${fmtAbsPct(txnChangePct)} transaction and ${fmtAbsPct(volumePcChangePct)} physical-case decline (${caseLot} bottles/PC), leaving Net Bottler GP at ${fmtSignedPct(netBottlerGpChangePct)}.`;
    } else if (txnChangePct >= 0 && netBottlerGpChangePct > 0) {
      gpStatement = `Downsizing to ${simPackSizeLabel} moves transactions by ${fmtSignedPct(txnChangePct)} (${fmtSignedPct(volumePcChangePct)} physical cases at ${caseLot} bottles/PC) while Bottler GP/PC moves ${fmtSignedPct(gpPcChangePct)}, lifting Net Bottler GP by ${fmtSignedPct(netBottlerGpChangePct)}.`;
    } else {
      gpStatement = `With transactions moving ${fmtSignedPct(txnChangePct)} (${fmtSignedPct(volumePcChangePct)} physical cases at ${caseLot} bottles/PC) and Bottler GP/PC at ${fmtSignedPct(gpPcChangePct)}, Net Bottler GP declines by ${fmtAbsPct(netBottlerGpChangePct)}.`;
    }
  } else {
    if (txnChangePct < 0 && gpPcChangePct > 0 && netBottlerGpChangePct > 0) {
      gpStatement = `Despite a ${fmtAbsPct(txnChangePct)} transaction and ${fmtAbsPct(volumePcChangePct)} physical-case decline, Bottler GP/PC improves by ${fmtSignedPct(gpPcChangePct)}, resulting in a ${fmtSignedPct(netBottlerGpChangePct)} increase in Net Bottler GP.`;
    } else if (txnChangePct < 0 && gpPcChangePct > 0 && netBottlerGpChangePct <= 0) {
      gpStatement = `Bottler GP/PC improves by ${fmtSignedPct(gpPcChangePct)}, but this does not offset the ${fmtAbsPct(txnChangePct)} transaction and ${fmtAbsPct(volumePcChangePct)} physical-case decline, reducing Net Bottler GP by ${fmtAbsPct(netBottlerGpChangePct)}.`;
    } else if (txnChangePct >= 0 && netBottlerGpChangePct >= 0) {
      gpStatement = `Transactions move ${fmtSignedPct(txnChangePct)} (${fmtSignedPct(volumePcChangePct)} physical cases) and Bottler GP/PC shifts ${fmtSignedPct(gpPcChangePct)}, delivering a ${fmtSignedPct(netBottlerGpChangePct)} increase in Net Bottler GP.`;
    } else {
      gpStatement = `Transactions shift ${fmtSignedPct(txnChangePct)} (${fmtSignedPct(volumePcChangePct)} physical cases) alongside a ${fmtSignedPct(gpPcChangePct)} GP/PC move, lowering Net Bottler GP by ${fmtAbsPct(netBottlerGpChangePct)}.`;
    }
  }

  const gpTone: 'positive' | 'negative' | 'neutral' =
    netBottlerGpChangePct === null
      ? 'neutral'
      : netBottlerGpChangePct > 0
        ? 'positive'
        : netBottlerGpChangePct < 0
          ? 'negative'
          : 'neutral';

  // 2. KEY PERFORMANCE IMPACT
  let perfStatement = '';
  if (txnChangePct !== null && txnChangePct < 0 && nsvChangePct !== null && nsvChangePct > 0) {
    perfStatement = `${scopePrefix}, transactions decline by ${fmtAbsPct(txnChangePct)} and Volume (UC) by ${fmtAbsPct(volumeUcChangePct)}, while GSV increases ${fmtSignedPct(gsvChangePct)} and NSV rises by ${fmtSignedPct(nsvChangePct)}, indicating stronger revenue realization despite lower demand.`;
  } else if (txnChangePct !== null && txnChangePct < 0 && nsvChangePct !== null && nsvChangePct <= 0) {
    perfStatement = `${scopePrefix}, transactions decline by ${fmtAbsPct(txnChangePct)} and Volume (UC) falls ${fmtAbsPct(volumeUcChangePct)}${changeType === 'packSize' ? ` (driven by smaller ${simPackSizeLabel} liquid content per unit)` : ''}, while GSV moves ${fmtSignedPct(gsvChangePct)} and NSV decreases by ${fmtAbsPct(nsvChangePct)}.`;
  } else if (txnChangePct !== null && txnChangePct >= 0 && nsvChangePct !== null && nsvChangePct >= 0) {
    perfStatement = `${scopePrefix}, transactions grow by ${fmtSignedPct(txnChangePct)} and Volume (UC) moves ${fmtSignedPct(volumeUcChangePct)}, lifting GSV by ${fmtSignedPct(gsvChangePct)} and NSV by ${fmtSignedPct(nsvChangePct)}.`;
  } else {
    perfStatement = `${scopePrefix}, transactions change by ${fmtSignedPct(txnChangePct)} and Volume (UC) by ${fmtSignedPct(volumeUcChangePct)}, while GSV shifts ${fmtSignedPct(gsvChangePct)} and NSV moves ${fmtSignedPct(nsvChangePct)}.`;
  }

  const perfTone: 'positive' | 'negative' | 'neutral' =
    nsvChangePct === null
      ? 'neutral'
      : nsvChangePct > 0
        ? 'positive'
        : nsvChangePct < 0
          ? 'negative'
          : 'neutral';

  // 3. VOLUME MOVEMENT
  const sortedSections = [...volumeSourcingSections].sort((a, b) => b.pct - a.pct);
  const topDriver = sortedSections[0];
  const secondDriver = sortedSections[1];
  const thirdDriver = sortedSections[2];
  const internalSec = volumeSourcingSections.find((s) => s.key === 'internal');
  const compSec = volumeSourcingSections.find((s) => s.key === 'competition');
  const catSec = volumeSourcingSections.find((s) => s.key === 'category');

  const topSkuNote = topDriver?.skus[0]
    ? ` (led by ${topDriver.skus[0].skuName})`
    : '';

  let volumeStatement = '';
  const ucDelta = simVolumeUc - baseVolumeUc;
  const ucAbsStr = formatCompactNumber(Math.abs(ucDelta));
  const internalPctVal = internalSec?.pct ?? 0;
  if (ucDelta < 0) {
    if (isAllGroup && internalPctVal === 0) {
      volumeStatement = `Net Volume (UC) declines by ${ucAbsStr} UC (${fmtAbsPct(volumeUcChangePct)}), with intra-portfolio CCI transfers netted to 0%; net outflow goes to ${topDriver?.title ?? 'Competition'} (${topDriver?.pct ?? 0}%${topSkuNote}) and ${secondDriver?.title ?? 'Other'} (${secondDriver?.pct ?? 0}%).`;
    } else if (nettedIntraGroupUc > 0) {
      volumeStatement = `Net Volume (UC) for ${brandScopeLabel} declines by ${ucAbsStr} UC (${fmtAbsPct(volumeUcChangePct)}); loss shifts to ${topDriver?.title ?? 'Competition'} (${topDriver?.pct ?? 0}%${topSkuNote}), ${secondDriver?.title ?? 'Other'} (${secondDriver?.pct ?? 0}%), and ${thirdDriver?.title ?? 'Internal Sourcing'} (${thirdDriver?.pct ?? 0}%).`;
    } else {
      volumeStatement = `The ${fmtAbsPct(volumeUcChangePct)} Volume (UC) loss (${ucAbsStr} UC) is primarily sourced by ${topDriver?.title ?? 'Competition'} at ${topDriver?.pct ?? 0}%${topSkuNote}, followed by ${secondDriver?.title ?? 'Internal Sourcing'} (${secondDriver?.pct ?? 0}%) and ${thirdDriver?.title ?? 'Other'} (${thirdDriver?.pct ?? 0}%).`;
    }
  } else if (ucDelta > 0) {
    if (isAllGroup && internalPctVal === 0) {
      volumeStatement = `Net Volume (UC) grows by +${ucAbsStr} UC (+${fmtAbsPct(volumeUcChangePct)}), with intra-portfolio CCI transfers netted to 0% and incremental gains driven by ${topDriver?.title ?? 'Competition'} (${topDriver?.pct ?? 0}%${topSkuNote}) and ${secondDriver?.title ?? 'Other'} (${secondDriver?.pct ?? 0}%).`;
    } else {
      volumeStatement = `Net Volume (UC) increases by +${ucAbsStr} UC (+${fmtAbsPct(volumeUcChangePct)}), driven by ${topDriver?.title ?? 'Competition'} at ${topDriver?.pct ?? 0}%${topSkuNote}, with ${internalPctVal}% net transfers from outside-scope CCI packs and ${catSec?.pct ?? 0}% from Other.`;
    }
  } else {
    volumeStatement = `At base settings, net Volume (UC) change is 0 UC (0.0%), with historical elasticity mix weighted toward ${topDriver?.title ?? 'Competition'} (${topDriver?.pct ?? 0}%) and ${secondDriver?.title ?? 'Other'} (${secondDriver?.pct ?? 0}%).`;
  }

  const volTone: 'positive' | 'negative' | 'neutral' =
    ucDelta > 0 ? 'positive' : ucDelta < 0 ? 'negative' : 'neutral';

  // 4. VALUE CHAIN IMPACT
  let vcStatement = '';
  const bottlerPos = (netBottlerGpChangePct ?? 0) > 0;
  const systemPos = (systemGpChangePct ?? 0) > 0;
  if (bottlerPos && systemPos) {
    vcStatement = `${scopePrefix}, Bottler GP improves by ${fmtSignedPct(netBottlerGpChangePct)} (${fmtSignedPts(bottlerGmImpactPts)} GM%) and System GP increases by ${fmtSignedPct(systemGpChangePct)} (${fmtSignedPts(systemGmImpactPts)} GM%), indicating a positive overall value chain impact.`;
  } else if (bottlerPos && !systemPos) {
    vcStatement = `${scopePrefix}, Bottler GP improves by ${fmtSignedPct(netBottlerGpChangePct)} (${fmtSignedPts(bottlerGmImpactPts)} GM%), whereas System GP contracts by ${fmtAbsPct(systemGpChangePct)} (${fmtSignedPts(systemGmImpactPts)} GM%) due to concentrate volume sensitivity.`;
  } else if (!bottlerPos && bottlerGmImpactPts > 0) {
    vcStatement = `${scopePrefix}, Bottler GM% expands by ${fmtSignedPts(bottlerGmImpactPts)}, yet Net Bottler GP shifts ${fmtSignedPct(netBottlerGpChangePct)} and System GP moves ${fmtSignedPct(systemGpChangePct)} (${fmtSignedPts(systemGmImpactPts)} GM%) on lower total case volume.`;
  } else {
    vcStatement = `${scopePrefix}, Bottler GP shifts ${fmtSignedPct(netBottlerGpChangePct)} (${fmtSignedPts(bottlerGmImpactPts)} GM%) and System GP moves ${fmtSignedPct(systemGpChangePct)} (${fmtSignedPts(systemGmImpactPts)} GM%), reflecting profitability compression across the value chain.`;
  }

  const vcTone: 'positive' | 'negative' | 'neutral' =
    bottlerPos && systemPos
      ? 'positive'
      : !bottlerPos && !systemPos
        ? 'negative'
        : 'neutral';

  // RECOMMENDED ACTION (One concise recommendation combining all metrics)
  const internalPct = internalSec?.pct ?? 0;
  const compPct = compSec?.pct ?? 0;
  const nsvPos = (nsvChangePct ?? 0) > 0;

  let recStatement = '';
  let recTone: 'positive' | 'negative' | 'neutral' = 'neutral';

  if (changeType === 'packSize') {
    if (bottlerPos && systemPos) {
      recStatement =
        internalPct >= 25
          ? `Evaluate a targeted ${simPackSizeLabel} @ ₹${newPrice} rollout for ${brandScopeLabel}, as Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}) and System GP (${fmtSignedPct(systemGpChangePct)}) improve but internal cannibalization remains significant (${internalPct}%).`
          : `Consider proceeding with downsizing to ${simPackSizeLabel} @ ₹${newPrice} for ${brandScopeLabel}, as Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}) and System GP (${fmtSignedPct(systemGpChangePct)}) both expand.`;
      recTone = internalPct >= 25 ? 'neutral' : 'positive';
    } else if (bottlerPos && !systemPos) {
      recStatement = `Evaluate a selective ${simPackSizeLabel} @ ₹${newPrice} deployment for ${brandScopeLabel}; Net Bottler GP rises ${fmtSignedPct(netBottlerGpChangePct)}, but System GP dips ${fmtSignedPct(systemGpChangePct)} and ${compPct}% competitive outflow requires outlet targeting.`;
      recTone = 'neutral';
    } else {
      recStatement = `Reassess the ${basePackSizeLabel} → ${simPackSizeLabel} @ ₹${newPrice} downsizing for ${brandScopeLabel}, as volume changes (${fmtSignedPct(txnChangePct)} txns, ${fmtSignedPct(volumeUcChangePct)} UC) do not compensate for lower Net Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}) and System GP (${fmtSignedPct(systemGpChangePct)})${brandGroup && brandGroup !== 'TS' ? '; test focusing on higher-equity TS instead' : ''}.`;
      recTone = 'negative';
    }
  } else {
    if (bottlerPos && systemPos && nsvPos) {
      recStatement =
        internalPct >= 30 || compPct >= 42
          ? `Consider proceeding with the ${basePackSizeLabel} price increase (₹${currentPrice} → ₹${newPrice}) for ${brandScopeLabel}, as Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}), NSV (${fmtSignedPct(nsvChangePct)}), and System GP (${fmtSignedPct(systemGpChangePct)}) improve while managing ${compPct}% competitive switching.`
          : `Consider proceeding with the ${basePackSizeLabel} price increase (₹${currentPrice} → ₹${newPrice}) for ${brandScopeLabel}, as Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}) and System GP (${fmtSignedPct(systemGpChangePct)}) improve despite moderate transaction losses (${fmtSignedPct(txnChangePct)}).`;
      recTone = 'positive';
    } else if (bottlerPos && !systemPos) {
      recStatement = `Evaluate a targeted ${basePackSizeLabel} price increase to ₹${newPrice} for ${brandScopeLabel}: Net Bottler GP expands (${fmtSignedPct(netBottlerGpChangePct)}), but System GP (${fmtSignedPct(systemGpChangePct)}) and ${compPct}% competitive switching call for selective account execution.`;
      recTone = 'neutral';
    } else if (bottlerPos) {
      recStatement = `Evaluate a targeted rollout for ${brandScopeLabel} at ₹${newPrice}, as Bottler GP gains (${fmtSignedPct(netBottlerGpChangePct)}) are offset by NSV contraction (${fmtSignedPct(nsvChangePct)}) and ${compPct}% competitive leakage.`;
      recTone = 'neutral';
    } else {
      recStatement = `Reassess the ₹${currentPrice} → ₹${newPrice} price increase for ${brandScopeLabel}, as demand loss (${fmtSignedPct(txnChangePct)} txns) outweighs GP/PC gains and lowers both Net Bottler GP (${fmtSignedPct(netBottlerGpChangePct)}) and System GP (${fmtSignedPct(systemGpChangePct)}).`;
      recTone = 'negative';
    }
  }

  const items: BusinessSummaryItem[] = [
    {
      id: 'gp-impact',
      heading: '1. GP Impact',
      statement: gpStatement,
      highlights: [
        `Txns ${fmtSignedPct(txnChangePct)}`,
        `GP/PC ${fmtSignedPct(gpPcChangePct)}`,
        `Bottler GP ${fmtSignedPct(netBottlerGpChangePct)}`,
      ],
      tone: gpTone,
    },
    {
      id: 'key-performance',
      heading: '2. Key Performance Impact',
      statement: perfStatement,
      highlights: [
        `Txns ${fmtSignedPct(txnChangePct)}`,
        `Vol UC ${fmtSignedPct(volumeUcChangePct)}`,
        `GSV ${fmtSignedPct(gsvChangePct)}`,
        `NSV ${fmtSignedPct(nsvChangePct)}`,
      ],
      tone: perfTone,
    },
    {
      id: 'volume-movement',
      heading: '3. Volume Movement',
      statement: volumeStatement,
      highlights: [
        `Internal ${internalPct}% (${formatCompactNumber(internalSec?.volumeUc ?? 0)} UC)`,
        `Competition ${compPct}% (${formatCompactNumber(compSec?.volumeUc ?? 0)} UC)`,
        `Other ${catSec?.pct ?? 0}% (${formatCompactNumber(catSec?.volumeUc ?? 0)} UC)`,
      ],
      tone: volTone,
    },
    {
      id: 'value-chain',
      heading: '4. Value Chain Impact',
      statement: vcStatement,
      highlights: [
        `Bottler GP ${fmtSignedPct(netBottlerGpChangePct)}`,
        `Bottler GM ${fmtSignedPts(bottlerGmImpactPts)}`,
        `System GP ${fmtSignedPct(systemGpChangePct)}`,
        `System GM ${fmtSignedPts(systemGmImpactPts)}`,
      ],
      tone: vcTone,
    },
  ];

  return {
    brandGroupLabel,
    items,
    recommendedAction: {
      statement: recStatement,
      tone: recTone,
    },
  };
}

function buildExecutiveSummary(params: {
  brandScopeLabel: string;
  brandGroup?: BrandGroup;
  changeType: ChangeType;
  basePackSizeLabel: string;
  simPackSizeLabel: string;
  currentPrice: number;
  newPrice: number;
  transactionImpactPct: number;
  volumeUcImpactPct: number;
  nsvImpactPct: number;
  bottlerGpImpactPct: number;
  bottlerGmImpactPts: number;
  systemGpImpactPct: number;
  volumeSourcingSections: VolumeSourcingSection[];
}): ExecutiveSummaryData {
  const {
    brandScopeLabel,
    brandGroup,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    transactionImpactPct,
    volumeUcImpactPct,
    nsvImpactPct,
    bottlerGpImpactPct,
    bottlerGmImpactPts,
    systemGpImpactPct,
    volumeSourcingSections,
  } = params;

  const fmtPct = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
  const fmtPts = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} pts`;

  const internalPct =
    volumeSourcingSections.find((s) => s.key === 'internal')?.pct ?? 0;
  const compPct =
    volumeSourcingSections.find((s) => s.key === 'competition')?.pct ?? 0;

  const bottlerPos = bottlerGpImpactPct > 0;
  const systemPos = systemGpImpactPct > 0;
  const nsvPos = nsvImpactPct > 0;

  if (changeType === 'packSize') {
    const objectiveLabel = `Pack Size Change · ${brandScopeLabel} (${basePackSizeLabel} → ${simPackSizeLabel})`;

    if (bottlerPos && systemPos) {
      const heavyCannib = internalPct >= 25;
      return {
        objectiveLabel,
        headline: heavyCannib
          ? `Downsizing lifts total profitability, but internal portfolio switching requires targeted rollout.`
          : `Downsizing to ${simPackSizeLabel} at ₹${newPrice} profitably preserves the price point across the value chain.`,
        decisionLabel: heavyCannib ? 'Targeted Rollout' : 'Proceed',
        decisionTone: heavyCannib ? 'neutral' : 'positive',
        keyFinding: `Lower per-unit content expands Bottler GM% (${fmtPts(bottlerGmImpactPts)}) and grows both Bottler and System GP despite softer liquid volume (${fmtPct(volumeUcImpactPct)}).`,
        businessImplication: heavyCannib
          ? `Unit economics strengthen, yet ${internalPct}% internal sourcing could erode larger-pack sales if rolled out indiscriminately.`
          : `Holding the ₹${newPrice} shelf price protects transaction affordability while improving overall margin structure.`,
        recommendedAction: heavyCannib
          ? `Pilot ${simPackSizeLabel} selectively on high-velocity outlets and track cross-pack mix before broader expansion.`
          : `Advance ${simPackSizeLabel} @ ₹${newPrice} rollout for ${brandScopeLabel} while reinforcing distribution against rival value packs.`,
      };
    }

    if (bottlerPos && !systemPos) {
      return {
        objectiveLabel,
        headline: `Bottler profitability improves, but System GP turns negative on lower case throughput.`,
        decisionLabel: 'Selective Test',
        decisionTone: 'neutral',
        keyFinding: `Downsizing to ${simPackSizeLabel} raises Bottler GP (${fmtPct(bottlerGpImpactPct)}), whereas System GP contracts (${fmtPct(systemGpImpactPct)}) on reduced transaction volume.`,
        businessImplication: `Value shifts toward the bottler without growing total system profit, creating misalignment with concentrate volume goals.`,
        recommendedAction: `Restrict testing to margin-pressured territories and defend price-sensitive accounts facing ${compPct}% competitive outflow.`,
      };
    }

    return {
      objectiveLabel,
      headline: `Blanket downsizing destroys profit because lower case volume outweighs per-pack savings.`,
      decisionLabel: 'Reassess',
      decisionTone: 'negative',
      keyFinding: `Both Bottler GP (${fmtPct(bottlerGpImpactPct)}) and System GP (${fmtPct(systemGpImpactPct)}) decline as demand contraction erodes fixed-cost recovery.`,
      businessImplication: `Reducing pack size risks shopper value perception and competitive leakage without delivering compensatory earnings.`,
      recommendedAction:
        brandGroup && brandGroup !== 'TS'
          ? `Hold ${basePackSizeLabel} for ${brandScopeLabel} and focus downsizing evaluation on higher-equity brands (TS).`
          : `Retain the existing ${basePackSizeLabel} pack and evaluate localized price or promotional levers instead.`,
    };
  }

  // Price Change Simulation
  const objectiveLabel = `Price Change · ${brandScopeLabel} (₹${currentPrice} → ₹${newPrice})`;

  if (bottlerPos && systemPos && nsvPos) {
    return {
      objectiveLabel,
      headline: `Higher price realization outweighs volume elasticity to grow revenue and total profit.`,
      decisionLabel: 'Proceed',
      decisionTone: 'positive',
      keyFinding: `Moving to ₹${newPrice} lifts NSV (${fmtPct(nsvImpactPct)}), Bottler GP (${fmtPct(bottlerGpImpactPct)}), and System GP (${fmtPct(systemGpImpactPct)}) despite moderate demand drop (${fmtPct(transactionImpactPct)}).`,
      businessImplication:
        compPct >= 40
          ? `Financial upside is strong, though ${compPct}% competitive switching warrants disciplined post-increase tracking.`
          : `Brand equity absorbs the ₹${newPrice - currentPrice} step-up cleanly, strengthening margins across the value chain.`,
      recommendedAction:
        compPct >= 40
          ? `Execute ₹${newPrice} pricing with targeted defense promos in accounts most exposed to rival value packs.`
          : `Implement ₹${newPrice} pricing across ${brandScopeLabel} and monitor repeat velocity during the transition window.`,
    };
  }

  if (bottlerPos && !systemPos) {
    return {
      objectiveLabel,
      headline: `Price-up boosts Bottler earnings, but lower unit volume compresses System GP.`,
      decisionLabel: 'Targeted Rollout',
      decisionTone: 'neutral',
      keyFinding: `Higher realization lifts Bottler GP (${fmtPct(bottlerGpImpactPct)}), yet transaction loss (${fmtPct(transactionImpactPct)}) pushes System GP negative (${fmtPct(systemGpImpactPct)}).`,
      businessImplication: `Over-indexing on shelf price gains at the expense of case volume risks franchise reach and long-term share.`,
      recommendedAction: `Apply ₹${newPrice} selectively in low-elasticity channels while preserving ₹${currentPrice} entry points where rivals undercut.`,
    };
  }

  if (bottlerPos) {
    return {
      objectiveLabel,
      headline: `Bottler GP improves, but revenue contraction limits broad pricing upside.`,
      decisionLabel: 'Selective Test',
      decisionTone: 'neutral',
      keyFinding: `Margin expansion supports Bottler GP (${fmtPct(bottlerGpImpactPct)}), while NSV slips (${fmtPct(nsvImpactPct)}) on softer demand.`,
      businessImplication: `Pursuing pure price realization sacrifices top-line scale and increases vulnerability to lower-price alternatives.`,
      recommendedAction: `Limit ₹${newPrice} to inelastic outlets and pair price execution with targeted promotional support to stabilize revenue.`,
    };
  }

  return {
    objectiveLabel,
    headline: `Demand loss outweighs unit price gains, eroding both revenue and value-chain profit.`,
    decisionLabel: 'Reassess',
    decisionTone: 'negative',
    keyFinding: `Price elasticity drives a sharp contraction in transactions (${fmtPct(transactionImpactPct)}), pulling down Bottler GP (${fmtPct(bottlerGpImpactPct)}) and System GP (${fmtPct(systemGpImpactPct)}).`,
    businessImplication: `Broadly moving to ₹${newPrice} risks accelerating shopper switching without protecting overall profitability.`,
    recommendedAction: `Hold the ₹${currentPrice} price point for ${brandScopeLabel} and explore smaller pack-price architecture or cost optimizations.`,
  };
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

  const businessSummary = buildBusinessSummary({
    brandScopeLabel: sku.name,
    changeType: 'price',
    basePackSizeLabel: sku.packSizeLabel,
    simPackSizeLabel: sku.packSizeLabel,
    currentPrice,
    newPrice,
    caseLot: bottlesPerPc,
    baseTransactions,
    simTransactions,
    baseVolumeUc,
    simVolumeUc,
    baseVolumePc,
    simVolumePc,
    baseGsvInr,
    simGsvInr,
    baseNsvInr,
    simNsvInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    bottlerGmImpactPts,
    baseSystemGpInr,
    simSystemGpInr,
    systemGmImpactPts,
    volumeSourcingSections,
  });

  const executiveSummary = buildExecutiveSummary({
    brandScopeLabel: sku.name,
    changeType: 'price',
    basePackSizeLabel: sku.packSizeLabel,
    simPackSizeLabel: sku.packSizeLabel,
    currentPrice,
    newPrice,
    transactionImpactPct,
    volumeUcImpactPct,
    nsvImpactPct: point.nsvPct,
    bottlerGpImpactPct,
    bottlerGmImpactPts,
    systemGpImpactPct,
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
    executiveSummary,
    businessSummary,
    volumeSourceTitle,
    volumeSourceSubtitle,
    volumeSources,
    volumeSourcingSections,
    curvePoints: sku.curvePoints,
    nsvBestPrice: sku.nsvBestPrice,
    gpBestPrice: sku.gpBestPrice,
  };
}

export const BRAND_GROUP_MAP: Record<BrandGroup, string[]> = {
  ALL: ['Coca-Cola', 'Limca', 'Sprite', 'Thums Up', 'Fanta'],
  CFL: ['Coca-Cola', 'Fanta', 'Limca'],
  TS: ['Thums Up', 'Sprite'],
};

export const BRAND_GROUP_DESC: Record<BrandGroup, string> = {
  ALL: 'All Sparkling Brands (Coca-Cola, Fanta, Limca, Sprite, Thums Up)',
  CFL: 'Coca-Cola, Fanta & Limca',
  TS: 'Thums Up & Sprite',
};

/**
 * Computes portfolio-calibrated scenario simulations for Q2, Q3, Q4, and Q5
 * at Brand Grouping granularity (ALL, CFL, TS) strictly from underlying SKU elasticities and P&L model.
 */
export function computePresetScenario(
  stateSkus: SkuRecord[],
  presetId: ScenarioPresetId,
  brandGroup?: BrandGroup
): SimulationResult {
  const sparkling = stateSkus.filter((s) => s.category === 'Sparkling');
  const midSkus = sparkling.filter((s) => s.pack === 'PET 750.00ML');
  const largeSkus = sparkling.filter((s) => s.pack === 'PET 2.25L');

  const packPool = presetId === 'q5-225l-price-up' ? largeSkus : midSkus;
  const activeGroup: BrandGroup =
    brandGroup ?? (presetId === 'q4-740-to-600-tu-sprite' ? 'TS' : 'ALL');
  const groupBrands = BRAND_GROUP_MAP[activeGroup];

  const brandFiltered = packPool.filter((s) => groupBrands.includes(s.brand));
  const targetSkus = brandFiltered.length > 0 ? brandFiltered : packPool;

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
  const brandScopeLabel = activeGroup;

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

    const bUc = Math.round((bTxns * baseSizeLitres) / LITRES_PER_UC);
    const sUc = Math.round((sTxns * simSizeLitres) / LITRES_PER_UC);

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

    return { sku, bTxns, sTxns, bUc, sUc };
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

  const absTxns = Math.abs(transactionDelta);
  const absUc = Math.abs(volumeUcDelta);
  const simTargetPack = presetId === 'q5-225l-price-up' ? 'PET 2.25L' : 'PET 750.00ML';

  // Net Volume UC aggregation across all SKUs in selected BrandGroup (ALL / CFL / TS):
  // - Intra-group transfers (within selected brands/pack) are netted out
  // - For ALL, all intra-portfolio CCI transfers net to zero (0% / 0 UC)
  // - For CFL / TS, Internal reflects net transfers ONLY to CCI brands/packs outside selected scope
  const internalExternalMap = new Map<string, { pack: string; weightUc: number }>();
  let rawInternalExternalUc = 0;
  let rawIntraGroupNettedUc = 0;
  let rawCompUc = 0;
  let rawOthersUc = 0;

  skuBaseAndSimPairs.forEach(({ sku, bUc, sUc }) => {
    const absSkuUc = Math.max(0, Math.abs(sUc - bUc));
    rawCompUc += (absSkuUc * sku.switching.competitorPct) / 100;
    rawOthersUc += (absSkuUc * sku.switching.leavesCategoryPct) / 100;

    const entries = getInternalSkuEntries(sku);
    entries.forEach((entry) => {
      const entryUc = (absSkuUc * entry.pct) / 100;
      const entryBrand = extractBrandFromSkuName(entry.name);
      const isWithinSimulatedScope =
        activeGroup === 'ALL'
          ? true
          : groupBrands.includes(entryBrand) && entry.pack === simTargetPack;

      if (isWithinSimulatedScope) {
        rawIntraGroupNettedUc += entryUc;
      } else {
        rawInternalExternalUc += entryUc;
        const prev = internalExternalMap.get(entry.name);
        if (prev) {
          prev.weightUc += entryUc;
        } else {
          internalExternalMap.set(entry.name, {
            pack: entry.pack,
            weightUc: entryUc,
          });
        }
      }
    });
  });

  const nettedIntraGroupUc = Math.round(rawIntraGroupNettedUc);

  const [internalPct, compPct, catPct] =
    activeGroup === 'ALL'
      ? [0, ...allocateExactInteger(100, [rawCompUc, rawOthersUc])]
      : allocateExactInteger(100, [
          rawInternalExternalUc,
          rawCompUc,
          rawOthersUc,
        ]);

  const [secInternalUc, secCompUc, secCatUc] =
    activeGroup === 'ALL'
      ? [0, ...allocateExactInteger(absUc, [rawCompUc, rawOthersUc])]
      : allocateExactInteger(absUc, [
          rawInternalExternalUc,
          rawCompUc,
          rawOthersUc,
        ]);

  const [secInternalTxns, secCompTxns, secCatTxns] =
    activeGroup === 'ALL'
      ? [0, ...allocateExactInteger(absTxns, [rawCompUc, rawOthersUc])]
      : allocateExactInteger(absTxns, [
          rawInternalExternalUc,
          rawCompUc,
          rawOthersUc,
        ]);

  const sortedInternal = Array.from(internalExternalMap.entries())
    .map(([skuName, meta]) => ({
      skuName,
      pack: meta.pack,
      weight: meta.weightUc,
    }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);

  const internalSkus: VolumeSourcingSkuItem[] =
    activeGroup === 'ALL' || internalPct === 0 || sortedInternal.length === 0
      ? [
          {
            skuName: 'Net intra-portfolio transfers',
            packOrSegment:
              activeGroup === 'ALL'
                ? 'Transfers within CCI portfolio net to 0'
                : 'No outside-scope CCI transfer',
            pct: 0,
            transactions: 0,
            volumeUc: 0,
          },
        ]
      : (() => {
          const weights = sortedInternal.map((x) => Math.max(0.01, x.weight));
          const childPcts = allocateExactInteger(internalPct, weights);
          const childTxns = allocateExactInteger(secInternalTxns, weights);
          const childUcs = allocateExactInteger(secInternalUc, weights);
          return sortedInternal.map((item, idx) => ({
            skuName: item.skuName,
            packOrSegment: item.pack,
            pct: childPcts[idx] ?? 0,
            transactions: childTxns[idx] ?? 0,
            volumeUc: childUcs[idx] ?? 0,
          }));
        })();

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
  const compWeights = [48, 32, 20];
  const compPcts = allocateExactInteger(compPct, compWeights);
  const compRowTxns = allocateExactInteger(secCompTxns, compWeights);
  const compRowUcs = allocateExactInteger(secCompUc, compWeights);
  const compSkus: VolumeSourcingSkuItem[] = compRowsTemplate.map((c, idx) => ({
    skuName: c.name,
    packOrSegment: c.pack,
    pct: compPcts[idx] ?? 0,
    transactions: compRowTxns[idx] ?? 0,
    volumeUc: compRowUcs[idx] ?? 0,
  }));

  const isVolumeLoss =
    volumeUcDelta < 0 || (volumeUcDelta === 0 && transactionDelta < 0);

  const volumeSourcingSections: VolumeSourcingSection[] = [
    {
      key: 'internal',
      title: 'Internal Sourcing / Cannibalization',
      pct: internalPct,
      transactions: secInternalTxns,
      volumeUc: secInternalUc,
      tone: 'own',
      skus: internalSkus,
    },
    {
      key: 'competition',
      title: 'Competition Sourcing / Cannibalization',
      pct: compPct,
      transactions: secCompTxns,
      volumeUc: secCompUc,
      tone: 'competitor',
      skus: compSkus,
    },
    {
      key: 'category',
      title: 'Other',
      pct: catPct,
      transactions: secCatTxns,
      volumeUc: secCatUc,
      tone: 'new',
      skus: [],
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

  const businessSummary = buildBusinessSummary({
    brandScopeLabel,
    brandGroup: activeGroup,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    caseLot,
    baseTransactions,
    simTransactions,
    baseVolumeUc,
    simVolumeUc,
    baseVolumePc,
    simVolumePc,
    baseGsvInr,
    simGsvInr,
    baseNsvInr,
    simNsvInr,
    baseBottlerGpInr,
    simBottlerGpInr,
    bottlerGmImpactPts,
    baseSystemGpInr,
    simSystemGpInr,
    systemGmImpactPts,
    volumeSourcingSections,
    nettedIntraGroupUc,
  });

  const executiveSummary = buildExecutiveSummary({
    brandScopeLabel,
    brandGroup: activeGroup,
    changeType,
    basePackSizeLabel,
    simPackSizeLabel,
    currentPrice,
    newPrice,
    transactionImpactPct,
    volumeUcImpactPct,
    nsvImpactPct,
    bottlerGpImpactPct,
    bottlerGmImpactPts,
    systemGpImpactPct,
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
    brandGroup: activeGroup,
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
    executiveSummary,
    businessSummary,
    volumeSourceTitle: isVolumeLoss
      ? 'Where does the lost volume go?'
      : 'Where does the extra volume come from?',
    volumeSourceSubtitle: `${formatCompactNumber(absUc)} UC (${formatCompactNumber(
      absTxns
    )} txns) ${isVolumeLoss ? 'lost' : 'gained'} per month across ${
      activeGroup === 'ALL' ? 'ALL brands' : activeGroup
    }`,
    volumeSources: [],
    volumeSourcingSections,
    nettedIntraGroupUc,
    curvePoints: anchorSku.curvePoints,
    nsvBestPrice: anchorSku.nsvBestPrice,
    gpBestPrice: anchorSku.gpBestPrice,
  };
}
