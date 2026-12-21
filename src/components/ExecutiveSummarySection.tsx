import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Compass,
} from 'lucide-react';
import { ExecutiveSummaryData } from '../types/rgm';

interface ExecutiveSummarySectionProps {
  summary: ExecutiveSummaryData;
  sectionNumber?: number;
  compact?: boolean;
}

export const ExecutiveSummarySection: React.FC<ExecutiveSummarySectionProps> = ({
  summary,
  sectionNumber = 1,
  compact = false,
}) => {
  const accentBorder =
    summary.decisionTone === 'positive'
      ? 'border-l-[#15803D]'
      : summary.decisionTone === 'negative'
        ? 'border-l-[#DC2626]'
        : 'border-l-[#D97706]';

  const badgeStyles =
    summary.decisionTone === 'positive'
      ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
      : summary.decisionTone === 'negative'
        ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
        : 'bg-amber-50 text-amber-800 border-amber-200';

  const BadgeIcon =
    summary.decisionTone === 'positive'
      ? CheckCircle2
      : summary.decisionTone === 'negative'
        ? AlertTriangle
        : Compass;

  return (
    <div
      className={`bg-white border border-gray-200 border-l-4 ${accentBorder} ${
        compact
          ? 'rounded-lg p-3.5 space-y-2.5'
          : 'rounded-xl p-4 shadow-2xs space-y-3'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className={`${
              compact ? 'text-[11.5px]' : 'text-[12.5px]'
            } font-bold uppercase tracking-wide text-[#111827]`}
          >
            {sectionNumber}. Executive Summary
          </h3>
          <span className="text-[10.5px] text-gray-500 font-medium">
            · {summary.objectiveLabel}
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${badgeStyles}`}
        >
          <BadgeIcon className="w-3 h-3 shrink-0" />
          <span>{summary.decisionLabel}</span>
        </span>
      </div>

      <p
        className={`${
          compact ? 'text-[12px]' : 'text-[12.5px]'
        } font-semibold text-[#111827] leading-snug`}
      >
        {summary.headline}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-2 border-t border-gray-100">
        <div className="bg-[#FAFAFB] border border-gray-200/80 rounded-lg px-3 py-2 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            Key Finding
          </div>
          <p className="text-[11px] text-gray-800 leading-snug">
            {summary.keyFinding}
          </p>
        </div>

        <div className="bg-[#FAFAFB] border border-gray-200/80 rounded-lg px-3 py-2 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-gray-500">
            Business Implication
          </div>
          <p className="text-[11px] text-gray-800 leading-snug">
            {summary.businessImplication}
          </p>
        </div>

        <div className="bg-[#FDF2F2]/50 border border-[#F5D0D0] rounded-lg px-3 py-2 space-y-0.5">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[#B91C1C]">
            Recommended Action
          </div>
          <p className="text-[11px] text-[#111827] font-medium leading-snug">
            {summary.recommendedAction}
          </p>
        </div>
      </div>
    </div>
  );
};
