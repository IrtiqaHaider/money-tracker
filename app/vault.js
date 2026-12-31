// Encryption for the privacy lock. A random key encrypts the data (AES-256-GCM); that key is itself locked
// with your password (PBKDF2) and, optionally, with a secret only Face ID releases (WebAuthn PRF).
// Nothing here can recover data without one of the two.
const ITER = 600000, enc = new TextEncoder(), dec = new TextDecoder();
const b64 = bytes => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const randomBytes = n => crypto.getRandomValues(new Uint8Array(n));

async function seal(key, bytes, label) {
  const iv = randomBytes(12);
  return { iv: b64(iv), ct: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(label) }, key, bytes)) };
}
const unseal = (key, box, label) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv), additionalData: enc.encode(label) }, key, unb64(box.ct));
const aes = (raw, uses, extractable = false) => crypto.subtle.importKey('raw', raw, 'AES-GCM', extractable, uses);

async function passwordKey(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function faceKey(secret) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(), info: enc.encode('pocket face') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const openKey = raw => aes(raw, ['encrypt', 'decrypt'], true);

export async function setPassword(vault, key, password) {
  const salt = randomBytes(16), box = await seal(await passwordKey(password, salt, ITER), await crypto.subtle.exportKey('raw', key), 'pocket password');
  return { ...vault, pw: { salt: b64(salt), iter: ITER, ...box } };
}
export const saveData = async (vault, key, text) => ({ ...vault, data: await seal(key, enc.encode(text), 'pocket data') });
export const readData = async (vault, key) => dec.decode(await unseal(key, vault.data, 'pocket data'));

export async function createVault(password, text) {
  const key = await openKey(randomBytes(32));
  const vault = await saveData(await setPassword({ v: 1, after: 60 }, key, password), key, text);
  if (await readData(vault, await unlockWithPassword(vault, password)) !== text) throw new Error('Encryption check failed'); // before anything is replaced
  return { vault, key };
}
/** Returns the data key, or null if the password is wrong. */
export async function unlockWithPassword(vault, password) {
  const k = await passwordKey(password, unb64(vault.pw.salt), vault.pw.iter);
  try { return await openKey(await unseal(k, vault.pw, 'pocket password')); } catch { return null; }
}
export async function addFace(vault, key, id, salt, secret) {
  return { ...vault, face: { id: b64(id), salt: b64(salt), ...await seal(await faceKey(secret), await crypto.subtle.exportKey('raw', key), 'pocket face') } };
}
export async function unlockWithFace(vault, secret) {
  try { return await openKey(await unseal(await faceKey(secret), vault.face, 'pocket face')); } catch { return null; }
}

const isBox = b => b && [b.iv, b.ct].every(s => typeof s === 'string' && /^[A-Za-z0-9+/]+=*$/.test(s));
const isPw = p => isBox(p) && typeof p.salt === 'string' && Number.isInteger(p.iter) && p.iter >= 100000 && p.iter <= 5000000;
export function parseVault(text) {
  const v = JSON.parse(text);
  if (v?.v !== 1 || !isPw(v.pw) || !isBox(v.data)) throw new Error('bad vault');
  return { v: 1, after: [0, 60, 300].includes(v.after) ? v.after : 60, pw: v.pw, data: v.data, ...(isBox(v.face) && v.face.id && v.face.salt ? { face: v.face } : {}) };
}
/** The backup file: encrypted data and the password lock only. Face ID stays on the phone. */
export const exportBackup = vault => JSON.stringify({ pocket: 'encrypted', v: 1, pw: vault.pw, data: vault.data });
export function parseBackup(text) {
  try { if (JSON.parse(text)?.pocket !== 'encrypted') return null; } catch { return null; }
  try { return parseVault(text); } catch { throw new Error('That backup is damaged.'); }
}
export function weakPassword(p) {
  if (p.length < 10) return 'Use at least 10 characters. Three or four random words work well.';
  if (new Set(p.toLowerCase()).size < 5 || /^(0123456789|1234567890|password)/i.test(p)) return 'That is too easy to guess. Try three or four random words.';
  return '';
}

// ---- Face ID / Touch ID (a passkey made only for this app) ----
export const faceAvailable = async () => { try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } };
const secretOf = cred => cred?.getClientExtensionResults().prf?.results?.first;

export async function registerFace() {
  const salt = randomBytes(32);
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: randomBytes(32), rp: { name: 'Pocket' }, user: { id: randomBytes(16), name: 'Pocket lock', displayName: 'Pocket lock' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000, attestation: 'none',
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' }, extensions: { prf: { eval: { first: salt } } } } });
  return { id: new Uint8Array(cred.rawId), salt, secret: secretOf(cred) || null };
}
export async function askFace(id, salt, signal) {
  const bytes = x => (typeof x === 'string' ? unb64(x) : x);
  const cred = await navigator.credentials.get({ signal, publicKey: { challenge: randomBytes(32), timeout: 60000, userVerification: 'required',
    allowCredentials: [{ type: 'public-key', id: bytes(id), transports: ['internal'] }], extensions: { prf: { eval: { first: bytes(salt) } } } } });
  return secretOf(cred) || null;
}
