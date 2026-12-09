import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Info,
  Lock,
  Play,
} from 'lucide-react';
import {
  fetchQuickScenarios,
  fetchSkus,
  runPriceSimulation,
  snapToTestedPrice,
} from '../services/mockApi';
import { getDefaultScenarioPrice } from '../services/simulationEngine';
import {
  GlobalFilters,
  QuickScenarioPreset,
  SimulationResult,
  SkuRecord,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';
import {
  BaseVsSimulatedChart,
  GrossProfitWaterfallChart,
  VolumeSourcingBarChart,
} from './SimulatorCharts';

interface PriceSimulatorViewProps {
  filters: GlobalFilters;
  selectedSkuId: string;
  targetPrice: number;
  onSelectSkuAndPrice: (skuId: string, price: number) => void;
}

function getFixedPriceForSku(sku: SkuRecord): number {
  return getDefaultScenarioPrice(sku);
}

export const PriceSimulatorView: React.FC<PriceSimulatorViewProps> = ({
  filters,
  selectedSkuId,
  targetPrice,
  onSelectSkuAndPrice,
}) => {
  const [scopedSkus, setScopedSkus] = useState<SkuRecord[]>([]);
  const [quickScenarios, setQuickScenarios] = useState<QuickScenarioPreset[]>([]);

  // Staged left-panel inputs (only applied to the right-hand simulator screen when Run Simulation is clicked)
  const [pendingSkuId, setPendingSkuId] = useState<string>(selectedSkuId);
  const [pendingPrice, setPendingPrice] = useState<number>(targetPrice);

  // Currently displayed simulation result on the right-hand screen
  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [appliedFilters, setAppliedFilters] = useState<GlobalFilters>(filters);
  const [isSimulating, setIsSimulating] = useState(false);

  const hasInitializedRef = useRef(false);

  const pendingSku: SkuRecord | undefined =
    scopedSkus.find((s) => s.id === pendingSkuId) ?? scopedSkus[0];

  // Load category quick scenarios via API
  useEffect(() => {
    let cancelled = false;
    fetchQuickScenarios(filters.category).then((presets) => {
      if (!cancelled) setQuickScenarios(presets);
    });
    return () => {
      cancelled = true;
    };
  }, [filters.category]);

  // Load scoped SKUs via API whenever global filters change (stages SKU without auto-updating simResult)
  useEffect(() => {
    let cancelled = false;
    fetchSkus(filters).then((skus) => {
      if (cancelled || skus.length === 0) return;
      setScopedSkus(skus);

      const matched = skus.find((s) => s.id === pendingSkuId);
      if (!matched) {
        const first = skus[0];
        const fixedP = getFixedPriceForSku(first);
        setPendingSkuId(first.id);
        setPendingPrice(fixedP);
      }

      // Run initial simulation exactly once on mount so the screen starts populated
      if (!hasInitializedRef.current) {
        hasInitializedRef.current = true;
        const initSku = skus.find((s) => s.id === selectedSkuId) ?? skus[0];
        const initPrice =
          initSku.id === selectedSkuId
            ? snapToTestedPrice(initSku, targetPrice)
            : getFixedPriceForSku(initSku);
        setPendingSkuId(initSku.id);
        setPendingPrice(initPrice);
        setIsSimulating(true);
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
  }, [filters]);

  if (!pendingSku || !simResult) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-8">
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
          Loading simulation model for {filters.state} · {filters.category}...
        </div>
      </div>
    );
  }

  const testedPrices = pendingSku.testedPrices;
  const fixedPendingPrice = snapToTestedPrice(pendingSku, pendingPrice);
  const sliderIndex = Math.max(0, testedPrices.indexOf(fixedPendingPrice));

  const hasUnrunChanges =
    simResult.sku.id !== pendingSku.id ||
    simResult.newPrice !== fixedPendingPrice ||
    appliedFilters.state !== filters.state ||
    appliedFilters.category !== filters.category ||
    appliedFilters.packType !== filters.packType;

  // Stage SKU selection only — simulation screen waits for "Run Simulation"
  const handleSkuChange = (newSkuId: string) => {
    const sku = scopedSkus.find((s) => s.id === newSkuId);
    if (!sku) return;
    const fixedP = getFixedPriceForSku(sku);
    setPendingSkuId(sku.id);
    setPendingPrice(fixedP);
  };

  // Stage quick scenario selection only — simulation screen waits for "Run Simulation"
  const handleStageQuickScenario = (skuId: string, presetPrice: number) => {
    const sku = scopedSkus.find((s) => s.id === skuId);
    const snapped = sku ? snapToTestedPrice(sku, presetPrice) : presetPrice;
    setPendingSkuId(skuId);
    setPendingPrice(snapped);
  };

  // ONLY trigger simulation result update when user clicks Run Simulation
  const handleRunSimulation = () => {
    setIsSimulating(true);
    onSelectSkuAndPrice(pendingSku.id, fixedPendingPrice);
    runPriceSimulation(filters, pendingSku.id, fixedPendingPrice).then((res) => {
      setSimResult(res);
      setAppliedFilters(filters);
      setIsSimulating(false);
    });
  };

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;

  const toneClass = (val: number) =>
    val > 0 ? 'text-[#15803D]' : val < 0 ? 'text-[#DC2626]' : 'text-[#6B7280]';

  const waterfallSteps = simResult.skuWaterfallInr;

  const isVolumeLoss = simResult.transactionDelta < 0;

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Control Rail */}
        <aside className="w-full lg:w-[300px] shrink-0 bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-4">
          {/* Objective Banner */}
          <div className="bg-[#FDF2F2] border border-[#F5D0D0] rounded-lg px-3 py-2 flex items-center gap-2 text-[11px] font-medium text-[#B91C1C]">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>Objective: Price &amp; Affordability Impact</span>
          </div>

          {/* SKU Selector */}
          <div>
            <label
              htmlFor="sku-select"
              className="block text-[11px] font-medium text-gray-600 mb-1.5"
            >
              SKU
            </label>
            <div className="relative">
              <select
                id="sku-select"
                value={pendingSku.id}
                onChange={(e) => handleSkuChange(e.target.value)}
                className="w-full appearance-none bg-white border border-gray-300 rounded-lg px-3 py-2 pr-8 text-[12px] font-medium text-gray-900 focus:outline-none focus:border-[#E11923] cursor-pointer"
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

          {/* Shelf price display & locked fixed New price */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-gray-600">
                Shelf price
              </span>
              <span className="inline-flex items-center gap-1 text-[10px] text-gray-500">
                <Lock className="w-2.5 h-2.5" />
                Fixed new price
              </span>
            </div>
            <div className="bg-[#FAFAFB] border border-gray-200 rounded-lg px-4 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] text-gray-400">Current</div>
                <div className="text-[18px] font-bold text-[#111827] tabular-nums">
                  ₹{pendingSku.shelfPrice}
                </div>
              </div>
              <span className="text-gray-400 text-sm">→</span>
              <div className="text-right">
                <div className="text-[10px] text-gray-400">New</div>
                <div className="text-[18px] font-bold text-[#111827] tabular-nums">
                  ₹{fixedPendingPrice}
                </div>
              </div>
            </div>

            <div className="mt-3 px-0.5">
              <input
                type="range"
                aria-label="New shelf price (fixed)"
                min={0}
                max={testedPrices.length - 1}
                step={1}
                value={sliderIndex}
                disabled
                readOnly
                className="jarvis-slider"
              />
            </div>

            <div className="mt-3 flex items-center gap-2">
              <span className="text-[11px] text-gray-600">New price ₹</span>
              <input
                type="number"
                aria-label="Fixed new price in rupees"
                value={fixedPendingPrice}
                disabled
                readOnly
                className="w-16 bg-gray-100 border border-gray-300 rounded-md px-2 py-1 text-[12px] font-semibold text-gray-700 tabular-nums cursor-not-allowed"
              />
              <span className="inline-flex items-center gap-1 text-[10px] text-gray-400">
                <Lock className="w-2.5 h-2.5" />
                Locked
              </span>
            </div>

            <p className="text-[10.5px] text-gray-500 mt-2">
              Tested range in the survey: {pendingSku.surveyRange}
            </p>
          </div>

          {/* Basis & Assumptions */}
          <div className="pt-2 border-t border-gray-100 space-y-2.5 text-[10.5px] leading-snug text-gray-500">
            <div>
              <div className="font-medium text-gray-600 mb-0.5">Basis</div>
              <p>
                Per average month. <strong className="text-gray-700">Base Scenario</strong> = model prediction at today&apos;s price;{' '}
                <strong className="text-gray-700">Simulated Scenario</strong> = same model at the new price, with everything else unchanged.
              </p>
            </div>
            <div>
              <div className="font-medium text-gray-600 mb-0.5">Assumptions</div>
              <p>
                Competitor prices and distribution unchanged · State and pack filters from the top bar
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="space-y-2 pt-1">
            {hasUnrunChanges && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 text-[10.5px] text-amber-800 leading-snug">
                Staged: <strong>{pendingSku.name}</strong> (₹{pendingSku.shelfPrice} → ₹{fixedPendingPrice}) · {filters.state}. Click <strong>Run Simulation</strong> to update results.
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

          {/* Quick Scenarios */}
          <div className="pt-2 border-t border-gray-100">
            <div className="text-[11px] font-medium text-gray-600 mb-2">
              Quick scenarios
            </div>
            <div className="space-y-1.5">
              {quickScenarios.map((qs) => {
                const isActive =
                  pendingSku.id === qs.skuId &&
                  fixedPendingPrice === qs.targetPrice;
                return (
                  <button
                    key={qs.label}
                    type="button"
                    onClick={() =>
                      handleStageQuickScenario(qs.skuId, qs.targetPrice)
                    }
                    className={`w-full text-left px-3 py-2 rounded-lg border text-[11.5px] transition-colors cursor-pointer ${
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
        </aside>

        {/* Right Main Simulation Canvas */}
        <section
          className={`flex-1 min-w-0 w-full space-y-4 transition-opacity duration-150 ${
            isSimulating ? 'opacity-70' : 'opacity-100'
          }`}
        >
          {/* Scenario Header Line */}
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[16px] font-bold text-[#111827] tracking-tight tabular-nums">
              {simResult.sku.name}: ₹{simResult.currentPrice} → ₹
              {simResult.newPrice} (
              {simResult.priceChangePct > 0 ? '+' : ''}
              {simResult.priceChangePct}% price)
            </h2>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-700 border border-gray-200">
              Confidence: {simResult.confidence}
            </span>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-gray-100 text-gray-600 border border-gray-200">
              {simResult.sku.state} · per average month · Values in B / M / K
            </span>
          </div>

          {/* KPI Row 1: Transaction, Volume UC, Volume PC, GSV, NSV */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {/* 1. Transaction */}
            <div className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Transaction
              </div>
              <div
                className={`text-[21px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.transactionImpactPct)}`}
              >
                {fmtSignPct(simResult.transactionImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactNumber(simResult.transactionDelta, true)} txns
              </div>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactNumber(simResult.baseTransactions)}
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactNumber(simResult.simTransactions)}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Volume UC */}
            <div className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Volume UC
              </div>
              <div
                className={`text-[21px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.volumeUcImpactPct)}`}
              >
                {fmtSignPct(simResult.volumeUcImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactNumber(simResult.volumeUcDelta, true)} UC
              </div>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactNumber(simResult.baseVolumeUc)} UC
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactNumber(simResult.simVolumeUc)} UC
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Volume PC */}
            <div className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Volume PC
              </div>
              <div
                className={`text-[21px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.volumePcImpactPct)}`}
              >
                {fmtSignPct(simResult.volumePcImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactNumber(simResult.volumePcDelta, true)} PC
              </div>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactNumber(simResult.baseVolumePc)} PC
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactNumber(simResult.simVolumePc)} PC
                  </span>
                </div>
              </div>
            </div>

            {/* 4. GSV */}
            <div className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">GSV</div>
              <div
                className={`text-[21px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.gsvImpactPct)}`}
              >
                {fmtSignPct(simResult.gsvImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactCurrency(simResult.gsvDeltaInr, true)}
              </div>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactCurrency(simResult.baseGsvInr)}
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactCurrency(simResult.simGsvInr)}
                  </span>
                </div>
              </div>
            </div>

            {/* 5. NSV */}
            <div className="bg-white border border-gray-200 rounded-xl p-3.5 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">NSV</div>
              <div
                className={`text-[21px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.nsvImpactPct)}`}
              >
                {fmtSignPct(simResult.nsvImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactCurrency(simResult.nsvDeltaInr, true)}
              </div>
              <div className="mt-2.5 pt-2 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactCurrency(simResult.baseNsvInr)}
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactCurrency(simResult.simNsvInr)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* KPI Row 2: Bottler GP, Bottler GM%, System GP, System GM% */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* 6. Bottler GP */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Bottler GP
              </div>
              <div
                className={`text-[22px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.bottlerGpImpactPct)}`}
              >
                {fmtSignPct(simResult.bottlerGpImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactCurrency(simResult.bottlerGpDeltaInr, true)}
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactCurrency(simResult.baseBottlerGpInr)}
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactCurrency(simResult.simBottlerGpInr)}
                  </span>
                </div>
              </div>
            </div>

            {/* 7. Bottler GM% */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Bottler GM%
              </div>
              <div
                className={`text-[22px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.bottlerGmImpactPts)}`}
              >
                {simResult.bottlerGmImpactPts > 0 ? '+' : ''}
                {simResult.bottlerGmImpactPts.toFixed(1)} pts
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                Bottler GP as % of NSV
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {simResult.baseBottlerGmPct.toFixed(1)}%
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {simResult.simBottlerGmPct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>

            {/* 8. System GP */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                System GP
              </div>
              <div
                className={`text-[22px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.systemGpImpactPct)}`}
              >
                {fmtSignPct(simResult.systemGpImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {formatCompactCurrency(simResult.systemGpDeltaInr, true)}
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {formatCompactCurrency(simResult.baseSystemGpInr)}
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {formatCompactCurrency(simResult.simSystemGpInr)}
                  </span>
                </div>
              </div>
            </div>

            {/* 9. System GM% */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                System GM%
              </div>
              <div
                className={`text-[22px] font-bold tabular-nums leading-tight mt-1 ${toneClass(simResult.systemGmImpactPts)}`}
              >
                {simResult.systemGmImpactPts > 0 ? '+' : ''}
                {simResult.systemGmImpactPts.toFixed(1)} pts
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                System GP as % of NSV
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base{' '}
                  <span className="text-gray-600 font-medium">
                    {simResult.baseSystemGmPct.toFixed(1)}%
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated{' '}
                  <span className="font-semibold">
                    {simResult.simSystemGmPct.toFixed(1)}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: Base vs Simulated & Waterfall */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <h3 className="text-[13.5px] font-bold text-[#111827]">
                Base Scenario vs Simulated Scenario
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 mb-3">
                {simResult.sku.name} · per average month · model at ₹
                {simResult.currentPrice} vs model at ₹{simResult.newPrice}
              </p>
              <BaseVsSimulatedChart sim={simResult} />
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <h3 className="text-[13.5px] font-bold text-[#111827]">
                Gross profit waterfall
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 mb-2">
                {simResult.sku.name} · how the price change moves Bottler GP
              </p>
              <GrossProfitWaterfallChart steps={waterfallSteps} />
            </div>
          </div>

          {/* Row 3: Where does the extra volume come from? (100% Bar Chart + 3 Section Descending SKU Tables) */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-4">
            <div>
              <h3 className="text-[13.5px] font-bold text-[#111827]">
                {simResult.volumeSourceTitle}
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {simResult.volumeSourceSubtitle}
              </p>
            </div>

            <VolumeSourcingBarChart
              sections={simResult.volumeSourcingSections}
              isLoss={isVolumeLoss}
            />

            {/* 3 Breakdown Sections with Descending SKU Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 pt-2 border-t border-gray-100">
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
                    <div className="px-3 py-2.5 bg-white border-b border-gray-200 flex items-start justify-between gap-2">
                      <div className={`text-[11.5px] font-bold ${headerAccent}`}>
                        {sec.title}
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-[12px] font-bold text-[#111827]">
                          {sec.pct}%
                        </div>
                        <div className="text-[10px] text-gray-500">
                          {signPrefix}
                          {formatCompactNumber(sec.transactions)} txns
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto flex-1">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 bg-gray-50/80 text-[10px] font-medium text-gray-500">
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
                              className="border-b last:border-b-0 border-gray-100 text-[11px]"
                            >
                              <td className="py-2 px-2.5">
                                <div className="font-medium text-gray-800 leading-tight">
                                  {item.skuName}
                                </div>
                                <div className="text-[9.5px] text-gray-400">
                                  {item.packOrSegment}
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right font-semibold text-gray-800 tabular-nums">
                                {item.pct}%
                              </td>
                              <td className="py-2 px-2 text-right text-gray-700 tabular-nums whitespace-nowrap">
                                {signPrefix}
                                {formatCompactNumber(item.transactions)}
                              </td>
                              <td className="py-2 px-2.5 text-right text-gray-700 tabular-nums whitespace-nowrap">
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
        </section>
      </div>
    </div>
  );
};
