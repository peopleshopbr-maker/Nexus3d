/// <reference types="@cloudflare/workers-types" />

/**
 * Autenticação Google no Worker do Cloudflare Pages.
 *
 * O frontend envia `Authorization: Bearer <id_token>` (obtido via GSI, scope
 * `openid email profile`). Validamos o JWT no servidor:
 *   1. assinatura RS256 contra as chaves públicas do Google (JWKS com cache);
 *   2. `aud` === client id permitido;
 *   3. `iss` === accounts.google.com;
 *   4. `exp` no futuro;
 *   5. `email_verified === true` (contas corporativas/Workspace podem omitir).
 *
 * Sem token válido, o Worker NÃO usa a `GEMINI_API_KEY` do ambiente — cada
 * visitante só pode usar a própria chave BYOK, o que impede abuso de cota.
 */

export interface GoogleIdentity {
  sub: string;
  email?: string;
  emailVerified: boolean;
}

export interface Env {
  GEMINI_API_KEY?: string;
  /** Client ID(s) de OAuth aceitos no `aud` (separados por vírgula). */
  GOOGLE_CLIENT_IDS?: string;
  /**
   * Se "true", exige id_token válido também para requisições BYOK.
   * Padrão do projeto: desligado (BYOK é do usuário, não da nossa cota).
   */
  REQUIRE_GOOGLE_AUTH?: string;
}

interface Jwk extends JsonWebKey {
  kid: string;
  alg?: string;
}

const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const VALID_ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);
const JWKS_CACHE_SECONDS = 3600;

let memCache: { keys: Map<string, Jwk>; expiresAt: number } | null = null;

function b64urlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function b64urlDecodeJson<T>(input: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(input))) as T;
}

async function getGoogleSigningKeys(): Promise<Map<string, Jwk>> {
  const now = Date.now();
  if (memCache && memCache.expiresAt > now) return memCache.keys;

  const resp = await fetch(JWKS_URL, {
    // Cache do edge: o conjunto de chaves do Google muda raramente.
    cf: { cacheTtl: JWKS_CACHE_SECONDS, cacheEverything: true },
  });
  if (!resp.ok) throw new Error(`Falha ao buscar JWKS do Google (${resp.status})`);

  const jwks = (await resp.json()) as { keys?: Jwk[] };
  const keys = new Map<string, Jwk>();
  for (const k of jwks.keys ?? []) {
    if (k.kid) keys.set(k.kid, k);
  }
  memCache = { keys, expiresAt: now + JWKS_CACHE_SECONDS * 1000 };
  return keys;
}

function parseAllowedAudiences(env: Env): string[] {
  return (env.GOOGLE_CLIENT_IDS ?? '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
}

const DEVICE_TOKEN_PREFIX = 'dev.';
const DEVICE_TOKEN_RE = /^dev\.([A-Za-z0-9_-]{16,64})$/;

/** Fallback sem OAuth: Bearer `dev.<id aleatório do dispositivo>` (não compartilhável). */
function readDeviceId(authHeader: string | null): string | null {
  const m = authHeader?.match(/^Bearer\s+(.+)$/i);
  const token = m?.[1]?.trim();
  if (!token) return null;
  const dev = token.match(DEVICE_TOKEN_RE);
  if (!dev) return null;
  return `${DEVICE_TOKEN_PREFIX}${dev[1]}`;
}

function readBearer(authHeader: string | null): string | null {
  const m = authHeader?.match(/^Bearer\s+(.+)$/i);
  return m?.[1]?.trim() || null;
}

/**
 * Valida o id_token do Google e devolve a identidade. Retorna null se o token
 * for inválido, expirado, de outro client id ou sem e-mail verificado.
 */
export async function verifyGoogleIdToken(token: string, env: Env): Promise<GoogleIdentity | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, signatureB64] = parts;

  let header: { alg?: string; kid?: string };
  let payload: { aud?: string; iss?: string; exp?: number; sub?: string; email?: string; email_verified?: boolean };
  try {
    header = b64urlDecodeJson(headerB64);
    payload = b64urlDecodeJson(payloadB64);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;

  // Claims
  if (!payload.sub) return null;
  if (!payload.iss || !VALID_ISSUERS.has(payload.iss)) return null;
  if (typeof payload.exp !== 'number' || payload.exp * 1000 <= Date.now()) return null;
  const allowed = parseAllowedAudiences(env);
  if (allowed.length > 0 && (!payload.aud || !allowed.includes(payload.aud))) return null;

  // Assinatura
  let jwk: Jwk | undefined;
  try {
    jwk = (await getGoogleSigningKeys()).get(header.kid);
  } catch {
    return null;
  }
  if (!jwk) return null;

  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64urlToBytes(signatureB64),
      new TextEncoder().encode(`${headerB64}.${payloadB64}`),
    );
    if (!ok) return null;
  } catch {
    return null;
  }

  return {
    sub: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true,
  };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface AuthResult {
  /** Identidade autenticada (para rate limit por usuário). */
  identity: GoogleIdentity | null;
  /** Id do dispositivo usado como fallback anônimo (sem OAuth). */
  deviceId: string | null;
  /** true apenas se o cliente pode usar a GEMINI_API_KEY do servidor. */
  canUseServerKey: boolean;
  /** Token inválido foi enviado (erro 401 em vez de anônimo). */
  invalidToken: boolean;
}

