const enc = new TextEncoder();
const dec = new TextDecoder();

export function randomHex(bytes = 16): string {
  const u = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(u).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function bufToB64(buf: ArrayBuffer | Uint8Array): string {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}

function b64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
}

async function deriveBits(pin: string, saltStr: string, len = 256): Promise<ArrayBuffer> {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(saltStr), iterations: 150_000, hash: 'SHA-256' },
    base,
    len
  );
}

/** رمزنگاری PIN برای ذخیره امن (بدون نگهداشت خودِ PIN) */
export async function makeVerifier(pin: string, salt: string): Promise<string> {
  const bits = await deriveBits(pin, salt + '|verify');
  return bufToB64(bits);
}

export async function verifyPin(pin: string, salt: string, verifier: string): Promise<boolean> {
  const v = await makeVerifier(pin, salt);
  return v === verifier;
}

async function aesKey(pin: string, salt: string): Promise<CryptoKey> {
  const bits = await deriveBits(pin, salt + '|enc');
  return crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptJson(obj: unknown, pin: string, salt: string): Promise<{ iv: string; data: string }> {
  const key = await aesKey(pin, salt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj)));
  return { iv: bufToB64(iv.buffer), data: bufToB64(data) };
}

export async function decryptJson<T>(p: { iv: string; data: string }, pin: string, salt: string): Promise<T> {
  const key = await aesKey(pin, salt);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(p.iv) }, key, b64ToBytes(p.data));
  return JSON.parse(dec.decode(plain)) as T;
}

/* ---------- WebAuthn / اثر انگشت ---------- */

export async function biometricAvailable(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !('PublicKeyCredential' in window) || !window.isSecureContext) return false;
    const fn = (window.PublicKeyCredential as unknown as {
      isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>;
    }).isUserVerifyingPlatformAuthenticatorAvailable;
    if (!fn) return false;
    return await fn.call(window.PublicKeyCredential);
  } catch {
    return false;
  }
}

const newChallenge = (): Uint8Array => crypto.getRandomValues(new Uint8Array(32));

export interface BiometricResult {
  ok: boolean;
  credentialId?: string;
  error?: string;
}

export async function enrollBiometric(username = 'yadino-user'): Promise<BiometricResult> {
  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge: newChallenge(),
        rp: { name: 'یادینو', id: location.hostname },
        user: {
          id: enc.encode(username),
          name: username,
          displayName: 'کاربر یادینو'
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'required'
        },
        timeout: 60_000,
        attestation: 'none'
      } as PublicKeyCredentialCreationOptions
    })) as PublicKeyCredential | null;
    if (!cred) return { ok: false, error: 'ثبت‌نام انجام نشد' };
    return { ok: true, credentialId: bufToB64(cred.rawId) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'خطای ناشناخته' };
  }
}

export async function verifyBiometric(credentialId: string): Promise<BiometricResult> {
  try {
    const cred = (await navigator.credentials.get({
      publicKey: {
        challenge: newChallenge(),
        userVerification: 'required',
        timeout: 60_000,
        allowCredentials: [{ type: 'public-key', id: b64ToBytes(credentialId) }]
      } as PublicKeyCredentialRequestOptions
    })) as PublicKeyCredential | null;
    return { ok: !!cred };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'خطای ناشناخته' };
  }
}
