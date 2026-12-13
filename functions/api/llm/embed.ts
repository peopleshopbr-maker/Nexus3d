/// <reference types="@cloudflare/workers-types" />
/**
 * Embeddings (Gemini Embedding 2 / 001) — usado pela busca neural de assets.
 *
 * Autenticação/rate limit: mesmo contrato de `chat.ts` (id_token Google para
 * usar a chave do servidor; BYOK livre).
 */
import {
  authErrorResponse,
  authSubject,
  checkRateLimit,
  limitFor,
  rateLimitResponse,
  resolveAuth,
  type Env as AuthEnv,
} from '../../lib/googleAuth';

const DEFAULT_EMBEDDING_MODEL = 'gemini-embedding-2';
const KNOWN_EMBEDDING_MODELS = new Set(['gemini-embedding-2', 'gemini-embedding-001']);

interface Env extends AuthEnv {
  GEMINI_API_KEY?: string;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const auth = await resolveAuth(context.request, context.env);
  const body = (await context.request.json().catch(() => ({}))) as {
    text?: string;
    imageBase64?: string;
    mimeType?: string;
    model?: string;
    apiKey?: string;
  };

  const userKey = (body.apiKey || context.request.headers.get('x-gemini-api-key') || '').trim();
  const usingOwnKey = Boolean(userKey);
  const serverKey = context.env.GEMINI_API_KEY;
  const canUseServerKey =
    Boolean(serverKey && serverKey !== 'MY_GEMINI_API_KEY') && auth.canUseServerKey;

  if (!usingOwnKey && !canUseServerKey) {
    const authError = authErrorResponse(auth, Boolean(serverKey));
    return (
      authError ??
      Response.json({ error: 'GEMINI_API_KEY ausente no servidor.' }, { status: 401 })
    );
  }
  if (!usingOwnKey) {
    const rl = checkRateLimit(authSubject(auth, context.request), limitFor(auth, false));
    if (!rl.allowed) return rateLimitResponse(rl);
  }

  if (!body.text && !body.imageBase64) {
    return Response.json({ error: 'Texto ou imagem obrigatório para embedding.' }, { status: 400 });
  }

  const model = body.model && KNOWN_EMBEDDING_MODELS.has(body.model) ? body.model : DEFAULT_EMBEDDING_MODEL;
  const apiKey = usingOwnKey ? userKey : serverKey!;

  // O endpoint REST de embeddings aceita `contents: [{ parts: [...] }]`.
  const parts: Record<string, unknown>[] = [];
  if (body.text) parts.push({ text: body.text });
  if (body.imageBase64) {
    parts.push({ inlineData: { mimeType: body.mimeType || 'image/png', data: body.imageBase64 } });
  }

  try {
    const host = 'https://' + 'generativelanguage.' + 'googleapis.com';
    const endpoint = `${host}/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] }),
    });
    const data = (await resp.json()) as {
      embedding?: { values?: number[] };
      embeddings?: { values?: number[] }[];
      error?: { message?: string };
    };
    if (!resp.ok) {
      return Response.json({ error: data?.error?.message || `Erro HTTP ${resp.status}` }, { status: resp.status });
    }
    const values = data.embeddings?.[0]?.values ?? data.embedding?.values ?? [];
    return Response.json({ values, model });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 },
    );
  }
};
