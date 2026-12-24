import brandRegistryJson from '../data/brandRegistry.json';
import financialAssumptionsJson from '../data/financialAssumptions.json';
import {
  BrandGroup,
  CanonicalBrandId,
  CanonicalSimulationPayload,
  CanonicalSkuResult,
  GroupKpiSummary,
  MetricComparison,
  PerCaseFinancialMetrics,
  ScenarioTypeCode,
  SkuFinancialAssumptions,
  SkuScenarioTotals,
  ValidationCheckResult,
  ValidationReport,
  VolumeMovementReconciliation,
} from '../types/rgm';

export const UNIT_CASE_LITRES = 5.678;
export const KO_CONVERSION_EFFICIENCY_FACTOR = 0.994;
const PER_CASE_TOLERANCE = 1e-6;
const TOTAL_TOLERANCE = 1e-4;

interface BrandRegistryEntry {
  brandId: CanonicalBrandId;
  displayName: string;
  brandGroup: Exclude<BrandGroup, 'ALL'>;
  aliases: string[];
}

interface BrandRegistrySchema {
  brands: BrandRegistryEntry[];
  groups: Record<
    BrandGroup,
    {
      label: string;
      shortLabel: string;
      members: CanonicalBrandId[];
    }
  >;
}

interface FinancialAssumptionsCatalog {
  metadata: {
    schemaVersion: string;
    unitCaseLitres: number;
    koConversionEfficiencyFactor: number;
    geography: string;
    period: string;
    rateFormat: string;
    notes: string;
  };
  referenceValidationCase: SkuFinancialAssumptions & { transactions: number };
  skuPackAssumptions: SkuFinancialAssumptions[];
}

const brandRegistry = brandRegistryJson as BrandRegistrySchema;
const assumptionsCatalog = financialAssumptionsJson as FinancialAssumptionsCatalog;

const ALIAS_TO_BRAND_ID = new Map<string, CanonicalBrandId>();
const BRAND_ID_TO_GROUP = new Map<CanonicalBrandId, Exclude<BrandGroup, 'ALL'>>();
const BRAND_ID_TO_DISPLAY = new Map<CanonicalBrandId, string>();

for (const entry of brandRegistry.brands) {
  BRAND_ID_TO_GROUP.set(entry.brandId, entry.brandGroup);
  BRAND_ID_TO_DISPLAY.set(entry.brandId, entry.displayName);
  for (const alias of entry.aliases) {
    ALIAS_TO_BRAND_ID.set(normalizeAliasKey(alias), entry.brandId);
  }
}

function normalizeAliasKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s\-_]+/g, '');
}

/**
 * Resolves any brand label/alias (e.g., "Thums Up", "Thums-Up", "TU")
 * to one canonical brand identifier so brands are never duplicated.
 */
export function resolveCanonicalBrandId(rawBrand: string): CanonicalBrandId {
  const direct = ALIAS_TO_BRAND_ID.get(normalizeAliasKey(rawBrand));
  if (direct) return direct;

  // Check prefix match for SKU display names such as "Thums Up PET 750.00ML"
  const normRaw = normalizeAliasKey(rawBrand);
  for (const entry of brandRegistry.brands) {
    const sortedAliases = [...entry.aliases].sort((a, b) => b.length - a.length);
    for (const alias of sortedAliases) {
      if (normRaw.startsWith(normalizeAliasKey(alias))) {
        return entry.brandId;
      }
    }
  }

  throw new Error(`Unknown brand alias cannot be mapped to canonical brandId: "${rawBrand}"`);
}

export function getBrandDisplayName(brandId: CanonicalBrandId): string {
  return BRAND_ID_TO_DISPLAY.get(brandId) ?? brandId;
}

export function getBrandGroupForBrand(
  brandId: CanonicalBrandId
): Exclude<BrandGroup, 'ALL'> {
  return BRAND_ID_TO_GROUP.get(brandId) ?? 'CFL';
}

export function getBrandGroupMembers(group: BrandGroup): CanonicalBrandId[] {
  return [...brandRegistry.groups[group].members];
}

export function getBrandGroupLabel(group: BrandGroup): string {
  return brandRegistry.groups[group].label;
}

export function getBrandGroupShortLabel(group: BrandGroup): string {
  return brandRegistry.groups[group].shortLabel;
}

export function getReferenceValidationCase(): SkuFinancialAssumptions & {
  transactions: number;
} {
  return assumptionsCatalog.referenceValidationCase;
}

/**
 * Looks up approved/registered pack-specific financial assumptions.
 * Never scales 740ml COGS linearly to 600ml.
 */
export function getAssumptionsForSkuPack(
  skuId: string,
  packSizeMl: number
): SkuFinancialAssumptions {
  const exact = assumptionsCatalog.skuPackAssumptions.find(
    (item) => item.skuId === skuId && item.packSizeMl === packSizeMl
  );
  if (exact) return exact;

  // Strict fallback to closest registered pack ONLY when packSizeMl matches rounded ml
  const roundedMl = Math.round(packSizeMl);
  const roundedMatch = assumptionsCatalog.skuPackAssumptions.find(
    (item) => item.skuId === skuId && Math.round(item.packSizeMl) === roundedMl
  );
  if (roundedMatch) return roundedMatch;

  throw new Error(
    `Missing financial assumptions for skuId="${skuId}", packSizeMl=${packSizeMl}`
  );
}

