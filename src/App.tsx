/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import appConfigJson from './data/appConfig.json';
import { DataInsightsView } from './components/DataInsightsView';
import { FilterBar } from './components/FilterBar';
import { PriceSimulatorView } from './components/PriceSimulatorView';
import { RgmAssistantView } from './components/RgmAssistantView';
import { TabNav } from './components/TabNav';
import { TopHeader } from './components/TopHeader';
import { fetchAppBootstrap, filterSkus } from './services/mockApi';
import { getDefaultScenarioPrice } from './services/simulationEngine';
import {
  AppBootstrapConfig,
  ChatMessage,
  GlobalFilters,
  ScenarioPresetId,
  SkuRecord,
  TabId,
} from './types/rgm';

const DEFAULT_BRAND = ['Coca-Cola'];

export default function App() {
  const [appConfig, setAppConfig] = useState<AppBootstrapConfig>(
    appConfigJson as AppBootstrapConfig
  );
  const [filters, setFilters] = useState<GlobalFilters>({
    state: 'Telangana',
    category: 'Sparkling',
    packType: 'All',
  });
  const [activeTab, setActiveTab] = useState<TabId>('assistant');
  const [simSkuId, setSimSkuId] = useState<string>('coca-cola-750');
  const [simTargetPrice, setSimTargetPrice] = useState<number>(40);
  const [simPresetId, setSimPresetId] = useState<ScenarioPresetId | null>(
    'q2-740-price-up'
  );
  const [simSelectedBrands, setSimSelectedBrands] =
    useState<string[]>(DEFAULT_BRAND);

  // Lifted assistant state so conversations persist seamlessly across tab switches
  const [assistantObjectiveId, setAssistantObjectiveId] =
    useState<string>('price-change');
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetchAppBootstrap().then((cfg) => {
      if (!cancelled) setAppConfig(cfg);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleFiltersChange = (next: GlobalFilters) => {
    setFilters(next);
    const nextSkus = filterSkus(next);
    if (nextSkus.length > 0 && !nextSkus.some((s) => s.id === simSkuId)) {
      const first = nextSkus[0];
      setSimSkuId(first.id);
      setSimTargetPrice(getDefaultScenarioPrice(first));
    }
  };

  const handleOpenSimulator = (
    skuId: string,
    targetPrice: number,
    presetId?: ScenarioPresetId,
    selectedBrands?: string[]
  ) => {
    const currentScoped = filterSkus(filters);
    if (!currentScoped.some((s) => s.id === skuId)) {
      setFilters((prev) => ({ ...prev, packType: 'All' }));
    }
    setSimPresetId(presetId ?? null);
    if (selectedBrands && selectedBrands.length > 0) {
      setSimSelectedBrands([selectedBrands[0]]);
    } else if (presetId === 'q4-740-to-600-tu-sprite') {
      setSimSelectedBrands(['Thums Up']);
    } else {
      setSimSelectedBrands(DEFAULT_BRAND);
    }
    setSimSkuId(skuId);
    setSimTargetPrice(targetPrice);
    setActiveTab('simulator');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenInsights = () => {
    setActiveTab('insights');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSkuFromInsights = (sku: SkuRecord) => {
    handleOpenSimulator(sku.id, getDefaultScenarioPrice(sku));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F5F7] text-[#111827]">
      <TopHeader config={appConfig} />
      <FilterBar
        config={appConfig}
        filters={filters}
        onChange={handleFiltersChange}
      />
      <TabNav activeTab={activeTab} onSelectTab={setActiveTab} />

      <main className="flex-1 pb-6">
        {activeTab === 'assistant' && (
          <RgmAssistantView
            filters={filters}
            objectiveId={assistantObjectiveId}
            onObjectiveChange={setAssistantObjectiveId}
            messages={assistantMessages}
            onMessagesChange={setAssistantMessages}
            onOpenSimulator={handleOpenSimulator}
            onOpenInsights={handleOpenInsights}
          />
        )}

        {activeTab === 'simulator' && (
          <PriceSimulatorView
            filters={filters}
            selectedSkuId={simSkuId}
            targetPrice={simTargetPrice}
            selectedPresetId={simPresetId}
            selectedBrands={simSelectedBrands}
            onSelectPreset={setSimPresetId}
            onSelectBrands={setSimSelectedBrands}
            onSelectSkuAndPrice={(skuId, price) => {
              setSimSkuId(skuId);
              setSimTargetPrice(price);
            }}
          />
        )}

        {activeTab === 'insights' && (
          <DataInsightsView
            filters={filters}
            onSelectSkuForSim={handleSelectSkuFromInsights}
          />
        )}
      </main>
    </div>
  );
}
