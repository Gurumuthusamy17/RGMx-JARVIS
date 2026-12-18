import React, { useEffect, useState } from 'react';
import { fetchInsightsData } from '../services/mockApi';
import { GlobalFilters, InsightsDatasetResponse, SkuRecord } from '../types/rgm';

interface DataInsightsViewProps {
  filters: GlobalFilters;
  onSelectSkuForSim: (sku: SkuRecord) => void;
}

export const DataInsightsView: React.FC<DataInsightsViewProps> = ({
  filters,
  onSelectSkuForSim,
}) => {
  const [data, setData] = useState<InsightsDatasetResponse | null>(null);
  const [hoveredSkuId, setHoveredSkuId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchInsightsData(filters).then((res) => {
      if (!cancelled) setData(res);
    });
    return () => {
      cancelled = true;
    };
  }, [filters]);

  if (!data) {
    return (
      <div className="max-w-[1360px] mx-auto px-6 py-8">
        <div className="bg-white border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
          Loading SKU readiness &amp; price insights...
        </div>
      </div>
    );
  }

  const packScopeDesc =
    filters.packType === 'All'
      ? `${filters.category} · PET 750.00ML and PET 2.25L`
      : `${filters.category} · ${filters.packType}`;

  const maxElasticityAbs = Math.max(
    2.2,
    ...data.skus.map((s) =>
      Math.max(Math.abs(s.salesReadElasticity), Math.abs(s.surveyReadElasticity))
    )
  );
  const axisMax = maxElasticityAbs > 2.1 ? 2.4 : 2.0;

  const maxPricePerLitre = Math.max(
    90,
    ...data.priceLadder.map((s) => s.pricePerLitre)
  );

  // Rose heatmap background helper matching screenshot intensity
  const heatCellStyle = (pct: number): React.CSSProperties => {
    const normalized = Math.max(0.18, Math.min(0.68, (pct - 12) / 55));
    return {
      backgroundColor: `rgba(225, 65, 72, ${normalized.toFixed(2)})`,
    };
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-5 space-y-4">
      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] text-gray-500 font-medium">
            SKUs in scope
          </div>
          <div className="text-[22px] font-bold text-[#111827] tabular-nums mt-1">
            {data.skusInScope}
          </div>
          <div className="text-[10.5px] text-gray-400 mt-1">
            {packScopeDesc}
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] text-gray-500 font-medium">
            Ready for modelling
          </div>
          <div className="text-[22px] font-bold text-[#111827] tabular-nums mt-1">
            {data.readyForModelling} / {data.skusInScope}
          </div>
          <div className="text-[10.5px] text-gray-400 mt-1">
            Enough real price movement in history
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] text-gray-500 font-medium">
            Sales history
          </div>
          <div className="text-[22px] font-bold text-[#111827] tabular-nums mt-1">
            {data.salesHistoryMonths} months
          </div>
          <div className="text-[10.5px] text-gray-400 mt-1">
            SKU × state × week (NSR2.0, KOINE)
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <div className="text-[11px] text-gray-500 font-medium">
            Survey respondents
          </div>
          <div className="text-[22px] font-bold text-[#111827] tabular-nums mt-1">
            {data.surveyRespondents}
          </div>
          <div className="text-[10.5px] text-gray-400 mt-1">
            Respondent-level conjoint · {data.state}
          </div>
        </div>
      </div>

      {/* SKU Readiness & Price Sensitivity Table */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-[13.5px] font-bold text-[#111827]">
              SKU readiness and price sensitivity
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Day-1 view: is there enough real price movement and survey coverage, and how price-sensitive is each SKU?
            </p>
          </div>
          <span className="text-[10.5px] text-gray-400">
            Click any SKU row to open in Price Simulator
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70 text-[10.5px] font-medium text-gray-500">
                <th className="py-2 px-3">SKU</th>
                <th className="py-2 px-3 text-center">Pack</th>
                <th className="py-2 px-3 text-right">Shelf price</th>
                <th className="py-2 px-3 text-right">₹ / litre</th>
                <th className="py-2 px-3 text-right">Price changes in history</th>
                <th className="py-2 px-3 text-center">Survey range</th>
                <th className="py-2 px-3 text-right">Sales read</th>
                <th className="py-2 px-3 text-right">Survey read</th>
                <th className="py-2 px-3 text-center">Agreement</th>
                <th className="py-2 px-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.skus.map((sku) => {
                const packBadge =
                  sku.pack === 'PET 750.00ML'
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE]'
                    : 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]';
                const agreementBadge =
                  sku.agreement === 'High'
                    ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
                    : sku.agreement === 'Medium'
                      ? 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]'
                      : 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]';
                const statusBadge =
                  sku.status === 'Ready'
                    ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
                    : 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]';

                return (
                  <tr
                    key={sku.id}
                    onClick={() => onSelectSkuForSim(sku)}
                    title={`Simulate ${sku.name} in Price Simulator`}
                    className="border-b last:border-b-0 border-gray-100 hover:bg-[#FDF2F2]/60 transition-colors cursor-pointer text-[11.5px]"
                  >
                    <td className="py-2.5 px-3 font-semibold text-[#111827] whitespace-nowrap">
                      {sku.name}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border whitespace-nowrap ${packBadge}`}
                      >
                        {sku.pack}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-gray-800">
                      ₹{sku.shelfPrice}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-gray-600">
                      ₹{sku.pricePerLitre}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-gray-700">
                      {sku.priceChangesInHistory}
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums text-gray-700 whitespace-nowrap">
                      {sku.surveyRange}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-gray-800">
                      {sku.salesReadElasticity.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-gray-800">
                      {sku.surveyReadElasticity.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border ${agreementBadge}`}
                      >
                        {sku.agreement}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border ${statusBadge}`}
                      >
                        {sku.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Middle 2-Column Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Price sensitivity by SKU */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <h3 className="text-[13.5px] font-bold text-[#111827]">
            Price sensitivity by SKU
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5 mb-2.5">
            Elasticity at today&apos;s price. Longer bar = more price sensitive.
          </p>

          <div className="flex items-center gap-4 text-[10.5px] text-gray-600 mb-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1F242D] inline-block" />
              Sales history read
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E11923] inline-block" />
              Survey read
            </span>
          </div>

          <div className="relative">
            {/* Background grid ticks */}
            <div className="space-y-2.5">
              {data.skus.map((sku) => {
                const salesW = Math.min(
                  100,
                  (Math.abs(sku.salesReadElasticity) / axisMax) * 100
                );
                const surveyW = Math.min(
                  100,
                  (Math.abs(sku.surveyReadElasticity) / axisMax) * 100
                );
                const isHovered = hoveredSkuId === sku.id;

                return (
                  <div
                    key={`sens-${sku.id}`}
                    onMouseEnter={() => setHoveredSkuId(sku.id)}
                    onMouseLeave={() => setHoveredSkuId(null)}
                    onClick={() => onSelectSkuForSim(sku)}
                    className="grid grid-cols-[155px_1fr] items-center gap-2.5 cursor-pointer group"
                  >
                    <span className="text-right text-[11px] text-gray-700 group-hover:text-[#E11923] truncate">
                      {sku.name}
                    </span>
                    <div className="relative space-y-1 border-l border-gray-200 py-0.5">
                      <div
                        className="h-2.5 bg-[#1F242D] rounded-r-[2px] transition-all duration-300"
                        style={{ width: `${salesW}%` }}
                      />
                      <div
                        className="h-2.5 bg-[#E11923] rounded-r-[2px] transition-all duration-300"
                        style={{ width: `${surveyW}%` }}
                      />
                      {isHovered && (
                        <div className="absolute right-0 -top-6 bg-[#1E1E22] text-white text-[10px] px-2 py-0.5 rounded shadow-sm tabular-nums whitespace-nowrap z-10">
                          Sales {sku.salesReadElasticity.toFixed(2)} · Survey{' '}
                          {sku.surveyReadElasticity.toFixed(2)}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* X-axis scale */}
            <div className="grid grid-cols-[155px_1fr] gap-2.5 mt-2 pt-1 border-t border-gray-100">
              <div />
              <div className="flex justify-between text-[10px] text-gray-400 tabular-nums">
                <span>-0</span>
                <span>-0.5</span>
                <span>-1</span>
                <span>-1.5</span>
                <span>-2</span>
              </div>
            </div>
          </div>
        </div>

        {/* Current price ladder (₹ per litre) */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
          <h3 className="text-[13.5px] font-bold text-[#111827]">
            Current price ladder (₹ per litre)
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5 mb-5">
            Shelf price per litre by SKU. Bigger packs should cost less per litre.
          </p>

          <div className="space-y-2.5">
            {data.priceLadder.map((sku) => {
              const barW = Math.min(
                100,
                (sku.pricePerLitre / maxPricePerLitre) * 100
              );
              const barColor =
                sku.pack === 'PET 2.25L' ? 'bg-[#25589E]' : 'bg-[#1D7A32]';

              return (
                <div
                  key={`ladder-${sku.id}`}
                  onClick={() => onSelectSkuForSim(sku)}
                  className="grid grid-cols-[155px_1fr] items-center gap-2.5 cursor-pointer group"
                >
                  <span className="text-right text-[11px] text-gray-700 group-hover:text-[#111827] truncate">
                    {sku.name}
                  </span>
                  <div className="flex items-center gap-2">
                    <div
                      className={`h-4 rounded-[2px] transition-all duration-300 ${barColor}`}
                      style={{ width: `${barW * 0.82}%` }}
                    />
                    <span className="text-[11px] font-medium text-gray-700 tabular-nums whitespace-nowrap">
                      ₹{sku.pricePerLitre}/L
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Switching Heatmap Matrix */}
      <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
        <h3 className="text-[13.5px] font-bold text-[#111827]">
          If a SKU&apos;s price goes up, where does the lost volume go?
        </h3>
        <p className="text-[11px] text-gray-500 mt-0.5 mb-3">
          From the survey model: share of lost volume moving to competitors, our own SKUs, or out of the category.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70 text-[10.5px] font-medium text-gray-500">
                <th className="py-2 px-3">If the price of ...</th>
                <th className="py-2 px-3 text-center w-[150px]">Competitor</th>
                <th className="py-2 px-3 text-center w-[150px]">Own SKUs</th>
                <th className="py-2 px-3 text-center w-[150px]">
                  Leaves category
                </th>
                <th className="py-2 px-4">Main own SKU picking up volume</th>
              </tr>
            </thead>
            <tbody>
              {data.skus.map((sku) => (
                <tr
                  key={`switch-${sku.id}`}
                  onClick={() => onSelectSkuForSim(sku)}
                  className="border-b last:border-b-0 border-gray-200/70 hover:bg-gray-50 cursor-pointer text-[11.5px]"
                >
                  <td className="py-2 px-3 font-medium text-gray-800 whitespace-nowrap">
                    {sku.name} rises
                  </td>
                  <td
                    className="py-2 px-3 text-center tabular-nums font-medium text-gray-900 border-x border-white/60"
                    style={heatCellStyle(sku.switching.competitorPct)}
                  >
                    {sku.switching.competitorPct}%
                  </td>
                  <td
                    className="py-2 px-3 text-center tabular-nums font-medium text-gray-900 border-r border-white/60"
                    style={heatCellStyle(sku.switching.ownSkusPct)}
                  >
                    {sku.switching.ownSkusPct}%
                  </td>
                  <td
                    className="py-2 px-3 text-center tabular-nums font-medium text-gray-900 border-r border-white/60"
                    style={heatCellStyle(sku.switching.leavesCategoryPct)}
                  >
                    {sku.switching.leavesCategoryPct}%
                  </td>
                  <td className="py-2 px-4 text-gray-700 whitespace-nowrap">
                    {sku.switching.mainOwnSku}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