/**
 * STEP 6: Volume Calculations (full precision — no premature rounding)
 */
export function calculateVolumeMetrics(
  transactions: number,
  packSizeMl: number,
  bottlesPerPhysicalCase: number
): {
  transactions: number;
  volumeUC: number;
  volumePC: number;
  litresPerPC: number;
} {
  if (bottlesPerPhysicalCase <= 0) {
    throw new Error(`Invalid bottlesPerPhysicalCase: ${bottlesPerPhysicalCase}`);
  }
  const volumeUC = (transactions * (packSizeMl / 1000)) / UNIT_CASE_LITRES;
  const volumePC = transactions / bottlesPerPhysicalCase;
  const litresPerPC = (packSizeMl * bottlesPerPhysicalCase) / 1000;

  return {
    transactions,
    volumeUC,
    volumePC,
    litresPerPC,
  };
}

/**
 * STEP 7: Commercial Value Chain Calculations (per Physical Case)
 * Rates must be decimals (0.077 = 7.7%, 0.19 = 19%, 0.411 = 41.1%).
 */
export function calculateCommercialValueChainPerPC(
  mrpPerBottle: number,
  bottlesPerPhysicalCase: number,
  rates: Pick<
    SkuFinancialAssumptions,
    'retailerMarginRate' | 'distributorMarginRate' | 'discountRate' | 'gstRate'
  >
): {
  mrpPerPC: number;
  retailerMarginPerPC: number;
  distributorMarginPerPC: number;
  gsvPerPC: number;
  discountsPerPC: number;
  gstPerPC: number;
  nsvPerPC: number;
  nsvPerBottle: number;
} {
  const mrpPerPC = mrpPerBottle * bottlesPerPhysicalCase;
  const retailerMarginPerPC = mrpPerPC * rates.retailerMarginRate;
  const distributorMarginPerPC = mrpPerPC * rates.distributorMarginRate;
  const gsvPerPC = mrpPerPC - retailerMarginPerPC - distributorMarginPerPC;
  const discountsPerPC = mrpPerPC * rates.discountRate;
  const gstPerPC = ((gsvPerPC - discountsPerPC) * rates.gstRate) / (1 + rates.gstRate);
  const nsvPerPC = gsvPerPC - discountsPerPC - gstPerPC;
  const nsvPerBottle = nsvPerPC / bottlesPerPhysicalCase;

  return {
    mrpPerPC,
    retailerMarginPerPC,
    distributorMarginPerPC,
    gsvPerPC,
    discountsPerPC,
    gstPerPC,
    nsvPerPC,
    nsvPerBottle,
  };
}

/**
 * STEP 8 & 9: Bottler Cost & Profitability (per Physical Case)
 * Uses consolidated approved bottlerCogsPerPC directly when provided to prevent double-counting.
 */
export function calculateBottlerCostAndProfitPerPC(
  nsvPerPC: number,
  bottlesPerPhysicalCase: number,
  assumptions: SkuFinancialAssumptions
): {
  bottlerCogsPerPC: number;
  bottlerCogsBasis: 'CONSOLIDATED_INPUT' | 'COMPONENT_SUM';
  bottlerGPPerPC: number;
  bottlerGPPerBottle: number;
  bottlerGMPercent: number | null;
} {
  let bottlerCogsPerPC: number;
  let bottlerCogsBasis: 'CONSOLIDATED_INPUT' | 'COMPONENT_SUM';

  if (assumptions.bottlerCogsPerPC !== null && assumptions.bottlerCogsPerPC !== undefined) {
    bottlerCogsPerPC = assumptions.bottlerCogsPerPC;
    bottlerCogsBasis = 'CONSOLIDATED_INPUT';
  } else {
    const netConcentrate =
      assumptions.netConcentrateCostPerPC ??
      (assumptions.concentrateCostPerPC ?? 0) - (assumptions.concentrateSupportPerPC ?? 0);
    bottlerCogsPerPC =
      netConcentrate +
      (assumptions.rawMaterialCostPerPC ?? 0) +
      (assumptions.packagingCostPerPC ?? 0) +
      (assumptions.manufacturingOverheadsPerPC ?? 0) +
      (assumptions.scmSavingsPerPC ?? 0) +
      (assumptions.sourcingFreightCostPerPC ?? 0);
    bottlerCogsBasis = 'COMPONENT_SUM';
  }

  const bottlerGPPerPC = nsvPerPC - bottlerCogsPerPC;
  const bottlerGPPerBottle = bottlerGPPerPC / bottlesPerPhysicalCase;
  const bottlerGMPercent =
    Math.abs(nsvPerPC) > 0 ? (bottlerGPPerPC / nsvPerPC) * 100 : null;

  return {
    bottlerCogsPerPC,
    bottlerCogsBasis,
    bottlerGPPerPC,
    bottlerGPPerBottle,
    bottlerGMPercent,
  };
}

/**
 * STEP 10: KO Value Chain Calculations (per Physical Case)
 * Preserves exact 0.994 conversion factor when su & koCogsPerSU are provided.
 */
