import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  Info,
  Lock,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  clearSavedScenarios,
  deleteScenario,
  fetchQuickScenarios,
  fetchSkus,
  listSavedScenarios,
  runPriceSimulation,
  saveScenario,
  snapToTestedPrice,
} from '../services/mockApi';
import { getDefaultScenarioPrice } from '../services/simulationEngine';
import {
  GlobalFilters,
  QuickScenarioPreset,
  SavedScenario,
  SimulationResult,
  SkuRecord,
} from '../types/rgm';
import {
  BaseVsSimulatedChart,
  GrossProfitWaterfallChart,
  PriceCurveChart,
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
  const [waterfallMode, setWaterfallMode] = useState<'sku' | 'portfolio'>('sku');
  const [savedScenarios, setSavedScenarios] = useState<SavedScenario[]>([]);

  const hasInitializedRef = useRef(false);

  const pendingSku: SkuRecord | undefined =
    scopedSkus.find((s) => s.id === pendingSkuId) ?? scopedSkus[0];

  // Load persisted scenarios once on mount
  useEffect(() => {
    let cancelled = false;
    listSavedScenarios().then((items) => {
      if (!cancelled) setSavedScenarios(items);
    });
    return () => {
      cancelled = true;
    };
  }, []);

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

  // Stage saved scenario into left panel — simulation screen waits for "Run Simulation"
  const handleStageSavedScenario = (sc: SavedScenario) => {
    setPendingSkuId(sc.skuId);
    setPendingPrice(sc.newPrice);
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

  const handleSaveScenario = async () => {
    const next = await saveScenario(simResult);
    setSavedScenarios(next);
  };

  const handleDeleteScenario = async (id: string) => {
    const next = await deleteScenario(id);
    setSavedScenarios(next);
  };

  const handleClearScenarios = async () => {
    const next = await clearSavedScenarios();
    setSavedScenarios(next);
  };

  const isAlreadySaved = savedScenarios.some(
    (s) =>
      s.skuId === simResult.sku.id &&
      s.newPrice === simResult.newPrice &&
      s.state === simResult.sku.state
  );

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;

  const waterfallSteps =
    waterfallMode === 'sku'
      ? simResult.skuWaterfall
      : simResult.portfolioWaterfall;

  const confidenceBadgeStyle =
    simResult.confidence === 'High'
      ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
      : simResult.confidence === 'Medium'
        ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
        : 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]';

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

            <button
              type="button"
              onClick={handleSaveScenario}
              disabled={savedScenarios.length >= 3 || isAlreadySaved}
              className="w-full bg-white hover:bg-gray-50 disabled:opacity-50 border border-gray-300 text-gray-700 font-medium text-[11.5px] py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {isAlreadySaved
                  ? 'Scenario saved'
                  : savedScenarios.length >= 3
                    ? 'Max 3 scenarios saved'
                    : 'Save scenario for comparison'}
              </span>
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
              {simResult.sku.state} · per average month
            </span>
          </div>

          {/* 4 KPI Cards Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {/* Volume impact */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Volume impact
              </div>
              <div
                className={`text-[24px] font-bold tabular-nums leading-tight mt-1 ${
                  simResult.volumeImpactPct >= 0
                    ? 'text-[#15803D]'
                    : 'text-[#DC2626]'
                }`}
              >
                {fmtSignPct(simResult.volumeImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {simResult.volumeDeltaLakh > 0 ? '+' : ''}
                {simResult.volumeDeltaLakh.toFixed(1)} lakh bottles
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base Scenario{' '}
                  <span className="text-gray-600 font-medium">
                    {simResult.baseVolumeLakh.toFixed(1)} lakh bottles
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated Scenario{' '}
                  <span className="font-semibold">
                    {simResult.simVolumeLakh.toFixed(1)} lakh bottles
                  </span>
                </div>
              </div>
            </div>

            {/* NSV impact */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                NSV impact
              </div>
              <div
                className={`text-[24px] font-bold tabular-nums leading-tight mt-1 ${
                  simResult.nsvImpactPct >= 0
                    ? 'text-[#15803D]'
                    : 'text-[#DC2626]'
                }`}
              >
                {fmtSignPct(simResult.nsvImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {simResult.nsvDeltaLakh > 0 ? '+' : ''}
                {simResult.nsvDeltaLakh < 0 ? '-' : ''}₹
                {Math.abs(simResult.nsvDeltaLakh).toFixed(1)} lakh
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base Scenario{' '}
                  <span className="text-gray-600 font-medium">
                    ₹{simResult.baseNsvLakh.toFixed(1)} lakh
                  </span>
                </div>
                <div className="text-gray-700">
                  Simulated Scenario{' '}
                  <span className="font-semibold">
                    ₹{simResult.simNsvLakh.toFixed(1)} lakh
                  </span>
                </div>
              </div>
            </div>

            {/* Gross profit impact */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Gross profit impact
              </div>
              <div
                className={`text-[24px] font-bold tabular-nums leading-tight mt-1 ${
                  simResult.gpImpactPct > 0
                    ? 'text-[#15803D]'
                    : simResult.gpImpactPct < 0
                      ? 'text-[#DC2626]'
                      : 'text-[#6B7280]'
                }`}
              >
                {fmtSignPct(simResult.gpImpactPct)}
              </div>
              <div className="text-[11px] text-gray-500 tabular-nums mt-0.5">
                {simResult.gpDeltaLakh >= 0 ? '+' : '-'}₹
                {Math.abs(simResult.gpDeltaLakh).toFixed(1)} lakh
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base Scenario ₹{simResult.baseGpLakh.toFixed(1)} lakh
                </div>
                <div className="text-gray-500">
                  Simulated Scenario ₹{simResult.simGpLakh.toFixed(1)} lakh
                </div>
                <div className="flex items-center gap-1 text-[9.5px] text-amber-700 pt-1">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span>Indicative · subject to P&amp;L data</span>
                </div>
              </div>
            </div>

            {/* Margin impact */}
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <div className="text-[11px] text-gray-500 font-medium">
                Margin impact
              </div>
              <div
                className={`text-[24px] font-bold tabular-nums leading-tight mt-1 ${
                  simResult.marginImpactPts > 0
                    ? 'text-[#15803D]'
                    : simResult.marginImpactPts < 0
                      ? 'text-[#DC2626]'
                      : 'text-[#6B7280]'
                }`}
              >
                {simResult.marginImpactPts > 0 ? '+' : ''}
                {simResult.marginImpactPts.toFixed(1)} pts
              </div>
              <div className="text-[11px] text-gray-500 mt-0.5">
                GP as % of NSV
              </div>
              <div className="mt-3 pt-2.5 border-t border-gray-100 text-[10.5px] space-y-0.5 tabular-nums">
                <div className="text-gray-400">
                  Base Scenario {simResult.baseMarginPct.toFixed(1)}%
                </div>
                <div className="text-gray-500">
                  Simulated Scenario {simResult.simMarginPct.toFixed(1)}%
                </div>
                <div className="flex items-center gap-1 text-[9.5px] text-amber-700 pt-1">
                  <Lock className="w-2.5 h-2.5 shrink-0" />
                  <span>Indicative · subject to P&amp;L data</span>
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
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[13.5px] font-bold text-[#111827]">
                    Gross profit waterfall
                  </h3>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                    Indicative · subject to P&amp;L data
                  </span>
                </div>
                <div className="inline-flex items-center bg-gray-100 rounded-md p-0.5 border border-gray-200">
                  <button
                    type="button"
                    onClick={() => setWaterfallMode('sku')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors cursor-pointer ${
                      waterfallMode === 'sku'
                        ? 'bg-[#1E1E22] text-white'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    SKU
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaterfallMode('portfolio')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[4px] transition-colors cursor-pointer ${
                      waterfallMode === 'portfolio'
                        ? 'bg-[#1E1E22] text-white'
                        : 'text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    Portfolio
                  </button>
                </div>
              </div>
              <p className="text-[11px] text-gray-500 mt-0.5 mb-2">
                {waterfallMode === 'sku'
                  ? `${simResult.sku.name} · how the price change moves gross profit`
                  : `${simResult.sku.name} · includes own-SKU switching mix across portfolio`}
              </p>
              <GrossProfitWaterfallChart steps={waterfallSteps} />
            </div>
          </div>

          {/* Row 3: Two reads + Where does volume come from */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <h3 className="text-[13.5px] font-bold text-[#111827]">
                Two reads, one recommended answer
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 mb-3">
                Sales history (what shoppers did) vs survey (what shoppers choose).
              </p>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50/70">
                      <th className="py-2 px-2.5 text-[10.5px] font-medium text-gray-500" />
                      <th className="py-2 px-2.5 text-[10.5px] font-medium text-gray-500 text-right">
                        Sales read
                      </th>
                      <th className="py-2 px-2.5 text-[10.5px] font-medium text-gray-500 text-right">
                        Survey read
                      </th>
                      <th className="py-2 px-2.5 text-[10.5px] font-medium text-gray-500 text-right">
                        Recommended
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-gray-100">
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 font-medium">
                        Volume
                      </td>
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 text-right tabular-nums">
                        {fmtSignPct(simResult.salesReadVolPct)}
                      </td>
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 text-right tabular-nums">
                        {fmtSignPct(simResult.surveyReadVolPct)}
                      </td>
                      <td
                        className={`py-2.5 px-2.5 text-[12px] font-bold text-right tabular-nums ${
                          simResult.recommendedVolPct >= 0
                            ? 'text-[#15803D]'
                            : 'text-[#DC2626]'
                        }`}
                      >
                        {fmtSignPct(simResult.recommendedVolPct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 font-medium">
                        Elasticity at today&apos;s price
                      </td>
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 text-right tabular-nums">
                        {simResult.salesReadElasticity.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2.5 text-[12px] text-gray-700 text-right tabular-nums">
                        {simResult.surveyReadElasticity.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-2.5 text-[12px] font-bold text-[#111827] text-right tabular-nums">
                        {simResult.recommendedElasticity.toFixed(2)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center gap-2 text-[11px]">
                <span className="text-gray-500">Confidence</span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${confidenceBadgeStyle}`}
                >
                  {simResult.confidence}
                </span>
                <span className="text-gray-500">{simResult.confidenceNote}</span>
              </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
              <h3 className="text-[13.5px] font-bold text-[#111827]">
                {simResult.volumeSourceTitle}
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5 mb-3.5">
                {simResult.volumeSourceSubtitle}
              </p>

              <div className="space-y-2.5">
                {simResult.volumeSources.map((src) => {
                  const barColor =
                    src.tone === 'competitor'
                      ? 'bg-[#1F242D]'
                      : src.tone === 'own'
                        ? 'bg-[#E11923]'
                        : 'bg-[#9CA3AF]';

                  return (
                    <div
                      key={src.label}
                      className="grid grid-cols-[140px_1fr_108px] items-center gap-2.5 text-[11px]"
                    >
                      <span className="text-right text-gray-600 truncate">
                        {src.label}
                      </span>
                      <div className="h-3.5 bg-gray-100 rounded-[3px] overflow-hidden">
                        <div
                          className={`h-full rounded-[3px] transition-all duration-300 ${barColor}`}
                          style={{ width: `${Math.min(100, src.pct * 1.9)}%` }}
                        />
                      </div>
                      <span className="text-gray-700 font-medium tabular-nums whitespace-nowrap">
                        {src.pct}% · {src.volumeLakh.toFixed(1)} lakh bottles
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 4: Price curve across the tested range */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
            <h3 className="text-[13.5px] font-bold text-[#111827]">
              Price curve across the tested range
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5 mb-3">
              Change vs today for every price point. Diamonds mark the NSV-best and GP-best prices; the red dot is your scenario.
            </p>
            <PriceCurveChart sim={simResult} />
          </div>

          {/* Row 5: Scenario comparison */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13.5px] font-bold text-[#111827]">
                  Scenario comparison
                </h3>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  Save up to 3 scenarios to compare them side by side.
                </p>
              </div>
              {savedScenarios.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearScenarios}
                  className="text-[11px] text-gray-500 hover:text-gray-800 border border-gray-200 rounded-md px-2.5 py-1 cursor-pointer"
                >
                  Clear all
                </button>
              )}
            </div>

            {savedScenarios.length === 0 ? (
              <p className="text-[11.5px] text-gray-400 mt-3">
                No saved scenarios yet. Run a simulation and click &quot;Save scenario&quot;.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3.5">
                {savedScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="bg-[#FAFAFB] border border-gray-200 rounded-lg p-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[12px] font-bold text-[#111827]">
                            {sc.skuName}
                          </div>
                          <div className="text-[11px] text-gray-500 tabular-nums">
                            {sc.state} · ₹{sc.currentPrice} → ₹{sc.newPrice} (
                            {sc.priceChangePct > 0 ? '+' : ''}
                            {sc.priceChangePct}%)
                          </div>
                          <div className="text-[10px] text-gray-400 tabular-nums mt-0.5">
                            {sc.version} · {sc.createdAt}
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${sc.skuName} scenario`}
                          onClick={() => handleDeleteScenario(sc.id)}
                          className="text-gray-400 hover:text-red-600 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 mt-3 text-[11px] tabular-nums">
                        <div>
                          <span className="text-gray-400 block text-[10px]">
                            Volume
                          </span>
                          <span
                            className={`font-semibold ${
                              sc.volumeImpactPct >= 0
                                ? 'text-[#15803D]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {fmtSignPct(sc.volumeImpactPct)}
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block text-[10px]">
                            NSV
                          </span>
                          <span
                            className={`font-semibold ${
                              sc.nsvImpactPct >= 0
                                ? 'text-[#15803D]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {fmtSignPct(sc.nsvImpactPct)} (₹{sc.simNsvLakh}L)
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block text-[10px]">
                            Gross profit*
                          </span>
                          <span
                            className={`font-semibold ${
                              sc.gpImpactPct >= 0
                                ? 'text-[#15803D]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {fmtSignPct(sc.gpImpactPct)} (₹{sc.simGpLakh}L)
                          </span>
                        </div>
                        <div>
                          <span className="text-gray-400 block text-[10px]">
                            Margin
                          </span>
                          <span className="font-semibold text-gray-800">
                            {sc.marginImpactPts > 0 ? '+' : ''}
                            {sc.marginImpactPts.toFixed(1)} pts
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleStageSavedScenario(sc)}
                      className="mt-3 w-full text-center text-[11px] font-medium text-[#B91C1C] bg-white hover:bg-[#FDF2F2] border border-gray-200 rounded-md py-1.5 transition-colors cursor-pointer"
                    >
                      Stage in simulator
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
