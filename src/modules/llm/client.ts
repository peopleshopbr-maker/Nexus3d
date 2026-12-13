import type { LLMProviderConfig, LLMProviderId } from '../../store/types';
import { normalizeGeminiModelId } from '../../config/geminiModels';
import { workerAuthHeaders } from '../../lib/workerAuth';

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

/**
 * Endpoints padrão por provedor. Usados quando `endpointUrl` está vazio e
 * sempre normalizados (sem barras finais) para evitar URLs com `//` que
 * quebram em proxies/gateways e dão 404.
 */
const DEFAULT_PROVIDER_ENDPOINTS: Record<LLMProviderId, string> = {
  gemini: '/api/llm/chat',
  openai: 'https://api.openai.com/v1/chat/completions',
  anthropic: 'https://api.anthropic.com/v1/messages',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  local: 'http://localhost:11434/v1/chat/completions',
};

/**
 * Normaliza a URL do provedor:
 *  - vazio/valores antigos não-URL → endpoint padrão do provedor;
 *  - remove barras finais (exceto na raiz `/`);
 *  - mantém protocolo/caminho/query intactos.
 */
export function resolveProviderEndpoint(provider: LLMProviderId, raw?: string | null): string {
  const fallback = DEFAULT_PROVIDER_ENDPOINTS[provider];
  const trimmed = (raw ?? '').trim();
  if (!trimmed || trimmed === fallback) return fallback;
  // Só aceita o que o fetch interpreta como URL: absoluta (http/https) ou
  // caminho absoluto do próprio site (`/api/...`, útil para proxies no Worker).
  const looksLikeUrl = trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed);
  if (!looksLikeUrl) return fallback;
  const withoutTrailingSlashes = trimmed.replace(/\/+$/, '');
  if (!withoutTrailingSlashes) return '/';
  return withoutTrailingSlashes;
}

function isAbsoluteUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

/**
 * Constrói a URL de `generateContent` do Gemini num endpoint customizado,
 * aceitando as três formas que proxies/gateways reais usam:
 *   …/v1beta/models/{model}:generateContent · …/v1beta · …/v1beta/
 * e caminhos relativos ao próprio site (`/api/gemini/v1beta`).
 */
export function buildGeminiGenerateUrl(baseUrl: string, model: string): string {
  // Separa query/hash: `https://gw/x?key=…` não pode virar `?key=…/models/…`.
  const [beforeQuery, queryAndHash = ''] = baseUrl.split('?');
  const base = beforeQuery.replace(/\/+$/, '');
  const suffix = queryAndHash ? `?${queryAndHash}` : '';
  const modelPath = `models/${encodeURIComponent(model)}:generateContent`;
  if (/:generateContent$/i.test(base)) return `${base}${suffix}`;
  if (/\/v1(beta)?$/i.test(base)) return `${base}/${modelPath}${suffix}`;
  if (/\/models$/i.test(base)) return `${base}/${encodeURIComponent(model)}:generateContent${suffix}`;
  return `${base}/${modelPath}${suffix}`;
}

