import React, { useState } from 'react';
import {
  SimulationResult,
  VolumeSourcingSection,
  WaterfallStep,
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

  const groups = [
    {
      key: 'Volume UC',
      label: 'Volume UC',
      base: sim.baseVolumeUc,
      simVal: sim.simVolumeUc,
      ly: sim.lyVolumeUc,
      baseText: formatCompactNumber(sim.baseVolumeUc),
      simText: formatCompactNumber(sim.simVolumeUc),
      lyText: formatCompactNumber(sim.lyVolumeUc),
      deltaPct: sim.volumeUcImpactPct,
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
      deltaPct: sim.gsvImpactPct,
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
      deltaPct: sim.nsvImpactPct,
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
      deltaPct: sim.bottlerGpImpactPct,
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
      deltaPct: sim.systemGpImpactPct,
    },
  ];

  const maxBarH = 92;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-4 text-[10.5px] text-gray-500 mb-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#9CA3AF] inline-block" />
          Base Scenario (today&apos;s price)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E11923] inline-block" />
          Simulated Scenario (new price)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-gray-500 inline-block" />
          Last year actual (ref.)
        </span>
      </div>

      <div className="grid grid-cols-5 gap-2 items-end pt-4 pb-1 px-1 border-b border-gray-200">
        {groups.map((g) => {
          const localMax = Math.max(g.base, g.simVal, g.ly, 1) * 1.12;
          const baseH = Math.max(8, (g.base / localMax) * maxBarH);
          const simH = Math.max(8, (g.simVal / localMax) * maxBarH);
          const lyBottom = (g.ly / localMax) * maxBarH;

          return (
            <div
              key={g.key}
              onMouseEnter={() => setHoveredGroup(g.key)}
              onMouseLeave={() => setHoveredGroup(null)}
              className="relative flex flex-col items-center cursor-default"
            >
              {hoveredGroup === g.key && (
                <div className="absolute -top-11 z-20 bg-[#1E1E22] text-white text-[10px] rounded-md px-2.5 py-1.5 shadow-md whitespace-nowrap pointer-events-none">
                  <div>
                    Base: <span className="font-semibold">{g.baseText}</span> · Sim:{' '}
                    <span className="font-semibold">{g.simText}</span>
                  </div>
                  <div className="text-neutral-300">LY actual: {g.lyText}</div>
                </div>
              )}

              <div
                className="relative flex items-end justify-center gap-1.5 w-full"
                style={{ height: `${maxBarH + 22}px` }}
              >
                {/* LY dashed reference line */}
                <div
                  className="absolute left-1 right-1 border-t border-dashed border-gray-500/80 pointer-events-none z-10 flex items-center"
                  style={{ bottom: `${lyBottom}px` }}
                >
                  <span className="text-[8px] font-medium text-gray-500 -translate-y-2 bg-white/85 px-0.5">
                    LY
                  </span>
                </div>

                {/* Base Bar */}
                <div className="flex flex-col items-center">
                  <span className="text-[8.5px] text-gray-600 tabular-nums mb-1 whitespace-nowrap">
                    {g.baseText}
                  </span>
                  <div
                    className="w-5 sm:w-6 bg-[#9CA3AF] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${baseH}px` }}
                  />
                </div>

                {/* Simulated Bar */}
                <div className="flex flex-col items-center">
                  <span className="text-[8.5px] font-semibold text-gray-900 tabular-nums mb-1 whitespace-nowrap">
                    {g.simText}
                  </span>
                  <div
                    className="w-5 sm:w-6 bg-[#E11923] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${simH}px` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Labels beneath baseline */}
      <div className="grid grid-cols-5 gap-2 pt-2 px-1 text-center">
        {groups.map((g) => {
          const deltaPositive = g.deltaPct >= 0;
          return (
            <div key={`lbl-${g.key}`}>
              <div className="text-[10.5px] font-medium text-gray-800 truncate">
                {g.label}
              </div>
              <div
                className={`text-[10px] font-semibold tabular-nums ${
                  deltaPositive ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {g.deltaPct > 0 ? '+' : ''}
                {g.deltaPct.toFixed(1)}%
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface WaterfallProps {
  steps: WaterfallStep[];
}

export const GrossProfitWaterfallChart: React.FC<WaterfallProps> = ({
  steps,
}) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  let running = 0;
  const computed = steps.map((step) => {
    if (step.type === 'total') {
      running = step.value;
      return {
        ...step,
        start: 0,
        end: step.value,
        low: 0,
        high: step.value,
      };
    }
    const start = running;
    const end = running + step.value;
    running = end;
    return {
      ...step,
      start,
      end,
      low: Math.min(start, end),
      high: Math.max(start, end),
    };
  });

  const maxDataVal = Math.max(...computed.map((c) => c.high), 100_000);
  const yMax = maxDataVal * 1.14;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMax * f);

  const svgW = 430;
  const svgH = 200;
  const padL = 56;
  const padR = 14;
  const padT = 22;
  const padB = 34;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const yScale = (val: number) => padT + chartH - (val / yMax) * chartH;
  const slotW = chartW / computed.length;
  const barW = Math.min(44, slotW * 0.52);

  return (
    <div className="relative w-full">
      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible select-none"
      >
        {/* Horizontal Y gridlines */}
        {ticks.map((t, i) => {
          const y = yScale(t);
          return (
            <g key={i}>
              <line
                x1={padL}
                y1={y}
                x2={svgW - padR}
                y2={y}
                stroke="#F3F4F6"
                strokeWidth="1"
              />
              <text
                x={padL - 6}
                y={y + 3}
                textAnchor="end"
                className="fill-gray-400 text-[9px] tabular-nums"
              >
                {formatCompactCurrency(t)}
              </text>
            </g>
          );
        })}

        {/* Baseline */}
        <line
          x1={padL}
          y1={yScale(0)}
          x2={svgW - padR}
          y2={yScale(0)}
          stroke="#E5E7EB"
          strokeWidth="1"
        />

        {/* Connector lines & Bars */}
        {computed.map((item, idx) => {
          const cx = padL + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const yTop = yScale(item.high);
          const yBottom = yScale(item.low);
          const barH = Math.max(3, yBottom - yTop);

          const fill =
            item.type === 'total'
              ? '#1F242D'
              : item.type === 'negative'
                ? '#DC2626'
                : '#16A34A';

          const prev = idx > 0 ? computed[idx - 1] : null;
          const prevXRight =
            idx > 0 ? padL + (idx - 1) * slotW + slotW / 2 + barW / 2 : 0;
          const connectY = prev ? yScale(prev.end) : 0;

          const valLabel =
            item.type === 'total'
              ? formatCompactCurrency(item.value)
              : formatCompactCurrency(item.value, true);

          const words = item.label.split(' ');
          const line1 = words.slice(0, Math.ceil(words.length / 2)).join(' ');
          const line2 = words.slice(Math.ceil(words.length / 2)).join(' ');

          return (
            <g
              key={item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-default"
            >
              {prev && (
                <line
                  x1={prevXRight}
                  y1={connectY}
                  x2={x}
                  y2={connectY}
                  stroke="#D1D5DB"
                  strokeDasharray="2 2"
                  strokeWidth="1"
                />
              )}
              <rect
                x={x}
                y={yTop}
                width={barW}
                height={barH}
                rx={2}
                fill={fill}
                opacity={hoveredIdx === idx ? 0.85 : 1}
              />
              <text
                x={cx}
                y={yTop - 5}
                textAnchor="middle"
                className="fill-gray-800 text-[9.5px] font-semibold tabular-nums"
              >
                {valLabel}
              </text>
              <text
                x={cx}
                y={svgH - 18}
                textAnchor="middle"
                className="fill-gray-600 text-[9px]"
              >
                <tspan x={cx} dy="0">
                  {line1}
                </tspan>
                {line2 && (
                  <tspan x={cx} dy="10">
                    {line2}
                  </tspan>
                )}
              </text>
            </g>
          );
        })}
      </svg>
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
