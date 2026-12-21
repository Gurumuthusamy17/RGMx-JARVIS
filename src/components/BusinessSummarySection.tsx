import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { BusinessSummaryData } from '../types/rgm';

interface BusinessSummarySectionProps {
  summary: BusinessSummaryData;
  sectionNumber?: number;
  compact?: boolean;
}

const ToneBadge: React.FC<{ tone: 'positive' | 'negative' | 'neutral' }> = ({
  tone,
}) => {
  if (tone === 'positive') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#ECFDF3] text-[#15803D] border border-[#BBF7D0]">
        <ArrowUpRight className="w-2.5 h-2.5" />
        Positive
      </span>
    );
  }
  if (tone === 'negative') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]">
        <ArrowDownRight className="w-2.5 h-2.5" />
        Negative
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-gray-100 text-gray-700 border border-gray-200">
      <Minus className="w-2.5 h-2.5" />
      Neutral
    </span>
  );
};

export const BusinessSummarySection: React.FC<BusinessSummarySectionProps> = ({
  summary,
  sectionNumber = 4,
  compact = false,
}) => {
  return (
    <div
      className={`bg-white border border-gray-200 ${
        compact ? 'rounded-lg p-3.5 space-y-2.5' : 'rounded-xl p-4 shadow-2xs space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          className={`${
            compact ? 'text-[11.5px]' : 'text-[12.5px]'
          } font-bold uppercase tracking-wide text-[#111827]`}
        >
          {sectionNumber}. Business Summary &amp; Key Insights
        </h3>
        <span className="text-[10.5px] text-gray-500 font-medium">
          {summary.brandGroupLabel}
        </span>
      </div>

      {/* Four Compact Insight Rows */}
      <div className="divide-y divide-gray-100 border border-gray-200 rounded-lg bg-[#FAFAFB]">
        {summary.items.map((item) => (
          <div
            key={item.id}
            className="px-3 py-2.5 flex flex-col gap-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold text-[#111827]">
                  {item.heading}
                </span>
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
              </div>
              <ToneBadge tone={item.tone} />
            </div>

            <p className="text-[11.5px] text-gray-700 leading-snug">
              {item.statement}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
