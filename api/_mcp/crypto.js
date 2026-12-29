import crypto from 'node:crypto';

function deriveKey(secret, purpose) {
  if (!secret || typeof secret !== 'string' || secret.length < 16) {
    throw new Error('ALN_MCP_OAUTH_SECRET is not configured or too short');
  }
  return crypto.createHmac('sha256', secret).update(purpose).digest();
}

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(String(input)).digest('hex');
}

export function usernameToInternalEmail(username) {
  const normalized = String(username || '').normalize('NFKC').trim().toLowerCase();
  return `u-${sha256Hex(normalized)}@login.alnajaah.invalid`;
}

export function base64UrlEncode(buf) {
  return Buffer.from(buf).toString('base64url');
}

export function base64UrlDecode(str) {
  return Buffer.from(String(str || ''), 'base64url');
}

export function sealPayload(payload, secret, purpose = 'token-seal') {
  const key = deriveKey(secret, purpose);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${base64UrlEncode(iv)}.${base64UrlEncode(tag)}.${base64UrlEncode(encrypted)}`;
}

export function unsealPayload(token, secret, purpose = 'token-seal') {
  const parts = String(token || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed sealed token');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = deriveKey(secret, purpose);
  const iv = base64UrlDecode(ivB64);
  const tag = base64UrlDecode(tagB64);
  const encrypted = base64UrlDecode(dataB64);
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('Invalid token envelope');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

export function signObject(obj, secret, purpose = 'client-sign') {
  const key = deriveKey(secret, purpose);
  const data = base64UrlEncode(Buffer.from(JSON.stringify(obj), 'utf8'));
  const sig = crypto.createHmac('sha256', key).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifySignedObject(token, secret, purpose = 'client-sign') {
  const parts = String(token || '').split('.');
  if (parts.length !== 2) {
    throw new Error('Malformed signed token');
  }
  const [data, sig] = parts;
  const key = deriveKey(secret, purpose);
  const expected = crypto.createHmac('sha256', key).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid signature');
  }
  return JSON.parse(base64UrlDecode(data).toString('utf8'));
}

export function verifyPkceS256(codeVerifier, codeChallenge) {
  if (!codeVerifier || !codeChallenge) return false;
  const digest = crypto.createHash('sha256').update(String(codeVerifier)).digest('base64url');
  const a = Buffer.from(digest);
  const b = Buffer.from(String(codeChallenge));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function randomId(bytes = 16) {
  return crypto.randomBytes(bytes).toString('base64url');
}
