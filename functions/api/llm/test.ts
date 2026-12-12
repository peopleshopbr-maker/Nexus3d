/// <reference types="@cloudflare/workers-types" />
import { GoogleGenAI } from '@google/genai';

export const onRequestPost: PagesFunction<{ GEMINI_API_KEY?: string }> = async (context) => {
  const apiKey = context.request.headers.get('x-gemini-api-key') || context.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return Response.json({ ok: false, error: 'Cole sua chave gratuita do Google AI Studio acima ou configure GEMINI_API_KEY.' }, { status: 400 });
  }
  try {
    const body = (await context.request.json().catch(() => ({}))) as { model?: string };
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: body.model || 'gemini-3.5-flash-lite',
      contents: 'Responda apenas OK.',
    });
    return Response.json({ ok: true, reply: res.text || 'OK' });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
};