/** Anexa a chave apenas quando ela existe e o destino é a API oficial ou caminho relativo. */
function withGeminiKey(url: string, apiKey: string): string {
  const key = (apiKey || '').trim();
  if (!key) return url; // proxy/gateway que injeta a chave no servidor
  if (/[?&]key=/.test(url)) return url;
  return `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;
}

/** Headers autenticados aceitos pela API oficial (x-goog-api-key) e gateways. */
function geminiHeaders(apiKey: string): Record<string, string> {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
}

/**
 * Headers para conversas com o gateway Ollama: se o usuário não configurou uma
 * `apiKey`, NÃO enviamos `Authorization: Bearer ollama` — gateways reais
 * (LiteLLM, Open WebUI, Portkey) recusam o token fictício com 401.
 */
function openaiCompatibleHeaders(provider: LLMProviderId, apiKey?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const key = (apiKey ?? '').trim();
  const isPlaceholder = provider === 'local' && key === 'ollama';
  if (key && !isPlaceholder) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Cabeçalhos para as rotas `/api/llm/*` do Cloudflare Worker.
 * O id_token Google (quando o usuário conectou a conta) é enviado como
 * `Authorization: Bearer <id_token>` e validado no Worker — é o que permite
 * usar a chave GEMINI_API_KEY do servidor sem abrir a cota para anônimos.
 */
function requestHeaders(): Record<string, string> {
  return workerAuthHeaders();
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

function normalizeGeminiModel(rawModel?: string): string {
  // Fonte única: src/config/geminiModels.ts (alto-fallback para gemini-4-hydrogen).
  return normalizeGeminiModelId(rawModel, 'agent');
}

function sanitizeGeminiSchema(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== 'object') {
    return { type: 'OBJECT', properties: {} };
  }
  const src = schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};

  if (typeof src.type === 'string') {
    out.type = src.type.toUpperCase();
  } else if (Array.isArray(src.type)) {
    const validType = src.type.find(t => t !== 'null' && typeof t === 'string');
    out.type = validType ? validType.toUpperCase() : 'STRING';
    if (src.type.includes('null')) out.nullable = true;
  }

  if (typeof src.description === 'string') out.description = src.description;
  if (Array.isArray(src.enum)) out.enum = src.enum;

  if (src.properties && typeof src.properties === 'object') {
    const props: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(src.properties as Record<string, unknown>)) {
      props[k] = sanitizeGeminiSchema(v);
    }
    out.properties = props;
  }
  if (src.items && typeof src.items === 'object') {
    out.items = sanitizeGeminiSchema(src.items);
  }
  if (Array.isArray(src.required)) {
    out.required = src.required;
  }
  return out;
}

export type ActionTrigger =
  | 'create'
  | 'transform'
  | 'delete'
  | 'animate'
  | 'rig'
  | 'material'
  | 'scene';

/** Ordem de avaliação: mais específico primeiro ("crie uma animação" → animate). */
const TRIGGER_PRIORITY: ActionTrigger[] = ['rig', 'animate', 'material', 'scene', 'transform', 'delete', 'create'];

/**
 * Verbos de MUTAÇÃO da cena/viewport. Perguntas conceituais ("o que é um
 * rig?", "como funciona a câmera?") não podem casar aqui — por isso cada grupo
 * exige uma construção de comando, não só o substantivo.
 */
const ACTION_PATTERNS: Array<{ trigger: ActionTrigger; patterns: RegExp[] }> = [
  {
    trigger: 'create',
    patterns: [
      /\b(crie|criar|cria|adiciona(r|)|adiciona|insira|inserir|construa|construir|modele|modelar|desenhe|desenhar|gere|gerar|make|create|add)\b.{0,60}\b(um|uma|o|a|dois|duas|tr[eê]s|alguns|algumas|cube|cubo|esfera|sphere|cube|cilindro|plano|plane|objeto|character|personagem|modelo|mesh|luz|light|c[aâ]mera|camera)\b/i,
      /\b(crie|criar|adicione|adiciona|insira|construa|modele|desenhe|gere|make|create|add)\s+\w+/i,
    ],
  },
  {
    trigger: 'transform',
    patterns: [
      /\b(mova|mover|mova|move|posicione|posicionar|col[oa]que|reposicione|translate|translate)\b/i,
      /\b(rotacione|rotacionar|gire|girar|rotate)\b/i,
      /\b(escale|escalar|redimensione|redimensionar|scale|resize)\b/i,
    ],
  },
  {
    trigger: 'delete',
    patterns: [/\b(delete|delete|apague|apagar|remova|remover|exclua|excluo|excluir)\b/i],
  },
  {
    trigger: 'animate',
    patterns: [
      /\b(anime|animar|animate|anima[cç][aã]o|keyframe|renderize|renderizar|bake)\b/i,
      /\b(crie|adicionar|adicionar|inserir)\b.{0,20}\b(anima[cç][aã]o|keyframe)\b/i,
    ],
  },
  {
    trigger: 'rig',
    patterns: [
      /\b(rigue|rigar|rigging|rig it|esqueleto|skeleton|ik|fk)\b.{0,40}\b(nesse|neste|no|na|este|essa|objeto|personagem|modelo|mesh)\b/i,
      /\b(crie|adicionar|adicionar|inserir|aplique|aplicar)\b.{0,25}\b(rig|esqueleto|skeleton)\b/i,
    ],
  },
  {
    trigger: 'material',
    patterns: [
      /\b(pinte|pintar|paint|colorir|aplique|aplicar)\b.{0,30}\b(material|textura|texture|cor|color)\b/i,
    ],
  },
  {
    trigger: 'scene',
    patterns: [
      /\b(oculte|ocultar|hide|mostre|mostrar|show)\b.{0,30}\b(objeto|cubo|esfera|mesh|objeto|grid|grid)\b/i,
      /\b(adicione|adicionar|inserir)\b.{0,20}\b(luz|light|sol|lumin[aá]ria)\b/i,
      /\b(c[aâ]mera|camera)\b.{0,25}\b(focal|foco|fov|lerp)\b/i,
    ],
  },
];

