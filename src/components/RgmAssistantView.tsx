import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronDown, RotateCcw } from 'lucide-react';
import {
  askJarvisAssistant,
  fetchBusinessObjectives,
} from '../services/mockApi';
import {
  BusinessObjective,
  ChatMessage,
  GlobalFilters,
  ScenarioPresetId,
} from '../types/rgm';
import { RoleOfPackDashboard } from './RoleOfPackDashboard';
import { AgenticSimulationCard } from './AgenticSimulationCard';

interface RgmAssistantViewProps {
  filters: GlobalFilters;
  objectiveId: string;
  onObjectiveChange: (id: string) => void;
  messages: ChatMessage[];
  onMessagesChange: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  onOpenSimulator: (
    skuId: string,
    targetPrice: number,
    presetId?: ScenarioPresetId,
    selectedBrands?: string[]
  ) => void;
  onOpenInsights: () => void;
}

export const RgmAssistantView: React.FC<RgmAssistantViewProps> = ({
  filters,
  objectiveId,
  onObjectiveChange,
  messages,
  onMessagesChange,
  onOpenSimulator,
  onOpenInsights,
}) => {
  const [objectives, setObjectives] = useState<BusinessObjective[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchBusinessObjectives().then((data) => {
      if (!cancelled) setObjectives(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const activeObjective =
    objectives.find((o) => o.id === objectiveId) ?? objectives[0];

  const resolveQuestionText = (template: string) =>
    template.replace(/\{state\}/g, filters.state);

  const packLabel =
    filters.packType === 'All' ? 'All packs' : filters.packType;

  const headerSubtitle = activeObjective?.label ?? 'Price change';

  useEffect(() => {
    if (messages.length > 0) {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, isLoading]);

  const handleSendQuestion = async (queryText: string, questionId?: string) => {
    const trimmed = queryText.trim();
    if (!trimmed || isLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    onMessagesChange((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsLoading(true);

    try {
      const reply = await askJarvisAssistant(filters, trimmed, questionId);
      onMessagesChange((prev) => [...prev, reply]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendQuestion(inputValue);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-5">
      <div className="flex flex-col lg:flex-row gap-5 items-start">
        {/* Left Sidebar */}
        <aside className="w-full lg:w-[320px] shrink-0 space-y-4">
          {/* Business objective card */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
            <h2 className="text-[13.5px] font-bold text-[#111827]">
              Business objective
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5 mb-2.5">
              Pick an objective to see the questions Jarvis can answer.
            </p>

            <div className="relative mb-3">
              <select
                aria-label="Business objective"
                value={activeObjective?.id ?? objectiveId}
                onChange={(e) => onObjectiveChange(e.target.value)}
                disabled={objectives.length === 0}
                className="w-full appearance-none bg-white border border-gray-300 rounded-lg px-3 py-2 pr-8 text-[12px] font-medium text-gray-900 focus:outline-none focus:border-[#E11923] cursor-pointer"
              >
                {objectives.map((obj) => (
                  <option key={obj.id} value={obj.id}>
                    {obj.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-gray-500 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
            </div>
          </div>

          {/* Questions for this objective */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 shadow-2xs">
            <h2 className="text-[13.5px] font-bold text-[#111827]">
              Questions for this objective
            </h2>
            <p className="text-[11px] text-gray-500 mt-0.5 mb-3">
              Click a question, then drill down with the follow-ups.
            </p>

            <div className="space-y-2">
              {(activeObjective?.questions ?? []).map((q, index) => {
                const resolved = resolveQuestionText(q.template);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleSendQuestion(resolved, q.id)}
                    className="w-full text-left bg-[#FAFAFB] hover:bg-[#FDF2F2] border border-gray-200 hover:border-[#F2B8B8] rounded-lg p-2.5 transition-colors flex items-start gap-2.5 cursor-pointer group"
                  >
                    <span className="w-4.5 h-4.5 rounded-full bg-[#E11923] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <span className="text-[11.5px] leading-snug text-gray-700 group-hover:text-gray-900">
                      {resolved}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Right Conversation Canvas */}
        <section className="flex-1 min-w-0 w-full bg-white border border-gray-200 rounded-xl shadow-2xs flex flex-col min-h-[590px]">
          {/* Panel header */}
          <div className="px-5 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#E11923] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                J
              </span>
              <span className="text-[12.5px] font-bold text-[#111827]">
                Jarvis
              </span>
              <span className="text-[12px] text-gray-400">·</span>
              <span className="text-[12px] text-gray-600 font-medium">
                {headerSubtitle}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 text-[11px] text-gray-500">
                <span className="w-2 h-2 rounded-full bg-[#16A34A] inline-block" />
                <span>Answers from RGM model outputs and market data</span>
              </div>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => onMessagesChange([])}
                  className="inline-flex items-center gap-1 text-[11px] text-gray-500 hover:text-gray-800 border border-gray-200 rounded-md px-2 py-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {/* Messages area */}
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Initial Welcome Card */}
            <div className="bg-[#FAFAFB] border border-gray-200 rounded-xl p-4 max-w-[92%]">
              <div className="text-[11.5px] font-bold text-[#E11923] mb-1">
                Jarvis
              </div>
              <p className="text-[12.5px] text-gray-800 leading-relaxed">
                Hello, I&apos;m <span className="font-semibold">Jarvis</span>, the RGM assistant for Coca-Cola India ({filters.state}). Select a business objective on the left — <span className="font-semibold">Price change</span>, <span className="font-semibold">Pack size change</span>, or <span className="font-semibold">Pack performance study</span> — and click a question or type below.
              </p>
              <p className="text-[10.5px] text-gray-400 mt-2 mb-3">
                {filters.state} · {packLabel} · Per average month · Base Scenario = model at today&apos;s price
              </p>
              <div className="flex flex-wrap gap-2">
                {(activeObjective?.questions ?? []).map((q) => {
                  const resolved = resolveQuestionText(q.template);
                  return (
                    <button
                      key={`chip-${q.id}`}
                      type="button"
                      onClick={() => handleSendQuestion(resolved, q.id)}
                      className="text-left bg-white hover:bg-[#FDF2F2] border border-gray-200 hover:border-[#F2B8B8] rounded-full px-3 py-1.5 text-[11px] text-gray-700 hover:text-[#111827] transition-colors cursor-pointer"
                    >
                      {resolved}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dynamic conversation messages */}
            {messages.map((msg) => {
              if (msg.sender === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="bg-[#1E1E22] text-white rounded-xl px-4 py-2.5 max-w-[78%] shadow-2xs">
                      <p className="text-[12.5px] leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                );
              }

              return (
                <div
                  key={msg.id}
                  className={`bg-[#FAFAFB] border border-gray-200 rounded-xl p-4 space-y-3 ${
                    msg.roleOfPackDashboard || msg.simulationCard
                      ? 'w-full'
                      : 'max-w-[95%]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-bold text-[#E11923]">
                      Jarvis
                    </span>
                    <span className="text-[10px] text-gray-400 tabular-nums">
                      {msg.timestamp}
                    </span>
                  </div>

                  <p className="text-[12.5px] text-gray-800 leading-relaxed">
                    {msg.text}
                  </p>

                  {msg.metaLine && (
                    <p className="text-[10.5px] text-gray-400">{msg.metaLine}</p>
                  )}

                  {msg.highlights && msg.highlights.length > 0 && (() => {
                    const renderHighlightCard = (h: NonNullable<ChatMessage['highlights']>[number]) => (
                      <div
                        key={h.label}
                        className="bg-white border border-gray-200 rounded-lg px-3 py-2.5 flex flex-col justify-between"
                      >
                        <div>
                          <div className="text-[10.5px] font-medium text-gray-500">
                            {h.label}
                          </div>
                          <div
                            className={`text-[15px] font-bold tabular-nums leading-tight mt-0.5 ${
                              h.tone === 'positive'
                                ? 'text-[#15803D]'
                                : h.tone === 'negative'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#111827]'
                            }`}
                          >
                            {h.value}
                          </div>
                          {h.subtext && (
                            <div className="text-[10.5px] text-gray-600 tabular-nums mt-0.5">
                              {h.subtext}
                            </div>
                          )}
                        </div>
                        {h.detail && (
                          <div className="mt-2 pt-1.5 border-t border-gray-100 text-[10px] text-gray-500 tabular-nums">
                            {h.detail}
                          </div>
                        )}
                      </div>
                    );

                    if (msg.highlights.length === 9) {
                      return (
                        <div className="space-y-2 pt-1">
                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                            {msg.highlights.slice(0, 5).map(renderHighlightCard)}
                          </div>
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                            {msg.highlights.slice(5, 9).map(renderHighlightCard)}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                        {msg.highlights.map(renderHighlightCard)}
                      </div>
                    );
                  })()}

                  {msg.chart && (
                    <div className="bg-white border border-gray-200 rounded-lg p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <div className="text-[11.5px] font-bold text-[#111827]">
                            {msg.chart.title}
                          </div>
                          <div className="text-[10px] text-gray-500">
                            {msg.chart.subtitle}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 text-[10px] text-gray-500">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#9CA3AF] inline-block" />
                            {msg.chart.baseLegend}
                          </span>
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-[2px] bg-[#E11923] inline-block" />
                            {msg.chart.simLegend}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`grid gap-2.5 ${
                          msg.chart.items.length >= 5
                            ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                            : 'grid-cols-1 sm:grid-cols-3'
                        }`}
                      >
                        {msg.chart.items.map((item) => {
                          const maxVal = Math.max(
                            item.baseValue,
                            item.simValue,
                            0.1
                          );
                          const baseH = Math.max(
                            10,
                            Math.round((item.baseValue / maxVal) * 56)
                          );
                          const simH = Math.max(
                            10,
                            Math.round((item.simValue / maxVal) * 56)
                          );
                          const badgeTone =
                            item.statusTone === 'positive'
                              ? 'bg-[#ECFDF3] text-[#15803D] border-[#BBF7D0]'
                              : item.statusTone === 'negative'
                                ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]'
                                : 'bg-gray-100 text-gray-700 border-gray-200';
                          const deltaColor =
                            item.statusTone === 'positive'
                              ? 'text-[#15803D]'
                              : item.statusTone === 'negative'
                                ? 'text-[#DC2626]'
                                : 'text-gray-700';

                          return (
                            <div
                              key={item.label}
                              className="bg-[#FAFAFB] border border-gray-100 rounded-lg px-3 py-2.5 flex flex-col justify-between"
                            >
                              <div className="flex items-center justify-between gap-1.5 mb-2">
                                <span className="text-[10.5px] font-semibold text-gray-700">
                                  {item.label}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${badgeTone}`}
                                >
                                  {item.statusLabel}
                                </span>
                              </div>

                              <div className="flex items-end justify-center gap-4 h-[74px] border-b border-gray-200 pb-1">
                                <div className="flex flex-col items-center">
                                  <span className="text-[9.5px] text-gray-500 tabular-nums mb-1">
                                    {item.baseLabel}
                                  </span>
                                  <div
                                    className="w-7 bg-[#9CA3AF] rounded-t-[2px]"
                                    style={{ height: `${baseH}px` }}
                                  />
                                </div>
                                <div className="flex flex-col items-center">
                                  <span className="text-[9.5px] font-semibold text-gray-900 tabular-nums mb-1">
                                    {item.simLabel}
                                  </span>
                                  <div
                                    className="w-7 bg-[#E11923] rounded-t-[2px]"
                                    style={{ height: `${simH}px` }}
                                  />
                                </div>
                              </div>

                              <div
                                className={`text-center text-[11px] font-bold tabular-nums mt-1.5 ${deltaColor}`}
                              >
                                {item.deltaPct > 0 ? '+' : ''}
                                {item.deltaPct.toFixed(1)}%
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {msg.table && (
                    <div className="overflow-x-auto bg-white border border-gray-200 rounded-lg">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 bg-gray-50/70">
                            {msg.table.headers.map((head, i) => (
                              <th
                                key={head}
                                className={`px-3 py-2 text-[10.5px] font-semibold text-gray-500 ${
                                  i > 0 ? 'text-right' : ''
                                }`}
                              >
                                {head}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {msg.table.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className="border-b last:border-b-0 border-gray-100 hover:bg-gray-50/60"
                            >
                              {row.map((cell, cIdx) => (
                                <td
                                  key={cIdx}
                                  className={`px-3 py-2 text-[11.5px] ${
                                    cIdx === 0
                                      ? 'font-medium text-gray-800'
                                      : 'text-right tabular-nums text-gray-700'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {msg.roleOfPackDashboard && (
                    <RoleOfPackDashboard data={msg.roleOfPackDashboard} />
                  )}

                  {msg.simulationCard && (
                    <AgenticSimulationCard
                      filters={filters}
                      payload={msg.simulationCard}
                      onOpenInSimulator={(skuId, targetPrice, presetId, brands) =>
                        onOpenSimulator(skuId, targetPrice, presetId, brands)
                      }
                    />
                  )}

                  {!msg.simulationCard &&
                    msg.followUps &&
                    msg.followUps.length > 0 && (
                    <div className="pt-1 flex flex-wrap gap-2">
                      {msg.followUps.map((f, fIdx) =>
                        f.openSimulator ? (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={() =>
                              onOpenSimulator(
                                f.openSimulator!.skuId,
                                f.openSimulator!.targetPrice,
                                f.openSimulator!.presetId,
                                f.openSimulator!.selectedBrands
                              )
                            }
                            className="inline-flex items-center gap-1 bg-[#FDF2F2] hover:bg-[#FBE4E4] text-[#B91C1C] border border-[#F5C2C7] rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <span>{f.label}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ) : f.openInsights ? (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={onOpenInsights}
                            className="inline-flex items-center gap-1 bg-gray-100 hover:bg-gray-200/80 text-gray-800 border border-gray-200 rounded-full px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer"
                          >
                            <span>{f.label}</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <button
                            key={fIdx}
                            type="button"
                            onClick={() =>
                              f.query && handleSendQuestion(f.query)
                            }
                            className="bg-white hover:bg-gray-50 border border-gray-200 rounded-full px-3 py-1 text-[11px] text-gray-700 transition-colors cursor-pointer"
                          >
                            {f.label}
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isLoading && (
              <div className="bg-[#FAFAFB] border border-gray-200 rounded-xl p-4 max-w-[320px]">
                <div className="text-[11.5px] font-bold text-[#E11923] mb-1">
                  Jarvis
                </div>
                <div className="flex items-center gap-1.5 text-[12px] text-gray-500">
                  <span>Querying RGM model outputs</span>
                  <span className="inline-flex gap-0.5">
                    <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce" />
                    <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce [animation-delay:120ms]" />
                    <span className="w-1 h-1 rounded-full bg-gray-400 animate-bounce [animation-delay:240ms]" />
                  </span>
                </div>
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-gray-200 bg-white rounded-b-xl flex items-center gap-2.5"
          >
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about prices, penetration or share... e.g. 'Thums Up 35'"
              className="flex-1 bg-white border border-gray-300 rounded-lg px-3.5 py-2 text-[12.5px] text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-[#E11923]"
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="bg-[#E11923] hover:bg-[#C8141E] disabled:opacity-50 text-white text-[12.5px] font-semibold px-5 py-2 rounded-lg transition-colors cursor-pointer shrink-0"
            >
              Ask
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
