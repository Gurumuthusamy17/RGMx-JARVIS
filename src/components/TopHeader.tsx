import React from 'react';
import { AppBootstrapConfig } from '../types/rgm';

interface TopHeaderProps {
  config: AppBootstrapConfig;
}

export const TopHeader: React.FC<TopHeaderProps> = ({ config }) => {
  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-[1360px] mx-auto px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="flex items-center shrink-0">
            <img
              src="/assets/aistudio/Coca-Cola-logo-768x432_9d3894d8.png"
              alt="Coca-Cola"
              referrerPolicy="no-referrer"
              className="h-9 w-auto object-contain select-none"
            />
          </div>
          <span className="h-7 w-px bg-gray-200 shrink-0" aria-hidden="true" />
          <div>
            <h1 className="text-[17px] font-bold text-[#111827] leading-tight tracking-tight">
              {config.appName}
            </h1>
            <p className="text-[11.5px] text-gray-500 leading-tight mt-0.5">
              {config.subtitle}
            </p>
          </div>
        </div>

        <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5 shrink-0">
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-500 border border-gray-200 whitespace-nowrap">
            {config.bottlerLabel}
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-50 text-gray-500 border border-gray-200 whitespace-nowrap">
            {config.dataAsOf}
          </span>
        </div>
      </div>
    </header>
  );
};