/**
 * Detecta intenção REAL de manipulação da cena no texto do usuário.
 *
 * Usar `mode: ANY` no Gemini obriga o modelo a chamar uma função — por isso
 * o gatilho precisa ser conservador: só verbos de comando casam. Substantivos
 * soltos, perguntas ("o que é um rig?") e conversa continuam em `AUTO`.
 */
export function detectActionTrigger(text: string): ActionTrigger | null {
  const clean = (text || '').trim();
  if (!clean) return null;
  // Perguntas buscam informação, não execução.
  if (/\?\s*$/.test(clean) || /^(o que|que é|como|por que|porque|qual|quais|explique|explica|me explique)/i.test(clean)) {
    return null;
  }
  // Grupos ordenados por especificidade: animação/material/rig/objeto nomeados
  // antes de create/transform — "crie uma animação" é animate, não create.
  for (const { trigger, patterns } of [...ACTION_PATTERNS].sort(
    (a, b) => TRIGGER_PRIORITY.indexOf(a.trigger) - TRIGGER_PRIORITY.indexOf(b.trigger),
  )) {
    if (patterns.some(p => p.test(clean))) return trigger;
  }
  return null;
}

function extractActionToolCallsFromText(rawText: string, tools: LLMToolDeclaration[]): LLMToolCall[] {
  const extracted: LLMToolCall[] = [];
  if (!rawText || tools.length === 0) return extracted;

  const candidates: string[] = [];
  const fencedRegex = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null;
  while ((match = fencedRegex.exec(rawText)) !== null) {
    if (match[1]) candidates.push(match[1].trim());
  }

  if (candidates.length === 0) {
    const rawTrimmed = rawText.trim();
    if (rawTrimmed.startsWith('{') || rawTrimmed.startsWith('[')) {
      candidates.push(rawTrimmed);
    } else {
      const inlineMatches = rawTrimmed.match(/\{[\s\S]*?"action"\s*:[\s\S]*?\}/g);
      if (inlineMatches) {
        candidates.push(...inlineMatches);
      }
    }
  }

  const pushParsedItem = (item: unknown, idx: number) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return;
    const obj = item as Record<string, unknown>;
    const actionRaw =
      typeof obj.action === 'string'
        ? obj.action
        : typeof obj.tool === 'string'
          ? obj.tool
          : typeof obj.name === 'string' && obj.args
            ? obj.name
            : '';

    if (!actionRaw) return;
    const normalizedAction = actionRaw.trim().toLowerCase();
    const matchedTool = tools.find(t => {
      const tn = t.name.toLowerCase();
      return tn === normalizedAction || tn.endsWith(`_${normalizedAction}`) || tn.endsWith(`.${normalizedAction}`);
    });

    if (matchedTool) {
      const argsObj =
        obj.args && typeof obj.args === 'object' && !Array.isArray(obj.args)
          ? (obj.args as Record<string, unknown>)
          : (() => {
              const copy = { ...obj };
              delete copy.action;
              delete copy.tool;
              return copy;
            })();

      extracted.push({
        id: `gem_auto_${Date.now()}_${idx}`,
        name: matchedTool.name,
        args: argsObj,
      });
    }
  };

  candidates.forEach((block, bIdx) => {
    try {
      const parsed = JSON.parse(block);
      if (Array.isArray(parsed)) {
        parsed.forEach((el, eIdx) => pushParsedItem(el, bIdx * 100 + eIdx));
      } else {
        pushParsedItem(parsed, bIdx);
      }
    } catch {
      // ignora blocos nao JSON
    }
  });

  return extracted;
}

