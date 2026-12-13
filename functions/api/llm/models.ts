/// <reference types="@cloudflare/workers-types" />
/**
 * Catálogo de modelos Gemini servido ao frontend.
 *
 * Fonte de verdade: `src/config/geminiModels.ts`. Esta lista é uma cópia
 * literal do array (sem import, pois o Worker roda em outro bundle) e
 * `scripts/runTests.ts` (suíte 17) falha se os dois divergirem.
 * Atualize aqui SEMPRE que atualizar o catálogo em src/.
 */
const GEMINI_CATALOG = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (recomendado)', role: 'agent', tier: 'free' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (raciocínio forte)', role: 'agent', tier: 'paid' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (frontier)', role: 'agent', tier: 'paid' },
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', role: 'agent', tier: 'free' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', role: 'agent', tier: 'free' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (rápido/casa)', role: 'fast', tier: 'free' },
  { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite', role: 'fast', tier: 'free' },
  { id: 'gemini-3.1-flash-lite-image', label: 'Gemini 3.1 Flash-Lite Image (Nano Banana 2 Lite)', role: 'image', tier: 'paid' },
  { id: 'gemini-nano-banana-3', label: 'Nano Banana 3 (Nexus)', role: 'image', tier: 'paid' },
  { id: 'gemini-nano-banana-2.1', label: 'Nano Banana 2.1', role: 'image', tier: 'paid' },
  { id: 'gemini-3.1-flash-image', label: 'Gemini 3.1 Flash Image (Nano Banana 2)', role: 'image', tier: 'paid' },
  { id: 'pollinations-flux-free', label: 'Pollinations Flux (grátis, sem chave)', role: 'image', tier: 'free' },
  { id: 'gemini-embedding-2', label: 'Gemini Embedding 2 (multimodal)', role: 'embeddings', tier: 'free' },
  { id: 'gemini-embedding-001', label: 'Gemini Embedding 001', role: 'embeddings', tier: 'free' },
];

export const onRequestGet: PagesFunction = async () => {
  return Response.json(
    { gemini: GEMINI_CATALOG },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
};
