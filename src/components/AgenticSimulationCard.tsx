import React, { useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { runPresetSimulation } from '../services/mockApi';
import {
  ChatSimulationPayload,
  GlobalFilters,
  ScenarioPresetId,
  SimulationResult,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';
import {
  BaseVsSimulatedChart,
  VolumeSourcingBarChart,
} from './SimulatorCharts';

interface AgenticSimulationCardProps {
  filters: GlobalFilters;
  payload: ChatSimulationPayload;
  onOpenInSimulator: (
    skuId: string,
    targetPrice: number,
    presetId: ScenarioPresetId,
    selectedBrands: string[]
  ) => void;
}

export const AgenticSimulationCard: React.FC<AgenticSimulationCardProps> = ({
  filters,
  payload,
  onOpenInSimulator,
}) => {
  const [selectedBrand, setSelectedBrand] = useState<string>(
    payload.defaultBrands[0] ?? payload.availableBrands[0] ?? 'Coca-Cola'
  );
  const [simResult, setSimResult] = useState<SimulationResult>(
    payload.initialResult
  );
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    setSelectedBrand(
      payload.defaultBrands[0] ?? payload.availableBrands[0] ?? 'Coca-Cola'
    );
    setSimResult(payload.initialResult);
  }, [payload]);

  const handleSelectBrand = (brand: string) => {
    if (brand === selectedBrand) return;
    setSelectedBrand(brand);
    setIsUpdating(true);
    runPresetSimulation(filters, payload.presetId, [brand]).then((res) => {
      setSimResult(res);
      setIsUpdating(false);
    });
  };

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  const fmtSignPts = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`;
  const toneClass = (val: number) =>
    val > 0 ? 'text-[#15803D]' : val < 0 ? 'text-[#DC2626]' : 'text-[#6B7280]';

  const isVolumeLoss = simResult.transactionDelta < 0;

  const kpis = [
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
    <div
      className={`space-y-3.5 transition-opacity duration-150 ${
        isUpdating ? 'opacity-70' : 'opacity-100'
      }`}
    >
      {/* Top-line Single-Brand Selector */}
      <div className="bg-white border border-gray-200 rounded-lg px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#111827]">
            Brand:
          </span>
          {payload.availableBrands.map((brand) => {
            const active = selectedBrand === brand;
            return (
              <button
                key={brand}
                type="button"
                onClick={() => handleSelectBrand(brand)}
                className={`px-3 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E11923] text-white border-[#E11923] font-semibold shadow-2xs'
                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                }`}
              >
                {brand}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenInSimulator(
              simResult.sku.id,
              simResult.newPrice,
              payload.presetId,
              [selectedBrand]
            )
          }
          className="inline-flex items-center gap-1 bg-[#FDF2F2] hover:bg-[#FBE4E4] text-[#B91C1C] border border-[#F5C2C7] rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer"
        >
          <span>Open in Price Simulator</span>
          <ArrowUpRight className="w-3 h-3" />
        </button>
      </div>

      {/* Live Brand-Specific Executive Summary */}
      <div className="bg-white border border-gray-200 rounded-lg px-3.5 py-2.5 text-[11.5px] text-gray-800 leading-relaxed">
        <span className="font-bold text-[#111827]">
          {simResult.brandScopeLabel} Summary:
        </span>{' '}
        {simResult.changeType === 'packSize'
          ? `Downsizing ${simResult.brandScopeLabel} from ${simResult.basePackSizeLabel} to ${simResult.simPackSizeLabel} at ₹${simResult.newPrice}`
          : `Moving ${simResult.brandScopeLabel} ${simResult.basePackSizeLabel} from ₹${simResult.currentPrice} to ₹${simResult.newPrice}`}{' '}
        in {filters.state} shifts Transactions{' '}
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

      {/* 1. High-Level KPI Summary (8 Ordered KPIs) */}
      <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
            1. High-Level KPI Summary ({simResult.brandScopeLabel})
          </div>
          <span className="text-[10px] text-gray-400">
            {simResult.changeType === 'packSize'
              ? `${simResult.basePackSizeLabel} → ${simResult.simPackSizeLabel} @ ₹${simResult.newPrice}`
              : `${simResult.basePackSizeLabel}: ₹${simResult.currentPrice} → ₹${simResult.newPrice}`}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {kpis.map((kpi) => (
            <div
              key={kpi.label}
              className="bg-[#FAFAFB] border border-gray-200 rounded-lg px-2.5 py-2 flex flex-col justify-between"
            >
              <div>
                <div className="text-[10px] font-semibold text-gray-600">
                  {kpi.label}
                </div>
                <div
                  className={`text-[16px] font-bold tabular-nums leading-tight mt-0.5 ${toneClass(
                    kpi.toneVal
                  )}`}
                >
                  {kpi.primary}
                </div>
                <div className="text-[10px] text-gray-600 tabular-nums">
                  {kpi.delta}
                </div>
              </div>
              <div className="mt-1.5 pt-1 border-t border-gray-200/80 text-[9.5px] flex justify-between text-gray-500 tabular-nums">
                <span>Base {kpi.base}</span>
                <span className="font-semibold text-gray-800">
                  Sim {kpi.sim}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Base vs Simulated Scenario (Bar Chart Only — All 8 KPIs) */}
      <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-2">
        <div>
          <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
            2. Base vs Simulated Scenario
          </div>
          <p className="text-[10.5px] text-gray-500">
            All 8 KPIs with % / pts change and absolute change ({simResult.brandScopeLabel})
          </p>
        </div>
        <BaseVsSimulatedChart sim={simResult} />
      </div>

      {/* 3. Where does the extra/lost volume come from? */}
      <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-3">
        <div>
          <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
            3. {simResult.volumeSourceTitle}
          </div>
          <p className="text-[10.5px] text-gray-500">
            {simResult.volumeSourceSubtitle}
          </p>
        </div>
        <VolumeSourcingBarChart
          sections={simResult.volumeSourcingSections}
          isLoss={isVolumeLoss}
        />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 pt-2 border-t border-gray-100">
          {simResult.volumeSourcingSections.map((sec) => {
            const signPrefix =
              simResult.transactionDelta === 0
                ? ''
                : isVolumeLoss
                  ? '-'
                  : '+';
            return (
              <div
                key={sec.key}
                className="bg-[#FAFAFB] border border-gray-200 rounded-lg overflow-hidden"
              >
                <div className="px-2.5 py-1.5 bg-white border-b border-gray-200 flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#111827]">
                  <span className="truncate">{sec.title}</span>
                  <span className="tabular-nums shrink-0">{sec.pct}%</span>
                </div>
                <table className="w-full text-left border-collapse text-[10px] tabular-nums">
                  <tbody>
                    {sec.skus.map((item) => (
                      <tr
                        key={item.skuName}
                        className="border-b last:border-b-0 border-gray-100"
                      >
                        <td className="py-1 px-2.5 font-medium text-gray-800 truncate max-w-[140px]">
                          {item.skuName}
                        </td>
                        <td className="py-1 px-1.5 text-right font-semibold text-gray-700">
                          {item.pct}%
                        </td>
                        <td className="py-1 px-2 text-right text-gray-600 whitespace-nowrap">
                          {signPrefix}
                          {formatCompactNumber(item.volumeUc)} UC
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Value Chain Summary */}
      <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-2">
        <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
          4. Value Chain Summary
        </div>
        <div className="overflow-x-auto border border-gray-200 rounded-lg">
          <table className="w-full text-left border-collapse text-[10.5px] tabular-nums">
            <thead>
              <tr className="bg-[#111827] text-white">
                <th className="py-1.5 px-2.5 font-semibold">Value Chain</th>
                <th className="py-1.5 px-2 font-semibold">Entity</th>
                <th className="py-1.5 px-2 text-right font-semibold bg-[#B91C1C]">
                  Base
                </th>
                <th className="py-1.5 px-2 text-right font-semibold bg-[#DC2626]">
                  Simulated
                </th>
                <th className="py-1.5 px-2 text-right font-semibold">
                  Abs Change
                </th>
                <th className="py-1.5 px-2.5 text-right font-semibold">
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
                    <td className="py-1 px-2.5 whitespace-nowrap">
                      {row.label}
                    </td>
                    <td
                      className={`py-1 px-2 text-[9.5px] whitespace-nowrap ${
                        isBlue ? 'text-sky-100' : 'text-gray-500'
                      }`}
                    >
                      {row.entity}
                    </td>
                    <td className="py-1 px-2 text-right">{row.baseValue}</td>
                    <td className="py-1 px-2 text-right">{row.simValue}</td>
                    <td className={`py-1 px-2 text-right font-semibold ${changeColor}`}>
                      {row.absChange}
                    </td>
                    <td className={`py-1 px-2.5 text-right font-semibold ${changeColor}`}>
                      {row.pctChange}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* 5. Simulation Insights & Recommended Actions */}
      <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-2">
        <div className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
          5. Simulation Insights &amp; Recommended Actions
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                className="bg-[#FAFAFB] border border-gray-200 rounded-lg p-2.5 space-y-1"
              >
                <span
                  className={`inline-block px-2 py-0.5 rounded border text-[9px] font-bold tracking-wide ${badgeClass}`}
                >
                  {ins.category}
                </span>
                <p className="text-[11px] text-gray-800 leading-snug">
                  {ins.summary}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
