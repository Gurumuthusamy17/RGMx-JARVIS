import React, { useState } from 'react';
import {
  SimulationResult,
  VolumeSourcingSection,
} from '../types/rgm';
import {
  formatCompactCurrency,
  formatCompactNumber,
} from '../utils/formatters';

interface BaseVsSimulatedChartProps {
  sim: SimulationResult;
}

export const BaseVsSimulatedChart: React.FC<BaseVsSimulatedChartProps> = ({
  sim,
}) => {
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  const fmtSignPct = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
  const fmtSignPts = (n: number) => `${n > 0 ? '+' : ''}${n.toFixed(1)} pts`;

  const lyBottlerGmPct =
    sim.lyNsvInr > 0
      ? Number(((sim.lyBottlerGpInr / sim.lyNsvInr) * 100).toFixed(1))
      : sim.baseBottlerGmPct;
  const lySystemGmPct =
    sim.lyNsvInr > 0
      ? Number(((sim.lySystemGpInr / sim.lyNsvInr) * 100).toFixed(1))
      : sim.baseSystemGmPct;

  const groups = [
    {
      key: 'Transactions',
      label: 'Transactions',
      base: sim.baseTransactions,
      simVal: sim.simTransactions,
      ly: sim.lyTransactions,
      baseText: formatCompactNumber(sim.baseTransactions),
      simText: formatCompactNumber(sim.simTransactions),
      lyText: formatCompactNumber(sim.lyTransactions),
      primaryChangeText: fmtSignPct(sim.transactionImpactPct),
      absChangeText: `${formatCompactNumber(sim.transactionDelta, true)} txns`,
      toneVal: sim.transactionImpactPct,
    },
    {
      key: 'Volume (UC)',
      label: 'Volume (UC)',
      base: sim.baseVolumeUc,
      simVal: sim.simVolumeUc,
      ly: sim.lyVolumeUc,
      baseText: formatCompactNumber(sim.baseVolumeUc),
      simText: formatCompactNumber(sim.simVolumeUc),
      lyText: formatCompactNumber(sim.lyVolumeUc),
      primaryChangeText: fmtSignPct(sim.volumeUcImpactPct),
      absChangeText: `${formatCompactNumber(sim.volumeUcDelta, true)} UC`,
      toneVal: sim.volumeUcImpactPct,
    },
    {
      key: 'GSV',
      label: 'GSV',
      base: sim.baseGsvInr,
      simVal: sim.simGsvInr,
      ly: sim.lyGsvInr,
      baseText: formatCompactCurrency(sim.baseGsvInr),
      simText: formatCompactCurrency(sim.simGsvInr),
      lyText: formatCompactCurrency(sim.lyGsvInr),
      primaryChangeText: fmtSignPct(sim.gsvImpactPct),
      absChangeText: formatCompactCurrency(sim.gsvDeltaInr, true),
      toneVal: sim.gsvImpactPct,
    },
    {
      key: 'NSV',
      label: 'NSV',
      base: sim.baseNsvInr,
      simVal: sim.simNsvInr,
      ly: sim.lyNsvInr,
      baseText: formatCompactCurrency(sim.baseNsvInr),
      simText: formatCompactCurrency(sim.simNsvInr),
      lyText: formatCompactCurrency(sim.lyNsvInr),
      primaryChangeText: fmtSignPct(sim.nsvImpactPct),
      absChangeText: formatCompactCurrency(sim.nsvDeltaInr, true),
      toneVal: sim.nsvImpactPct,
    },
    {
      key: 'Bottler GP',
      label: 'Bottler GP',
      base: sim.baseBottlerGpInr,
      simVal: sim.simBottlerGpInr,
      ly: sim.lyBottlerGpInr,
      baseText: formatCompactCurrency(sim.baseBottlerGpInr),
      simText: formatCompactCurrency(sim.simBottlerGpInr),
      lyText: formatCompactCurrency(sim.lyBottlerGpInr),
      primaryChangeText: fmtSignPct(sim.bottlerGpImpactPct),
      absChangeText: formatCompactCurrency(sim.bottlerGpDeltaInr, true),
      toneVal: sim.bottlerGpImpactPct,
    },
    {
      key: 'Bottler GM%',
      label: 'Bottler GM%',
      base: sim.baseBottlerGmPct,
      simVal: sim.simBottlerGmPct,
      ly: lyBottlerGmPct,
      baseText: `${sim.baseBottlerGmPct.toFixed(1)}%`,
      simText: `${sim.simBottlerGmPct.toFixed(1)}%`,
      lyText: `${lyBottlerGmPct.toFixed(1)}%`,
      primaryChangeText: fmtSignPts(sim.bottlerGmImpactPts),
      absChangeText: `${sim.baseBottlerGmPct.toFixed(1)}% → ${sim.simBottlerGmPct.toFixed(1)}%`,
      toneVal: sim.bottlerGmImpactPts,
    },
    {
      key: 'System GP',
      label: 'System GP',
      base: sim.baseSystemGpInr,
      simVal: sim.simSystemGpInr,
      ly: sim.lySystemGpInr,
      baseText: formatCompactCurrency(sim.baseSystemGpInr),
      simText: formatCompactCurrency(sim.simSystemGpInr),
      lyText: formatCompactCurrency(sim.lySystemGpInr),
      primaryChangeText: fmtSignPct(sim.systemGpImpactPct),
      absChangeText: formatCompactCurrency(sim.systemGpDeltaInr, true),
      toneVal: sim.systemGpImpactPct,
    },
    {
      key: 'System GM%',
      label: 'System GM%',
      base: sim.baseSystemGmPct,
      simVal: sim.simSystemGmPct,
      ly: lySystemGmPct,
      baseText: `${sim.baseSystemGmPct.toFixed(1)}%`,
      simText: `${sim.simSystemGmPct.toFixed(1)}%`,
      lyText: `${lySystemGmPct.toFixed(1)}%`,
      primaryChangeText: fmtSignPts(sim.systemGmImpactPts),
      absChangeText: `${sim.baseSystemGmPct.toFixed(1)}% → ${sim.simSystemGmPct.toFixed(1)}%`,
      toneVal: sim.systemGmImpactPts,
    },
  ];

  const maxBarH = 82;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-4 text-[10.5px] text-gray-500 mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#9CA3AF] inline-block" />
          Base ({sim.basePackSizeLabel} @ ₹{sim.currentPrice})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E11923] inline-block" />
          Simulated ({sim.simPackSizeLabel} @ ₹{sim.newPrice})
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-gray-500 inline-block" />
          Last year actual (ref.)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
        {groups.map((g) => {
          const localMax = Math.max(g.base, g.simVal, g.ly, 1) * 1.15;
          const baseH = Math.max(12, Math.round((g.base / localMax) * maxBarH));
          const simH = Math.max(12, Math.round((g.simVal / localMax) * maxBarH));
          const lyBottom = Math.min(maxBarH, Math.max(6, Math.round((g.ly / localMax) * maxBarH)));
          const deltaColor =
            g.toneVal > 0
              ? 'text-[#15803D]'
              : g.toneVal < 0
                ? 'text-[#DC2626]'
                : 'text-gray-600';

          return (
            <div
              key={g.key}
              onMouseEnter={() => setHoveredGroup(g.key)}
              onMouseLeave={() => setHoveredGroup(null)}
              className="relative bg-[#FAFAFB] border border-gray-200/80 rounded-lg px-3 py-2.5 flex flex-col justify-between cursor-default"
            >
              {hoveredGroup === g.key && (
                <div className="absolute -top-11 left-1/2 -translate-x-1/2 z-20 bg-[#1E1E22] text-white text-[10px] rounded-md px-2.5 py-1.5 shadow-md whitespace-nowrap pointer-events-none">
                  <div>
                    Base: <span className="font-semibold">{g.baseText}</span> · Sim:{' '}
                    <span className="font-semibold">{g.simText}</span>
                  </div>
                  <div className="text-neutral-300">LY actual: {g.lyText}</div>
                </div>
              )}

              {/* Card Header with Metric & LY actual */}
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold text-gray-800 truncate">
                  {g.label}
                </span>
                <span className="text-[9.5px] text-gray-500 tabular-nums whitespace-nowrap">
                  LY: {g.lyText}
                </span>
              </div>

              {/* Plot Area with generous headroom and wide separation */}
              <div
                className="relative flex items-end justify-center gap-6 w-full px-6 border-b border-gray-200 pb-0.5"
                style={{ height: `${maxBarH + 34}px` }}
              >
                {/* LY dashed reference line tucked in left gutter */}
                <div
                  className="absolute left-0 right-0 border-t border-dashed border-gray-300 pointer-events-none z-0"
                  style={{ bottom: `${lyBottom}px` }}
                >
                  <span className="absolute left-1 -top-3 text-[8px] font-semibold text-gray-400 bg-[#FAFAFB] px-0.5 leading-none">
                    LY
                  </span>
                </div>

                {/* Base Bar */}
                <div className="relative z-10 flex flex-col items-center min-w-[54px]">
                  <span className="text-[10px] font-medium text-gray-700 tabular-nums mb-1 whitespace-nowrap bg-[#FAFAFB]/95 px-1 rounded leading-tight">
                    {g.baseText}
                  </span>
                  <div
                    className="w-8 bg-[#9CA3AF] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${baseH}px` }}
                  />
                </div>

                {/* Simulated Bar */}
                <div className="relative z-10 flex flex-col items-center min-w-[54px]">
                  <span className="text-[10px] font-bold text-gray-900 tabular-nums mb-1 whitespace-nowrap bg-[#FAFAFB]/95 px-1 rounded leading-tight">
                    {g.simText}
                  </span>
                  <div
                    className="w-8 bg-[#E11923] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${simH}px` }}
                  />
                </div>
              </div>

              {/* Change Summary Beneath */}
              <div className="pt-2 text-center w-full tabular-nums">
                <div className={`text-[11.5px] font-bold leading-tight ${deltaColor}`}>
                  {g.primaryChangeText}
                </div>
                <div className="text-[10px] text-gray-500 mt-0.5 truncate">
                  {g.absChangeText}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface VolumeSourcingBarChartProps {
  sections: VolumeSourcingSection[];
  isLoss: boolean;
}

export const VolumeSourcingBarChart: React.FC<VolumeSourcingBarChartProps> = ({
  sections,
  isLoss,
}) => {
  const totalPct = sections.reduce((sum, s) => sum + s.pct, 0);
  const totalTxns = sections.reduce((sum, s) => sum + s.transactions, 0);
  const totalUc = sections.reduce((sum, s) => sum + s.volumeUc, 0);
  const signPrefix = totalTxns === 0 ? '' : isLoss ? '-' : '+';

  return (
    <div className="space-y-3">
      {/* 100% Proportional Stacked Overview + Total */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-gray-500 mb-1.5">
          <div className="flex flex-wrap items-center gap-3">
            {sections.map((sec) => {
              const dotColor =
                sec.tone === 'own'
                  ? 'bg-[#E11923]'
                  : sec.tone === 'competitor'
                    ? 'bg-[#1F242D]'
                    : 'bg-[#6B7280]';
              return (
                <span key={sec.key} className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-[2px] inline-block ${dotColor}`}
                  />
                  <span>{sec.title}</span>
                </span>
              );
            })}
          </div>
          <span className="font-semibold text-gray-800 tabular-nums">
            Total: {totalPct}% ({signPrefix}
            {formatCompactNumber(totalTxns)} txns · {signPrefix}
            {formatCompactNumber(totalUc)} UC)
          </span>
        </div>

        {/* 100% Stacked Composite Bar */}
        <div className="w-full h-7 rounded-md overflow-hidden flex border border-gray-200 bg-gray-100">
          {sections.map((sec) => {
            const bgColor =
              sec.tone === 'own'
                ? 'bg-[#E11923]'
                : sec.tone === 'competitor'
                  ? 'bg-[#1F242D]'
                  : 'bg-[#6B7280]';
            return (
              <div
                key={`stack-${sec.key}`}
                style={{ width: `${sec.pct}%` }}
                className={`${bgColor} h-full flex items-center justify-center text-white text-[10.5px] font-bold tabular-nums border-r last:border-r-0 border-white/30 transition-all duration-300`}
                title={`${sec.title}: ${sec.pct}%`}
              >
                {sec.pct >= 8 ? `${sec.pct}%` : ''}
              </div>
            );
          })}
        </div>
      </div>

      {/* Individual 100%-scaled Horizontal Bars: % inside bar, Metric + absolute value outside */}
      <div className="space-y-2 pt-1">
        {sections.map((sec) => {
          const barColor =
            sec.tone === 'own'
              ? 'bg-[#E11923]'
              : sec.tone === 'competitor'
                ? 'bg-[#1F242D]'
                : 'bg-[#6B7280]';

          return (
            <div key={sec.key} className="space-y-1">
              <div className="w-full bg-gray-100 rounded-md h-8 flex items-center overflow-hidden border border-gray-200/80">
                <div
                  className={`${barColor} h-full flex items-center justify-center text-white text-[11.5px] font-bold tabular-nums shrink-0 transition-all duration-300 px-2`}
                  style={{
                    width: `${sec.pct}%`,
                    minWidth: '46px',
                  }}
                >
                  {sec.pct}%
                </div>
                <div className="px-3 flex items-center justify-between gap-2 flex-1 min-w-0 text-[11px]">
                  <span className="font-semibold text-gray-800 truncate">
                    {sec.title}
                  </span>
                  <span className="font-bold text-gray-900 tabular-nums whitespace-nowrap shrink-0">
                    {signPrefix}
                    {formatCompactNumber(sec.transactions)} txns · {signPrefix}
                    {formatCompactNumber(sec.volumeUc)} UC
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {/* 0-100% Scale Reference */}
        <div className="flex justify-between text-[9.5px] text-gray-400 tabular-nums pt-0.5 px-0.5">
          <span>0%</span>
          <span>25%</span>
          <span>50%</span>
          <span>75%</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
};