export function calculateKoValueChainPerPC(
  litresPerPC: number,
  assumptions: SkuFinancialAssumptions
): {
  koCogsPerPC: number;
  koCogsBasis: 'SU_FORMULA' | 'APPROVED_PER_PC';
  koNetRevenuePerPC: number;
  coolerDepreciationPerPC: number;
  inventoryProvisionPerPC: number;
  koGPPerPC: number;
  koGMPercent: number | null;
} {
  let koCogsPerPC: number;
  let koCogsBasis: 'SU_FORMULA' | 'APPROVED_PER_PC';

  if (
    assumptions.su !== null &&
    assumptions.su > 0 &&
    assumptions.koCogsPerSU !== null
  ) {
    koCogsPerPC =
      (litresPerPC / (assumptions.su * KO_CONVERSION_EFFICIENCY_FACTOR)) *
      assumptions.koCogsPerSU;
    koCogsBasis = 'SU_FORMULA';
  } else if (assumptions.koCogsPerPC !== null && assumptions.koCogsPerPC !== undefined) {
    koCogsPerPC = assumptions.koCogsPerPC;
    koCogsBasis = 'APPROVED_PER_PC';
  } else {
    throw new Error(
      `Missing KO COGS assumptions for skuId="${assumptions.skuId}", packSizeMl=${assumptions.packSizeMl}`
    );
  }

  let koNetRevenuePerPC: number;
  if (
    assumptions.koNetRevenuePerPC !== null &&
    assumptions.koNetRevenuePerPC !== undefined
  ) {
    koNetRevenuePerPC = assumptions.koNetRevenuePerPC;
  } else if (assumptions.koConcentrateRevenuePerPC !== null) {
    koNetRevenuePerPC =
      assumptions.koConcentrateRevenuePerPC - (assumptions.koDfrPerPC ?? 0);
  } else {
    throw new Error(
      `Missing KO Net Revenue assumptions for skuId="${assumptions.skuId}", packSizeMl=${assumptions.packSizeMl}`
    );
  }

  const coolerDepreciationPerPC = assumptions.coolerDepreciationPerPC;
  const inventoryProvisionPerPC = assumptions.inventoryProvisionPerPC;
  const koGPPerPC =
    koNetRevenuePerPC -
    koCogsPerPC -
    coolerDepreciationPerPC -
    inventoryProvisionPerPC;
  const koGMPercent =
    Math.abs(koNetRevenuePerPC) > 0
      ? (koGPPerPC / koNetRevenuePerPC) * 100
      : null;

  return {
    koCogsPerPC,
    koCogsBasis,
    koNetRevenuePerPC,
    coolerDepreciationPerPC,
    inventoryProvisionPerPC,
    koGPPerPC,
    koGMPercent,
  };
}

/**
 * Computes complete full-precision per-case and total SKU scenario metrics.
 */
