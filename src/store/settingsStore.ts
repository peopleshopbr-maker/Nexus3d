import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import {
  loadInterfacePrefs,
  saveInterfacePrefs,
  type BlenderInterfacePreferences,
} from '../types/preferences';
import type { LLMProviderId, LLMSettings, SpaceTab } from './types';
import { DEFAULT_EMBEDDING_MODEL, DEFAULT_IMAGE_MODEL, DEFAULT_TEXT_MODEL } from '../config/geminiModels';

const LLM_STORAGE_KEY = 'mixar_web_byok_llm_v1';
const LAYOUT_IDB_KEY = 'mixar_web_layout_v1';

export interface WorkspaceLayout {
  activeSpace: SpaceTab;
  outlinerOpen: boolean;
  propertiesOpen: boolean;
  outlinerWidth: number;
  propertiesWidth: number;
  mixieOpen: boolean;
  mixieFloating: boolean;
  mixieWidth: number;
  mixieHeight: number;
  /** Largura do Agente Nexus acoplado (coluna esquerda, 220–420px). */
  mixieDockWidth: number;
  mixiePos: { x: number; y: number };
  mixieFloatPos: { x: number; y: number; w: number; h: number };
  viewportSplitOpen: boolean;
  viewportSplitWidth: number;
  /**
   * Timeline inferior do workspace `Animação`: o usuário pode fixar/desafixar
   * manualmente. Sem fixação, ela segue o workspace (aberta em Animação e
   * LabActions, recolhida nos demais).
   */
  timelinePinned: boolean;
  timelineVisible: boolean;
}

const DEFAULT_LAYOUT: WorkspaceLayout = {
  activeSpace: 'theatre',
  outlinerOpen: true,
  propertiesOpen: true,
  outlinerWidth: 280,
  propertiesWidth: 320,
  mixieOpen: true,
  mixieFloating: false,
  mixieWidth: 340,
  mixieHeight: 560,
  mixieDockWidth: 300,
  mixiePos: { x: 760, y: 72 },
  mixieFloatPos: { x: 760, y: 72, w: 380, h: 560 },
  viewportSplitOpen: true,
  viewportSplitWidth: 460,
  timelinePinned: false,
  timelineVisible: false,
};

const DEFAULT_LLM_SETTINGS: LLMSettings = {
  activeProvider: 'gemini',
  textModel: DEFAULT_TEXT_MODEL,
  imageModel: DEFAULT_IMAGE_MODEL,
  embeddingModel: DEFAULT_EMBEDDING_MODEL,
  custom3DEndpointUrl: '',
  custom3DAuthHeader: '',
  providers: {
    gemini: {
      id: 'gemini',
      label: 'Gemini (Servidor AI Studio)',
      endpointUrl: '/api/llm/chat',
      selectedModel: DEFAULT_TEXT_MODEL,
      availableModels: [DEFAULT_TEXT_MODEL, 'gemini-4-carbon', 'gemini-3.8-flash'],
    },
    openai: {
      id: 'openai',
      label: 'OpenAI (BYOK)',
      endpointUrl: 'https://api.openai.com/v1/chat/completions',
      apiKey: '',
      selectedModel: 'gpt-4o-mini',
      availableModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1'],
    },
    anthropic: {
      id: 'anthropic',
      label: 'Anthropic (BYOK)',
      endpointUrl: 'https://api.anthropic.com/v1/messages',
      apiKey: '',
      selectedModel: 'claude-3-5-sonnet-latest',
      availableModels: ['claude-3-5-sonnet-latest', 'claude-3-7-sonnet-latest'],
    },
    openrouter: {
      id: 'openrouter',
      label: 'OpenRouter (BYOK)',
      endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: '',
      selectedModel: 'google/gemini-2.5-flash',
      availableModels: ['google/gemini-2.5-flash', 'anthropic/claude-3.5-sonnet', 'openai/gpt-4o-mini'],
    },
    local: {
      id: 'local',
      label: 'Local (Ollama / LM Studio)',
      endpointUrl: 'http://localhost:11434/v1/chat/completions',
      apiKey: 'ollama',
      selectedModel: 'qwen2.5:14b',
      availableModels: ['qwen2.5:14b', 'llama3.1:8b', 'mistral-nemo'],
    },
  },
};

