import React from 'react';
import { VolumeSourcingSection } from '../types/rgm';
import { formatCompactNumber } from '../utils/formatters';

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
  const totalSignPrefix = totalUc === 0 ? '' : isLoss ? '-' : '+';
  const nonZeroSections = sections.filter((sec) => sec.pct > 0);

  return (
    <div className="space-y-3">
      {/* 100% Proportional Stacked Overview + Total */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-gray-500 mb-1.5">
          <div className="flex flex-wrap items-center gap-3">
            {sections.map((sec) => {
              const dotColor =
                sec.pct === 0
                  ? 'bg-gray-300'
                  : sec.tone === 'own'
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
            Total: {totalPct}% ({totalSignPrefix}
            {formatCompactNumber(totalUc)} UC · {totalSignPrefix}
            {formatCompactNumber(totalTxns)} txns)
          </span>
        </div>

        {/* 100% Stacked Composite Bar */}
        <div className="w-full h-7 rounded-md overflow-hidden flex border border-gray-200 bg-gray-100">
          {nonZeroSections.map((sec) => {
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

      {/* Individual 100%-scaled Horizontal Bars: % inside bar, Metric + Volume UC outside */}
      <div className="space-y-2 pt-1">
        {sections.map((sec) => {
          const isZero = sec.pct === 0;
          const barColor = isZero
            ? 'bg-gray-200 text-gray-600'
            : sec.tone === 'own'
              ? 'bg-[#E11923] text-white'
              : sec.tone === 'competitor'
                ? 'bg-[#1F242D] text-white'
                : 'bg-[#6B7280] text-white';
          const rowPrefix = sec.volumeUc === 0 ? '' : isLoss ? '-' : '+';

          return (
            <div key={sec.key} className="space-y-1">
              <div className="w-full bg-gray-100 rounded-md h-8 flex items-center overflow-hidden border border-gray-200/80">
                <div
                  className={`${barColor} h-full flex items-center justify-center text-[11.5px] font-bold tabular-nums shrink-0 transition-all duration-300 px-2`}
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
                    {rowPrefix}
                    {formatCompactNumber(sec.volumeUc)} UC · {rowPrefix}
                    {formatCompactNumber(sec.transactions)} txns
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
