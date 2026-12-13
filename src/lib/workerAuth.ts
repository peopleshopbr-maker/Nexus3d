/**
 * Autenticação do frontend para as rotas `/api/llm/*` (Cloudflare Worker).
 *
 * O Worker só libera a `GEMINI_API_KEY` do servidor para quem apresenta um
 * id_token Google válido (ver `functions/lib/googleAuth.ts`). O id_token é
 * guardado em localStorage; chaves BYOK nunca passam por aqui.
 */

export const GOOGLE_ID_TOKEN_KEY = 'nexus3d_google_id_token';
const DEVICE_ID_KEY = 'nexus3d_device_id';

export function saveGoogleIdToken(idToken: string | null): void {
  try {
    if (idToken) localStorage.setItem(GOOGLE_ID_TOKEN_KEY, idToken);
    else localStorage.removeItem(GOOGLE_ID_TOKEN_KEY);
  } catch {
    // modo privado / storage indisponível
  }
}

export function getGoogleIdToken(): string | null {
  try {
    return localStorage.getItem(GOOGLE_ID_TOKEN_KEY);
  } catch {
    return null;
  }
}

/**
 * Id pseudônimo do dispositivo para o rate limit anônimo do Worker.
 * Não é segredo: serve apenas para não contar todos os visitantes como um IP.
 */
function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[A-Za-z0-9_-]{16,64}$/.test(existing)) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(18));
    const id = Array.from(bytes, b => b.toString(36).padStart(2, '0')).join('').slice(0, 32);
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  } catch {
    return '';
  }
}

/**
 * Headers para POST nas rotas do Worker. Inclui o id_token Google quando o
 * usuário conectou a conta; caso contrário envia o token de dispositivo.
 */
export function workerAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const idToken = getGoogleIdToken();
  if (idToken) {
    headers.Authorization = `Bearer ${idToken}`;
  } else {
    const device = getDeviceId();
    if (device) headers.Authorization = `Bearer dev.${device}`;
  }
  return headers;
}
