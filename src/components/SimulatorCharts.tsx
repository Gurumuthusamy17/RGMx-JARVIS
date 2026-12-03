import React, { useState } from 'react';
import { SimulationResult, WaterfallStep } from '../types/rgm';

interface BaseVsSimulatedChartProps {
  sim: SimulationResult;
}

export const BaseVsSimulatedChart: React.FC<BaseVsSimulatedChartProps> = ({
  sim,
}) => {
  const [hoveredGroup, setHoveredGroup] = useState<string | null>(null);

  const groups = [
    {
      key: 'Volume',
      label: 'Volume',
      base: sim.baseVolumeLakh,
      simVal: sim.simVolumeLakh,
      ly: sim.lyVolumeLakh,
      baseText: `${sim.baseVolumeLakh.toFixed(1)} lakh`,
      simText: `${sim.simVolumeLakh.toFixed(1)} lakh`,
      lyText: `${sim.lyVolumeLakh.toFixed(1)} lakh`,
      deltaPct: sim.volumeImpactPct,
      unit: 'lakh bottles',
    },
    {
      key: 'NSV',
      label: 'NSV',
      base: sim.baseNsvLakh,
      simVal: sim.simNsvLakh,
      ly: sim.lyNsvLakh,
      baseText: `₹${sim.baseNsvLakh.toFixed(1)} lakh`,
      simText: `₹${sim.simNsvLakh.toFixed(1)} lakh`,
      lyText: `₹${sim.lyNsvLakh.toFixed(1)} lakh`,
      deltaPct: sim.nsvImpactPct,
      unit: '₹ lakh',
    },
    {
      key: 'GP',
      label: 'Gross profit*',
      base: sim.baseGpLakh,
      simVal: sim.simGpLakh,
      ly: sim.lyGpLakh,
      baseText: `₹${sim.baseGpLakh.toFixed(1)} lakh`,
      simText: `₹${sim.simGpLakh.toFixed(1)} lakh`,
      lyText: `₹${sim.lyGpLakh.toFixed(1)} lakh`,
      deltaPct: sim.gpImpactPct,
      unit: '₹ lakh',
    },
  ];

  const maxBarH = 92;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center gap-4 text-[10.5px] text-gray-500 mb-4">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#9CA3AF] inline-block" />
          Base Scenario (model, today&apos;s price)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E11923] inline-block" />
          Simulated Scenario (model, new price)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t border-dashed border-gray-500 inline-block" />
          Last year actual (reference only)
        </span>
      </div>

      <div className="grid grid-cols-3 gap-4 items-end pt-4 pb-1 px-2 border-b border-gray-200">
        {groups.map((g) => {
          const localMax = Math.max(g.base, g.simVal, g.ly, 0.1) * 1.12;
          const baseH = Math.max(8, (g.base / localMax) * maxBarH);
          const simH = Math.max(8, (g.simVal / localMax) * maxBarH);
          const lyBottom = (g.ly / localMax) * maxBarH;
          const deltaPositive = g.deltaPct >= 0;

          return (
            <div
              key={g.key}
              onMouseEnter={() => setHoveredGroup(g.key)}
              onMouseLeave={() => setHoveredGroup(null)}
              className="relative flex flex-col items-center cursor-default"
            >
              {hoveredGroup === g.key && (
                <div className="absolute -top-11 z-10 bg-[#1E1E22] text-white text-[10px] rounded-md px-2.5 py-1.5 shadow-md whitespace-nowrap pointer-events-none">
                  <div>
                    Base: <span className="font-semibold">{g.baseText}</span> · Sim:{' '}
                    <span className="font-semibold">{g.simText}</span>
                  </div>
                  <div className="text-neutral-300">LY actual: {g.lyText}</div>
                </div>
              )}

              <div
                className="relative flex items-end justify-center gap-2.5 w-full"
                style={{ height: `${maxBarH + 22}px` }}
              >
                {/* LY dashed reference line */}
                <div
                  className="absolute left-2 right-2 border-t border-dashed border-gray-500/80 pointer-events-none z-10 flex items-center"
                  style={{ bottom: `${lyBottom}px` }}
                >
                  <span className="text-[8.5px] font-medium text-gray-500 -translate-y-2.5 -translate-x-1 bg-white/80 px-0.5">
                    LY
                  </span>
                </div>

                {/* Base Bar */}
                <div className="flex flex-col items-center">
                  <span className="text-[9.5px] text-gray-600 tabular-nums mb-1 whitespace-nowrap">
                    {g.baseText}
                  </span>
                  <div
                    className="w-8 sm:w-9 bg-[#9CA3AF] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${baseH}px` }}
                  />
                </div>

                {/* Simulated Bar */}
                <div className="flex flex-col items-center">
                  <span className="text-[9.5px] font-semibold text-gray-900 tabular-nums mb-1 whitespace-nowrap">
                    {g.simText}
                  </span>
                  <div
                    className="w-8 sm:w-9 bg-[#E11923] rounded-t-[3px] transition-all duration-300"
                    style={{ height: `${simH}px` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Labels beneath baseline */}
      <div className="grid grid-cols-3 gap-4 pt-2 px-2 text-center">
        {groups.map((g) => {
          const deltaPositive = g.deltaPct >= 0;
          return (
            <div key={`lbl-${g.key}`}>
              <div className="text-[11px] font-medium text-gray-800">
                {g.label}
              </div>
              <div
                className={`text-[10.5px] font-semibold tabular-nums ${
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

  // Compute running cumulative start/end for each bar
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
    const end = Number((running + step.value).toFixed(1));
    running = end;
    return {
      ...step,
      start,
      end,
      low: Math.min(start, end),
      high: Math.max(start, end),
    };
  });

  const maxDataVal = Math.max(...computed.map((c) => c.high), 10);
  const yMax = Math.ceil((maxDataVal * 1.12) * 10) / 10;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) =>
    Number((yMax * f).toFixed(1))
  );

  const svgW = 420;
  const svgH = 195;
  const padL = 54;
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
        {ticks.map((t) => {
          const y = yScale(t);
          return (
            <g key={t}>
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
                ₹{t.toFixed(1)} lakh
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
              ? `₹${item.value.toFixed(1)} lakh`
              : item.value >= 0
                ? `+₹${item.value.toFixed(1)} lakh`
                : `-₹${Math.abs(item.value).toFixed(1)} lakh`;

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

interface PriceCurveChartProps {
  sim: SimulationResult;
}

export const PriceCurveChart: React.FC<PriceCurveChartProps> = ({ sim }) => {
  const [hoveredPrice, setHoveredPrice] = useState<number | null>(null);

  const pts = sim.curvePoints;
  const minP = pts[0].price;
  const maxP = pts[pts.length - 1].price;

  const allVals = pts.flatMap((p) => [p.volumePct, p.nsvPct, p.gpPct]);
  const rawMin = Math.min(...allVals, -20);
  const rawMax = Math.max(...allVals, 20);
  const yMin = Math.floor(rawMin / 10) * 10 - 6;
  const yMax = Math.ceil(rawMax / 10) * 10 + 6;

  const yTicks = [
    Math.round(yMax),
    Math.round(yMax / 2),
    0,
    Math.round(yMin / 2),
    Math.round(yMin),
  ];

  const svgW = 860;
  const svgH = 225;
  const padL = 48;
  const padR = 26;
  const padT = 26;
  const padB = 28;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const xScale = (price: number) =>
    maxP === minP ? padL + chartW / 2 : padL + ((price - minP) / (maxP - minP)) * chartW;
  const yScale = (val: number) =>
    padT + chartH - ((val - yMin) / (yMax - yMin)) * chartH;

  const buildPath = (getter: (p: typeof pts[0]) => number) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.price)} ${yScale(getter(p))}`)
      .join(' ');

  const volPath = buildPath((p) => p.volumePct);
  const nsvPath = buildPath((p) => p.nsvPct);
  const gpPath = buildPath((p) => p.gpPct);

  const nsvBestPt = pts.find((p) => p.price === sim.nsvBestPrice);
  const gpBestPt = pts.find((p) => p.price === sim.gpBestPrice);
  const activePt = pts.find((p) => p.price === sim.newPrice);
  const hoveredPt = pts.find((p) => p.price === hoveredPrice);

  const diamondPoints = (cx: number, cy: number, r = 5) =>
    `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;

  return (
    <div className="relative">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-5 text-[11px] text-gray-600 mb-3">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1F242D] inline-block" />
          Volume
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#D97706] inline-block" />
          NSV
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-[2px] bg-[#DC2626] inline-block" />
          Gross profit
        </span>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-auto overflow-visible select-none"
        >
          {/* Y gridlines */}
          {yTicks.map((t, i) => {
            const y = yScale(t);
            const isZero = t === 0;
            return (
              <g key={`${t}-${i}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={svgW - padR}
                  y2={y}
                  stroke={isZero ? '#D1D5DB' : '#F3F4F6'}
                  strokeWidth={isZero ? '1.2' : '1'}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-gray-400 text-[10px] tabular-nums"
                >
                  {t}%
                </text>
              </g>
            );
          })}

          {/* Today vertical dashed line */}
          <line
            x1={xScale(sim.currentPrice)}
            y1={padT - 8}
            x2={xScale(sim.currentPrice)}
            y2={svgH - padB}
            stroke="#9CA3AF"
            strokeDasharray="3 3"
            strokeWidth="1.2"
          />
          <text
            x={xScale(sim.currentPrice) + 5}
            y={padT + 2}
            className="fill-gray-500 text-[10px] font-medium"
          >
            today
          </text>

          {/* Lines */}
          <path d={volPath} fill="none" stroke="#1F242D" strokeWidth="2" />
          <path d={nsvPath} fill="none" stroke="#D97706" strokeWidth="2" />
          <path d={gpPath} fill="none" stroke="#DC2626" strokeWidth="2" />

          {/* NSV-best diamond */}
          {nsvBestPt && (
            <g>
              <polygon
                points={diamondPoints(
                  xScale(nsvBestPt.price),
                  yScale(nsvBestPt.nsvPct),
                  5.5
                )}
                fill="#D97706"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <text
                x={xScale(nsvBestPt.price)}
                y={yScale(nsvBestPt.nsvPct) - 10}
                textAnchor="middle"
                className="fill-[#B45309] text-[10px] font-bold"
              >
                NSV-best ₹{nsvBestPt.price}
              </text>
            </g>
          )}

          {/* GP-best diamond */}
          {gpBestPt && (
            <g>
              <polygon
                points={diamondPoints(
                  xScale(gpBestPt.price),
                  yScale(gpBestPt.gpPct),
                  5.5
                )}
                fill="#DC2626"
                stroke="#FFFFFF"
                strokeWidth="1.2"
              />
              <text
                x={xScale(gpBestPt.price)}
                y={yScale(gpBestPt.gpPct) - 10}
                textAnchor="middle"
                className="fill-[#B91C1C] text-[10px] font-bold"
              >
                GP-best ₹{gpBestPt.price}
              </text>
            </g>
          )}

          {/* Active scenario red dots */}
          {activePt && (
            <g>
              <circle
                cx={xScale(activePt.price)}
                cy={yScale(activePt.volumePct)}
                r={4.2}
                fill="#E11923"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={xScale(activePt.price)}
                cy={yScale(activePt.nsvPct)}
                r={4.2}
                fill="#E11923"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <circle
                cx={xScale(activePt.price)}
                cy={yScale(activePt.gpPct)}
                r={4.2}
                fill="#E11923"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
            </g>
          )}

          {/* X-axis price ticks + clickable invisible hit zones */}
          {pts.map((p) => {
            const x = xScale(p.price);
            const isSelected = p.price === sim.newPrice;
            return (
              <g
                key={p.price}
                onMouseEnter={() => setHoveredPrice(p.price)}
                onMouseLeave={() => setHoveredPrice(null)}
                className="cursor-default"
              >
                <rect
                  x={x - 22}
                  y={padT}
                  width={44}
                  height={chartH + 22}
                  fill="transparent"
                />
                {hoveredPrice === p.price && (
                  <line
                    x1={x}
                    y1={padT}
                    x2={x}
                    y2={svgH - padB}
                    stroke="#E5E7EB"
                    strokeWidth="1"
                  />
                )}
                <text
                  x={x}
                  y={svgH - 8}
                  textAnchor="middle"
                  className={`text-[10px] tabular-nums ${
                    isSelected
                      ? 'fill-[#E11923] font-bold'
                      : 'fill-gray-500 font-medium'
                  }`}
                >
                  ₹{p.price}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredPt && (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-3 bg-[#1E1E22] text-white rounded-lg px-3.5 py-2 text-[11px]">
            <span className="font-semibold">
              Price point: ₹{hoveredPt.price}{' '}
              {hoveredPt.price === sim.currentPrice ? '(Today)' : ''}
            </span>
            <div className="flex items-center gap-4 tabular-nums">
              <span>
                Volume:{' '}
                <strong className="text-white">
                  {hoveredPt.volumePct > 0 ? '+' : ''}
                  {hoveredPt.volumePct}%
                </strong>
              </span>
              <span>
                NSV:{' '}
                <strong className="text-amber-300">
                  {hoveredPt.nsvPct > 0 ? '+' : ''}
                  {hoveredPt.nsvPct}%
                </strong>
              </span>
              <span>
                Gross profit:{' '}
                <strong className="text-rose-300">
                  {hoveredPt.gpPct > 0 ? '+' : ''}
                  {hoveredPt.gpPct}%
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
