/**
 * Fonte ÚNICA de verdade para os IDs de modelos Gemini do Nexus3D.
 *
 * Qualquer lugar que precise de um ID de modelo (UI, store, Worker/Pages
 * Functions, cliente LLM, testes) deve importar daqui — nunca digitar o
 * ID inline. Os IDs abaixo foram conferidos na documentação oficial
 * (https://ai.google.dev/gemini-api/docs/models) em Dez/2026.
 *
 * `scripts/runTests.ts` valida este catálogo (formato do ID, papéis e
 * unicidade) e impede regressão para IDs inventados.
 */

export type GeminiModelRole = 'agent' | 'fast' | 'image' | 'embeddings';
export type GeminiModelTier = 'free' | 'paid' | 'local';

export interface GeminiModelCatalogEntry {
  /** ID exato aceito pela API `generativelanguage.googleapis.com`. */
  id: string;
  /** Rótulo exibido na UI. */
  label: string;
  /** Papel do modelo na aplicação. */
  role: GeminiModelRole;
  tier: GeminiModelTier;
  /**
   * Padrão para o papel. Deve existir exatamente um padrão por papel,
   * EXCETO `image`, que pode ter alternativas sem billing.
   */
  default?: boolean;
}

export const GEMINI_MODELS: readonly GeminiModelCatalogEntry[] = [
  // ---- Texto / agente -------------------------------------------------------
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen — Google Gratuito (Recomendado)', role: 'agent', tier: 'free', default: true },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon — Google Pago (Futuro)', role: 'agent', tier: 'paid' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon — Google Pago (Futuro)', role: 'agent', tier: 'paid' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash — Google Gratuito', role: 'agent', tier: 'free' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash — Google Gratuito', role: 'agent', tier: 'free' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite — Google Gratuito (Rápido)', role: 'fast', tier: 'free', default: true },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite — Google Gratuito', role: 'fast', tier: 'free' },

  // ---- Imagem ---------------------------------------------------------------
  { id: 'gemini-3.1-flash-lite-image', label: 'Gemini 3.1 Flash-Lite Image — Google Pago (Futuro)', role: 'image', tier: 'paid', default: true },
  { id: 'gemini-nano-banana-3', label: 'Nano Banana 3 — Google Pago (Futuro)', role: 'image', tier: 'paid' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1 — Google Pago (Futuro)', role: 'image', tier: 'paid' },
  { id: 'gemini-3.1-flash-image', label: 'Gemini 3.1 Flash Image — Google Pago (Futuro)', role: 'image', tier: 'paid' },
  /** Alternativa sem chave/billing usada por providers.ts quando não há BYOK. */
  { id: 'pollinations-flux-free', label: 'Pollinations Flux (grátis, sem chave)', role: 'image', tier: 'free' },

  // ---- Embeddings / visão auxiliar -----------------------------------------
  { id: 'gemini-embedding-2', label: 'Gemini Embedding 2 (multimodal)', role: 'embeddings', tier: 'free', default: true },
  { id: 'gemini-embedding-001', label: 'Gemini Embedding 001', role: 'embeddings', tier: 'free' },
] as const;

/** IDs conhecidos (Set para O(1) e para uso no Worker sem dependência da lib frontend). */
export const GEMINI_MODEL_IDS: readonly string[] = GEMINI_MODELS.map(m => m.id);

export function isKnownGeminiModelId(id: string): boolean {
  return GEMINI_MODEL_IDS.includes(id);
}

export function listGeminiModels(role?: GeminiModelRole): GeminiModelCatalogEntry[] {
  return GEMINI_MODELS.filter(m => !role || m.role === role);
}

export function getGeminiModel(id: string): GeminiModelCatalogEntry | undefined {
  return GEMINI_MODELS.find(m => m.id === id);
}

/** Retorna o modelo padrão de um papel (nunca undefined; o catálogo é testado para garantir exatamente 1). */
export function getDefaultModel(role: GeminiModelRole): GeminiModelCatalogEntry {
  const found = GEMINI_MODELS.find(m => m.role === role && m.default);
  if (!found) throw new Error(`Catálogo Gemini sem modelo padrão para o papel "${role}"`);
  return found;
}

/**
 * Alias legados que já circularam neste repositório (apontando para modelos
 * que não existem mais ou são de outra família). Usado no Worker e no cliente
 * para normalizar silenciosamente em vez de falhar na API.
 */
export const LEGACY_GEMINI_MODEL_ALIASES: Readonly<Record<string, string>> = {
  'gemini-4-flash': 'gemini-4-hydrogen',
  'gemini-flash-latest': 'gemini-4-hydrogen',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-4-carbon',
};

/**
 * Normaliza um ID vindo do cliente: trims, aplica alias legado e cai para o
 * padrão do papel se o ID estiver fora do catálogo. Nunca retorna string
 * vazia — o Worker depende disso para não mandar `model=` vazio para a API.
 */
export function normalizeGeminiModelId(rawModel: string | undefined | null, role: GeminiModelRole = 'agent'): string {
  const raw = (rawModel || '').trim();
  if (!raw) return getDefaultModel(role).id;
  const aliased = LEGACY_GEMINI_MODEL_ALIASES[raw] ?? raw;
  if (isKnownGeminiModelId(aliased)) return aliased;
  // Modelo de papel diferente do pedido (ex: enviar o modelo de imagem no chat)
  // não deve ser aceito: cai no padrão do papel requisitado.
  return getDefaultModel(role).id;
}

/** Modelos de texto (agent + fast) — usados nos selects de chat. */
export const TEXT_MODEL_OPTIONS = GEMINI_MODELS.filter(m => m.role === 'agent' || m.role === 'fast');
export const IMAGE_MODEL_OPTIONS = GEMINI_MODELS.filter(m => m.role === 'image');
export const EMBEDDING_MODEL_OPTIONS = GEMINI_MODELS.filter(m => m.role === 'embeddings');

export const DEFAULT_TEXT_MODEL = getDefaultModel('agent').id;
export const DEFAULT_FAST_MODEL = getDefaultModel('fast').id;
export const DEFAULT_IMAGE_MODEL = getDefaultModel('image').id;
export const DEFAULT_EMBEDDING_MODEL = getDefaultModel('embeddings').id;
