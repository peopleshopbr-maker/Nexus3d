import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  PlugZap,
  LogOut,
  KeyRound,
  ExternalLink,
} from 'lucide-react';
import { useSettingsStore } from '../../store/settingsStore';
import type { LLMProviderId } from '../../store/types';
import { LLMClient } from '../llm/client';
import {
  EMBEDDING_MODEL_OPTIONS,
  IMAGE_MODEL_OPTIONS,
  TEXT_MODEL_OPTIONS,
  normalizeGeminiModelId,
} from '../../config/geminiModels';
import { Modal, Button, Select } from '../../components/ui';
import {
  getSavedGoogleUser,
  initGoogleOneTap, getGoogleClientId, saveGoogleClientId,
  disconnectGoogleUser,
  type GoogleUserProfile,
} from '../../services/googleAuth';

export const LLMSettingsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
}> = ({ isOpen, onClose }) => {
  const llm = useSettingsStore(s => s.llm);
  const serverGeminiConfigured = useSettingsStore(
    s => s.serverGeminiConfigured
  );
  const setActiveProvider = useSettingsStore(s => s.setActiveProvider);
  const updateProviderConfig = useSettingsStore(s => s.updateProviderConfig);
  const setLlmModels = useSettingsStore(s => s.setLlmModels);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [googleUser, setGoogleUser] = useState<GoogleUserProfile | null>(() =>
    getSavedGoogleUser()
  );
  const [googleClientId, setGoogleClientId] = useState<string>(() =>
    getGoogleClientId()
  );
  const [showClientIdInput, setShowClientIdInput] = useState<boolean>(
    () => !getGoogleClientId()
  );
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);

  const activeCfg = llm.providers[llm.activeProvider];
  const geminiCfg = llm.providers.gemini;

  useEffect(() => {
    if (isOpen && !googleUser && googleClientId) {
      initGoogleOneTap(
        profile => {
          setGoogleUser(profile);
          setGoogleError(null);
        },
        undefined,
        googleClientId
      );
    }
  }, [isOpen, googleUser, googleClientId]);

  const handleGoogleConnect = () => {
    setGoogleLoading(true);
    setGoogleError(null);
    saveGoogleClientId(googleClientId);
    initGoogleOneTap(
      profile => {
        setGoogleUser(profile);
        setGoogleLoading(false);
        setShowClientIdInput(false);
      },
      msg => {
        setGoogleError(msg);
        setGoogleLoading(false);
        setShowClientIdInput(true);
      },
      googleClientId
    );
  };

  const handleGoogleDisconnect = () => {
    disconnectGoogleUser();
    setGoogleUser(null);
    setGoogleError(null);
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);

    if (llm.activeProvider === 'gemini' && geminiCfg?.apiKey?.trim()) {
      try {
        // BYOK real: a chave nunca vai ao Worker; a chamada é direta à API, mas
        // respeitando o catálogo (modelo de texto com papel agent/fast).
        const model = normalizeGeminiModelId(llm.textModel, 'agent');
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(geminiCfg.apiKey.trim())}`;
        const resp = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: 'Responda apenas OK' }] }],
          }),
        });
        const data = (await resp.json()) as { error?: { message?: string } };
        if (!resp.ok) {
          const msg = data?.error?.message || `Erro HTTP ${resp.status}`;
          setTestResult({ ok: false, message: `Erro (${resp.status}): ${msg}` });
        } else {
          setTestResult({
            ok: true,
            message: `Conectado com sucesso (${model} — Plano Gratuito)`,
          });
        }
      } catch (err) {
        setTestResult({
          ok: false,
          message:
            err instanceof Error
              ? err.message
              : 'Erro de rede ao conectar com Google AI Studio.',
        });
      } finally {
        setTesting(false);
      }
      return;
    }

    const res = await LLMClient.testConnection(llm.activeProvider, activeCfg);
    setTestResult(res);
    setTesting(false);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Provedores de IA & Modelos (BYOK)"
      subtitle="Conecte sua conta Google gratuita ou use chave do AI Studio sem custo."
      footer={
        <Button variant="primary" onClick={onClose}>
          Concluir
        </Button>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-5 gap-1 bg-[#0C0C0D] p-1 rounded-[8px] border border-[#414141]/45">
          {(
            ['gemini', 'openai', 'anthropic', 'openrouter', 'local'] as LLMProviderId[]
          ).map(pid => (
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
            <div className="p-2.5 rounded-[8px] bg-[#141416] border border-[#414141]/40 space-y-2">
              <div className="flex items-center justify-between gap-2">
                {googleUser ? (
                  <div className="flex items-center gap-2 min-w-0">
                    {googleUser.picture && (
                      <img
                        src={googleUser.picture}
                        alt={googleUser.name}
                        className="w-6 h-6 rounded-full border border-[#414141]"
                      />
                    )}
                    <div className="truncate">
                      <div className="text-[#F2F2F2] font-medium truncate">
                        {googleUser.name}
                      </div>
                      <div className="text-[10px] text-[#8A8A8A] truncate">
                        {googleUser.email}
                      </div>
                    </div>
                  </div>
                ) : (
                  <span className="text-[#BDBDBD] text-[11px]">
                    Conta Google (Acesso Gratuito)
                  </span>
                )}

                {googleUser ? (
                  <button
                    type="button"
                    onClick={handleGoogleDisconnect}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-[#222226] hover:bg-[#2E2E34] text-[#BDBDBD] text-[11px] cursor-pointer"
                  >
                    <LogOut className="w-3 h-3" />
                    Sair
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleGoogleConnect}
                    disabled={googleLoading}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] bg-white hover:bg-gray-100 text-gray-900 font-medium text-[11px] cursor-pointer disabled:opacity-50"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    {googleLoading ? 'Conectando...' : 'Conectar com Google'}
                  </button>
                )}
              </div>

              {showClientIdInput && !googleUser && (
                <div className="pt-1 space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-[#8A8A8A]">
                    <span>Google OAuth Client ID (para puxar conta automático)</span>
                    <a
                      href="https://google.com"
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#4169E1] hover:underline"
                    >
                      Criar grátis
                    </a>
                  </div>
                  <input
                    type="text"
                    value={googleClientId}
                    onChange={e => {
                      setGoogleClientId(e.target.value);
                      saveGoogleClientId(e.target.value);
                    }}
                    placeholder="Ex: https://googleusercontent.com"
                    className="w-full h-6 px-2 rounded bg-[#0C0C0D] border border-[#414141]/55 font-mono text-[10px] text-[#F2F2F2]"
                  />
                </div>
              )}

              {googleError && (
                <div className="text-[10px] text-[#E0A93B] leading-snug">
                  {googleError}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] text-[#BDBDBD] flex items-center gap-1">
                  <KeyRound className="w-3 h-3 text-[#4169E1]" />
                  Chave Gratuita Google AI Studio (Opcional)
                </label>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] text-[#4169E1] hover:underline flex items-center gap-0.5"
                >
                  Gerar chave grátis <ExternalLink className="w-2.5 h-2.5" />
                </a>
              </div>
              <input
                type="password"
                value={geminiCfg?.apiKey || ''}
                onChange={e =>
                  updateProviderConfig('gemini', { apiKey: e.target.value })
                }
                placeholder={
                  serverGeminiConfigured
                    ? 'Usando chave do servidor (ou cole sua AIzaSy... gratuita)'
                    : 'Cole aqui sua chave gratuita AIzaSy...'
                }
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
            </div>

            <div className="flex items-center justify-between text-[11px] pt-1 border-t border-[#414141]/30">
              <span className="text-[#8A8A8A]">
                Chave do Servidor (GEMINI_API_KEY)
              </span>
              <span
                className={`font-mono ${
                  serverGeminiConfigured ? 'text-[#4169E1]' : 'text-[#E0A93B]'
                }`}
              >
                {serverGeminiConfigured
                  ? 'Ativa no servidor'
                  : 'Usando chave local gratuita'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">
                  Modelo de Texto / Agente (Gratuitos)
                </label>
                <Select
                  className="w-full"
                  value={llm.textModel}
                  onChange={v => setLlmModels({ textModel: v })}
                  options={TEXT_MODEL_OPTIONS.map(m => ({ value: m.id, label: `${m.label} (${m.id})` }))}
                />
              </div>

              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">
                  Modelo de Geração de Imagem
                </label>
                <Select
                  className="w-full"
                  value={llm.imageModel}
                  onChange={v => setLlmModels({ imageModel: v })}
                  options={IMAGE_MODEL_OPTIONS.map(m => ({ value: m.id, label: m.label }))}
                />
              </div>

              <div>
                <label className="text-[11px] text-[#8A8A8A] block mb-1">
                  Modelo de Embeddings (Gratuito)
                </label>
                <Select
                  className="w-full"
                  value={llm.embeddingModel}
                  onChange={v => setLlmModels({ embeddingModel: v })}
                  options={EMBEDDING_MODEL_OPTIONS.map(m => ({ value: m.id, label: m.label }))}
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3 p-3 rounded-[10px] bg-[#0C0C0D] border border-[#414141]/45">
            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">
                Endpoint URL
              </label>
              <input
                type="text"
                value={activeCfg.endpointUrl}
                onChange={e =>
                  updateProviderConfig(llm.activeProvider, {
                    endpointUrl: e.target.value,
                  })
                }
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
            </div>

            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">
                Chave API local (salva apenas em localStorage, nunca exportada)
              </label>
              <input
                type="password"
                placeholder={
                  llm.activeProvider === 'local' ? 'ollama (opcional)' : 'sk-...'
                }
                value={activeCfg.apiKey || ''}
                onChange={e =>
                  updateProviderConfig(llm.activeProvider, {
                    apiKey: e.target.value,
                  })
                }
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
            </div>

            <div>
              <label className="text-[11px] text-[#8A8A8A] block mb-1">
                Modelo Selecionado
              </label>
              <input
                type="text"
                value={activeCfg.selectedModel}
                onChange={e =>
                  updateProviderConfig(llm.activeProvider, {
                    selectedModel: e.target.value,
                  })
                }
                className="w-full h-7 px-2.5 rounded-[6px] bg-[#161617] border border-[#414141]/60 font-mono text-[11px] text-[#F2F2F2]"
              />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {activeCfg.availableModels.map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() =>
                      updateProviderConfig(llm.activeProvider, {
                        selectedModel: m,
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-[#161617] hover:bg-[#242427] border border-[#414141]/45 text-[10px] font-mono text-[#BDBDBD] cursor-pointer"
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleTest}
            disabled={testing}
          >
            <PlugZap className="w-3.5 h-3.5 mr-1.5" />
            {testing ? 'Testando...' : 'Testar Conexão'}
          </Button>

          {testResult && (
            <div
              className={`flex items-center gap-1.5 text-[11px] truncate ${
                testResult.ok ? 'text-emerald-400' : 'text-[#E0A93B]'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{testResult.message}</span>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};




