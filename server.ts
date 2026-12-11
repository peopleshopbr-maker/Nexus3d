import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type, type FunctionDeclaration, type Content, type Part } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface IncomingToolDecl {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

interface IncomingMessage {
  role: 'user' | 'assistant' | 'tool';
  content?: string;
  images?: { mimeType: string; data: string }[];
  toolCalls?: { id: string; name: string; args: Record<string, unknown> }[];
  toolResults?: { id: string; name: string; response: unknown }[];
  rawModelParts?: Part[];
}

function mapSchemaType(val: unknown): Type {
  switch (String(val || '').toLowerCase()) {
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'array':
      return Type.ARRAY;
    case 'object':
      return Type.OBJECT;
    case 'string':
    default:
      return Type.STRING;
  }
}

function convertSchema(schema: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!schema || typeof schema !== 'object') return undefined;
  const out: Record<string, unknown> = {
    type: mapSchemaType(schema.type),
  };
  if (typeof schema.description === 'string') out.description = schema.description;
  if (Array.isArray(schema.enum)) out.enum = schema.enum;
  if (Array.isArray(schema.required)) out.required = schema.required;
  if (schema.items && typeof schema.items === 'object') {
    out.items = convertSchema(schema.items as Record<string, unknown>);
  }
  if (schema.properties && typeof schema.properties === 'object') {
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(schema.properties as Record<string, unknown>)) {
      if (v && typeof v === 'object') {
        props[k] = convertSchema(v as Record<string, unknown>);
      }
    }
    out.properties = props;
  }
  return out;
}

