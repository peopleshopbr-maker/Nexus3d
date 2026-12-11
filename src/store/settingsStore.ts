import { create } from 'zustand';
import { get as idbGet, set as idbSet } from 'idb-keyval';
import {
  loadInterfacePrefs,
  saveInterfacePrefs,
  type BlenderInterfacePreferences,
} from '../types/preferences';
import type { LLMProviderId, LLMSettings, SpaceTab } from './types';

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
  mixiePos: { x: number; y: number };
  mixieFloatPos: { x: number; y: number; w: number; h: number };
  viewportSplitOpen: boolean;
  viewportSplitWidth: number;
}

const DEFAULT_LAYOUT: WorkspaceLayout = {
  activeSpace: 'cena',
  outlinerOpen: true,
  propertiesOpen: true,
  outlinerWidth: 280,
  propertiesWidth: 320,
  mixieOpen: true,
  mixieFloating: false,
  mixieWidth: 340,
  mixieHeight: 560,
  mixiePos: { x: 760, y: 72 },
  mixieFloatPos: { x: 760, y: 72, w: 380, h: 560 },
  viewportSplitOpen: true,
  viewportSplitWidth: 460,
};

const DEFAULT_LLM_SETTINGS: LLMSettings = {
  activeProvider: 'gemini',
  textModel: 'gemini-4-hydrogen',
  imageModel: 'gemini-3.1-flash-lite-image',
  embeddingModel: 'gemini-embedding-2',
  custom3DEndpointUrl: '',
  custom3DAuthHeader: '',
  providers: {
    gemini: {
      id: 'gemini',
      label: 'Gemini (Grátis - AI Studio / Servidor)',
      apiKey: '',
      endpointUrl: '/api/llm/chat',
      selectedModel: 'gemini-4-hydrogen',
      availableModels: ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-4-neon'],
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
      selectedModel: 'google/gemini-2.0-flash-exp:free',
      availableModels: ['google/gemini-2.0-flash-exp:free', 'meta-llama/llama-3.3-70b-instruct:free', 'qwen/qwen-2.5-72b-instruct:free', 'deepseek/deepseek-chat-v3-0324:free'],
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

function persistLlmWithCrypto(next: LLMSettings) {
  // Strip plaintext external API keys synchronously, then encrypt async
  const safeSync: LLMSettings = {
    ...next,
    providers: {
      ...next.providers,
      openai: { ...next.providers.openai, apiKey: '' },
      anthropic: { ...next.providers.anthropic, apiKey: '' },
      openrouter: { ...next.providers.openrouter, apiKey: '' },
      local: { ...next.providers.local, apiKey: next.providers.local.apiKey || 'ollama' },
    },
  };
  try {
    localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(safeSync));
  } catch {
    // ignore
  }
  void (async () => {
    try {
      const encrypted: LLMSettings = {
        ...next,
        providers: {
          ...next.providers,
          openai: { ...next.providers.openai, apiKey: await encryptByokSecret(next.providers.openai.apiKey || '') },
          anthropic: { ...next.providers.anthropic, apiKey: await encryptByokSecret(next.providers.anthropic.apiKey || '') },
          openrouter: { ...next.providers.openrouter, apiKey: await encryptByokSecret(next.providers.openrouter.apiKey || '') },
        },
      };
      localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(encrypted));
    } catch {
      // ignore
    }
  })();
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
      try {
        localStorage.setItem(LLM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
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

