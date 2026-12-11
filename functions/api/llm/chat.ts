/// <reference types="@cloudflare/workers-types" />
import { GoogleGenAI, Type, type Content, type Part } from '@google/genai';

interface Env {
  GEMINI_API_KEY?: string;
}

function mapSchemaType(val: unknown): Type {
  switch (String(val || '').toLowerCase()) {
    case 'number': return Type.NUMBER;
    case 'integer': return Type.INTEGER;
    case 'boolean': return Type.BOOLEAN;
    case 'array': return Type.ARRAY;
    case 'object': return Type.OBJECT;
    default: return Type.STRING;
  }
}

function convertSchema(schema: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!schema || typeof schema !== 'object') return undefined;
  const out: Record<string, unknown> = { type: mapSchemaType(schema.type) };
  if (typeof schema.description === 'string') out.description = schema.description;
  if (Array.isArray(schema.enum)) out.enum = schema.enum;
  if (Array.isArray(schema.required)) out.required = schema.required;
  if (schema.items && typeof schema.items === 'object') {
    out.items = convertSchema(schema.items as Record<string, unknown>);
  }
  if (schema.properties && typeof schema.properties === 'object') {
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema.properties as Record<string, unknown>)) {
      if (v && typeof v === 'object') props[k] = convertSchema(v as Record<string, unknown>);
    }
    out.properties = props;
  }
  return out;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  const apiKey = context.request.headers.get("x-gemini-api-key") || context.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return Response.json({ error: 'GEMINI_API_KEY não configurada nas Variáveis de Ambiente da Cloudflare Pages.' }, { status: 400 });
  }

  try {
    const body = (await context.request.json()) as {
      model?: string;
      systemInstruction?: string;
      messages?: Array<{
        role: 'user' | 'assistant' | 'tool';
        content?: string;
        images?: { mimeType: string; data: string }[];
        toolCalls?: { id: string; name: string; args: Record<string, unknown> }[];
        toolResults?: { id: string; name: string; response: unknown }[];
        rawModelParts?: Part[];
      }>;
      tools?: { name: string; description: string; parameters: Record<string, unknown> }[];
      temperature?: number;
    };

    const ai = new GoogleGenAI({ apiKey });
    const model = body.model || 'gemini-4-hydrogen';
    const contents: Content[] = [];

    for (const msg of body.messages || []) {
      if (msg.role === 'user') {
        const parts: Part[] = [];
        if (msg.content) parts.push({ text: msg.content });
        if (Array.isArray(msg.images)) {
          for (const img of msg.images) {
            if (img?.data) parts.push({ inlineData: { mimeType: img.mimeType || 'image/png', data: img.data } });
          }
        }
        if (parts.length > 0) contents.push({ role: 'user', parts });
      } else if (msg.role === 'assistant') {
        if (Array.isArray(msg.rawModelParts) && msg.rawModelParts.length > 0) {
          contents.push({ role: 'model', parts: msg.rawModelParts });
        } else {
          const parts: Part[] = [];
          if (msg.content) parts.push({ text: msg.content });
          if (Array.isArray(msg.toolCalls)) {
            for (const tc of msg.toolCalls) {
              parts.push({ functionCall: { id: tc.id, name: tc.name, args: tc.args } });
            }
          }
          if (parts.length > 0) contents.push({ role: 'model', parts });
        }
      } else if (msg.role === 'tool' && Array.isArray(msg.toolResults)) {
        const parts: Part[] = [];
        for (const tr of msg.toolResults) {
          const respObj = tr.response && typeof tr.response === 'object' && !Array.isArray(tr.response)
            ? (tr.response as Record<string, unknown>)
            : { result: tr.response };
          parts.push({ functionResponse: { id: tr.id, name: tr.name, response: respObj } });
        }
        if (parts.length > 0) contents.push({ role: 'user', parts });
      }
    }

    const functionDeclarations = (body.tools || []).map((t) => ({
      name: t.name,
      description: t.description,
      parameters: convertSchema(t.parameters),
    }));

    const result = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: body.systemInstruction,
        temperature: body.temperature ?? 0.25,
        tools: functionDeclarations.length > 0 ? [{ functionDeclarations }] : undefined,
      },
    });

    const candidate = result.candidates?.[0];
    const modelParts = candidate?.content?.parts || [];
    const text = modelParts.filter((p) => typeof p.text === 'string').map((p) => p.text).join('');
    const toolCalls = modelParts
      .filter((p) => p.functionCall)
      .map((p, idx) => ({
        id: p.functionCall?.id || `cf_tc_${Date.now()}_${idx}`,
        name: p.functionCall?.name || '',
        args: (p.functionCall?.args as Record<string, unknown>) || {},
      }));

    return Response.json({
      text,
      toolCalls,
      rawModelParts: modelParts,
      usage: {
        inputTokens: result.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: result.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: result.usageMetadata?.totalTokenCount ?? 0,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return Response.json({ error: message }, { status: 500 });
  }
};


