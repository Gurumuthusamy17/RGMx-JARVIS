import React from 'react';
import { ChevronDown } from 'lucide-react';
import {
  AppBootstrapConfig,
  CategoryFilter,
  GlobalFilters,
} from '../types/rgm';

interface FilterBarProps {
  config: AppBootstrapConfig;
  filters: GlobalFilters;
  onChange: (next: GlobalFilters) => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  config,
  filters,
  onChange,
}) => {
  const packSummary =
    filters.packType === 'All' ? 'All packs' : filters.packType;

  return (
    <div className="bg-[#1E1E22] text-white border-b border-black/20">
      <div className="max-w-[1360px] mx-auto px-6 py-2.5 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-5">
          {/* STATE */}
          <div>
            <div className="text-[9.5px] font-semibold tracking-wider uppercase text-neutral-400 mb-1">
              STATE
            </div>
            <div className="inline-flex items-center bg-[#2A2A30] rounded-md p-0.5 border border-neutral-700">
              {config.states.map((state) => {
                const active = filters.state === state;
                return (
                  <button
                    key={state}
                    type="button"
                    onClick={() => onChange({ ...filters, state })}
                    className={`px-3 py-1 text-[11.5px] rounded-[4px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#E11923] text-white font-semibold shadow-xs'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {state}
                  </button>
                );
              })}
            </div>
          </div>

          {/* CATEGORY */}
          <div>
            <div className="text-[9.5px] font-semibold tracking-wider uppercase text-neutral-400 mb-1">
              CATEGORY
            </div>
            <div className="relative">
              <select
                aria-label="Category"
                value={filters.category}
                onChange={(e) =>
                  onChange({
                    ...filters,
                    category: e.target.value as CategoryFilter,
                  })
                }
                className="appearance-none bg-[#2A2A30] text-white text-[11.5px] font-medium rounded-md border border-neutral-600/80 pl-3 pr-8 py-1.5 focus:outline-none focus:border-neutral-400 cursor-pointer min-w-[146px]"
              >
                {config.categories.map((cat) => (
                  <option
                    key={cat}
                    value={cat}
                    className="bg-[#2A2A30] text-white"
                  >
                    {cat}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-neutral-300 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* PACK TYPE */}
          <div>
            <div className="text-[9.5px] font-semibold tracking-wider uppercase text-neutral-400 mb-1">
              PACK TYPE
            </div>
            <div className="inline-flex items-center bg-[#2A2A30] rounded-md p-0.5 border border-neutral-700">
              {config.packTypes.map((packType) => {
                const active = filters.packType === packType;
                return (
                  <button
                    key={packType}
                    type="button"
                    onClick={() => onChange({ ...filters, packType })}
                    className={`px-3 py-1 text-[11.5px] rounded-[4px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#E11923] text-white font-semibold shadow-xs'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {packType}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="text-[11px] text-neutral-400 pb-1 whitespace-nowrap">
          Showing{' '}
          <span className="font-semibold text-neutral-100">
            {filters.state} · {filters.category} · {packSummary}
          </span>{' '}
          · Per average month
        </div>
      </div>
    </div>
  );
};