/** URL final do `generateContent` para o caminho BYOK (custom ou oficial). */
export function resolveGeminiGenerateEndpoint(providerConfig: LLMProviderConfig, model: string, apiKey: string): string {
  const configured = resolveProviderEndpoint('gemini', providerConfig?.endpointUrl);
  const base = configured === DEFAULT_PROVIDER_ENDPOINTS.gemini
    ? 'https://generativelanguage.googleapis.com/v1beta'
    : configured;
  const url = withGeminiKey(buildGeminiGenerateUrl(base, model), apiKey);
  // Proxies relativos ao próprio site requerem barra inicial para o fetch resolver o origin.
  return isAbsoluteUrl(url) ? url : `/${url.replace(/^\/+/, '')}`;
}

/** true quando o usuário configurou um endpoint próprio (proxy/gateway). */
function hasCustomEndpoint(provider: LLMProviderId, raw?: string | null): boolean {
  const resolved = resolveProviderEndpoint(provider, raw);
  return resolved !== DEFAULT_PROVIDER_ENDPOINTS[provider];
}

async function chatGemini(req: LLMChatRequest): Promise<LLMChatResponse> {
  const safeModel = normalizeGeminiModel(req.model);
  const customApiKey = req.providerConfig?.apiKey?.trim();
  // Chamada direta quando há chave BYOK OU um proxy configurado (gateway que
  // injeta a chave no servidor também é válido — endpointUrl manda).
  const useDirectEndpoint =
    Boolean(customApiKey) || hasCustomEndpoint('gemini', req.providerConfig?.endpointUrl);
  const contents: Array<{ role: 'user' | 'model'; parts: Record<string, unknown>[] }> = [];

  const toolNamesList = (req.tools || []).map(t => t.name).join(', ');
  const enhancedSystemInstruction = [
    req.systemInstruction?.trim() || '',
    toolNamesList
      ? `\n[MODO EXECUTOR 3D ATIVO]: Nunca explique passos manualmente nem peça confirmação para criar objetos. Execute diretamente usando as ferramentas disponíveis (${toolNamesList}). Se precisar criar múltiplos objetos (ex: corpo, cabeça, braços, pernas, luzes, keyframes), chame várias ferramentas em sequência na mesma resposta para economizar requisições.`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  if (useDirectEndpoint) {
    for (const msg of req.messages || []) {
      if (msg.role === 'user') {
        const parts: Record<string, unknown>[] = [];
        if (msg.content && msg.content.trim()) parts.push({ text: msg.content });
        if (Array.isArray(msg.images)) {
          for (const img of msg.images) {
            if (img?.data) {
              parts.push({
                inlineData: { mimeType: img.mimeType || 'image/png', data: img.data },
              });
            }
          }
        }
        if (parts.length > 0) contents.push({ role: 'user', parts });
      } else if (msg.role === 'assistant') {
        if (Array.isArray(msg.rawModelParts) && msg.rawModelParts.length > 0) {
          contents.push({ role: 'model', parts: msg.rawModelParts as Record<string, unknown>[] });
        } else {
          const parts: Record<string, unknown>[] = [];
          if (msg.content && msg.content.trim()) parts.push({ text: msg.content });
          if (Array.isArray(msg.toolCalls)) {
            for (const tc of msg.toolCalls) {
              parts.push({ functionCall: { name: tc.name, args: tc.args } });
            }
          }
          if (parts.length > 0) contents.push({ role: 'model', parts });
        }
      } else if (msg.role === 'tool' && Array.isArray(msg.toolResults)) {
        const parts: Record<string, unknown>[] = [];
        for (const tr of msg.toolResults) {
          const respObj =
            tr.response && typeof tr.response === 'object' && !Array.isArray(tr.response)
              ? (tr.response as Record<string, unknown>)
              : { result: tr.response };
          parts.push({
            functionResponse: {
              name: tr.name,
              response: respObj,
            },
          });
        }
        if (parts.length > 0) contents.push({ role: 'user', parts });
      }
    }

    if (contents.length === 0) {
      contents.push({ role: 'user', parts: [{ text: 'Olá' }] });
    }

    const functionDeclarations = (req.tools || []).map(t => ({
      name: t.name,
      description: t.description,
      parameters: sanitizeGeminiSchema(t.parameters),
    }));

    const basePayload: Record<string, unknown> = {
      contents,
      generationConfig: { temperature: 0.2 },
    };

    if (enhancedSystemInstruction) {
      basePayload.systemInstruction = { parts: [{ text: enhancedSystemInstruction }] };
    }

    // Gatilho conservador: só mutações claras da cena forçam ANY.
    const latestUserMsg = [...req.messages].reverse().find(m => m.role === 'user');
    const actionTrigger = detectActionTrigger(latestUserMsg?.content || '');
    const forceFunctionCalling = actionTrigger !== null;

    const payloadWithTools: Record<string, unknown> =
      functionDeclarations.length > 0
        ? {
            ...basePayload,
            tools: [{ functionDeclarations }],
            toolConfig: { functionCallingConfig: { mode: forceFunctionCalling ? 'ANY' : 'AUTO' } },
          }
        : basePayload;

    const endpoint = resolveGeminiGenerateEndpoint(req.providerConfig, safeModel, customApiKey ?? '');
    const requestHeadersInit = customApiKey ? geminiHeaders(customApiKey) : { 'Content-Type': 'application/json' };

    let resp = await fetch(endpoint, {
      method: 'POST',
      headers: requestHeadersInit,
      signal: req.signal,
      body: JSON.stringify(payloadWithTools),
    });

    if (!resp.ok && resp.status === 400 && functionDeclarations.length > 0) {
      const compactCatalog = (req.tools || [])
        .map(t => `- ${t.name}: ${t.description} | params: ${JSON.stringify(t.parameters)}`)
        .join('\n');

      const fallbackSystem = `${enhancedSystemInstruction}\n\nPara executar comandos na cena 3D, responda EXCLUSIVAMENTE com um bloco \`\`\`json contendo um array de objetos no formato [{"action": "nome_da_ferramenta", ...parametros}]. Ferramentas:\n${compactCatalog}`;

      resp = await fetch(endpoint, {
        method: 'POST',
        headers: requestHeadersInit,
        signal: req.signal,
        body: JSON.stringify({
          ...basePayload,
          systemInstruction: { parts: [{ text: fallbackSystem }] },
        }),
      });
    }

    const data = (await resp.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: { name?: string; args?: Record<string, unknown> };
          }>;
        };
      }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
      error?: { message?: string; status?: string };
    };

    if (!resp.ok) {
      throw new Error(data?.error?.message || data?.error?.status || `Erro Gemini (${resp.status})`);
    }

    const parts = data.candidates?.[0]?.content?.parts || [];
    const rawText = parts.filter(p => typeof p.text === 'string').map(p => p.text || '').join('');
    const toolCalls: LLMToolCall[] = parts
      .filter(p => p.functionCall && p.functionCall.name)
      .map((p, idx) => ({
        id: `gem_tc_${Date.now()}_${idx}`,
        name: p.functionCall?.name || '',
        args: p.functionCall?.args || {},
      }));

    if (toolCalls.length === 0 && rawText) {
      const parsedFromText = extractActionToolCallsFromText(rawText, req.tools || []);
      if (parsedFromText.length > 0) {
        toolCalls.push(...parsedFromText);
      }
    }

    const cleanVisibleText = toolCalls.length > 0 ? '' : rawText;
    if (cleanVisibleText && req.onToken) req.onToken(cleanVisibleText);

    return {
      text: cleanVisibleText,
      toolCalls,
      rawModelParts: parts,
      usage: {
        inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: data.usageMetadata?.candidatesTokenCount ?? 0,
        totalTokens: data.usageMetadata?.totalTokenCount ?? 0,
      },
    };
  }

  const resp = await fetch(DEFAULT_PROVIDER_ENDPOINTS.gemini, {
    method: 'POST',
    headers: requestHeaders(),
    signal: req.signal,
    body: JSON.stringify({
      model: safeModel,
      systemInstruction: enhancedSystemInstruction,
      messages: req.messages,
      tools: req.tools,
      stream: Boolean(req.stream),
      temperature: 0.2,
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

  return (await resp.json()) as LLMChatResponse;
}
async function chatOpenAICompatible(req: LLMChatRequest): Promise<LLMChatResponse> {
  const { apiKey } = req.providerConfig;
  // Respeita o endpoint configurado (proxy/gateway/Ollama); vazio → padrão do provedor.
  const endpointUrl = resolveProviderEndpoint(req.provider, req.providerConfig.endpointUrl);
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

  const headers = openaiCompatibleHeaders(req.provider, apiKey);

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
  const { apiKey } = req.providerConfig;
  const endpointUrl = resolveProviderEndpoint('anthropic', req.providerConfig.endpointUrl);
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
          headers: requestHeaders(),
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





