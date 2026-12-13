/// <reference types="@cloudflare/workers-types" />
import type { Env as AuthEnv } from '../../lib/googleAuth';

/**
 * Geração de imagem (Gemini / Nano Banana · Pollinations).
 *
 * Por que o Worker precisa do Gemini SDK (`@google/genai`) aqui e não no
 * `chat.ts`: o endpoint de imagem usa `imageConfig.aspectRatio`, que exige o
 * SDK oficial — a rota de chat usa fetch puro (mais leve no edge).
 *
 * Autenticação e rate limit seguem o mesmo contrato de `chat.ts`: a chave do
 * servidor só é usada com id_token Google válido; BYOK é livre.
 */
import { GoogleGenAI } from '@google/genai';
import {
  authErrorResponse,
  authSubject,
  checkRateLimit,
  limitFor,
  rateLimitResponse,
  resolveAuth,
} from '../../lib/googleAuth';

const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';
const KNOWN_IMAGE_MODELS = new Set([
  'gemini-3.1-flash-lite-image',
  'gemini-nano-banana-3',
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-image',
]);

interface Env extends AuthEnv {
  GEMINI_API_KEY?: string;
}

/** Estado do modelo padrão (documentado no catálogo): se falhar, 502 é honesto. */
export const onRequestPost: PagesFunction<Env> = async (context) => {
  const auth = await resolveAuth(context.request, context.env);
  const body = (await context.request.json().catch(() => ({}))) as {
    prompt?: string;
    model?: string;
    aspectRatio?: string;
    apiKey?: string;
    referenceImages?: { mimeType: string; data: string }[];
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
      Response.json(
        { error: 'Chave Gemini ausente no servidor. Configure-a ou cole a sua.' },
        { status: 401 },
      )
    );
  }
  if (!usingOwnKey) {
    const rl = checkRateLimit(authSubject(auth, context.request), limitFor(auth, false));
    if (!rl.allowed) return rateLimitResponse(rl);
  }

  if (!body.prompt || typeof body.prompt !== 'string') {
    return Response.json({ error: 'Prompt obrigatório.' }, { status: 400 });
  }

  const model = body.model && KNOWN_IMAGE_MODELS.has(body.model) ? body.model : DEFAULT_IMAGE_MODEL;
  const apiKey = usingOwnKey ? userKey : serverKey!;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [];
    for (const img of body.referenceImages ?? []) {
      if (img?.data) parts.push({ inlineData: { mimeType: img.mimeType || 'image/png', data: img.data } });
    }
    parts.push({ text: body.prompt });

    const response = await ai.models.generateContent({
      model,
      contents: { parts } as never,
      config: {
        imageConfig: { aspectRatio: body.aspectRatio || '1:1' },
      } as never,
    });

    let base64 = '';
    let mimeType = 'image/png';
    let text = '';
    for (const part of response.candidates?.[0]?.content?.parts ?? []) {
      if ((part as { thought?: boolean }).thought) continue;
      if (part.inlineData?.data) {
        base64 = part.inlineData.data;
        mimeType = part.inlineData.mimeType ?? 'image/png';
      } else if (part.text) {
        text += part.text;
      }
    }

    if (!base64) {
      return Response.json({ error: text || 'Modelo não retornou imagem.' }, { status: 502 });
    }

    return Response.json({
      base64,
      mimeType,
      imageDataUrl: `data:${mimeType};base64,${base64}`,
      text,
      model,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isRateOrAuth = /429|403|PERMISSION_DENIED|RESOURCE_EXHAUSTED/i.test(message);
    return Response.json({ error: message }, { status: isRateOrAuth ? 429 : 500 });
  }
};