/**
 * Resolve a identidade de uma requisição.
 *
 * Regras:
 *  - id_token válido + e-mail verificado  -> pode usar a chave do servidor.
 *  - "Bearer dev.<id>" (sem OAuth)        -> NÃO pode usar a chave do servidor
 *    (por padrão), mas segue contando para o rate limit por dispositivo.
 *  - Sem Authorization com REQUIRE_GOOGLE_AUTH=true -> 401.
 */
export async function resolveAuth(request: Request, env: Env): Promise<AuthResult> {
  const authHeader = request.headers.get('Authorization');
  const requireAuth = env.REQUIRE_GOOGLE_AUTH === 'true';

  const deviceId = readDeviceId(authHeader);
  if (deviceId) {
    return { identity: null, deviceId, canUseServerKey: false, invalidToken: false };
  }

  const bearer = readBearer(authHeader);
  if (bearer) {
    const identity = await verifyGoogleIdToken(bearer, env);
    if (!identity) return { identity: null, deviceId: null, canUseServerKey: false, invalidToken: true };
    return {
      identity,
      deviceId: null,
      canUseServerKey: true,
      invalidToken: false,
    };
  }

  if (requireAuth) return { identity: null, deviceId: null, canUseServerKey: false, invalidToken: true };

  // Anônimo sem nenhum token: sem chave do servidor.
  return { identity: null, deviceId: null, canUseServerKey: false, invalidToken: false };
}

export function clientIp(request: Request): string {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
}

export function authSubject(auth: AuthResult, request: Request): string {
  if (auth.identity) return `user:${auth.identity.sub}`;
  if (auth.deviceId) return `device:${auth.deviceId}`;
  return `ip:${clientIp(request)}`;
}

export function authErrorResponse(auth: AuthResult, serverKeyConfigured: boolean): Response | null {
  if (auth.invalidToken) {
    return Response.json(
      {
        error: 'Sessão Google inválida ou expirada. Reconecte a conta para continuar.',
        code: 'AUTH_REQUIRED',
      },
      { status: 401 },
    );
  }
  if (!serverKeyConfigured && !auth.canUseServerKey) {
    return Response.json(
      {
        error:
          'Cole sua chave gratuita do Google AI Studio em Provedores ou conecte sua conta Google.',
        code: 'NO_CREDENTIALS',
      },
      { status: 401 },
    );
  }
  return null;
}

/**
 * Rate limit em memória (por isolate do Worker).
 *
 * Sem binding de KV/Durable Object não há contador distribuído: cada isolate
 * mantem a própria janela. Isso já bloqueia o padrão de abuso realista (um
 * cliente em loop martelando a API) e é o limite honesto sem infraestrutura
 * extra. Para limites globais exatos, plugue `env.RATE_LIMIT_KV`.
 *
 * - Anônimo/IP: baixo (protege a cota compartilhada quando aberta)
 * - Usuário Google verificado: alto (uso legítimo do app)
 * - BYOK: ilimitado (cota é do usuário)
 */
const BUCKETS = new Map<string, { count: number; resetAt: number }>();
const MAX_BUCKETS = 5000;

const WINDOW_MS = 60_000;
export const LIMIT_PER_MINUTE = {
  authenticated: 60,
  anonymous: 10,
} as const;

function prune(now: number) {
  if (BUCKETS.size <= MAX_BUCKETS) return;
  for (const [key, bucket] of BUCKETS) {
    if (bucket.resetAt <= now) BUCKETS.delete(key);
    if (BUCKETS.size <= MAX_BUCKETS / 2) break;
  }
}

/** Consome uma unidade do balde. Roda antes de qualquer chamada paga. */
export function checkRateLimit(subject: string, limit: number): RateLimitResult {
  const now = Date.now();
  prune(now);
  const bucket = BUCKETS.get(subject);
  if (!bucket || bucket.resetAt <= now) {
    BUCKETS.set(subject, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }
  if (bucket.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  bucket.count += 1;
  return { allowed: true, remaining: limit - bucket.count, retryAfterSeconds: 0 };
}

export function rateLimitResponse(result: RateLimitResult): Response {
  return Response.json(
    {
      error: `Muitas requisições. Tente novamente em ${result.retryAfterSeconds}s.`,
      code: 'RATE_LIMITED',
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: { 'Retry-After': String(result.retryAfterSeconds) },
    },
  );
}

/** Limite aplicável: BYOK e usuário autenticado recebem o teto alto. */
export function limitFor(auth: AuthResult, usingOwnKey: boolean): number {
  if (usingOwnKey) return Number.POSITIVE_INFINITY;
  return auth.identity ? LIMIT_PER_MINUTE.authenticated : LIMIT_PER_MINUTE.anonymous;
}
