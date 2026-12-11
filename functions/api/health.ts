/// <reference types="@cloudflare/workers-types" />
export const onRequestGet: PagesFunction<{ GEMINI_API_KEY?: string }> = async (context) => {
  const configured = Boolean(context.env.GEMINI_API_KEY && context.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  return Response.json({ ok: true, geminiConfigured: configured });
};

