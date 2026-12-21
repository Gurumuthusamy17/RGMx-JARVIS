import React, { useEffect, useState } from 'react';
import {
  Lock,
  Play,
} from 'lucide-react';
import {
  fetchQuickScenarios,
  fetchSkus,
  runPresetSimulation,
} from '../services/mockApi';
import { BRAND_GROUP_DESC } from '../services/simulationEngine';
import {
  BrandGroup,
  ChangeType,
  GlobalFilters,
  ScenarioPresetId,
  SimulationResult,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';
import { BusinessSummarySection } from './BusinessSummarySection';
import { VolumeMovementSection } from './VolumeMovementSection';

const BRAND_GROUPS: BrandGroup[] = ['ALL', 'CFL', 'TS'];

interface PriceSimulatorViewProps {
  filters: GlobalFilters;
  selectedSkuId: string;
  targetPrice: number;
  selectedPresetId: ScenarioPresetId | null;
  selectedBrandGroup: BrandGroup;
  onSelectPreset: (presetId: ScenarioPresetId | null) => void;
  onSelectBrandGroup: (group: BrandGroup) => void;
  onSelectSkuAndPrice: (skuId: string, price: number) => void;
}

export const PriceSimulatorView: React.FC<PriceSimulatorViewProps> = ({
  filters,
  selectedSkuId,
  targetPrice,
  selectedPresetId,
  selectedBrandGroup,
  onSelectPreset,
  onSelectBrandGroup,
  onSelectSkuAndPrice,
}) => {
  // Staged left-panel inputs (Brand Grouping granularity: ALL | CFL | TS)
  const [pendingPresetId, setPendingPresetId] = useState<ScenarioPresetId>(
    selectedPresetId ??
      (selectedSkuId.includes('2l') ? 'q5-225l-price-up' : 'q2-740-price-up')
  );
  const [pendingBrandGroup, setPendingBrandGroup] =
    useState<BrandGroup>(selectedBrandGroup);
  const [pendingBasePrice, setPendingBasePrice] = useState<number>(35);
  const [pendingPrice, setPendingPrice] = useState<number>(targetPrice);
  const [pendingChangeType, setPendingChangeType] = useState<ChangeType>(
    selectedPresetId === 'q3-740-to-600-all' ||
      selectedPresetId === 'q4-740-to-600-tu-sprite'
      ? 'packSize'
      : 'price'
  );
  const [pendingBasePackSize, setPendingBasePackSize] =
    useState<string>('740ml');
  const [pendingSimPackSize, setPendingSimPackSize] = useState<string>('740ml');

  // Currently displayed simulation result on the right-hand screen
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [appliedFilters, setAppliedFilters] = useState<GlobalFilters>(filters);
  const [isSimulating, setIsSimulating] = useState(false);

  // Sync left controls + auto-run simulation whenever incoming preset/filters/brandGroup change
  useEffect(() => {
    let cancelled = false;
    setIsSimulating(true);

    const activePreset: ScenarioPresetId =
      selectedPresetId ??
      (selectedSkuId.includes('2l') ? 'q5-225l-price-up' : 'q2-740-price-up');

    Promise.all([
      fetchSkus(filters),
      fetchQuickScenarios(filters.category),
    ]).then(([skus, presets]) => {
      if (cancelled || skus.length === 0) return;

      const matchedPreset = presets.find((p) => p.presetId === activePreset);
      const groupForRun: BrandGroup =
        selectedBrandGroup ?? matchedPreset?.defaultBrandGroup ?? 'ALL';

      setPendingPresetId(activePreset);
      setPendingBrandGroup(groupForRun);
      setPendingBasePrice(matchedPreset?.basePrice ?? 35);
      setPendingPrice(matchedPreset?.targetPrice ?? targetPrice);
      setPendingChangeType(matchedPreset?.changeType ?? 'price');
      setPendingBasePackSize(matchedPreset?.basePackSize ?? '740ml');
      setPendingSimPackSize(matchedPreset?.simPackSize ?? '740ml');

      runPresetSimulation(filters, activePreset, groupForRun).then((res) => {
        if (!cancelled) {
          setSimResult(res);
          setAppliedFilters(filters);
          setIsSimulating(false);
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, [filters, selectedPresetId, selectedSkuId, targetPrice, selectedBrandGroup]);

  if (!simResult) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-8">
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
          Loading simulation model for {filters.state} · {filters.category}...
        </div>
      </div>
    );
  }

  const sameGroupAsResult =
    (simResult.brandGroup ?? 'ALL') === pendingBrandGroup;

  const hasUnrunChanges =
    simResult.scenarioId !== pendingPresetId ||
    !sameGroupAsResult ||
    appliedFilters.state !== filters.state ||
    appliedFilters.category !== filters.category ||
    appliedFilters.packType !== filters.packType;

  // Enabled Objective Toggle: switch between Change Price & Change Pack Size (values stay locked)
  const handleToggleObjective = (nextObjective: ChangeType) => {
    if (nextObjective === 'packSize') {
      const nextPreset: ScenarioPresetId =
        pendingBrandGroup === 'TS'
          ? 'q4-740-to-600-tu-sprite'
          : 'q3-740-to-600-all';
      setPendingPresetId(nextPreset);
      setPendingChangeType('packSize');
      setPendingBasePrice(35);
      setPendingPrice(35);
      setPendingBasePackSize('740ml');
      setPendingSimPackSize('600ml');
    } else {
      const useLarge = pendingBasePackSize === '2.25L';
      const nextPreset: ScenarioPresetId = useLarge
        ? 'q5-225l-price-up'
        : 'q2-740-price-up';
      setPendingPresetId(nextPreset);
      setPendingChangeType('price');
      setPendingBasePrice(useLarge ? 90 : 35);
      setPendingPrice(useLarge ? 100 : 40);
      setPendingBasePackSize(useLarge ? '2.25L' : '740ml');
      setPendingSimPackSize(useLarge ? '2.25L' : '740ml');
    }
  };

  const handleSelectBrandGroup = (group: BrandGroup) => {
    setPendingBrandGroup(group);
    if (pendingChangeType === 'packSize') {
      setPendingPresetId(
        group === 'TS' ? 'q4-740-to-600-tu-sprite' : 'q3-740-to-600-all'
      );
    }
  };

  // Execute simulation on Run Simulation click
  const handleRunSimulation = () => {
    setIsSimulating(true);
    onSelectPreset(pendingPresetId);
    onSelectBrandGroup(pendingBrandGroup);
    runPresetSimulation(filters, pendingPresetId, pendingBrandGroup).then(
      (res) => {
        onSelectSkuAndPrice(res.sku.id, res.newPrice);
        setSimResult(res);
        setAppliedFilters(filters);
        setIsSimulating(false);
      }
    );
  };

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  const fmtSignPts = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`;
  const toneClass = (val: number) =>
    val > 0 ? 'text-[#15803D]' : val < 0 ? 'text-[#DC2626]' : 'text-[#6B7280]';

  const resultGroup: BrandGroup = simResult.brandGroup ?? 'ALL';

  // Section 1: Exact 8 High-Level KPI cards (Base vs Simulated Scenario)
  const highLevelKpis = [
    {
      label: '1. Transactions',
      primary: fmtSignPct(simResult.transactionImpactPct),
      delta: `${formatCompactNumber(simResult.transactionDelta, true)} txns`,
      base: formatCompactNumber(simResult.baseTransactions),
      sim: formatCompactNumber(simResult.simTransactions),
      toneVal: simResult.transactionImpactPct,
    },
    {
      label: '2. Volume (UC)',
      primary: fmtSignPct(simResult.volumeUcImpactPct),
      delta: `${formatCompactNumber(simResult.volumeUcDelta, true)} UC`,
      base: `${formatCompactNumber(simResult.baseVolumeUc)} UC`,
      sim: `${formatCompactNumber(simResult.simVolumeUc)} UC`,
      toneVal: simResult.volumeUcImpactPct,
    },
    {
      label: '3. GSV',
      primary: fmtSignPct(simResult.gsvImpactPct),
      delta: formatCompactCurrency(simResult.gsvDeltaInr, true),
      base: formatCompactCurrency(simResult.baseGsvInr),
      sim: formatCompactCurrency(simResult.simGsvInr),
      toneVal: simResult.gsvImpactPct,
    },
    {
      label: '4. NSV',
      primary: fmtSignPct(simResult.nsvImpactPct),
      delta: formatCompactCurrency(simResult.nsvDeltaInr, true),
      base: formatCompactCurrency(simResult.baseNsvInr),
      sim: formatCompactCurrency(simResult.simNsvInr),
      toneVal: simResult.nsvImpactPct,
    },
    {
      label: '5. Bottler GP',
      primary: fmtSignPct(simResult.bottlerGpImpactPct),
      delta: formatCompactCurrency(simResult.bottlerGpDeltaInr, true),
      base: formatCompactCurrency(simResult.baseBottlerGpInr),
      sim: formatCompactCurrency(simResult.simBottlerGpInr),
      toneVal: simResult.bottlerGpImpactPct,
    },
    {
      label: '6. Bottler GM%',
      primary: fmtSignPts(simResult.bottlerGmImpactPts),
      delta: 'Bottler GP / NSV',
      base: `${simResult.baseBottlerGmPct.toFixed(1)}%`,
      sim: `${simResult.simBottlerGmPct.toFixed(1)}%`,
      toneVal: simResult.bottlerGmImpactPts,
    },
    {
      label: '7. System GP',
      primary: fmtSignPct(simResult.systemGpImpactPct),
      delta: formatCompactCurrency(simResult.systemGpDeltaInr, true),
      base: formatCompactCurrency(simResult.baseSystemGpInr),
      sim: formatCompactCurrency(simResult.simSystemGpInr),
      toneVal: simResult.systemGpImpactPct,
    },
    {
      label: '8. System GM%',
      primary: fmtSignPts(simResult.systemGmImpactPts),
      delta: 'System GP / NSV',
      base: `${simResult.baseSystemGmPct.toFixed(1)}%`,
      sim: `${simResult.simSystemGmPct.toFixed(1)}%`,
      toneVal: simResult.systemGmImpactPts,
    },
  ];

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Control Rail */}
        <aside className="w-full lg:w-[300px] shrink-0 bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-4">
          {/* Brand Grouping Selector (Strictly ALL, CFL, TS) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-gray-700">
                Brand Grouping
              </span>
              <span className="text-[10px] text-gray-400">Granularity</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {BRAND_GROUPS.map((group) => {
                const active = pendingBrandGroup === group;
                return (
                  <button
                    key={group}
                    type="button"
                    onClick={() => handleSelectBrandGroup(group)}
                    className={`py-1.5 px-2 rounded-lg text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E11923] text-white border-[#E11923] shadow-2xs'
                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {group}
                  </button>
                );
              })}
            </div>

            <p className="text-[10px] text-gray-500 leading-snug">
              {BRAND_GROUP_DESC[pendingBrandGroup]}
            </p>
          </div>

          {/* Enabled Mutually Exclusive Objective Toggle: Change Price vs Change Pack Size */}
          <div className="pt-2 border-t border-gray-100 space-y-2">
            <div className="text-[11px] font-semibold text-gray-700">
              Scenario Objective
            </div>
            <div
              className="grid grid-cols-1 gap-1.5"
              role="radiogroup"
              aria-label="Scenario objective"
            >
              <button
                type="button"
                role="radio"
                aria-checked={pendingChangeType === 'price'}
                onClick={() => handleToggleObjective('price')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-[11.5px] text-left transition-colors cursor-pointer ${
                  pendingChangeType === 'price'
                    ? 'bg-[#FDF2F2] border-[#E11923] text-[#B91C1C] font-semibold'
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      pendingChangeType === 'price'
                        ? 'border-[#E11923]'
                        : 'border-gray-400'
                    }`}
                  >
                    {pendingChangeType === 'price' && (
                      <span className="w-2 h-2 rounded-full bg-[#E11923]" />
                    )}
                  </span>
                  <span>Change Price</span>
                </span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={pendingChangeType === 'packSize'}
                onClick={() => handleToggleObjective('packSize')}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg border text-[11.5px] text-left transition-colors cursor-pointer ${
                  pendingChangeType === 'packSize'
                    ? 'bg-[#FDF2F2] border-[#E11923] text-[#B91C1C] font-semibold'
                    : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                      pendingChangeType === 'packSize'
                        ? 'border-[#E11923]'
                        : 'border-gray-400'
                    }`}
                  >
                    {pendingChangeType === 'packSize' && (
                      <span className="w-2 h-2 rounded-full bg-[#E11923]" />
                    )}
                  </span>
                  <span>Change Pack Size</span>
                </span>
              </button>
            </div>
          </div>

          {/* Disabled Price Value Inputs */}
          <div className="pt-2 border-t border-gray-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-gray-600">
                Shelf Price (₹)
              </span>
              <span className="inline-flex items-center gap-1 text-[9.5px] text-gray-400">
                <Lock className="w-2.5 h-2.5" />
                Value locked
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9.5px] text-gray-400 mb-0.5">
                  Current Price
                </label>
                <input
                  type="text"
                  aria-label="Current shelf price"
                  value={`₹${pendingBasePrice}`}
                  disabled
                  readOnly
                  className="w-full bg-gray-100 border border-gray-200 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold text-gray-600 cursor-not-allowed tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[9.5px] text-gray-400 mb-0.5">
                  Simulated Price
                </label>
                <input
                  type="text"
                  aria-label="Simulated shelf price"
                  value={`₹${pendingPrice}`}
                  disabled
                  readOnly
                  className={`w-full border rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold cursor-not-allowed tabular-nums ${
                    pendingBasePrice !== pendingPrice
                      ? 'bg-[#FDF2F2] border-[#F2B8B8] text-[#B91C1C]'
                      : 'bg-gray-100 border-gray-200 text-gray-600'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Disabled Pack Size Value Inputs */}
          <div className="pt-2 border-t border-gray-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-gray-600">
                Pack Size
              </span>
              <span className="inline-flex items-center gap-1 text-[9.5px] text-gray-400">
                <Lock className="w-2.5 h-2.5" />
                Value locked
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9.5px] text-gray-400 mb-0.5">
                  Current Pack
                </label>
                <input
                  type="text"
                  aria-label="Current pack size"
                  value={pendingBasePackSize}
                  disabled
                  readOnly
                  className="w-full bg-gray-100 border border-gray-200 rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold text-gray-600 cursor-not-allowed tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[9.5px] text-gray-400 mb-0.5">
                  Proposed Pack
                </label>
                <input
                  type="text"
                  aria-label="Proposed pack size"
                  value={pendingSimPackSize}
                  disabled
                  readOnly
                  className={`w-full border rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold cursor-not-allowed tabular-nums ${
                    pendingBasePackSize !== pendingSimPackSize
                      ? 'bg-[#FDF2F2] border-[#F2B8B8] text-[#B91C1C]'
                      : 'bg-gray-100 border-gray-200 text-gray-600'
                  }`}
                />
              </div>
            </div>
          </div>

          {/* Run Simulation Button */}
          <div className="space-y-2 pt-2 border-t border-gray-100">
            {hasUnrunChanges && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-[10.5px] text-amber-800 leading-snug">
                Staged selection ready. Click <strong>Run Simulation</strong> to refresh output.
              </div>
            )}

            <button
              type="button"
              onClick={handleRunSimulation}
              className="w-full bg-[#E11923] hover:bg-[#C8141E] text-white font-semibold text-[12.5px] py-2.5 px-4 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-2xs"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Run Simulation</span>
            </button>
          </div>
        </aside>

        {/* Right Standardized 4-Section Output Canvas */}
        <section
          className={`flex-1 min-w-0 w-full space-y-4 transition-opacity duration-150 ${
            isSimulating ? 'opacity-70' : 'opacity-100'
          }`}
        >
          {/* Compact Scenario Header */}
          <div className="bg-white border border-gray-200 rounded-xl px-4 py-3 shadow-2xs space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-bold text-[#111827] tracking-tight tabular-nums">
                  {simResult.scenarioTitle}
                </h2>
                <div className="text-[11px] text-gray-500 mt-0.5">
                  {simResult.sku.state} · {resultGroup} ({BRAND_GROUP_DESC[resultGroup]}) ·{' '}
                  {simResult.changeType === 'packSize'
                    ? `Pack Downsize (${simResult.basePackSizeLabel} → ${simResult.simPackSizeLabel} at ₹${simResult.newPrice})`
                    : `Price Change (₹${simResult.currentPrice} → ₹${simResult.newPrice}, ${simResult.priceChangePct > 0 ? '+' : ''}${simResult.priceChangePct}%)`}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FDF2F2] text-[#B91C1C] border border-[#F5D0D0] font-semibold">
                  {simResult.changeType === 'packSize'
                    ? 'Pack Size Simulation'
                    : 'Price Simulation'}
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 text-[11.5px] text-gray-700 leading-relaxed">
              <span className="font-bold text-[#111827]">
                {resultGroup} ({BRAND_GROUP_DESC[resultGroup]}) Summary:
              </span>{' '}
              {simResult.changeType === 'packSize'
                ? `Downsizing ${resultGroup} from ${simResult.basePackSizeLabel} to ${simResult.simPackSizeLabel} at ₹${simResult.newPrice}`
                : `Moving ${resultGroup} ${simResult.basePackSizeLabel} from ₹${simResult.currentPrice} to ₹${simResult.newPrice}`}{' '}
              in {simResult.sku.state} shifts Transactions{' '}
              <span className={`font-semibold tabular-nums ${toneClass(simResult.transactionImpactPct)}`}>
                {fmtSignPct(simResult.transactionImpactPct)} ({formatCompactNumber(simResult.transactionDelta, true)})
              </span>
              , Volume (UC){' '}
              <span className={`font-semibold tabular-nums ${toneClass(simResult.volumeUcImpactPct)}`}>
                {fmtSignPct(simResult.volumeUcImpactPct)} ({formatCompactNumber(simResult.volumeUcDelta, true)} UC)
              </span>
              , NSV{' '}
              <span className={`font-semibold tabular-nums ${toneClass(simResult.nsvImpactPct)}`}>
                {fmtSignPct(simResult.nsvImpactPct)} ({formatCompactCurrency(simResult.nsvDeltaInr, true)})
              </span>
              , Bottler GP{' '}
              <span className={`font-semibold tabular-nums ${toneClass(simResult.bottlerGpImpactPct)}`}>
                {fmtSignPct(simResult.bottlerGpImpactPct)} ({formatCompactCurrency(simResult.bottlerGpDeltaInr, true)})
              </span>
              , and System GP{' '}
              <span className={`font-semibold tabular-nums ${toneClass(simResult.systemGpImpactPct)}`}>
                {fmtSignPct(simResult.systemGpImpactPct)} ({formatCompactCurrency(simResult.systemGpDeltaInr, true)})
              </span>
              .
            </div>
          </div>

          {/* SECTION 1: BASE VS SIMULATED SCENARIO (KPI Tiles Only — All 8 KPIs) */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                1. Base vs Simulated Scenario
              </h3>
              <span className="text-[10.5px] text-gray-400">
                Base ({simResult.basePackSizeLabel} @ ₹{simResult.currentPrice}) vs Simulated ({simResult.simPackSizeLabel} @ ₹{simResult.newPrice})
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {highLevelKpis.map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-[#FAFAFB] border border-gray-200 rounded-lg p-3 flex flex-col justify-between"
                >
                  <div>
                    <div className="text-[10.5px] font-semibold text-gray-600">
                      {kpi.label}
                    </div>
                    <div
                      className={`text-[18px] font-bold tabular-nums leading-tight mt-0.5 ${toneClass(
                        kpi.toneVal
                      )}`}
                    >
                      {kpi.primary}
                    </div>
                    <div className="text-[10.5px] text-gray-600 tabular-nums mt-0.5">
                      {kpi.delta}
                    </div>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-gray-200/80 text-[10px] space-y-0.5 tabular-nums">
                    <div className="flex justify-between text-gray-500">
                      <span>Base</span>
                      <span className="font-medium text-gray-700">
                        {kpi.base}
                      </span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Simulated</span>
                      <span className="font-semibold text-[#111827]">
                        {kpi.sim}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* SECTION 2: WHERE DOES THE EXTRA VOLUME COME FROM? */}
          <VolumeMovementSection simResult={simResult} sectionNumber={2} />

          {/* SECTION 3: VALUE CHAIN SUMMARY */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                  3. Value Chain Summary
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Per-case economics and total CCI Operating Unit + Bottler + System GP comparison
                </p>
              </div>
              <span className="text-[10.5px] text-gray-500 font-medium">
                Base vs Simulated Value Chain (INR)
              </span>
            </div>

            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-left border-collapse text-[11px] tabular-nums">
                <thead>
                  <tr className="bg-[#111827] text-white">
                    <th className="py-2 px-3 font-semibold">Value Chain</th>
                    <th className="py-2 px-2.5 font-semibold">Entity</th>
                    <th className="py-2 px-2.5 text-right font-semibold bg-[#B91C1C]">
                      Base ({simResult.basePackSizeLabel} @ ₹{simResult.currentPrice})
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold bg-[#DC2626]">
                      Simulated ({simResult.simPackSizeLabel} @ ₹{simResult.newPrice})
                    </th>
                    <th className="py-2 px-2.5 text-right font-semibold">
                      Abs Change
                    </th>
                    <th className="py-2 px-3 text-right font-semibold">
                      % Change
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {simResult.valueChainRows.map((row) => {
                    const isBlue = row.rowTone === 'blue';
                    const isCream = row.rowTone === 'cream';
                    const isSubtotal = row.rowTone === 'subtotal';

                    const rowBg = isBlue
                      ? 'bg-[#0284C7] text-white font-bold'
                      : isCream
                        ? 'bg-[#FEF9C3]/75 text-[#111827] font-semibold'
                        : isSubtotal
                          ? 'bg-gray-50 text-[#111827] font-bold border-t-2 border-gray-300'
                          : 'bg-white text-gray-800';

                    const changeColor = isBlue
                      ? 'text-white'
                      : row.changeTone === 'positive'
                        ? 'text-[#15803D]'
                        : row.changeTone === 'negative'
                          ? 'text-[#DC2626]'
                          : 'text-gray-600';

                    return (
                      <tr
                        key={row.label}
                        className={`border-b last:border-b-0 border-gray-200/80 ${rowBg}`}
                      >
                        <td className="py-1.5 px-3 whitespace-nowrap">
                          {row.label}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-[10px] whitespace-nowrap ${
                            isBlue ? 'text-sky-100' : 'text-gray-500'
                          }`}
                        >
                          {row.entity}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {row.baseValue}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">
                          {row.simValue}
                        </td>
                        <td
                          className={`py-1.5 px-2.5 text-right font-semibold ${changeColor}`}
                        >
                          {row.absChange}
                        </td>
                        <td
                          className={`py-1.5 px-3 text-right font-semibold ${changeColor}`}
                        >
                          {row.pctChange}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* SECTION 4: BUSINESS SUMMARY & KEY INSIGHTS */}
          <BusinessSummarySection
            summary={simResult.businessSummary}
            sectionNumber={4}
          />
        </section>
      </div>
    </div>
  );
};