export function calculateSkuScenarioTotals(params: {
  transactions: number;
  mrpPerBottle: number;
  assumptions: SkuFinancialAssumptions;
}): SkuScenarioTotals {
  const { transactions, mrpPerBottle, assumptions } = params;
  const bottlesPerPC = assumptions.bottlesPerPhysicalCase;
  const packSizeMl = assumptions.packSizeMl;

  const vol = calculateVolumeMetrics(transactions, packSizeMl, bottlesPerPC);
  const comm = calculateCommercialValueChainPerPC(
    mrpPerBottle,
    bottlesPerPC,
    assumptions
  );
  const bottler = calculateBottlerCostAndProfitPerPC(
    comm.nsvPerPC,
    bottlesPerPC,
    assumptions
  );
  const ko = calculateKoValueChainPerPC(vol.litresPerPC, assumptions);

  const systemGPPerPC = bottler.bottlerGPPerPC + ko.koGPPerPC;
  // System GM % denominator is strictly Bottler NSV (never Bottler NSV + KO Net Revenue)
  const systemGMPercent =
    Math.abs(comm.nsvPerPC) > 0 ? (systemGPPerPC / comm.nsvPerPC) * 100 : null;

  // User-confirmed Formulaes_5dab5845.json definitions:
  // RM+Dis / Bottle = ((MRP * Case lot) - NR/Case) / Case lot
  // RM+Dis %        = (RM+Dis / MRP) * 100
  const rmDisPerBottle = (comm.mrpPerPC - comm.nsvPerPC) / bottlesPerPC;
  const rmDisPctOfMrp =
    Math.abs(mrpPerBottle) > 0 ? (rmDisPerBottle / mrpPerBottle) * 100 : null;

  // Support/PhC = DFR - Rebate; Net Concentrate Cost = Concentrate Cost + Support/PhC
  const concentrateSupportPerPC =
    assumptions.dfrPerPC !== null && assumptions.rebatePerPC !== null
      ? assumptions.dfrPerPC - assumptions.rebatePerPC
      : assumptions.concentrateSupportPerPC;

  const netConcentrateCostPerPC =
    assumptions.netConcentrateCostPerPC !== null
      ? assumptions.netConcentrateCostPerPC
      : assumptions.concentrateCostPerPC !== null &&
          concentrateSupportPerPC !== null
        ? assumptions.concentrateCostPerPC + concentrateSupportPerPC
        : null;

  const perCase: PerCaseFinancialMetrics = {
    mrpPerBottle,
    bottlesPerPhysicalCase: bottlesPerPC,
    packSizeMl,
    litresPerPC: vol.litresPerPC,
    mrpPerPC: comm.mrpPerPC,
    retailerMarginPerPC: comm.retailerMarginPerPC,
    distributorMarginPerPC: comm.distributorMarginPerPC,
    gsvPerPC: comm.gsvPerPC,
    discountsPerPC: comm.discountsPerPC,
    gstPerPC: comm.gstPerPC,
    nsvPerPC: comm.nsvPerPC,
    nsvPerBottle: comm.nsvPerBottle,
    rmDisPctOfMrp,
    rmDisPerBottle,
    concentrateCostPerPC: assumptions.concentrateCostPerPC,
    concentrateSupportPerPC,
    netConcentrateCostPerPC,
    rawMaterialCostPerPC: assumptions.rawMaterialCostPerPC,
    packagingCostPerPC: assumptions.packagingCostPerPC,
    manufacturingOverheadsPerPC: assumptions.manufacturingOverheadsPerPC,
    scmSavingsPerPC: assumptions.scmSavingsPerPC,
    sourcingFreightCostPerPC: assumptions.sourcingFreightCostPerPC,
    bottlerCogsPerPC: bottler.bottlerCogsPerPC,
    bottlerCogsBasis: bottler.bottlerCogsBasis,
    bottlerGPPerPC: bottler.bottlerGPPerPC,
    bottlerGPPerBottle: bottler.bottlerGPPerBottle,
    bottlerGMPercent: bottler.bottlerGMPercent,
    koCogsPerPC: ko.koCogsPerPC,
    koCogsBasis: ko.koCogsBasis,
    koNetRevenuePerPC: ko.koNetRevenuePerPC,
    coolerDepreciationPerPC: ko.coolerDepreciationPerPC,
    inventoryProvisionPerPC: ko.inventoryProvisionPerPC,
    koGPPerPC: ko.koGPPerPC,
    koGMPercent: ko.koGMPercent,
    systemGPPerPC,
    systemGMPercent,
  };

  // Total financial values = per-case value * Volume PC (full precision)
  const gsv = comm.gsvPerPC * vol.volumePC;
  const nsv = comm.nsvPerPC * vol.volumePC;
  const bottlerCOGS = bottler.bottlerCogsPerPC * vol.volumePC;
  const bottlerGP = bottler.bottlerGPPerPC * vol.volumePC;
  const koNetRevenue = ko.koNetRevenuePerPC * vol.volumePC;
  const koCOGS = ko.koCogsPerPC * vol.volumePC;
  const coolerDepreciation = ko.coolerDepreciationPerPC * vol.volumePC;
  const inventoryProvision = ko.inventoryProvisionPerPC * vol.volumePC;
  const koGP = ko.koGPPerPC * vol.volumePC;
  const systemGP = bottlerGP + koGP;

  return {
    transactions: vol.transactions,
    volumeUC: vol.volumeUC,
    volumePC: vol.volumePC,
    gsv,
    nsv,
    bottlerCOGS,
    bottlerGP,
    koNetRevenue,
    koCOGS,
    coolerDepreciation,
    inventoryProvision,
    koGP,
    systemGP,
    perCase,
  };
}

/**
 * Computes full-precision Base vs Simulated delta & percentage change.
 * Returns pctChange: null when base is 0 or null (never Infinity or NaN).
 */
export function computeMetricComparison(
  base: number | null,
  simulated: number | null,
  unit: string,
  basis: MetricComparison['basis']
): MetricComparison {
  if (base === null || simulated === null) {
    return { base, simulated, absChange: null, pctChange: null, unit, basis };
  }
  const absChange = simulated - base;
  const pctChange = Math.abs(base) > 0 ? ((simulated - base) / base) * 100 : null;
  return {
    base,
    simulated,
    absChange,
    pctChange,
    unit,
    basis,
  };
}

function ratioOrNull(num: number, den: number, scale = 1): number | null {
  return Math.abs(den) > 0 ? (num / den) * scale : null;
}

/**
 * Computes a single SKU's Base vs Simulated financial result package.
 */
export function calculateSkuScenarioComparison(params: {
  skuId: string;
  rawBrand: string;
  basePackMl: number;
  simulatedPackMl: number;
  baseMRP: number;
  simulatedMRP: number;
  baseTransactions: number;
  simulatedTransactions: number;
  geography?: string;
  period?: string;
}): CanonicalSkuResult {
  const brandId = resolveCanonicalBrandId(params.rawBrand);
  const brandGroup = getBrandGroupForBrand(brandId);

  const baseAssumptions = getAssumptionsForSkuPack(params.skuId, params.basePackMl);
  const simAssumptions = getAssumptionsForSkuPack(params.skuId, params.simulatedPackMl);

  const base = calculateSkuScenarioTotals({
    transactions: params.baseTransactions,
    mrpPerBottle: params.baseMRP,
    assumptions: baseAssumptions,
  });

  const simulated = calculateSkuScenarioTotals({
    transactions: params.simulatedTransactions,
    mrpPerBottle: params.simulatedMRP,
    assumptions: simAssumptions,
  });

  return {
    skuId: params.skuId,
    brandId,
    brandGroup,
    packType: baseAssumptions.packType,
    geography: params.geography ?? baseAssumptions.geography,
    period: params.period ?? baseAssumptions.period,
    baseAssumptionsSourceId: baseAssumptions.sourceId,
    baseAssumptionsStatus: baseAssumptions.sourceStatus,
    simulatedAssumptionsSourceId: simAssumptions.sourceId,
    simulatedAssumptionsStatus: simAssumptions.sourceStatus,
    base,
    simulated,
    changes: {
      transactions: computeMetricComparison(base.transactions, simulated.transactions, 'bottles', 'INPUT'),
      volumeUC: computeMetricComparison(base.volumeUC, simulated.volumeUC, 'UC', 'CALCULATED_TOTAL'),
      volumePC: computeMetricComparison(base.volumePC, simulated.volumePC, 'PC', 'CALCULATED_TOTAL'),
      gsv: computeMetricComparison(base.gsv, simulated.gsv, 'INR', 'CALCULATED_TOTAL'),
      nsv: computeMetricComparison(base.nsv, simulated.nsv, 'INR', 'CALCULATED_TOTAL'),
      bottlerCOGS: computeMetricComparison(base.bottlerCOGS, simulated.bottlerCOGS, 'INR', 'CALCULATED_TOTAL'),
      bottlerGP: computeMetricComparison(base.bottlerGP, simulated.bottlerGP, 'INR', 'CALCULATED_TOTAL'),
      koGP: computeMetricComparison(base.koGP, simulated.koGP, 'INR', 'CALCULATED_TOTAL'),
      systemGP: computeMetricComparison(base.systemGP, simulated.systemGP, 'INR', 'CALCULATED_TOTAL'),
    },
  };
}

