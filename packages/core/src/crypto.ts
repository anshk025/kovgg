import crypto from 'node:crypto';

const DEV_FALLBACK_AES_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const DEV_FALLBACK_HMAC_SECRET = 'dev_kovagg_view_token_secret_change_in_prod';

function getAesKey(): Buffer {
  const raw = process.env.CODE_ENCRYPTION_KEY;
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('CODE_ENCRYPTION_KEY must be set in production');
    }
    return Buffer.from(DEV_FALLBACK_AES_KEY, 'hex');
  }
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.length === 32) {
    return b64;
  }
  throw new Error('CODE_ENCRYPTION_KEY must be a 64-char hex or 32-byte base64 key');
}

function getHmacSecret(): string {
  const secret = process.env.VIEW_TOKEN_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('VIEW_TOKEN_SECRET must be set in production');
    }
    return DEV_FALLBACK_HMAC_SECRET;
  }
  return secret;
}

/**
 * Encrypts a VP redeem code using AES-256-GCM.
 * Returns `v1:<ivHex>:<authTagHex>:<ciphertextHex>`.
 */
export function encryptCode(plaintext: string): string {
  const key = getAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts a `v1:<ivHex>:<authTagHex>:<ciphertextHex>` AES-256-GCM payload.
 */
export function decryptCode(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted code format');
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const key = getAesKey();
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(tagHex, 'hex');
  const ciphertext = Buffer.from(cipherHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

export function hashToken(token: string): string {
  return crypto.createHmac('sha256', getHmacSecret()).update(token).digest('hex');
}

export function generateOrderViewToken(orderId: string): { token: string; tokenHash: string } {
  const nonce = crypto.randomBytes(18).toString('hex');
  const sig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(`${orderId}:${nonce}`)
    .digest('hex')
    .slice(0, 24);
  const token = `${nonce}.${sig}`;
  return { token, tokenHash: hashToken(token) };
}

export function verifyOrderViewToken(orderId: string, token: string, storedHash: string): boolean {
  if (!token || !storedHash) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [nonce, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(`${orderId}:${nonce}`)
    .digest('hex')
    .slice(0, 24);

  const sigBuf = Buffer.from(sig, 'utf8');
  const expSigBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expSigBuf.length || !crypto.timingSafeEqual(sigBuf, expSigBuf)) {
    return false;
  }

  const candidateHash = Buffer.from(hashToken(token), 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (candidateHash.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(candidateHash, storedBuf);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string | Buffer,
  signature: string | null | undefined,
  secret: string
): boolean {
  if (!signature || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const sigBuf = Buffer.from(signature.trim(), 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function hashVerificationCode(code: string): string {
  return crypto.createHmac('sha256', getHmacSecret()).update(`verify:${code.trim()}`).digest('hex');
}

export function signSessionPayload<T extends Record<string, unknown>>(payload: T): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getHmacSecret()).update(`sess:${data}`).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySessionPayload<T extends Record<string, unknown>>(token: string | undefined): T | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getHmacSecret())
    .update(`sess:${data}`)
    .digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as T & { exp?: number };
    if (typeof parsed.exp === 'number' && Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
