/// <reference types="@cloudflare/workers-types" />
import {
  authErrorResponse,
  authSubject,
  checkRateLimit,
  limitFor,
  rateLimitResponse,
  resolveAuth,
  type Env as AuthEnv,
} from '../../lib/googleAuth';

interface Env extends AuthEnv {
  GEMINI_API_KEY?: string;
}

/**
 * Normalização de modelo do Worker (fonte de verdade: src/config/geminiModels.ts).
 * IDs abaixo são os mesmos do catálogo; `scripts/runTests.ts` (suíte 17) garante
 * que o catálogo de `functions/api/llm/models.ts` e o do frontend não divergem.
 */
const DEFAULT_AGENT_MODEL = 'gemini-4-hydrogen';
const KNOWN_TEXT_MODELS = new Set([
  'gemini-4-hydrogen',
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-3.8-flash',
  'gemini-3.6-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
]);
const LEGACY_ALIASES: Record<string, string> = {
  'gemini-4-flash': 'gemini-4-hydrogen',
  'gemini-flash-latest': 'gemini-4-hydrogen',
  'gemini-2.5-flash': 'gemini-3.5-flash-lite',
  'gemini-2.5-flash-lite': 'gemini-3.5-flash-lite',
  'gemini-2.5-pro': 'gemini-4-carbon',
};

function normalizeTextModel(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_AGENT_MODEL;
  const aliased = LEGACY_ALIASES[trimmed] ?? trimmed;
  return KNOWN_TEXT_MODELS.has(aliased) ? aliased : DEFAULT_AGENT_MODEL;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body = (await context.request.json()) as {
      model?: string;
      apiKey?: string;
      systemInstruction?: string;
      messages?: Array<{
        role: 'user' | 'assistant' | 'tool';
        content?: string;
        images?: { mimeType: string; data: string }[];
        toolCalls?: { id: string; name: string; args: Record<string, unknown> }[];
        toolResults?: { id: string; name: string; response: unknown }[];
      }>;
      temperature?: number;
    };

    // ---- Autenticação ------------------------------------------------------
    // A chave do servidor só é liberada para quem apresenta um id_token Google
    // válido. Chave BYOK (body.apiKey) continua funcionando para qualquer um —
    // nesse caso a cota é do próprio usuário, não da nossa.
    const auth = await resolveAuth(context.request, context.env);
    const reqKey = body.apiKey || context.request.headers.get('x-gemini-api-key');
    const userKey = (reqKey && reqKey.trim()) || '';
    const serverKey = context.env.GEMINI_API_KEY;

    const usingOwnKey = Boolean(userKey);
    const canUseServerKey =
      Boolean(serverKey && serverKey !== 'MY_GEMINI_API_KEY') && auth.canUseServerKey;

    if (!usingOwnKey && !canUseServerKey) {
      const authError = authErrorResponse(auth, Boolean(serverKey));
      if (authError) return authError;
      return Response.json(
        {
          error:
            'Cole sua chave gratuita do Google AI Studio em Provedores ou conecte sua conta Google para usar a chave do servidor.',
          code: 'NO_CREDENTIALS',
        },
        { status: 401 },
      );
    }

    const apiKey = usingOwnKey ? userKey : serverKey!;
    if (!usingOwnKey) {
      // Rate limit só faz sentido quando consumimos a NOSSA cota.
      const limit = limitFor(auth, false);
      const rl = checkRateLimit(authSubject(auth, context.request), limit);
      if (!rl.allowed) {
        const resp = rateLimitResponse(rl);
        const headers = new Headers(resp.headers);
        headers.set('X-RateLimit-Limit', String(limit));
        headers.set('X-RateLimit-Remaining', '0');
        headers.set('X-Auth-Subject', auth.identity ? 'user' : 'ip');
        return new Response(resp.body, { status: resp.status, headers });
      }
    }

    const model = normalizeTextModel(body.model);

    const contents: Array<{ role: 'user' | 'model'; parts: Record<string, unknown>[] }> = [];

    for (const msg of body.messages || []) {
      if (msg.role === 'user') {
        const parts: Record<string, unknown>[] = [];
        if (msg.content && msg.content.trim()) {
          parts.push({ text: msg.content });
        }
        if (Array.isArray(msg.images)) {
          for (const img of msg.images) {
            if (img?.data) {
              parts.push({
                inlineData: {
                  mimeType: img.mimeType || 'image/png',
                  data: img.data,
                },
              });
            }
          }
        }
        if (parts.length > 0) {
          contents.push({ role: 'user', parts });
        }
      } else if (msg.role === 'assistant') {
        const parts: Record<string, unknown>[] = [];
        if (msg.content && msg.content.trim()) {
          parts.push({ text: msg.content });
        }
        if (parts.length > 0) {
          contents.push({ role: 'model', parts });
        }
      } else if (msg.role === 'tool' && Array.isArray(msg.toolResults)) {
        const summary = msg.toolResults
          .map(tr => `Resultado (${tr.name}): ${JSON.stringify(tr.response)}`)
          .join('\n');
        if (summary) {
          contents.push({ role: 'user', parts: [{ text: summary }] });
        }
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: 'Olá' }] });
    }

    const payload: Record<string, unknown> = {
      contents,
      generationConfig: {
        temperature: body.temperature ?? 0.25,
      },
    };

    if (body.systemInstruction && body.systemInstruction.trim()) {
      payload.systemInstruction = {
        parts: [{ text: body.systemInstruction.trim() }],
      };
    }

    const host = 'https://' + 'generativelanguage.' + 'googleapis.com';
    const endpoint = `${host}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await resp.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
      error?: { message?: string; status?: string; code?: number };
    };

    if (!resp.ok) {
      const errMsg = data?.error?.message || data?.error?.status || `Erro HTTP ${resp.status}`;
      return Response.json({ error: `Gemini (${resp.status}): ${errMsg}` }, { status: resp.status });
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const text = parts.map(p => p.text || '').join('');

    return Response.json({
      text,
      toolCalls: [],
      rawModelParts: parts,
      model,
      usage: {
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: data.usageMetadata?.totalTokenCount ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
};