/**
 * STEP 13: Brand Group Aggregation.
 * Aggregates additive SKU-level totals FIRST, then calculates ratios from group totals.
 * Never averages individual brand margins or GP/PC values.
 */
export function aggregateGroupSummary(skuResults: CanonicalSkuResult[]): GroupKpiSummary {
  const sum = (picker: (r: CanonicalSkuResult) => number) =>
    skuResults.reduce((acc, r) => acc + picker(r), 0);

  const bTxns = sum((r) => r.base.transactions);
  const sTxns = sum((r) => r.simulated.transactions);

  const bUc = sum((r) => r.base.volumeUC);
  const sUc = sum((r) => r.simulated.volumeUC);

  const bPc = sum((r) => r.base.volumePC);
  const sPc = sum((r) => r.simulated.volumePC);

  const bGsv = sum((r) => r.base.gsv);
  const sGsv = sum((r) => r.simulated.gsv);

  const bNsv = sum((r) => r.base.nsv);
  const sNsv = sum((r) => r.simulated.nsv);

  const bCogs = sum((r) => r.base.bottlerCOGS);
  const sCogs = sum((r) => r.simulated.bottlerCOGS);

  const bBottlerGp = sum((r) => r.base.bottlerGP);
  const sBottlerGp = sum((r) => r.simulated.bottlerGP);

  const bKoNetRev = sum((r) => r.base.koNetRevenue);
  const sKoNetRev = sum((r) => r.simulated.koNetRevenue);

  const bKoCogs = sum((r) => r.base.koCOGS);
  const sKoCogs = sum((r) => r.simulated.koCOGS);

  const bCoolerDep = sum((r) => r.base.coolerDepreciation);
  const sCoolerDep = sum((r) => r.simulated.coolerDepreciation);

  const bInvProv = sum((r) => r.base.inventoryProvision);
  const sInvProv = sum((r) => r.simulated.inventoryProvision);

  const bKoGp = sum((r) => r.base.koGP);
  const sKoGp = sum((r) => r.simulated.koGP);

  const bSystemGp = sum((r) => r.base.systemGP);
  const sSystemGp = sum((r) => r.simulated.systemGP);

  const bMrpTotal = sum((r) => r.base.perCase.mrpPerPC * r.base.volumePC);
  const sMrpTotal = sum((r) => r.simulated.perCase.mrpPerPC * r.simulated.volumePC);

  const bRetMarginTotal = sum((r) => r.base.perCase.retailerMarginPerPC * r.base.volumePC);
  const sRetMarginTotal = sum((r) => r.simulated.perCase.retailerMarginPerPC * r.simulated.volumePC);

  const bDistMarginTotal = sum((r) => r.base.perCase.distributorMarginPerPC * r.base.volumePC);
  const sDistMarginTotal = sum((r) => r.simulated.perCase.distributorMarginPerPC * r.simulated.volumePC);

  const bDiscTotal = sum((r) => r.base.perCase.discountsPerPC * r.base.volumePC);
  const sDiscTotal = sum((r) => r.simulated.perCase.discountsPerPC * r.simulated.volumePC);

  const bGstTotal = sum((r) => r.base.perCase.gstPerPC * r.base.volumePC);
  const sGstTotal = sum((r) => r.simulated.perCase.gstPerPC * r.simulated.volumePC);

  // Weighted RM+Dis = (Total MRP Customer - Total NSV) / Total Transactions
  // Weighted RM+Dis% = ((Total MRP Customer - Total NSV) / Total MRP Customer) * 100
  const bRmDisTotal = bMrpTotal - bNsv;
  const sRmDisTotal = sMrpTotal - sNsv;

  const bRmDisPctOfMrp = ratioOrNull(bRmDisTotal, bMrpTotal, 100);
  const sRmDisPctOfMrp = ratioOrNull(sRmDisTotal, sMrpTotal, 100);
  const bRmDisPerBottle = ratioOrNull(bRmDisTotal, bTxns);
  const sRmDisPerBottle = ratioOrNull(sRmDisTotal, sTxns);

  const weightedOptional = (
    phase: 'base' | 'simulated',
    picker: (pc: PerCaseFinancialMetrics) => number | null
  ): number | null => {
    if (skuResults.length === 0) return null;
    let totalWeighted = 0;
    let totalPc = 0;
    for (const r of skuResults) {
      const val = picker(r[phase].perCase);
      if (val === null || val === undefined || !Number.isFinite(val)) {
        return null;
      }
      totalWeighted += val * r[phase].volumePC;
      totalPc += r[phase].volumePC;
    }
    return ratioOrNull(totalWeighted, totalPc);
  };

  const bBottlerGpPerPc = ratioOrNull(bBottlerGp, bPc);
  const sBottlerGpPerPc = ratioOrNull(sBottlerGp, sPc);

  const bBottlerGmPct = ratioOrNull(bBottlerGp, bNsv, 100);
  const sBottlerGmPct = ratioOrNull(sBottlerGp, sNsv, 100);

  const bKoGmPct = ratioOrNull(bKoGp, bKoNetRev, 100);
  const sKoGmPct = ratioOrNull(sKoGp, sKoNetRev, 100);

  // System GM % denominator is strictly Bottler NSV
  const bSystemGmPct = ratioOrNull(bSystemGp, bNsv, 100);
  const sSystemGmPct = ratioOrNull(sSystemGp, sNsv, 100);

  return {
    transactions: computeMetricComparison(bTxns, sTxns, 'bottles', 'INPUT'),
    volumeUC: computeMetricComparison(bUc, sUc, 'UC', 'CALCULATED_TOTAL'),
    volumePC: computeMetricComparison(bPc, sPc, 'PC', 'CALCULATED_TOTAL'),
    gsv: computeMetricComparison(bGsv, sGsv, 'INR', 'CALCULATED_TOTAL'),
    nsv: computeMetricComparison(bNsv, sNsv, 'INR', 'CALCULATED_TOTAL'),
    bottlerCOGS: computeMetricComparison(bCogs, sCogs, 'INR', 'CALCULATED_TOTAL'),
    bottlerGP: computeMetricComparison(bBottlerGp, sBottlerGp, 'INR', 'CALCULATED_TOTAL'),
    bottlerGPPerPC: computeMetricComparison(bBottlerGpPerPc, sBottlerGpPerPc, 'INR/PC', 'CALCULATED_PER_CASE'),
    bottlerGMPercent: computeMetricComparison(bBottlerGmPct, sBottlerGmPct, '%', 'CALCULATED_RATIO'),
    koNetRevenue: computeMetricComparison(bKoNetRev, sKoNetRev, 'INR', 'CALCULATED_TOTAL'),
    koCOGS: computeMetricComparison(bKoCogs, sKoCogs, 'INR', 'CALCULATED_TOTAL'),
    koGP: computeMetricComparison(bKoGp, sKoGp, 'INR', 'CALCULATED_TOTAL'),
    koGMPercent: computeMetricComparison(bKoGmPct, sKoGmPct, '%', 'CALCULATED_RATIO'),
    systemGP: computeMetricComparison(bSystemGp, sSystemGp, 'INR', 'CALCULATED_TOTAL'),
    systemGMPercent: computeMetricComparison(bSystemGmPct, sSystemGmPct, '%', 'CALCULATED_RATIO'),
    perCaseWeighted: {
      mrpPerPC: computeMetricComparison(ratioOrNull(bMrpTotal, bPc), ratioOrNull(sMrpTotal, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      retailerMarginPerPC: computeMetricComparison(ratioOrNull(bRetMarginTotal, bPc), ratioOrNull(sRetMarginTotal, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      distributorMarginPerPC: computeMetricComparison(ratioOrNull(bDistMarginTotal, bPc), ratioOrNull(sDistMarginTotal, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      gsvPerPC: computeMetricComparison(ratioOrNull(bGsv, bPc), ratioOrNull(sGsv, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      discountsPerPC: computeMetricComparison(ratioOrNull(bDiscTotal, bPc), ratioOrNull(sDiscTotal, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      gstPerPC: computeMetricComparison(ratioOrNull(bGstTotal, bPc), ratioOrNull(sGstTotal, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      nsvPerPC: computeMetricComparison(ratioOrNull(bNsv, bPc), ratioOrNull(sNsv, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      rmDisPctOfMrp: computeMetricComparison(bRmDisPctOfMrp, sRmDisPctOfMrp, '%', 'CALCULATED_RATIO'),
      rmDisPerBottle: computeMetricComparison(bRmDisPerBottle, sRmDisPerBottle, 'INR/bottle', 'CALCULATED_PER_CASE'),
      concentrateCostPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.concentrateCostPerPC),
        weightedOptional('simulated', (pc) => pc.concentrateCostPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      concentrateSupportPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.concentrateSupportPerPC),
        weightedOptional('simulated', (pc) => pc.concentrateSupportPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      netConcentrateCostPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.netConcentrateCostPerPC),
        weightedOptional('simulated', (pc) => pc.netConcentrateCostPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      rawMaterialCostPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.rawMaterialCostPerPC),
        weightedOptional('simulated', (pc) => pc.rawMaterialCostPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      packagingCostPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.packagingCostPerPC),
        weightedOptional('simulated', (pc) => pc.packagingCostPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      manufacturingOverheadsPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.manufacturingOverheadsPerPC),
        weightedOptional('simulated', (pc) => pc.manufacturingOverheadsPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      scmSavingsPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.scmSavingsPerPC),
        weightedOptional('simulated', (pc) => pc.scmSavingsPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      sourcingFreightCostPerPC: computeMetricComparison(
        weightedOptional('base', (pc) => pc.sourcingFreightCostPerPC),
        weightedOptional('simulated', (pc) => pc.sourcingFreightCostPerPC),
        'INR/PC',
        'CALCULATED_PER_CASE'
      ),
      bottlerCogsPerPC: computeMetricComparison(ratioOrNull(bCogs, bPc), ratioOrNull(sCogs, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      bottlerGPPerPC: computeMetricComparison(bBottlerGpPerPc, sBottlerGpPerPc, 'INR/PC', 'CALCULATED_PER_CASE'),
      koNetRevenuePerPC: computeMetricComparison(ratioOrNull(bKoNetRev, bPc), ratioOrNull(sKoNetRev, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      koCogsPerPC: computeMetricComparison(ratioOrNull(bKoCogs, bPc), ratioOrNull(sKoCogs, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      coolerDepreciationPerPC: computeMetricComparison(ratioOrNull(bCoolerDep, bPc), ratioOrNull(sCoolerDep, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      inventoryProvisionPerPC: computeMetricComparison(ratioOrNull(bInvProv, bPc), ratioOrNull(sInvProv, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      koGPPerPC: computeMetricComparison(ratioOrNull(bKoGp, bPc), ratioOrNull(sKoGp, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      systemGPPerPC: computeMetricComparison(ratioOrNull(bSystemGp, bPc), ratioOrNull(sSystemGp, sPc), 'INR/PC', 'CALCULATED_PER_CASE'),
      bottlesPerPC: computeMetricComparison(ratioOrNull(bTxns, bPc), ratioOrNull(sTxns, sPc), 'bottles/PC', 'CALCULATED_PER_CASE'),
    },
  };
}

/**
 * Validates all financial reconciliations, uniqueness, and assumption traceability.
 */
export function validateSimulationPayload(
  skuResults: CanonicalSkuResult[],
  groupSummary: GroupKpiSummary,
  volumeMovementReconciliation?: VolumeMovementReconciliation
): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const checks: ValidationCheckResult[] = [];

  // 1. Unique SKU identification (no double counting)
  const seenSkuIds = new Set<string>();
  let duplicateFound = false;
  for (const r of skuResults) {
    if (seenSkuIds.has(r.skuId)) {
      duplicateFound = true;
      errors.push(`Duplicate SKU detected in aggregation: ${r.skuId}`);
    }
    seenSkuIds.add(r.skuId);
  }
  checks.push({
    id: 'UNIQUE_SKUS',
    name: 'No duplicate SKU counted in group aggregation',
    passed: !duplicateFound,
    details: `${seenSkuIds.size} unique SKUs verified`,
  });

  // 2. Per-SKU reconciliation checks
  let allSkuReconciled = true;
  for (const r of skuResults) {
    if (
      r.baseAssumptionsStatus !== 'REFERENCE_VALIDATED' ||
      r.simulatedAssumptionsStatus !== 'REFERENCE_VALIDATED'
    ) {
      warnings.push(
        `SKU ${r.skuId} uses non-validated placeholder CBO assumptions (${r.baseAssumptionsSourceId} / ${r.simulatedAssumptionsSourceId}).`
      );
    }

    for (const [phase, s] of [
      ['base', r.base],
      ['simulated', r.simulated],
    ] as const) {
      const pc = s.perCase;

      const mrpDiff = Math.abs(pc.mrpPerPC - pc.mrpPerBottle * pc.bottlesPerPhysicalCase);
      const ucDiff = Math.abs(
        s.volumeUC * UNIT_CASE_LITRES - (s.transactions * pc.packSizeMl) / 1000
      );
      const pcDiff = Math.abs(s.volumePC * pc.bottlesPerPhysicalCase - s.transactions);
      const gsvDiff = Math.abs(
        pc.gsvPerPC - (pc.mrpPerPC - pc.retailerMarginPerPC - pc.distributorMarginPerPC)
      );
      const nsvDiff = Math.abs(pc.nsvPerPC - (pc.gsvPerPC - pc.discountsPerPC - pc.gstPerPC));
      const bottlerGpDiff = Math.abs(s.bottlerGP - (s.nsv - s.bottlerCOGS));
      const koGpDiff = Math.abs(
        pc.koGPPerPC -
          (pc.koNetRevenuePerPC -
            pc.koCogsPerPC -
            pc.coolerDepreciationPerPC -
            pc.inventoryProvisionPerPC)
      );
      const systemGpDiff = Math.abs(s.systemGP - (s.bottlerGP + s.koGP));

      if (
        mrpDiff > PER_CASE_TOLERANCE ||
        ucDiff > TOTAL_TOLERANCE ||
        pcDiff > TOTAL_TOLERANCE ||
        gsvDiff > PER_CASE_TOLERANCE ||
        nsvDiff > PER_CASE_TOLERANCE ||
        bottlerGpDiff > TOTAL_TOLERANCE ||
        koGpDiff > PER_CASE_TOLERANCE ||
        systemGpDiff > TOTAL_TOLERANCE
      ) {
        allSkuReconciled = false;
        errors.push(
          `Reconciliation failure for ${r.skuId} (${phase}): mrp=${mrpDiff}, uc=${ucDiff}, pc=${pcDiff}, gsv=${gsvDiff}, nsv=${nsvDiff}, bottlerGP=${bottlerGpDiff}, koGP=${koGpDiff}, systemGP=${systemGpDiff}`
        );
      }
    }
  }
  checks.push({
    id: 'SKU_RECONCILIATION',
    name: 'All SKU commercial, volume, Bottler, KO, and System formulas reconcile',
    passed: allSkuReconciled,
    details: `${skuResults.length} SKUs checked (base + simulated)`,
  });

  // 3. Group-level System GP = Bottler GP + KO GP
  const bSysDiff = Math.abs(
    (groupSummary.systemGP.base ?? 0) -
      ((groupSummary.bottlerGP.base ?? 0) + (groupSummary.koGP.base ?? 0))
  );
  const sSysDiff = Math.abs(
    (groupSummary.systemGP.simulated ?? 0) -
      ((groupSummary.bottlerGP.simulated ?? 0) + (groupSummary.koGP.simulated ?? 0))
  );
  const sysGroupOk = bSysDiff <= TOTAL_TOLERANCE && sSysDiff <= TOTAL_TOLERANCE;
  if (!sysGroupOk) {
    errors.push(`Group System GP mismatch: baseDiff=${bSysDiff}, simDiff=${sSysDiff}`);
  }
  checks.push({
    id: 'GROUP_SYSTEM_GP',
    name: 'Total System GP - Total Bottler GP - Total KO GP = 0',
    passed: sysGroupOk,
    details: `baseDiff=${bSysDiff.toExponential(2)}, simDiff=${sSysDiff.toExponential(2)}`,
  });

  // 4. Group margin ratio check (calculated from totals, System GM uses Bottler NSV)
  const expectedBaseSysGm =
    groupSummary.nsv.base && Math.abs(groupSummary.nsv.base) > 0
      ? ((groupSummary.systemGP.base ?? 0) / groupSummary.nsv.base) * 100
      : null;
  const sysGmOk =
    expectedBaseSysGm === null
      ? groupSummary.systemGMPercent.base === null
      : Math.abs((groupSummary.systemGMPercent.base ?? 0) - expectedBaseSysGm) <= PER_CASE_TOLERANCE;
  if (!sysGmOk) {
    errors.push('Group System GM% does not match TotalSystemGP / TotalBottlerNSV * 100');
  }
  checks.push({
    id: 'GROUP_MARGINS_FROM_TOTALS',
    name: 'Group margins computed strictly from aggregated totals',
    passed: sysGmOk,
    details: `System GM% denominator verified as TotalBottlerNSV`,
  });

  // 5. Volume movement reconciliation check (when provided)
  if (volumeMovementReconciliation) {
    const volRecOk = Math.abs(volumeMovementReconciliation.reconciledDifferenceUc) <= 1.0;
    if (!volRecOk) {
      errors.push(
        `Volume movement does not reconcile to group Volume UC delta (diff=${volumeMovementReconciliation.reconciledDifferenceUc} UC)`
      );
    }
    checks.push({
      id: 'VOLUME_MOVEMENT_RECONCILIATION',
      name: 'Volume movement components reconcile to selected group Volume UC delta',
      passed: volRecOk,
      details: `diff=${volumeMovementReconciliation.reconciledDifferenceUc.toFixed(4)} UC`,
    });
  }

  const status: ValidationReport['status'] =
    errors.length > 0 ? 'FAIL' : warnings.length > 0 ? 'PASS_WITH_WARNINGS' : 'PASS';

  return { status, errors, warnings, checks };
}

/**
 * Builds the canonical single-source-of-truth JSON payload (Section 18).
 */
export function buildCanonicalSimulationPayload(params: {
  scenarioId: string;
  type: ScenarioTypeCode;
  brandGroup: BrandGroup;
  basePackMl: number;
  simulatedPackMl: number;
  baseMRP: number;
  simulatedMRP: number;
  geography: string;
  period: string;
  skuResults: CanonicalSkuResult[];
  volumeMovementReconciliation?: VolumeMovementReconciliation;
}): CanonicalSimulationPayload {
  const groupSummary = aggregateGroupSummary(params.skuResults);
  const validation = validateSimulationPayload(
    params.skuResults,
    groupSummary,
    params.volumeMovementReconciliation
  );

  const volRec: VolumeMovementReconciliation = params.volumeMovementReconciliation ?? {
    brandGroup: params.brandGroup,
    totalVolumeUcDelta: groupSummary.volumeUC.absChange ?? 0,
    internalNetUc: 0,
    competitionUc: 0,
    categoryUc: 0,
    intraGroupNettedUc: 0,
    reconciledDifferenceUc: 0,
  };

  return {
    scenario: {
      id: params.scenarioId,
      type: params.type,
      brandGroup: params.brandGroup,
      basePackMl: params.basePackMl,
      simulatedPackMl: params.simulatedPackMl,
      baseMRP: params.baseMRP,
      simulatedMRP: params.simulatedMRP,
      geography: params.geography,
      period: params.period,
      unitCaseLitres: UNIT_CASE_LITRES,
      koConversionFactor: KO_CONVERSION_EFFICIENCY_FACTOR,
    },
    skuResults: params.skuResults,
    groupSummary,
    volumeMovementReconciliation: volRec,
    validation,
  };
}
