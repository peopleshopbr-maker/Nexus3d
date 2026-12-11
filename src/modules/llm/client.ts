import type { LLMProviderConfig, LLMProviderId } from '../../store/types';

export interface LLMToolDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface LLMToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LLMMessage {
  role: 'user' | 'assistant' | 'tool';
  content?: string;
  images?: { mimeType: string; data: string }[];
  toolCalls?: LLMToolCall[];
  toolResults?: { id: string; name: string; response: unknown }[];
  rawModelParts?: unknown[];
}

export interface LLMChatRequest {
  provider: LLMProviderId;
  providerConfig: LLMProviderConfig;
  model: string;
  systemInstruction: string;
  messages: LLMMessage[];
  tools: LLMToolDeclaration[];
  stream?: boolean;
  onToken?: (delta: string) => void;
  signal?: AbortSignal;
}

export interface LLMChatResponse {
  text: string;
  toolCalls: LLMToolCall[];
  rawModelParts?: unknown[];
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function callWithRetry<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  let attempt = 0;
  while (true) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await fn();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /429|rate|quota|503|temporarily/i.test(msg);
      if (!isRetryable || attempt >= 2) throw err;
      attempt++;
      await sleep(700 * Math.pow(2, attempt));
    }
  }
}

async function chatGemini(req: LLMChatRequest): Promise<LLMChatResponse> {
  const resp = await fetch('/api/llm/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(req.providerConfig.apiKey ? { 'x-gemini-api-key': req.providerConfig.apiKey } : {}) },
    signal: req.signal,
    body: JSON.stringify({
      model: req.model,
      systemInstruction: req.systemInstruction,
      messages: req.messages,
      tools: req.tools,
      stream: Boolean(req.stream),
      temperature: 0.25,
    }),
  });

  if (!resp.ok) {
    let errText = `HTTP ${resp.status}`;
    try {
      const errJson = (await resp.json()) as { error?: string };
      if (errJson.error) errText = errJson.error;
    } catch {
      // ignore
    }
    throw new Error(errText);
  }

  if (req.stream && resp.body) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finalRes: LLMChatResponse = {
      text: '',
      toolCalls: [],
      usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payloadStr = trimmed.slice(5).trim();
        if (!payloadStr) continue;
        try {
          const evt = JSON.parse(payloadStr) as {
            type: string;
            text?: string;
            toolCalls?: LLMToolCall[];
            rawModelParts?: unknown[];
            usage?: LLMChatResponse['usage'];
            error?: string;
          };
          if (evt.type === 'delta' && evt.text) {
            req.onToken?.(evt.text);
          } else if (evt.type === 'done') {
            finalRes = {
              text: evt.text ?? '',
              toolCalls: evt.toolCalls ?? [],
              rawModelParts: evt.rawModelParts,
              usage: evt.usage ?? finalRes.usage,
            };
          } else if (evt.type === 'error') {
            throw new Error(evt.error || 'Erro no stream Gemini');
          }
        } catch (parseErr) {
          if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
            throw parseErr;
          }
        }
      }
    }
    return finalRes;
  }

  return (await resp.json()) as LLMChatResponse;
}

