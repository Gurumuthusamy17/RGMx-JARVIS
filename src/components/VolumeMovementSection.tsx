import React from 'react';
import { SimulationResult } from '../types/rgm';
import { formatCompactNumber } from '../utils/formatters';
import { VolumeSourcingBarChart } from './SimulatorCharts';

interface VolumeMovementSectionProps {
  simResult: SimulationResult;
  sectionNumber?: number;
  compact?: boolean;
}

export const VolumeMovementSection: React.FC<VolumeMovementSectionProps> = ({
  simResult,
  sectionNumber = 2,
  compact = false,
}) => {
  const activeSections = simResult.volumeSourcingSections;
  const isLoss =
    simResult.volumeUcDelta < 0 ||
    (simResult.volumeUcDelta === 0 && simResult.transactionDelta < 0);

  return (
    <div
      className={
        compact
          ? 'bg-white border border-gray-200 rounded-lg p-3.5 space-y-3'
          : 'bg-white border border-gray-200 rounded-xl p-4 shadow-2xs space-y-3.5'
      }
    >
      <div>
        <h3
          className={`${
            compact ? 'text-[11.5px]' : 'text-[12.5px]'
          } font-bold uppercase tracking-wide text-[#111827]`}
        >
          {sectionNumber}. {simResult.volumeSourceTitle}
        </h3>
        <p
          className={`${
            compact ? 'text-[10.5px]' : 'text-[11px] mt-0.5'
          } text-gray-500`}
        >
          {simResult.volumeSourceSubtitle}
        </p>
      </div>

      <VolumeSourcingBarChart sections={activeSections} isLoss={isLoss} />

      <div
        className={`grid grid-cols-1 lg:grid-cols-3 items-start ${
          compact ? 'gap-2.5' : 'gap-3'
        } pt-2 border-t border-gray-100`}
      >
        {activeSections.map((sec) => {
          const headerAccent =
            sec.tone === 'own'
              ? 'text-[#B91C1C]'
              : sec.tone === 'competitor'
                ? 'text-[#111827]'
                : 'text-gray-700';
          const secSignPrefix = sec.volumeUc === 0 ? '' : isLoss ? '-' : '+';

          if (compact) {
            return (
              <div
                key={sec.key}
                className="bg-[#FAFAFB] border border-gray-200 rounded-lg overflow-hidden"
              >
                <div
                  className={`px-2.5 py-1.5 bg-white ${
                    sec.skus.length > 0 ? 'border-b border-gray-200' : ''
                  } flex items-center justify-between gap-2 text-[10.5px] font-bold text-[#111827]`}
                >
                  <span className="truncate">{sec.title}</span>
                  <span className="tabular-nums shrink-0">
                    {sec.skus.length === 0
                      ? `${sec.pct}% · ${secSignPrefix}${formatCompactNumber(sec.volumeUc)} UC`
                      : `${sec.pct}%`}
                  </span>
                </div>
                {sec.skus.length > 0 && (
                  <table className="w-full text-left border-collapse text-[10px] tabular-nums">
                    <tbody>
                      {sec.skus.map((item) => {
                        const itemPrefix =
                          item.volumeUc === 0 ? '' : isLoss ? '-' : '+';
                        return (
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
                              {itemPrefix}
                              {formatCompactNumber(item.volumeUc)} UC
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            );
          }

          return (
            <div
              key={sec.key}
              className="bg-[#FAFAFB] border border-gray-200 rounded-lg overflow-hidden flex flex-col"
            >
              <div
                className={`px-3 py-2 bg-white ${
                  sec.skus.length > 0 ? 'border-b border-gray-200' : ''
                } flex items-start justify-between gap-2`}
              >
                <div className={`text-[11px] font-bold ${headerAccent}`}>
                  {sec.title}
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-[11.5px] font-bold text-[#111827]">
                    {sec.pct}%
                  </div>
                  <div className="text-[9.5px] text-gray-500">
                    {secSignPrefix}
                    {formatCompactNumber(sec.volumeUc)} UC
                  </div>
                </div>
              </div>

              {sec.skus.length > 0 && (
                <div className="overflow-x-auto flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-gray-200 bg-gray-50/80 text-[9.5px] font-medium text-gray-500">
                        <th className="py-1.5 px-2.5">SKU / Segment</th>
                        <th className="py-1.5 px-2 text-right">Share</th>
                        <th className="py-1.5 px-2 text-right">Vol UC</th>
                        <th className="py-1.5 px-2.5 text-right">Txns</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sec.skus.map((item) => {
                        const itemPrefix =
                          item.volumeUc === 0 ? '' : isLoss ? '-' : '+';
                        return (
                          <tr
                            key={item.skuName}
                            className="border-b last:border-b-0 border-gray-100 text-[10.5px]"
                          >
                            <td className="py-1.5 px-2.5">
                              <div className="font-medium text-gray-800 leading-tight">
                                {item.skuName}
                              </div>
                              <div className="text-[9px] text-gray-400">
                                {item.packOrSegment}
                              </div>
                            </td>
                            <td className="py-1.5 px-2 text-right font-semibold text-gray-800 tabular-nums">
                              {item.pct}%
                            </td>
                            <td className="py-1.5 px-2 text-right text-gray-700 tabular-nums whitespace-nowrap">
                              {itemPrefix}
                              {formatCompactNumber(item.volumeUc)}
                            </td>
                            <td className="py-1.5 px-2.5 text-right text-gray-700 tabular-nums whitespace-nowrap">
                              {itemPrefix}
                              {formatCompactNumber(item.transactions)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