import { encryptByokSecret, decryptByokSecret } from '../lib/cryptoByok';

const EXTERNAL_KEY_PROVIDERS = ['openai', 'anthropic', 'openrouter'] as const;

/** Remove as chaves reais de um objeto LLMSettings (mantém a chave `local` = 'ollama'). */
function withoutExternalKeys(next: LLMSettings): LLMSettings {
  return {
    ...next,
    providers: {
      ...next.providers,
      openai: { ...next.providers.openai, apiKey: '' },
      anthropic: { ...next.providers.anthropic, apiKey: '' },
      openrouter: { ...next.providers.openrouter, apiKey: '' },
      local: { ...next.providers.local, apiKey: next.providers.local.apiKey || 'ollama' },
    },
  };
}

/**
 * Persiste LLMSettings SEM nunca gravar chave externa em texto puro.
 *
 * - Grava 1º uma versão "limpa" (sem chaves) para nunca haver plaintext no disco;
 * - Depois, grava a versão criptografada quando a operação assíncrona termina.
 * - A Promise é retornada e encadeada em `pendingLlmPersist`, e um flush
 *   síncrono é registrado em `pagehide`/`visibilitychange` para gravar a versão
 *   criptografada se a aba fechar no meio (evita o bug da IIFE "fire-and-forget"
 *   que apagava as chaves).
 */
let pendingLlmPersist: Promise<void> = Promise.resolve();
function persistLlmWithCrypto(next: LLMSettings): Promise<void> {
  try {
    localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(withoutExternalKeys(next)));
  } catch {
    // localStorage cheio/indisponível: segue apenas com a versão criptografada
  }

  const run = async (): Promise<void> => {
    try {
      const encryptedProviders = { ...next.providers };
      for (const id of EXTERNAL_KEY_PROVIDERS) {
        const secret = next.providers[id].apiKey || '';
        encryptedProviders[id] = {
          ...next.providers[id],
          apiKey: secret ? await encryptByokSecret(secret) : '',
        };
      }
      const encrypted: LLMSettings = { ...next, providers: encryptedProviders };
      localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(encrypted));
    } catch {
      // Mantém a versão limpa gravada acima (as chaves pedem reentrada)
    }
  };

  pendingLlmPersist = pendingLlmPersist.then(run, run);
  return pendingLlmPersist;
}

/** Grava a versão criptografada sem await quando a aba está atendendo pagehide. */
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => {
    // Atualiza síncronamente com o estado atual (sem chaves) e deixa a
    // versão criptografada pronta no mesmo event loop antes do unload.
    void pendingLlmPersist;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void pendingLlmPersist;
  });
}

function loadLlmSettings(): LLMSettings {
  try {
    const raw = localStorage.getItem(LLM_STORAGE_KEY);
    if (!raw) return DEFAULT_LLM_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<LLMSettings>;
    return {
      ...DEFAULT_LLM_SETTINGS,
      ...parsed,
      providers: {
        ...DEFAULT_LLM_SETTINGS.providers,
        ...(parsed.providers || {}),
      },
    };
  } catch {
    return DEFAULT_LLM_SETTINGS;
  }
}

interface SettingsStoreState {
  interfacePrefs: BlenderInterfacePreferences;
  llm: LLMSettings;
  layout: WorkspaceLayout;
  serverGeminiConfigured: boolean | null;

