import { get as idbGet, set as idbSet } from 'idb-keyval';

const DEVICE_CRYPTO_KEY_ID = 'mixar_web_crypto_key_v1';

async function getOrCreateAesKey(): Promise<CryptoKey | null> {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  try {
    const existing = await idbGet<JsonWebKey>(DEVICE_CRYPTO_KEY_ID);
    if (existing) {
      return await crypto.subtle.importKey('jwk', existing, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
    }
    const generated = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const jwk = await crypto.subtle.exportKey('jwk', generated);
    await idbSet(DEVICE_CRYPTO_KEY_ID, jwk);
    return generated;
  } catch {
    return null;
  }
}

export async function encryptByokSecret(plaintext: string): Promise<string> {
  if (!plaintext) return '';
  const key = await getOrCreateAesKey();
  if (!key) return plaintext;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  let bin = '';
  combined.forEach(b => (bin += String.fromCharCode(b)));
  return `aesgcm:${btoa(bin)}`;
}

export async function decryptByokSecret(stored: string): Promise<string> {
  if (!stored) return '';
  if (!stored.startsWith('aesgcm:')) return stored;
  const key = await getOrCreateAesKey();
  if (!key) return '';
  try {
    const bin = atob(stored.slice(7));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const iv = bytes.subarray(0, 12);
    const cipher = bytes.subarray(12);
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, cipher);
    return new TextDecoder().decode(plain);
  } catch {
    return '';
  }
}
