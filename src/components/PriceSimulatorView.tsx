import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  Info,
  Lock,
  Play,
} from 'lucide-react';
import {
  fetchQuickScenarios,
  fetchSkus,
  runPresetSimulation,
  runPriceSimulation,
  snapToTestedPrice,
} from '../services/mockApi';
import { getDefaultScenarioPrice } from '../services/simulationEngine';
import {
  ChangeType,
  GlobalFilters,
  QuickScenarioPreset,
  ScenarioPresetId,
  SimulationResult,
  SkuRecord,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';
import {
  BaseVsSimulatedChart,
  VolumeSourcingBarChart,
} from './SimulatorCharts';

const ALL_BRANDS = ['Coca-Cola', 'Limca', 'Sprite', 'Thums Up', 'Fanta'];

interface PriceSimulatorViewProps {
  filters: GlobalFilters;
  selectedSkuId: string;
  targetPrice: number;
  selectedPresetId: ScenarioPresetId | null;
  selectedBrands: string[];
  onSelectPreset: (presetId: ScenarioPresetId | null) => void;
  onSelectBrands: (brands: string[]) => void;
  onSelectSkuAndPrice: (skuId: string, price: number) => void;
}

function getFixedPriceForSku(sku: SkuRecord): number {
  return getDefaultScenarioPrice(sku);
}

function inferPackSizeFromSku(sku?: SkuRecord): string {
  if (!sku) return '740ml';
  return sku.pack === 'PET 2.25L' ? '2.25L' : '740ml';
}

export const PriceSimulatorView: React.FC<PriceSimulatorViewProps> = ({
  filters,
  selectedSkuId,
  targetPrice,
  selectedPresetId,
  selectedBrands,
  onSelectPreset,
  onSelectBrands,
  onSelectSkuAndPrice,
}) => {
  const [scopedSkus, setScopedSkus] = useState<SkuRecord[]>([]);
  const [quickScenarios, setQuickScenarios] = useState<QuickScenarioPreset[]>(
    []
  );

  // Staged left-panel inputs
  const [pendingPresetId, setPendingPresetId] =
    useState<ScenarioPresetId | null>(selectedPresetId);
  const [pendingBrands, setPendingBrands] = useState<string[]>(
    selectedBrands.length > 0 ? [selectedBrands[0]] : ['Coca-Cola']
  );
  const [pendingSkuId, setPendingSkuId] = useState<string>(selectedSkuId);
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

  const pendingSku: SkuRecord | undefined =
    scopedSkus.find((s) => s.id === pendingSkuId) ?? scopedSkus[0];

  // Sync left controls + auto-run simulation whenever incoming question/filters/brands change
  useEffect(() => {
    let cancelled = false;
    setIsSimulating(true);

    Promise.all([
      fetchSkus(filters),
      fetchQuickScenarios(filters.category),
    ]).then(([skus, presets]) => {
      if (cancelled || skus.length === 0) return;
      setScopedSkus(skus);
      setQuickScenarios(presets);

      if (selectedPresetId) {
        const matchedPreset = presets.find(
          (p) => p.presetId === selectedPresetId
        );
        const brandsForRun =
          selectedBrands.length > 0
            ? [selectedBrands[0]]
            : matchedPreset?.defaultBrands ?? ['Coca-Cola'];

        setPendingPresetId(selectedPresetId);
        setPendingBrands(brandsForRun);
        const packSuffix =
          matchedPreset?.basePackSize === '2.25L' ? 'PET 2.25L' : 'PET 750.00ML';
        const matchedBrandSku =
          skus.find((s) => s.brand === brandsForRun[0] && s.pack === packSuffix) ??
          skus.find((s) => s.id === (matchedPreset?.skuId ?? selectedSkuId)) ??
          skus[0];
        setPendingSkuId(matchedBrandSku.id);
        setPendingBasePrice(matchedPreset?.basePrice ?? 35);
        setPendingPrice(matchedPreset?.targetPrice ?? targetPrice);
        setPendingChangeType(matchedPreset?.changeType ?? 'price');
        setPendingBasePackSize(matchedPreset?.basePackSize ?? '740ml');
        setPendingSimPackSize(matchedPreset?.simPackSize ?? '740ml');

        runPresetSimulation(filters, selectedPresetId, brandsForRun).then(
          (res) => {
            if (!cancelled) {
              setSimResult(res);
              setAppliedFilters(filters);
              setIsSimulating(false);
            }
          }
        );
      } else {
        const initSku = skus.find((s) => s.id === selectedSkuId) ?? skus[0];
        const initPrice =
          initSku.id === selectedSkuId
            ? snapToTestedPrice(initSku, targetPrice)
            : getFixedPriceForSku(initSku);
        const packLbl = inferPackSizeFromSku(initSku);

        setPendingPresetId(null);
        setPendingBrands([initSku.brand]);
        setPendingSkuId(initSku.id);
        setPendingBasePrice(initSku.shelfPrice);
        setPendingPrice(initPrice);
        setPendingChangeType('price');
        setPendingBasePackSize(packLbl);
        setPendingSimPackSize(packLbl);

        runPriceSimulation(filters, initSku.id, initPrice).then((res) => {
          if (!cancelled) {
            setSimResult(res);
            setAppliedFilters(filters);
            setIsSimulating(false);
          }
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [filters, selectedPresetId, selectedSkuId, targetPrice, selectedBrands]);

  if (!pendingSku || !simResult) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-8">
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
          Loading simulation model for {filters.state} · {filters.category}...
        </div>
      </div>
    );
  }

  const fixedPendingPrice = pendingPresetId
    ? pendingPrice
    : snapToTestedPrice(pendingSku, pendingPrice);

  const sameBrandsAsResult =
    simResult.selectedBrands &&
    simResult.selectedBrands.length === pendingBrands.length &&
    pendingBrands.every((b) => simResult.selectedBrands?.includes(b));

  const hasUnrunChanges =
    (pendingPresetId !== null
      ? simResult.scenarioId !== pendingPresetId || !sameBrandsAsResult
      : simResult.scenarioId !== undefined ||
        simResult.sku.id !== pendingSku.id ||
        simResult.newPrice !== fixedPendingPrice) ||
    appliedFilters.state !== filters.state ||
    appliedFilters.category !== filters.category ||
    appliedFilters.packType !== filters.packType;

  // Stage manual single-SKU selection
  const handleSkuChange = (newSkuId: string) => {
    const sku = scopedSkus.find((s) => s.id === newSkuId);
    if (!sku) return;
    const fixedP = getFixedPriceForSku(sku);
    const packLbl = inferPackSizeFromSku(sku);
    setPendingPresetId(null);
    setPendingBrands([sku.brand]);
    setPendingSkuId(sku.id);
    setPendingBasePrice(sku.shelfPrice);
    setPendingPrice(fixedP);
    setPendingChangeType('price');
    setPendingBasePackSize(packLbl);
    setPendingSimPackSize(packLbl);
  };

  // Stage a Quick Scenario preset (preserving single-brand selection where valid)
  const handleStageQuickScenario = (qs: QuickScenarioPreset) => {
    if (qs.presetId) {
      const currentBrand = pendingBrands[0] ?? 'Coca-Cola';
      const nextBrand =
        qs.presetId === 'q4-740-to-600-tu-sprite' &&
        currentBrand !== 'Thums Up' &&
        currentBrand !== 'Sprite'
          ? 'Thums Up'
          : currentBrand;
      const targetPack = qs.basePackSize === '2.25L' ? 'PET 2.25L' : 'PET 750.00ML';
      const matchingSku = scopedSkus.find(
        (s) => s.brand === nextBrand && s.pack === targetPack
      );
      setPendingPresetId(qs.presetId);
      setPendingBrands([nextBrand]);
      setPendingSkuId(matchingSku?.id ?? qs.skuId);
      setPendingBasePrice(qs.basePrice ?? 35);
      setPendingPrice(qs.targetPrice);
      setPendingChangeType(qs.changeType ?? 'price');
      setPendingBasePackSize(qs.basePackSize ?? '740ml');
      setPendingSimPackSize(qs.simPackSize ?? '740ml');
      return;
    }
  };

  // Enabled Objective Toggle: switch between Change Price & Change Pack Size (values stay disabled/locked)
  const handleToggleObjective = (nextObjective: ChangeType) => {
    const activeBrand = pendingBrands[0] ?? 'Coca-Cola';
    if (nextObjective === 'packSize') {
      const nextPreset: ScenarioPresetId =
        pendingPresetId === 'q4-740-to-600-tu-sprite' &&
        (activeBrand === 'Thums Up' || activeBrand === 'Sprite')
          ? 'q4-740-to-600-tu-sprite'
          : 'q3-740-to-600-all';
      const matchingSku = scopedSkus.find(
        (s) => s.brand === activeBrand && s.pack === 'PET 750.00ML'
      );
      setPendingPresetId(nextPreset);
      setPendingChangeType('packSize');
      setPendingBasePrice(35);
      setPendingPrice(35);
      setPendingBasePackSize('740ml');
      setPendingSimPackSize('600ml');
      setPendingSkuId(matchingSku?.id ?? 'coca-cola-750');
    } else {
      const useLarge = pendingBasePackSize === '2.25L';
      const nextPreset: ScenarioPresetId = useLarge
        ? 'q5-225l-price-up'
        : 'q2-740-price-up';
      const matchingSku = scopedSkus.find(
        (s) =>
          s.brand === activeBrand &&
          s.pack === (useLarge ? 'PET 2.25L' : 'PET 750.00ML')
      );
      setPendingPresetId(nextPreset);
      setPendingChangeType('price');
      setPendingBasePrice(useLarge ? 90 : 35);
      setPendingPrice(useLarge ? 100 : 40);
      setPendingBasePackSize(useLarge ? '2.25L' : '740ml');
      setPendingSimPackSize(useLarge ? '2.25L' : '740ml');
      setPendingSkuId(matchingSku?.id ?? (useLarge ? 'coca-cola-2l' : 'coca-cola-750'));
    }
  };

  const handleSelectBrand = (brand: string) => {
    setPendingBrands([brand]);
    const targetPack =
      pendingBasePackSize === '2.25L' ? 'PET 2.25L' : 'PET 750.00ML';
    const matchingSku = scopedSkus.find(
      (s) => s.brand === brand && s.pack === targetPack
    );
    if (matchingSku) {
      setPendingSkuId(matchingSku.id);
    }
    if (!pendingPresetId) {
      setPendingPresetId(
        pendingChangeType === 'packSize'
          ? 'q3-740-to-600-all'
          : pendingBasePackSize === '2.25L'
            ? 'q5-225l-price-up'
            : 'q2-740-price-up'
      );
    }
  };

  // Execute simulation on Run Simulation click
  const handleRunSimulation = () => {
    setIsSimulating(true);
    if (pendingPresetId) {
      onSelectPreset(pendingPresetId);
      onSelectBrands(pendingBrands);
      onSelectSkuAndPrice(pendingSku.id, fixedPendingPrice);
      runPresetSimulation(filters, pendingPresetId, pendingBrands).then(
        (res) => {
          setSimResult(res);
          setAppliedFilters(filters);
          setIsSimulating(false);
        }
      );
    } else {
      onSelectPreset(null);
      onSelectBrands([pendingSku.brand]);
      onSelectSkuAndPrice(pendingSku.id, fixedPendingPrice);
      runPriceSimulation(filters, pendingSku.id, fixedPendingPrice).then(
        (res) => {
          setSimResult(res);
          setAppliedFilters(filters);
          setIsSimulating(false);
        }
      );
    }
  };

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  const fmtSignPts = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`;
  const toneClass = (val: number) =>
    val > 0 ? 'text-[#15803D]' : val < 0 ? 'text-[#DC2626]' : 'text-[#6B7280]';

  const isVolumeLoss = simResult.transactionDelta < 0;

  // Section 1: Exact 8 High-Level KPI cards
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

  const selectableBrands =
    pendingPresetId === 'q4-740-to-600-tu-sprite'
      ? ['Thums Up', 'Sprite']
      : ALL_BRANDS;
  const activeBrand = pendingBrands[0] ?? 'Coca-Cola';

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Control Rail */}
        <aside className="w-full lg:w-[300px] shrink-0 bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-4">
          {/* Objective Banner */}
          <div className="bg-[#FDF2F2] border border-[#F5D0D0] rounded-lg px-3 py-2 flex items-center gap-2 text-[11px] font-medium text-[#B91C1C]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>Price &amp; Pack Simulation · {filters.state}</span>
          </div>

          {/* Predefined Business Questions / Quick Scenarios */}
          <div>
            <div className="text-[11px] font-semibold text-gray-700 mb-1.5">
              Business scenario presets
            </div>
            <div className="space-y-1.5">
              {quickScenarios.map((qs) => {
                const isActive = qs.presetId
                  ? pendingPresetId === qs.presetId
                  : !pendingPresetId &&
                    pendingSku.id === qs.skuId &&
                    fixedPendingPrice === qs.targetPrice;
                return (
                  <button
                    key={qs.presetId ?? qs.label}
                    type="button"
                    onClick={() => handleStageQuickScenario(qs)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-[11px] leading-snug transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#FDF2F2] border-[#F2B8B8] text-[#B91C1C] font-semibold'
                        : 'bg-[#FAFAFB] hover:bg-gray-100 border-gray-200 text-gray-700'
                    }`}
                  >
                    {qs.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single-Brand Selector + Individual SKU */}
          <div className="pt-2 border-t border-gray-100 space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-gray-700">Select Brand</span>
              <span className="text-[10px] text-gray-400">Single brand</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {selectableBrands.map((brand) => {
                const active = activeBrand === brand;
                return (
                  <button
                    key={brand}
                    type="button"
                    onClick={() => handleSelectBrand(brand)}
                    className={`px-2.5 py-1 rounded-full text-[10.5px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#E11923] text-white border-[#E11923] font-semibold'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    {brand}
                  </button>
                );
              })}
            </div>

            <div>
              <label
                htmlFor="sku-select"
                className="block text-[10.5px] font-medium text-gray-500 mb-1"
              >
                Or explore single SKU
              </label>
              <div className="relative">
                <select
                  id="sku-select"
                  value={pendingSku.id}
                  onChange={(e) => handleSkuChange(e.target.value)}
                  className="w-full appearance-none bg-white border border-gray-300 rounded-lg px-3 py-1.5 pr-8 text-[11.5px] font-medium text-gray-900 focus:outline-none focus:border-[#E11923] cursor-pointer"
                >
                  {scopedSkus.map((sku) => (
                    <option key={sku.id} value={sku.id}>
                      {sku.name} (₹{sku.shelfPrice})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-gray-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>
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
                  value={`₹${fixedPendingPrice}`}
                  disabled
                  readOnly
                  className={`w-full border rounded-md px-2.5 py-1.5 text-[11.5px] font-semibold cursor-not-allowed tabular-nums ${
                    pendingBasePrice !== fixedPendingPrice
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

        {/* Right Standardized 5-Section Output Canvas */}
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
                  {simResult.sku.state} · {simResult.brandScopeLabel} ·{' '}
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
                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 border border-gray-200 font-medium">
                  Per avg month · B / M / K
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-gray-100 text-[11.5px] text-gray-700 leading-relaxed">
              <span className="font-bold text-[#111827]">
                {simResult.brandScopeLabel} Summary:
              </span>{' '}
              {simResult.changeType === 'packSize'
                ? `Downsizing ${simResult.brandScopeLabel} from ${simResult.basePackSizeLabel} to ${simResult.simPackSizeLabel} at ₹${simResult.newPrice}`
                : `Moving ${simResult.brandScopeLabel} ${simResult.basePackSizeLabel} from ₹${simResult.currentPrice} to ₹${simResult.newPrice}`}{' '}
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

          {/* SECTION 1: HIGH-LEVEL KPI SUMMARY (Exact 8 KPIs) */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                1. High-Level KPI Summary
              </h3>
              <span className="text-[10.5px] text-gray-400">
                Simulated vs Base Scenario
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

          {/* SECTION 2: BASE VS SIMULATED SCENARIO (Bar Chart ONLY — All 8 KPIs & Changes) */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div>
              <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                2. Base vs Simulated Scenario
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                All 8 KPIs comparing Base ({simResult.basePackSizeLabel} @ ₹
                {simResult.currentPrice}) vs Simulated ({simResult.simPackSizeLabel} @ ₹
                {simResult.newPrice}) with % / pts and absolute changes
              </p>
            </div>

            <BaseVsSimulatedChart sim={simResult} />
          </div>

          {/* SECTION 3: WHERE DOES THE EXTRA VOLUME COME FROM? (No Waterfall Chart) */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3.5">
            <div>
              <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                3. {simResult.volumeSourceTitle}
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {simResult.volumeSourceSubtitle}
              </p>
            </div>

            <VolumeSourcingBarChart
              sections={simResult.volumeSourcingSections}
              isLoss={isVolumeLoss}
            />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 pt-2 border-t border-gray-100">
              {simResult.volumeSourcingSections.map((sec) => {
                const headerAccent =
                  sec.tone === 'own'
                    ? 'text-[#B91C1C]'
                    : sec.tone === 'competitor'
                      ? 'text-[#111827]'
                      : 'text-gray-700';
                const signPrefix =
                  simResult.transactionDelta === 0
                    ? ''
                    : isVolumeLoss
                      ? '-'
                      : '+';

                return (
                  <div
                    key={sec.key}
                    className="bg-[#FAFAFB] border border-gray-200 rounded-lg overflow-hidden flex flex-col"
                  >
                    <div className="px-3 py-2 bg-white border-b border-gray-200 flex items-start justify-between gap-2">
                      <div className={`text-[11px] font-bold ${headerAccent}`}>
                        {sec.title}
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[11.5px] font-bold text-[#111827]">
                          {sec.pct}%
                        </div>
                        <div className="text-[9.5px] text-gray-500">
                          {signPrefix}
                          {formatCompactNumber(sec.transactions)} txns
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto flex-1">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 bg-gray-50/80 text-[9.5px] font-medium text-gray-500">
                            <th className="py-1.5 px-2.5">SKU / Segment</th>
                            <th className="py-1.5 px-2 text-right">Share</th>
                            <th className="py-1.5 px-2 text-right">Txns</th>
                            <th className="py-1.5 px-2.5 text-right">Vol UC</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sec.skus.map((item) => (
                            <tr
                              key={item.skuName}
                              className="border-b last:border-b-0 border-gray-100 text-[10.5px]"
                            >
                              <td className="py-1.5 px-2.5">
                                <div className="font-medium text-gray-800 leading-tight">
                                  {item.skuName}
                                </div>
                                <div className="text-[9px] text-gray-400">
                                  {item.packOrSegment}
                                </div>
                              </td>
                              <td className="py-1.5 px-2 text-right font-semibold text-gray-800 tabular-nums">
                                {item.pct}%
                              </td>
                              <td className="py-1.5 px-2 text-right text-gray-700 tabular-nums whitespace-nowrap">
                                {signPrefix}
                                {formatCompactNumber(item.transactions)}
                              </td>
                              <td className="py-1.5 px-2.5 text-right text-gray-700 tabular-nums whitespace-nowrap">
                                {signPrefix}
                                {formatCompactNumber(item.volumeUc)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SECTION 4: VALUE CHAIN SUMMARY */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
                  4. Value Chain Summary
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

          {/* SECTION 5: SIMULATION INSIGHTS & RECOMMENDED ACTIONS */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3">
            <h3 className="text-[12.5px] font-bold uppercase tracking-wide text-[#111827]">
              5. Simulation Insights &amp; Recommended Actions
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {simResult.insights.map((ins) => {
                const badgeClass =
                  ins.tone === 'positive'
                    ? 'text-[#15803D] bg-[#ECFDF3] border-[#BBF7D0]'
                    : ins.tone === 'negative'
                      ? 'text-[#B91C1C] bg-[#FEE2E2] border-[#FECACA]'
                      : 'text-[#111827] bg-gray-100 border-gray-200';
                return (
                  <div
                    key={ins.category}
                    className="bg-[#FAFAFB] border border-gray-200 rounded-lg p-3 space-y-1.5"
                  >
                    <span
                      className={`inline-block px-2 py-0.5 rounded border text-[9.5px] font-bold tracking-wide ${badgeClass}`}
                    >
                      {ins.category}
                    </span>
                    <p className="text-[11.5px] text-gray-800 leading-snug">
                      {ins.summary}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