function toGeminiContents(messages: IncomingMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    if (msg.role === 'user') {
      const parts: Part[] = [];
      if (msg.content) {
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
      if (Array.isArray(msg.rawModelParts) && msg.rawModelParts.length > 0) {
        contents.push({ role: 'model', parts: msg.rawModelParts });
      } else {
        const parts: Part[] = [];
        if (msg.content) parts.push({ text: msg.content });
        if (Array.isArray(msg.toolCalls)) {
          for (const tc of msg.toolCalls) {
            parts.push({
              functionCall: {
                id: tc.id,
                name: tc.name,
                args: tc.args,
              },
            });
          }
        }
        if (parts.length > 0) {
          contents.push({ role: 'model', parts });
        }
      }
    } else if (msg.role === 'tool' && Array.isArray(msg.toolResults)) {
      const parts: Part[] = [];
      for (const tr of msg.toolResults) {
        const respObj =
          tr.response && typeof tr.response === 'object' && !Array.isArray(tr.response)
            ? (tr.response as Record<string, unknown>)
            : { result: tr.response };
        parts.push({
          functionResponse: {
            id: tr.id,
            name: tr.name,
            response: respObj,
          },
        });
        // Attach screenshot inline if inspect_view returned base64 PNG
        if (
          tr.response &&
          typeof tr.response === 'object' &&
          'screenshotBase64' in tr.response &&
          typeof (tr.response as Record<string, unknown>).screenshotBase64 === 'string'
        ) {
          const b64 = (tr.response as Record<string, unknown>).screenshotBase64 as string;
          if (b64.length > 32) {
            parts.push({
              inlineData: {
                mimeType: 'image/png',
                data: b64,
              },
            });
          }
        }
      }
      if (parts.length > 0) {
        contents.push({ role: 'user', parts });
      }
    }
  }
  return contents;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req, res) => {
    const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, geminiConfigured: configured });
  });

  app.get('/api/llm/models', (_req, res) => {
    res.json({
      gemini: [
        { id: 'gemini-4-hydrogen', label: 'Gemini 4 Flash (Hydrogen)', tier: 'free', role: 'agent' },
        { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', tier: 'free', role: 'fast' },
        { id: 'gemini-4-neon', label: 'Gemini 4 Pro (Neon)', tier: 'paid', role: 'agent' },
        { id: 'gemini-3.1-flash-lite-image', label: 'Gemini 3.1 Image', tier: 'paid', role: 'image' },
        { id: 'gemini-embedding-2', label: 'Gemini Embedding 2', tier: 'free', role: 'embeddings' },
      ],
    });
  });

  app.post('/api/llm/test', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(400).json({ ok: false, error: 'GEMINI_API_KEY não configurada no ambiente do servidor.' });
      return;
    }
    try {
      const model = typeof req.body?.model === 'string' ? req.body.model : 'gemini-3.5-flash-lite';
      const result = await ai.models.generateContent({
        model,
        contents: 'Responda apenas OK.',
      });
      res.json({ ok: true, model, text: result.text ?? 'OK' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.status(502).json({ ok: false, error: msg });
    }
  });

  app.post('/api/llm/image', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(400).json({ error: 'GEMINI_API_KEY ausente no servidor.' });
      return;
    }
    try {
      const {
        prompt,
        model = 'gemini-3.1-flash-lite-image',
        aspectRatio = '1:1',
        referenceImages = [],
      } = req.body as {
        prompt: string;
        model?: string;
        aspectRatio?: string;
        referenceImages?: { mimeType: string; data: string }[];
      };

      if (!prompt || typeof prompt !== 'string') {
        res.status(400).json({ error: 'Prompt obrigatório.' });
        return;
      }

      const parts: Part[] = [];
      for (const img of referenceImages) {
        if (img?.data) {
          parts.push({ inlineData: { mimeType: img.mimeType || 'image/png', data: img.data } });
        }
      }
      parts.push({ text: prompt });

      const response = await ai.models.generateContent({
        model,
        contents: { parts },
        config: {
          imageConfig: {
            aspectRatio,
          },
        },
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
        res.status(502).json({ error: text || 'Modelo não retornou imagem.' });
        return;
      }

      res.json({
        base64,
        mimeType,
        imageDataUrl: `data:${mimeType};base64,${base64}`,
        text,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isRateOrAuth = /429|403|PERMISSION_DENIED|RESOURCE_EXHAUSTED/i.test(message);
      res.status(isRateOrAuth ? 429 : 500).json({ error: message });
    }
  });

  app.post('/api/llm/embed', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(400).json({ error: 'GEMINI_API_KEY ausente no servidor.' });
      return;
    }
    try {
      const {
        text,
        imageBase64,
        mimeType = 'image/png',
        model = 'gemini-embedding-2',
      } = req.body as {
        text?: string;
        imageBase64?: string;
        mimeType?: string;
        model?: string;
      };

      const contents: (string | { inlineData: { data: string; mimeType: string } })[] = [];
      if (text) contents.push(text);
      if (imageBase64) contents.push({ inlineData: { data: imageBase64, mimeType } });
      if (contents.length === 0) {
        res.status(400).json({ error: 'Texto ou imagem obrigatório para embedding.' });
        return;
      }

      const result = await ai.models.embedContent({
        model,
        contents,
      });

      const values = result.embeddings?.[0]?.values ?? [];
      res.json({ values });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/llm/chat', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(400).json({
        error: 'GEMINI_API_KEY ausente no servidor. Configure a chave Gemini no painel Secrets do ambiente.',
      });
      return;
    }

    try {
      const {
        model = DEFAULT_MODEL,
        systemInstruction = '',
        messages = [],
        tools = [],
        temperature = 0.3,
        stream = false,
      } = req.body as {
        model?: string;
        systemInstruction?: string;
        messages?: IncomingMessage[];
        tools?: IncomingToolDecl[];
        temperature?: number;
        stream?: boolean;
      };

      const contents = toGeminiContents(messages);
      const functionDeclarations: FunctionDeclaration[] = Array.isArray(tools)
        ? tools.map(t => ({
            name: t.name,
            description: t.description,
            parameters: convertSchema(t.parameters) as FunctionDeclaration['parameters'],
          }))
        : [];

      const config: Record<string, unknown> = {
        temperature,
      };
      if (systemInstruction) {
        config.systemInstruction = systemInstruction;
      }
      if (functionDeclarations.length > 0) {
        config.tools = [{ functionDeclarations }];
      }

      if (stream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');

        const streamResp = await ai.models.generateContentStream({
          model,
          contents,
          config,
        });

        let fullText = '';
        const collectedParts: Part[] = [];
        const collectedCalls: { id: string; name: string; args: Record<string, unknown> }[] = [];
        let usage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

        for await (const chunk of streamResp) {
          const chunkText = chunk.text ?? '';
          if (chunkText) {
            fullText += chunkText;
            res.write(`data: ${JSON.stringify({ type: 'delta', text: chunkText })}\n\n`);
          }
          const candParts = chunk.candidates?.[0]?.content?.parts;
          if (Array.isArray(candParts)) {
            for (const part of candParts) {
              collectedParts.push(part);
              if (part.functionCall) {
                collectedCalls.push({
                  id: part.functionCall.id || `call_${Date.now()}_${collectedCalls.length}`,
                  name: part.functionCall.name || 'unknown',
                  args: (part.functionCall.args as Record<string, unknown>) || {},
                });
              }
            }
          }
          if (chunk.usageMetadata) {
            usage = {
              inputTokens: chunk.usageMetadata.promptTokenCount ?? 0,
              outputTokens: chunk.usageMetadata.candidatesTokenCount ?? 0,
              totalTokens: chunk.usageMetadata.totalTokenCount ?? 0,
            };
          }
        }

        res.write(
          `data: ${JSON.stringify({
            type: 'done',
            text: fullText,
            toolCalls: collectedCalls,
            rawModelParts: collectedParts,
            usage,
          })}\n\n`
        );
        res.end();
        return;
      }

      const response = await ai.models.generateContent({
        model,
        contents,
        config,
      });

      const candidateParts = response.candidates?.[0]?.content?.parts ?? [];
      const calls = (response.functionCalls ?? []).map((fc, idx) => ({
        id: fc.id || `call_${Date.now()}_${idx}`,
        name: fc.name || 'unknown',
        args: (fc.args as Record<string, unknown>) || {},
      }));

      res.json({
        text: response.text ?? '',
        toolCalls: calls,
        rawModelParts: candidateParts,
        usage: {
          inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
          totalTokens: response.usageMetadata?.totalTokenCount ?? 0,
        },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isRateLimit = /429|RESOURCE_EXHAUSTED|quota|rate/i.test(message);
      if (res.headersSent) {
        res.write(`data: ${JSON.stringify({ type: 'error', error: message, retryable: isRateLimit })}\n\n`);
        res.end();
      } else {
        res.status(isRateLimit ? 429 : 500).json({ error: message, retryable: isRateLimit });
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Mixar Web] Server running at http://0.0.0.0:${PORT}`);
  });
}

startServer().catch(err => {
  console.error('[Mixar Web] Failed to start server:', err);
  process.exit(1);
});
