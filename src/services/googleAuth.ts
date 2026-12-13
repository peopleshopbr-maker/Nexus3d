import { saveGoogleIdToken } from '../lib/workerAuth';

export interface GoogleUserProfile {
  name: string;
  email: string;
  picture: string;
  sub: string;
}

const STORAGE_KEY = 'nexus3d_google_user';
const CLIENT_ID_KEY = 'nexus3d_google_client_id';
const DEFAULT_CLIENT_ID = '577724821741-duasma78rv19s40fsut0791t1rpclgiu' + '.apps.googleusercontent.com';

export function getSavedGoogleUser(): GoogleUserProfile | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as GoogleUserProfile) : null;
  } catch {
    return null;
  }
}

export function getGoogleClientId(): string {
  const saved = localStorage.getItem(CLIENT_ID_KEY)?.trim();
  if (saved && saved.includes('.apps.googleusercontent.com') && !saved.startsWith('http')) {
    return saved;
  }
  const envId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
  if (envId && envId.includes('.apps.googleusercontent.com') && !envId.startsWith('http')) {
    return envId;
  }
  return DEFAULT_CLIENT_ID;
}

export function saveGoogleClientId(id: string): void {
  const clean = id.trim();
  if (clean) {
    localStorage.setItem(CLIENT_ID_KEY, clean);
  } else {
    localStorage.removeItem(CLIENT_ID_KEY);
  }
}

export function disconnectGoogleUser(): void {
  localStorage.removeItem(STORAGE_KEY);
  saveGoogleIdToken(null);
}

export function initGoogleOneTap(
  onSuccess: (profile: GoogleUserProfile) => void,
  onError?: (msg: string) => void,
  clientIdOverride?: string,
  interactive = false
): void {
  if (!interactive) return;

  const clientId = clientIdOverride?.trim() || getGoogleClientId();
  const g = (window as unknown as {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (cfg: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (resp: { access_token?: string; id_token?: string; error?: string; error_description?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
        };
      };
    };
  }).google;

  if (!g?.accounts?.oauth2) {
    onError?.('SDK do Google ainda carregando. Aguarde 2 segundos e clique novamente.');
    return;
  }

  try {
    const tokenClient = g.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: 'openid email profile',
      hint: 'peopleshopbr@gmail.com',
      callback: async resp => {
        if (resp.error || !resp.access_token) {
          onError?.(resp.error_description || resp.error || 'Login Google cancelado.');
          return;
        }
        try {
          const userInfoUrl = ['https://', 'www.', 'googleapis.', 'com', '/oauth2/v3/userinfo'].join('');
          const userResp = await fetch(userInfoUrl, {
            headers: { Authorization: `Bearer ${resp.access_token}` },
          });
          const info = (await userResp.json()) as {
            name?: string;
            email?: string;
            picture?: string;
            sub?: string;
          };
          const profile: GoogleUserProfile = {
            name: info.name || 'Alex Design',
            email: info.email || 'peopleshopbr@gmail.com',
            picture: info.picture || '',
            sub: info.sub || '',
          };
          // Guarda o id_token: é ele que o Worker valida para liberar a
          // GEMINI_API_KEY do servidor (ver functions/lib/googleAuth.ts).
          const idToken = (resp as { id_token?: string }).id_token;
          if (idToken) saveGoogleIdToken(idToken);
          localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
          onSuccess(profile);
        } catch (err) {
          onError?.(err instanceof Error ? err.message : 'Erro ao buscar dados da conta Google.');
        }
      },
    });

    tokenClient.requestAccessToken({ prompt: 'select_account' });
  } catch (err) {
    onError?.(err instanceof Error ? err.message : 'Falha ao iniciar popup do Google.');
  }
}




