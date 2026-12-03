import React from 'react';
import { ChevronRight } from 'lucide-react';
import { TabId } from '../types/rgm';

interface TabNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const TABS: { id: TabId; number: number; label: string }[] = [
  { id: 'assistant', number: 1, label: 'RGM Assistant' },
  { id: 'simulator', number: 2, label: 'Price Simulator' },
  { id: 'insights', number: 3, label: 'Data & Price Insights' },
];

export const TabNav: React.FC<TabNavProps> = ({ activeTab, onSelectTab }) => {
  return (
    <nav
      aria-label="Primary sections"
      className="bg-white border-b border-gray-200"
    >
      <div className="max-w-[1360px] mx-auto px-6 flex items-center gap-2 overflow-x-auto">
        {TABS.map((tab, idx) => {
          const active = activeTab === tab.id;
          return (
            <React.Fragment key={tab.id}>
              <button
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative flex items-center gap-2 py-3 px-2.5 text-[12.5px] transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  active
                    ? 'border-[#E11923] text-[#111827] font-semibold'
                    : 'border-transparent text-gray-500 hover:text-gray-800 font-medium'
                }`}
              >
                <span
                  className={`w-4.5 h-4.5 rounded-full inline-flex items-center justify-center text-[10px] font-bold leading-none ${
                    active
                      ? 'bg-[#E11923] text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {tab.number}
                </span>
                <span>{tab.label}</span>
              </button>
              {idx < TABS.length - 1 && (
                <ChevronRight className="w-3.5 h-3.5 text-gray-300 shrink-0" />
              )}
            </React.Fragment>
          );
        })}
      </div>
    </nav>
  );
};
