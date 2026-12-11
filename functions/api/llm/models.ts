/// <reference types="@cloudflare/workers-types" />
export const onRequestGet: PagesFunction = async () => {
  return Response.json({
    gemini: [
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Flash (Hydrogen)', tier: 'free', role: 'agent' },
      { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', tier: 'free', role: 'fast' },
      { id: 'gemini-4-neon', label: 'Gemini 4 Pro (Neon)', tier: 'paid', role: 'agent' },
      { id: 'gemini-3.1-flash-lite-image', label: 'Gemini 3.1 Image', tier: 'paid', role: 'image' },
      { id: 'gemini-embedding-2', label: 'Gemini Embedding 2', tier: 'free', role: 'embeddings' },
    ],
  });
};