async function chatOpenAICompatible(req: LLMChatRequest): Promise<LLMChatResponse> {
  const { endpointUrl, apiKey } = req.providerConfig;
  if (!endpointUrl) throw new Error('Endpoint URL não configurado.');
  if (req.provider !== 'local' && !apiKey) {
    throw new Error(`Chave API ausente para ${req.providerConfig.label}. Configure em Provedores.`);
  }

  const oaiMessages: Record<string, unknown>[] = [{ role: 'system', content: req.systemInstruction }];
  for (const m of req.messages) {
    if (m.role === 'user') {
      if (m.images && m.images.length > 0) {
        const contentParts: Record<string, unknown>[] = [];
        if (m.content) contentParts.push({ type: 'text', text: m.content });
        for (const img of m.images) {
          contentParts.push({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` },
          });
        }
        oaiMessages.push({ role: 'user', content: contentParts });
      } else {
        oaiMessages.push({ role: 'user', content: m.content ?? '' });
      }
    } else if (m.role === 'assistant') {
      const msgObj: Record<string, unknown> = {
        role: 'assistant',
        content: m.content ?? null,
      };
      if (m.toolCalls && m.toolCalls.length > 0) {
        msgObj.tool_calls = m.toolCalls.map(tc => ({
          id: tc.id,
          type: 'function',
          function: {
            name: tc.name,
            arguments: JSON.stringify(tc.args),
          },
        }));
      }
      oaiMessages.push(msgObj);
    } else if (m.role === 'tool' && m.toolResults) {
      for (const tr of m.toolResults) {
        oaiMessages.push({
          role: 'tool',
          tool_call_id: tr.id,
          content: JSON.stringify(tr.response),
        });
      }
    }
  }

  const oaiTools = req.tools.map(t => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    },
  }));

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const resp = await fetch(endpointUrl, {
    method: 'POST',
    headers,
    signal: req.signal,
    body: JSON.stringify({
      model: req.model,
      messages: oaiMessages,
      tools: oaiTools,
      temperature: 0.25,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Erro ${req.providerConfig.label} (${resp.status}): ${txt.slice(0, 240)}`);
  }

  const data = (await resp.json()) as {
    choices?: {
      message?: {
        content?: string | null;
        tool_calls?: { id: string; function: { name: string; arguments: string } }[];
      };
    }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  };

  const msg = data.choices?.[0]?.message;
  const text = msg?.content || '';
  if (text && req.onToken) req.onToken(text);

  const toolCalls: LLMToolCall[] = (msg?.tool_calls ?? []).map((tc, i) => {
    let parsedArgs: Record<string, unknown> = {};
    try {
      parsedArgs = JSON.parse(tc.function.arguments || '{}') as Record<string, unknown>;
    } catch {
      parsedArgs = {};
    }
    return {
      id: tc.id || `oai_${Date.now()}_${i}`,
      name: tc.function.name,
      args: parsedArgs,
    };
  });

  return {
    text,
    toolCalls,
    usage: {
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      totalTokens: data.usage?.total_tokens ?? 0,
    },
  };
}

async function chatAnthropic(req: LLMChatRequest): Promise<LLMChatResponse> {
  const { endpointUrl, apiKey } = req.providerConfig;
  if (!apiKey) throw new Error('Chave Anthropic ausente. Configure em Provedores.');

  const messages: Record<string, unknown>[] = [];
  for (const m of req.messages) {
    if (m.role === 'user') {
      const blocks: Record<string, unknown>[] = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const img of m.images || []) {
        blocks.push({
          type: 'image',
          source: { type: 'base64', media_type: img.mimeType, data: img.data },
        });
      }
      messages.push({ role: 'user', content: blocks });
    } else if (m.role === 'assistant') {
      const blocks: Record<string, unknown>[] = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const tc of m.toolCalls || []) {
        blocks.push({ type: 'tool_use', id: tc.id, name: tc.name, input: tc.args });
      }
      messages.push({ role: 'assistant', content: blocks });
    } else if (m.role === 'tool' && m.toolResults) {
      messages.push({
        role: 'user',
        content: m.toolResults.map(tr => ({
          type: 'tool_result',
          tool_use_id: tr.id,
          content: JSON.stringify(tr.response),
        })),
      });
    }
  }

  const tools = req.tools.map(t => ({
    name: t.name,
    description: t.description,
    input_schema: t.parameters,
  }));

  const resp = await fetch(endpointUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    signal: req.signal,
    body: JSON.stringify({
      model: req.model,
      max_tokens: 4096,
      system: req.systemInstruction,
      messages,
      tools,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Erro Anthropic (${resp.status}): ${txt.slice(0, 240)}`);
  }

  const data = (await resp.json()) as {
    content?: { type: string; text?: string; id?: string; name?: string; input?: Record<string, unknown> }[];
    usage?: { input_tokens?: number; output_tokens?: number };
  };

  let text = '';
  const toolCalls: LLMToolCall[] = [];
  for (const blk of data.content || []) {
    if (blk.type === 'text' && blk.text) text += blk.text;
    if (blk.type === 'tool_use' && blk.name) {
      toolCalls.push({
        id: blk.id || `ant_${Date.now()}_${toolCalls.length}`,
        name: blk.name,
        args: blk.input || {},
      });
    }
  }
  if (text && req.onToken) req.onToken(text);

  const inTok = data.usage?.input_tokens ?? 0;
  const outTok = data.usage?.output_tokens ?? 0;
  return {
    text,
    toolCalls,
    usage: { inputTokens: inTok, outputTokens: outTok, totalTokens: inTok + outTok },
  };
}

export const LLMClient = {
  async chat(req: LLMChatRequest): Promise<LLMChatResponse> {
    return callWithRetry(async () => {
      if (req.provider === 'gemini') {
        return chatGemini(req);
      }
      if (req.provider === 'anthropic') {
        return chatAnthropic(req);
      }
      return chatOpenAICompatible(req);
    }, req.signal);
  },

  async testConnection(provider: LLMProviderId, config: LLMProviderConfig): Promise<{ ok: boolean; message: string }> {
    try {
      if (provider === 'gemini') {
        const resp = await fetch('/api/llm/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: config.selectedModel }),
        });
        const data = (await resp.json()) as { ok: boolean; error?: string; text?: string };
        return data.ok
          ? { ok: true, message: `Conectado ao servidor Gemini (${config.selectedModel})` }
          : { ok: false, message: data.error || 'Falha na conexão Gemini' };
      }

      const res = await this.chat({
        provider,
        providerConfig: config,
        model: config.selectedModel,
        systemInstruction: 'Responda apenas OK.',
        messages: [{ role: 'user', content: 'OK?' }],
        tools: [],
        stream: false,
      });
      return { ok: true, message: `Conectado (${res.text.slice(0, 40) || 'OK'})` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : String(err) };
    }
  },
};

