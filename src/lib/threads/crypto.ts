const IV_LENGTH = 12;

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function deriveAesKey(rawSecret: string): Promise<CryptoKey> {
  const trimmed = rawSecret.trim();
  if (trimmed.length < 16) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be at least 16 characters');
  }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(trimmed));
  return crypto.subtle.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSecret(plaintext: string, encryptionKey: string): Promise<string> {
  const key = await deriveAesKey(encryptionKey);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH));
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  return `v1:${toBase64(iv)}:${toBase64(new Uint8Array(cipher))}`;
}

export async function decryptSecret(ciphertext: string, encryptionKey: string): Promise<string> {
  const parts = String(ciphertext || '').split(':');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted token format');
  }
  const key = await deriveAesKey(encryptionKey);
  const iv = fromBase64(parts[1]);
  const data = fromBase64(parts[2]);
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv.buffer as ArrayBuffer },
    key,
    data.buffer as ArrayBuffer
  );
  return new TextDecoder().decode(plain);
}

/**
 * Redacts tokens, API keys, DB connection strings, and private keys before logging.
 */
export function sanitizeForLog(input: unknown): unknown {
  const redactStr = (s: string) =>
    s
      .replace(/postgres(?:ql)?:\/\/[^\s"'`]+/gi, 'postgresql://[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]')
      .replace(/(?:access_token|token|secret|api_key|apikey|password|private_key)=([^&\s]+)/gi, '$1=[REDACTED]')
      .replace(/AIza[0-9A-Za-z\-_]{20,}/g, 'AIza[REDACTED]')
      .replace(/THAA[0-9A-Za-z\-_]{16,}/g, 'THAA[REDACTED]')
      .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, '[PRIVATE_KEY_REDACTED]');

  if (typeof input === 'string') return redactStr(input);
  if (Array.isArray(input)) return input.map((v) => sanitizeForLog(v));
  if (input && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (/token|secret|password|authorization|api_?key|database_?url|private_?key/i.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitizeForLog(v);
      }
    }
    return out;
  }
  return input;
}
