/// <reference types="@cloudflare/workers-types" />
import { GoogleGenAI } from '@google/genai';
import { authErrorResponse, authSubject, checkRateLimit, limitFor, rateLimitResponse, resolveAuth, type Env as AuthEnv } from '../../lib/googleAuth';

const DEFAULT_FAST_MODEL = 'gemini-3.5-flash-lite';
const KNOWN_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
]);

export const onRequestPost: PagesFunction<AuthEnv & { GEMINI_API_KEY?: string }> = async (context) => {
  const auth = await resolveAuth(context.request, context.env);
  const headerKey = context.request.headers.get('x-gemini-api-key') || '';
  const userKey = headerKey.trim();
  const usingOwnKey = Boolean(userKey);
  const serverKey = context.env.GEMINI_API_KEY;
  const canUseServerKey =
    Boolean(serverKey && serverKey !== 'MY_GEMINI_API_KEY') && auth.canUseServerKey;

  if (!usingOwnKey && !canUseServerKey) {
    const authError = authErrorResponse(auth, Boolean(serverKey));
    if (authError) return authError;
    return Response.json(
      { ok: false, error: 'Cole sua chave gratuita do Google AI Studio acima ou configure GEMINI_API_KEY.' },
      { status: 401 },
    );
  }

  if (!usingOwnKey) {
    const rl = checkRateLimit(authSubject(auth, context.request), limitFor(auth, false));
    if (!rl.allowed) return rateLimitResponse(rl);
  }

  const apiKey = usingOwnKey ? userKey : serverKey!;
  try {
    const body = (await context.request.json().catch(() => ({}))) as { model?: string };
    const requested = (body.model || '').trim();
    const ai = new GoogleGenAI({ apiKey });
    const res = await ai.models.generateContent({
      model: KNOWN_TEXT_MODELS.has(requested) ? requested : DEFAULT_FAST_MODEL,
      contents: 'Responda apenas OK.',
    });
    return Response.json({ ok: true, reply: res.text || 'OK' });
  } catch (err) {
    return Response.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
};
