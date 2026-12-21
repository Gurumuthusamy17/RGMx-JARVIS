import React, { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import {
  RoleOfPackDashboardData,
  RoleOfPackSectionData,
} from '../types/rgm';
import { ExecutiveSummarySection } from './ExecutiveSummarySection';

interface RoleOfPackDashboardProps {
  data: RoleOfPackDashboardData;
}

const MONTHS_SHORT = [
  'Jan-25',
  'Feb-25',
  'Mar-25',
  'Apr-25',
  'May-25',
  'Jun-25',
  'Jul-25',
  'Aug-25',
  'Sep-25',
  'Oct-25',
  'Nov-25',
];

const MONTHS_UPPER = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
];

const MAT_COLORS = ['#EA580C', '#4ADE80', '#67E8F9'];
const MAT_LABELS = ["MAT Aug'23", "MAT Aug'24", "MAT Aug'25"];

const PrimaryTxnLineChart: React.FC<{
  values: number[];
  matValues: number[];
  seriesLabel?: string;
}> = ({ values, matValues, seriesLabel }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const svgW = 500;
  const svgH = 140;
  const padL = 24;
  const padR = 24;
  const padT = 22;
  const padB = 24;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const minVal = Math.min(-28, ...values) - 5;
  const maxVal = Math.max(20, ...values) + 6;
  const yScale = (v: number) =>
    padT + ((maxVal - v) / (maxVal - minVal)) * chartH;
  const xPos = (i: number) =>
    padL + (i / Math.max(1, values.length - 1)) * chartW;

  const points = values.map((v, i) => ({ x: xPos(i), y: yScale(v), v }));
  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const zeroY = yScale(0);

  return (
    <div className="space-y-1.5">
      <div className="text-center text-[11px] font-semibold text-gray-800">
        Primary Txn Growth (Telangana)
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible select-none"
      >
        <line
          x1={padL - 8}
          y1={zeroY}
          x2={svgW - padR + 8}
          y2={zeroY}
          stroke="#E5E7EB"
          strokeDasharray="3 3"
          strokeWidth="1"
        />

        {seriesLabel && (
          <text
            x={xPos(2.2)}
            y={padT - 6}
            textAnchor="middle"
            className="fill-gray-500 text-[8.5px] italic"
          >
            {seriesLabel}
          </text>
        )}

        <path
          d={pathD}
          fill="none"
          stroke="#E11923"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((p, i) => {
          const isPositive = p.v >= 0;
          const labelY = isPositive ? p.y - 12 : p.y + 15;
          return (
            <g
              key={MONTHS_SHORT[i]}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-default"
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={hoveredIdx === i ? 4.2 : 2.8}
                fill={hoveredIdx === i ? '#E11923' : '#FFFFFF'}
                stroke="#E11923"
                strokeWidth="1.7"
              />
              <rect
                x={p.x - 13}
                y={labelY - 8.5}
                width={26}
                height={12}
                rx={2}
                fill="#FFFFFF"
                stroke="#D1D5DB"
                strokeWidth="0.7"
              />
              <text
                x={p.x}
                y={labelY}
                textAnchor="middle"
                className={`text-[8.5px] font-semibold tabular-nums ${
                  isPositive ? 'fill-[#15803D]' : 'fill-[#DC2626]'
                }`}
              >
                {p.v}%
              </text>
              <text
                x={p.x}
                y={svgH - 4}
                textAnchor="middle"
                className="fill-gray-600 text-[8px] tabular-nums"
              >
                {MONTHS_SHORT[i]}
              </text>
            </g>
          );
        })}
      </svg>

      <div className="overflow-x-auto border border-gray-300 rounded">
        <table className="w-full text-center border-collapse text-[9.5px] tabular-nums">
          <thead>
            <tr className="bg-[#111827] text-white">
              <th className="py-1 px-1.5 text-left font-bold whitespace-nowrap">
                12 MAT Txn Gr
              </th>
              {MONTHS_UPPER.map((m) => (
                <th key={m} className="py-1 px-1 font-semibold">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="bg-white">
              <td className="py-1 px-1.5 text-left font-semibold text-gray-800 whitespace-nowrap">
                TLG
              </td>
              {matValues.map((val, idx) => (
                <td
                  key={`mat-${idx}`}
                  className={`py-1 px-1 font-semibold border-l border-gray-200 ${
                    val > 0
                      ? 'text-[#15803D]'
                      : val < 0
                        ? 'text-[#DC2626]'
                        : 'text-gray-700'
                  }`}
                >
                  {val}%
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};

const SecondaryOutletLineChart: React.FC<{
  series2023: number[];
  series2024: number[];
  series2025: number[];
}> = ({ series2023, series2024, series2025 }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const svgW = 500;
  const svgH = 158;
  const padL = 22;
  const padR = 22;
  const padT = 18;
  const padB = 24;
  const chartW = svgW - padL - padR;
  const chartH = svgH - padT - padB;

  const allVals = [...series2023, ...series2024, ...series2025];
  const minVal = Math.max(0, Math.min(...allVals) - 20);
  const maxVal = Math.max(...allVals) + 22;
  const yScale = (v: number) =>
    padT + ((maxVal - v) / (maxVal - minVal)) * chartH;
  const xPos = (i: number) =>
    padL + (i / Math.max(1, MONTHS_SHORT.length - 1)) * chartW;

  const buildPath = (arr: number[]) =>
    arr
      .map(
        (v, i) =>
          `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yScale(v).toFixed(1)}`
      )
      .join(' ');

  return (
    <div className="space-y-1.5">
      <div className="text-center text-[11px] font-semibold text-gray-800">
        Secondary Outlet Billing (Telangana)
      </div>

      <svg
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="w-full h-auto overflow-visible select-none"
      >
        <line
          x1={padL - 6}
          y1={svgH - padB}
          x2={svgW - padR + 6}
          y2={svgH - padB}
          stroke="#E5E7EB"
          strokeWidth="1"
        />

        <path
          d={buildPath(series2023)}
          fill="none"
          stroke="#D1D5DB"
          strokeWidth="1.9"
        />
        <path
          d={buildPath(series2024)}
          fill="none"
          stroke="#6B7280"
          strokeWidth="1.9"
        />
        <path
          d={buildPath(series2025)}
          fill="none"
          stroke="#E11923"
          strokeWidth="2.2"
        />

        {MONTHS_SHORT.map((m, i) => {
          const x = xPos(i);
          const y23 = yScale(series2023[i]);
          const y24 = yScale(series2024[i]);
          const y25 = yScale(series2025[i]);

          return (
            <g
              key={m}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-default"
            >
              <circle cx={x} cy={y23} r={2} fill="#9CA3AF" />
              <circle cx={x} cy={y24} r={2} fill="#6B7280" />
              <circle cx={x} cy={y25} r={2.6} fill="#E11923" />

              <text
                x={x}
                y={y23 - 5}
                textAnchor="middle"
                className="fill-gray-600 text-[7.8px] font-medium tabular-nums"
              >
                {series2023[i]}K
              </text>
              <text
                x={x}
                y={y25 + 11}
                textAnchor="middle"
                className="fill-gray-900 text-[7.8px] font-semibold tabular-nums"
              >
                {series2025[i]}K
              </text>
              <text
                x={x}
                y={svgH - 4}
                textAnchor="middle"
                className="fill-gray-600 text-[8px] tabular-nums"
              >
                {m}
              </text>
            </g>
          );
        })}

        {hoveredIdx !== null && (
          <g
            transform={`translate(${Math.min(
              svgW - 140,
              Math.max(10, xPos(hoveredIdx) - 65)
            )}, 2)`}
          >
            <rect width={134} height={19} rx={4} fill="#1E1E22" />
            <text
              x={67}
              y={12.5}
              textAnchor="middle"
              className="fill-white text-[8.5px] tabular-nums"
            >
              {MONTHS_SHORT[hoveredIdx]}: 23:{series2023[hoveredIdx]}K · 24:
              {series2024[hoveredIdx]}K · 25:{series2025[hoveredIdx]}K
            </text>
          </g>
        )}
      </svg>

      <div className="flex items-center justify-center gap-4 text-[9.5px] text-gray-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-[#D1D5DB] inline-block" />
          2023
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-[#6B7280] inline-block" />
          2024
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-[#E11923] inline-block" />
          2025
        </span>
      </div>
    </div>
  );
};

const PackSectionBlock: React.FC<{ section: RoleOfPackSectionData }> = ({
  section,
}) => {
  const penFirst = section.hhpPenetrationPeriods[0]?.valuePct ?? 0;
  const penLast =
    section.hhpPenetrationPeriods[section.hhpPenetrationPeriods.length - 1]
      ?.valuePct ?? 0;
  const penDelta = penLast - penFirst;

  const freqVals = section.hhpFrequencyClusters[0]?.values ?? [0, 0, 0];
  const freqDelta = Number((freqVals[freqVals.length - 1] - freqVals[0]).toFixed(1));

  const maxPen = Math.max(
    22,
    ...section.hhpPenetrationPeriods.map((p) => p.valuePct)
  );
  const maxFreq = Math.max(4.0, ...freqVals);

  return (
    <div className="space-y-3.5">
      {/* 1. EXECUTIVE SUMMARY */}
      <ExecutiveSummarySection
        summary={section.executiveSummary}
        sectionNumber={1}
        compact
      />

      {/* 2. BUSINESS SUMMARY & KEY INSIGHTS */}
      {section.insightsSummary && section.insightsSummary.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-lg p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-[11.5px] font-bold uppercase tracking-wide text-[#111827]">
              2. Business Summary &amp; Key Insights ({section.packTypeLabel} · {section.sectionTitle})
            </h4>
            <span className="text-[10.5px] text-gray-500 font-medium">
              Telangana · 2023–2025
            </span>
          </div>

          <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg bg-[#FAFAFB]">
            {section.insightsSummary.map((item) => {
              const toneBadge =
                item.tone === 'positive' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#ECFDF3] text-[#15803D] border border-[#BBF7D0]">
                    <ArrowUpRight className="w-2.5 h-2.5" />
                    Positive
                  </span>
                ) : item.tone === 'negative' ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
                    <ArrowDownRight className="w-2.5 h-2.5" />
                    Negative
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-gray-100 text-gray-700 border border-gray-200">
                    <Minus className="w-2.5 h-2.5" />
                    Neutral
                  </span>
                );

              return (
                <div
                  key={item.title}
                  className="px-3 py-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold text-[#111827]">
                        {item.title}
                      </span>
                      {item.highlights && item.highlights.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {item.highlights.map((metric) => (
                            <span
                              key={metric}
                              className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-[9.5px] font-semibold text-gray-800 tabular-nums"
                            >
                              {metric}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    {toneBadge}
                  </div>
                  <p className="text-[11.5px] text-gray-700 leading-snug">
                    {item.detail}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION A: ROLE OF PACK */}
      <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-[#FDF2F2] text-[#B91C1C] border border-[#F5D0D0] text-[10px] font-bold uppercase tracking-wide">
              {section.packTypeLabel}
            </span>
            <h3 className="text-[14px] font-bold text-[#111827]">
              A. Role of Pack · {section.sectionTitle}
            </h3>
          </div>
          <span className="text-[11px] text-gray-500 font-medium">
            Telangana · Pack Performance
          </span>
        </div>

        {/* 5 Compact KPIs + Strategic Role & Occasions */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <div className="border border-gray-200 rounded-lg px-2.5 py-2 bg-[#FAFAFB]">
            <div className="text-[10px] font-medium text-gray-500">MRP</div>
            <div className="text-[14px] font-bold text-[#111827] tabular-nums mt-0.5">
              {section.mrpDisplay}
            </div>
          </div>
          <div className="border border-gray-200 rounded-lg px-2.5 py-2 bg-[#FAFAFB]">
            <div className="text-[10px] font-medium text-gray-500">
              Txn Share (chg)
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5 tabular-nums">
              <span className="text-[14px] font-bold text-[#111827]">
                {section.txnShareDisplay}
              </span>
              <span
                className={`text-[10.5px] font-semibold ${
                  section.txnShareChgPositive
                    ? 'text-[#15803D]'
                    : 'text-[#DC2626]'
                }`}
              >
                {section.txnShareChgDisplay}
              </span>
            </div>
          </div>
          <div className="border border-gray-200 rounded-lg px-2.5 py-2 bg-[#FAFAFB]">
            <div className="text-[10px] font-medium text-gray-500">Volume</div>
            <div className="text-[14px] font-bold text-[#111827] tabular-nums mt-0.5">
              {section.volumeDisplay}
            </div>
          </div>
          <div className="border border-gray-200 rounded-lg px-2.5 py-2 bg-[#FAFAFB]">
            <div className="text-[10px] font-medium text-gray-500">GP%</div>
            <div className="text-[14px] font-bold text-[#111827] tabular-nums mt-0.5">
              {section.gpPctDisplay}
            </div>
          </div>
          <div className="border border-gray-200 rounded-lg px-2.5 py-2 bg-[#FAFAFB]">
            <div className="text-[10px] font-medium text-gray-500">GP / PC</div>
            <div className="text-[14px] font-bold text-[#111827] tabular-nums mt-0.5">
              {section.gpPerPcDisplay}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px]">
          <div className="bg-[#FDF2F2]/60 border border-[#F5D0D0] rounded-lg px-3 py-2">
            <span className="font-semibold text-[#B91C1C]">Strategic Role: </span>
            <span className="text-gray-800">{section.roleDescription}</span>
          </div>
          <div className="bg-[#FAFAFB] border border-gray-200 rounded-lg px-3 py-2">
            <span className="font-semibold text-gray-700">
              Consumption Occasions:{' '}
            </span>
            <span className="text-gray-700">{section.roleOccasions}</span>
          </div>
        </div>
      </div>

      {/* SECTIONS B & C: HOUSEHOLD PENETRATION & PURCHASE FREQUENCY */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        {/* B. Household Penetration */}
        <div className="bg-white border border-gray-200 rounded-xl p-3.5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-[12.5px] font-bold text-[#111827]">
                B. Household Penetration (Telangana)
              </h4>
              <div className="text-[10.5px] text-gray-500">
                {section.hhpPenetrationTitle}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold tabular-nums border ${
                penDelta >= 0
                  ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
                  : 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
              }`}
            >
              {penDelta >= 0 ? '+' : ''}
              {penDelta} pt vs Aug&apos;23
            </span>
          </div>

          <div className="w-full max-w-[300px] mx-auto">
            <div className="grid grid-cols-3 gap-5 items-end h-[112px] border-b border-gray-200 pb-0.5 px-2">
              {section.hhpPenetrationPeriods.map((p, idx) => {
                const barH = Math.max(20, Math.round((p.valuePct / maxPen) * 84));
                return (
                  <div
                    key={p.periodLabel}
                    className="flex flex-col items-center justify-end h-full"
                  >
                    <span className="text-[10.5px] font-bold text-[#111827] tabular-nums mb-1">
                      {p.valuePct}%
                    </span>
                    <div
                      className="w-8 rounded-t-[2px]"
                      style={{
                        height: `${barH}px`,
                        backgroundColor: MAT_COLORS[idx % MAT_COLORS.length],
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-5 text-center pt-1.5 px-2">
              {section.hhpPenetrationPeriods.map((p) => (
                <div key={`pen-lbl-${p.periodLabel}`}>
                  <div className="text-[9.5px] font-semibold text-gray-800">
                    {p.periodLabel}
                  </div>
                  <div className="text-[9px] italic text-gray-500">
                    {p.priceTag}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* C. Purchase Frequency */}
        <div className="bg-white border border-gray-200 rounded-xl p-3.5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h4 className="text-[12.5px] font-bold text-[#111827]">
                C. Purchase Frequency (Telangana)
              </h4>
              <div className="text-[10.5px] text-gray-500">
                {section.hhpFrequencyTitle}
              </div>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold tabular-nums border ${
                freqDelta >= 0
                  ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
                  : 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
              }`}
            >
              {freqDelta >= 0 ? '+' : ''}
              {freqDelta.toFixed(1)} trips vs Aug&apos;23
            </span>
          </div>

          <div className="w-full max-w-[300px] mx-auto">
            <div className="grid grid-cols-3 gap-5 items-end h-[112px] border-b border-gray-200 pb-0.5 px-2">
              {freqVals.map((val, vIdx) => {
                const barH = Math.max(20, Math.round((val / maxFreq) * 84));
                return (
                  <div
                    key={`freq-${vIdx}`}
                    className="flex flex-col items-center justify-end h-full"
                  >
                    <span className="text-[10.5px] font-bold text-[#111827] tabular-nums mb-1">
                      {val.toFixed(1)}x
                    </span>
                    <div
                      className="w-8 rounded-t-[2px]"
                      style={{
                        height: `${barH}px`,
                        backgroundColor: MAT_COLORS[vIdx % MAT_COLORS.length],
                      }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-3 gap-5 text-center pt-1.5 px-2">
              {MAT_LABELS.map((lbl) => (
                <div key={`freq-mat-${lbl}`}>
                  <div className="text-[9.5px] font-semibold text-gray-800">
                    {lbl}
                  </div>
                  <div className="text-[9px] italic text-gray-500">
                    Telangana
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* SECTION D: PERFORMANCE TRENDS */}
      <div className="bg-white border border-gray-200 rounded-xl p-3.5 space-y-3.5">
        <div className="flex items-center justify-between pb-2 border-b border-gray-100">
          <h4 className="text-[12.5px] font-bold text-[#111827]">
            D. Performance Trends (Sales, Share &amp; Competitive Distribution)
          </h4>
          <span className="text-[10.5px] text-gray-500">
            Telangana Sparkling Portfolio
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <PrimaryTxnLineChart
              values={section.primaryTxnMonthly}
              matValues={section.primaryMatMonthly}
              seriesLabel={section.primaryTxnSeriesLabel}
            />
          </div>

          <div className="space-y-2 lg:border-l lg:border-gray-200 lg:pl-4">
            <SecondaryOutletLineChart
              series2023={section.secondaryBilling2023}
              series2024={section.secondaryBilling2024}
              series2025={section.secondaryBilling2025}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-3 border-t border-gray-100">
          {/* Market Share */}
          <div className="space-y-1.5">
            <div className="bg-[#E11923] text-white rounded px-2.5 py-1 text-center text-[11px] font-semibold">
              {section.marketShareBanner}
            </div>
            <div className="overflow-x-auto border border-gray-200 rounded">
              <table className="w-full text-center border-collapse text-[10.5px] tabular-nums">
                <thead>
                  <tr className="bg-[#111827] text-white">
                    <th className="py-1.5 px-2 font-semibold">Market</th>
                    <th className="py-1.5 px-2 font-semibold">YTD&apos;23 MS</th>
                    <th className="py-1.5 px-2 font-semibold">YTD&apos;24 MS</th>
                    <th className="py-1.5 px-2 font-semibold">YTD&apos;25 MS</th>
                  </tr>
                </thead>
                <tbody>
                  {section.marketShareRows.map((row) => (
                    <tr key={row.state} className="bg-[#FDF2F2]/60 font-semibold">
                      <td className="py-1.5 px-2 font-bold text-[#111827] whitespace-nowrap">
                        {row.state}
                      </td>
                      <td className="py-1.5 px-2 text-gray-800">
                        {row.ytd23ValMs}
                      </td>
                      <td
                        className={`py-1.5 px-2 ${
                          row.ytd24Tone === 'positive'
                            ? 'text-[#15803D] font-bold'
                            : row.ytd24Tone === 'negative'
                              ? 'text-[#DC2626] font-bold'
                              : 'text-gray-800'
                        }`}
                      >
                        {row.ytd24ValMs}
                      </td>
                      <td
                        className={`py-1.5 px-2 ${
                          row.ytd25Tone === 'positive'
                            ? 'text-[#15803D] font-bold'
                            : row.ytd25Tone === 'negative'
                              ? 'text-[#DC2626] font-bold'
                              : 'text-gray-800'
                        }`}
                      >
                        {row.ytd25ValMs}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Competitive Distribution */}
          <div className="space-y-1.5 lg:border-l lg:border-gray-200 lg:pl-4">
            <div className="bg-[#E11923] text-white rounded px-2.5 py-1 text-center text-[11px] font-semibold">
              {section.distributionBanner}
            </div>
            <div className="overflow-x-auto border border-gray-200 rounded">
              <table className="w-full text-center border-collapse text-[10.5px] tabular-nums">
                <thead>
                  <tr className="bg-[#111827] text-white">
                    <th className="py-1.5 px-1.5 font-semibold">Market</th>
                    <th className="py-1.5 px-1.5 font-semibold">CCI ND Δ</th>
                    <th className="py-1.5 px-1.5 font-semibold">CCI WD Δ</th>
                    <th className="py-1.5 px-1.5 font-semibold border-l border-white/25">
                      Gainer
                    </th>
                    <th className="py-1.5 px-1.5 font-semibold">ND Δ</th>
                    <th className="py-1.5 px-1.5 font-semibold">WD Δ</th>
                  </tr>
                </thead>
                <tbody>
                  {section.distributionRows.map((row) => {
                    const tone = (v?: number) =>
                      v === undefined
                        ? 'text-gray-800'
                        : v > 0
                          ? 'text-[#15803D] font-bold'
                          : v < 0
                            ? 'text-[#DC2626] font-bold'
                            : 'text-gray-800';
                    return (
                      <tr key={row.state} className="bg-[#FDF2F2]/60 font-semibold">
                        <td className="py-1.5 px-1.5 font-bold text-[#111827] whitespace-nowrap">
                          {row.state}
                        </td>
                        <td className={`py-1.5 px-1.5 ${tone(row.cciNdVal)}`}>
                          {row.cciNdDelta}
                        </td>
                        <td className={`py-1.5 px-1.5 ${tone(row.cciWdVal)}`}>
                          {row.cciWdDelta}
                        </td>
                        <td className="py-1.5 px-1.5 text-gray-800 border-l border-gray-200">
                          {row.compGainer}
                        </td>
                        <td className={`py-1.5 px-1.5 ${tone(row.compNdVal)}`}>
                          {row.compNdDelta}
                        </td>
                        <td className={`py-1.5 px-1.5 ${tone(row.compWdVal)}`}>
                          {row.compWdDelta}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const RoleOfPackDashboard: React.FC<RoleOfPackDashboardProps> = ({
  data,
}) => {
  const [selectedPack, setSelectedPack] = useState<'740ml' | '2.25l'>(
    data.defaultPackTab ?? '740ml'
  );

  useEffect(() => {
    if (data.defaultPackTab) {
      setSelectedPack(data.defaultPackTab);
    }
  }, [data.defaultPackTab]);

  const activeSection =
    data.sections.find((s) => s.id === selectedPack) ?? data.sections[0];

  return (
    <div className="space-y-3">
      {/* Compact OTG / Party Selection Mechanism */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-gray-200 rounded-xl px-3.5 py-2">
        <div className="text-[11.5px] font-semibold text-gray-700">
          Select Pack:
        </div>
        <div className="inline-flex items-center gap-1 p-0.5 bg-gray-100 rounded-lg">
          {[
            { id: '740ml' as const, label: 'OTG · 740ml (₹40)' },
            { id: '2.25l' as const, label: 'Party · 2.25L (₹100)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedPack(tab.id)}
              className={`px-3 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                selectedPack === tab.id
                  ? 'bg-[#E11923] text-white font-semibold shadow-2xs'
                  : 'text-gray-700 hover:text-[#111827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <PackSectionBlock section={activeSection} />
    </div>
  );
};