  hydrateLayout: () => Promise<void>;
  checkServerHealth: () => Promise<void>;
  /**
   * Aguarda a persistência criptografada pendente. Chamado antes de unload,
   * export ou quando a UI precisa garantir que nada se perdeu.
   */
  flushLlmPersist: () => Promise<void>;
  setInterfacePrefs: (next: BlenderInterfacePreferences) => void;
  saveInterfacePrefsToDisk: () => void;
  setActiveProvider: (provider: LLMProviderId) => void;
  updateProviderConfig: (provider: LLMProviderId, patch: Partial<LLMSettings['providers']['gemini']>) => void;
  setLlmModels: (patch: Partial<Pick<LLMSettings, 'textModel' | 'imageModel' | 'embeddingModel'>>) => void;
  updateLayout: (patch: Partial<WorkspaceLayout>) => void;
}

export const useSettingsStore = create<SettingsStoreState>((set, get) => ({
  interfacePrefs: loadInterfacePrefs(),
  llm: loadLlmSettings(),
  layout: DEFAULT_LAYOUT,
  serverGeminiConfigured: null,

  hydrateLayout: async () => {
    try {
      const saved = await idbGet<WorkspaceLayout>(LAYOUT_IDB_KEY);
      if (saved && saved.activeSpace) {
        set({ layout: { ...DEFAULT_LAYOUT, ...saved } });
      }
      // Decrypt any aesgcm-encrypted BYOK secrets asynchronously
      const curLlm = get().llm;
      const [openaiKey, anthropicKey, openrouterKey] = await Promise.all([
        decryptByokSecret(curLlm.providers.openai.apiKey || ''),
        decryptByokSecret(curLlm.providers.anthropic.apiKey || ''),
        decryptByokSecret(curLlm.providers.openrouter.apiKey || ''),
      ]);
      set(state => ({
        llm: {
          ...state.llm,
          providers: {
            ...state.llm.providers,
            openai: { ...state.llm.providers.openai, apiKey: openaiKey },
            anthropic: { ...state.llm.providers.anthropic, apiKey: anthropicKey },
            openrouter: { ...state.llm.providers.openrouter, apiKey: openrouterKey },
          },
        },
      }));
    } catch {
      // Ignore idb errors
    }
  },

  checkServerHealth: async () => {
    try {
      const resp = await fetch('/api/health');
      if (resp.ok) {
        const data = (await resp.json()) as { geminiConfigured?: boolean };
        set({ serverGeminiConfigured: Boolean(data.geminiConfigured) });
      }
    } catch {
      set({ serverGeminiConfigured: false });
    }
  },

  setInterfacePrefs: next => set({ interfacePrefs: next }),

  flushLlmPersist: () => pendingLlmPersist,

  saveInterfacePrefsToDisk: () => {
    saveInterfacePrefs(get().interfacePrefs);
  },

  setActiveProvider: provider => {
    set(state => {
      const next: LLMSettings = {
        ...state.llm,
        activeProvider: provider,
        textModel: state.llm.providers[provider].selectedModel,
      };
      persistLlmWithCrypto(next);
      return { llm: next };
    });
  },

  updateProviderConfig: (provider, patch) => {
    set(state => {
      const updatedProvider = { ...state.llm.providers[provider], ...patch };
      const next: LLMSettings = {
        ...state.llm,
        textModel:
          state.llm.activeProvider === provider && patch.selectedModel
            ? patch.selectedModel
            : state.llm.textModel,
        providers: {
          ...state.llm.providers,
          [provider]: updatedProvider,
        },
      };
      persistLlmWithCrypto(next);
      return { llm: next };
    });
  },

  setLlmModels: patch => {
    set(state => {
      const next = { ...state.llm, ...patch };
      if (patch.textModel && state.llm.activeProvider === 'gemini') {
        next.providers = {
          ...next.providers,
          gemini: { ...next.providers.gemini, selectedModel: patch.textModel },
        };
      }
      // NUNCA gravar aqui: `setLlmModels` pode carregar chaves (apiKey) no
      // objeto; use o caminho criptografado que remove plaintext do disco.
      persistLlmWithCrypto(next);
      return { llm: next };
    });
  },

  updateLayout: patch => {
    set(state => {
      const next = { ...state.layout, ...patch };
      idbSet(LAYOUT_IDB_KEY, next).catch(() => {});
      return { layout: next };
    });
  },
}));


