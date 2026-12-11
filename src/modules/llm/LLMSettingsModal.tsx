import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, PlugZap } from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import type { LLMProviderId } from '../../store/types';
import { LLMClient } from '../llm/client';
import { Modal, Button, Select } from '../../components/ui';

export const LLMSettingsModal: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const llm = useSettingsStore(s => s.llm);
  const serverGeminiConfigured = useSettingsStore(s => s.serverGeminiConfigured);
  const setActiveProvider = useSettingsStore(s => s.setActiveProvider);
  const updateProviderConfig = useSettingsStore(s => s.updateProviderConfig);
  const setLlmModels = useSettingsStore(s => s.setLlmModels);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const activeCfg = llm.providers[llm.activeProvider];

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await LLMClient.testConnection(llm.activeProvider, activeCfg);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Provedores de IA & Modelos (BYOK)"
      subtitle="Gemini executa via proxy seguro no servidor; provedores externos ficam salvos apenas no navegador."
      footer={<Button variant="primary" onClick={onClose}>Concluir</Button>}
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-5 gap-1 bg-[#0C0C0D] p-1 rounded-[8px] border border-[#414141]/45">
          {(['gemini', 'openai', 'anthropic', 'openrouter', 'local'] as LLMProviderId[]).map(pid => (
            <button
              key={pid}
              type="button"
              onClick={() => {
                setActiveProvider(pid);
                setTestResult(null);
              }}
              className={`py-1.5 px-2 rounded-[6px] text-[11px] font-medium capitalize cursor-pointer transition-colors ${
                llm.activeProvider === pid
                  ? 'bg-[#4169E1] text-white'
                  : 'text-[#8A8A8A] hover:text-[#F2F2F2]'
              }`}
            >
              {pid}
            </button>
          ))}
        </div>

        {llm.activeProvider === 'gemini' ? (
          <div className="space-y-3 p-3 rounded-[10px] bg-[#0C0C0D] border border-[#414141]/45">
            <div className="flex items-center justify-between">
              <span className="text-[#BDBDBD]">Chave do Servidor (GEMINI_API_KEY)</span>
              <span
                className={`text-[11px] font-mono ${
                  serverGeminiConfigured ? 'text-[#4169E1]' : 'text-[#E0A93B]'
                }`}
              >
                {serverGeminiConfigured ? 'Ativa no servidor' : 'Aguardando Secrets'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">Modelo de Texto / Agente</label>
                <Select
                  className="w-full"
                  value={llm.textModel}
                  onChange={v => setLlmModels({ textModel: v })}
                  options={[
                    { value: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen (Flash — Padrão)' },
                    { value: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite (Ultra-rápido)' },
                    { value: 'gemini-4-neon', label: 'gemini-4-neon (Pro — Alta complexidade)' },
                  ]}
                />
              </div>

              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">Modelo de Geração de Imagem</label>
                <Select
                  className="w-full"
                  value={llm.imageModel}
                  onChange={v => setLlmModels({ imageModel: v })}
                  options={[
                    { value: 'gemini-3.1-flash-lite-image', label: 'gemini-3.1-flash-lite-image' },
                    { value: 'gemini-3.0-pro-image', label: 'gemini-3.0-pro-image' },
                  ]}
                />
              </div>

              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">Modelo de Embeddings</label>
                <Select
                  className="w-full"
                  value={llm.embeddingModel}
                  onChange={v => setLlmModels({ embeddingModel: v })}
                  options={[{ value: 'gemini-embedding-2', label: 'gemini-embedding-2' }]}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 p-3 rounded-[10px] bg-[#0C0C0D] border border-[#414141]/45">
            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">Endpoint URL</label>
              <input
                type="text"
                value={activeCfg.endpointUrl}
                onChange={e => updateProviderConfig(llm.activeProvider, { endpointUrl: e.target.value })}
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
            </div>

            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">
                Chave API local (salva apenas em localStorage, nunca exportada)
              </label>
              <input
                type="password"
                placeholder={llm.activeProvider === 'local' ? 'ollama (opcional)' : 'sk-...'}
                value={activeCfg.apiKey || ''}
                onChange={e => updateProviderConfig(llm.activeProvider, { apiKey: e.target.value })}
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
            </div>

            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">Modelo Selecionado</label>
              <input
                type="text"
                value={activeCfg.selectedModel}
                onChange={e => updateProviderConfig(llm.activeProvider, { selectedModel: e.target.value })}
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {activeCfg.availableModels.map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateProviderConfig(llm.activeProvider, { selectedModel: m })}
                    className="px-1.5 py-0.5 rounded bg-[#161617] hover:bg-[#242427] border border-[#414141]/45 text-[10px] font-mono text-[#BDBDBD] cursor-pointer"
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <Button variant="secondary" onClick={handleTest} disabled={testing}>
            <PlugZap className="w-3.5 h-3.5 text-[#4169E1]" />
            <span>{testing ? 'Testando...' : 'Testar Conexão'}</span>
          </Button>
          {testResult && (
            <div
              className={`flex items-center gap-1.5 text-[11px] ${
                testResult.ok ? 'text-[#4169E1]' : 'text-[#E5484D]'
              }`}
            >
              {testResult.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
              <span className="truncate max-w-[260px]">{testResult.message}</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
