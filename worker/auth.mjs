// Itinerator accounts: email + password, stored in Cloudflare D1, sessions in an HttpOnly cookie.
export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const COOKIE = 'itin_session';
const SESSION_DAYS = 30;
const ITERATIONS = 100000; // Workers' PBKDF2 ceiling
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async value => hex(await crypto.subtle.digest('SHA-256', enc.encode(value)));

async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: ITERATIONS }, key, 256));
}
function same(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
function credentials(body) {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!EMAIL.test(email) || email.length > 320) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Use a password of at least 8 characters.');
  return { email, password };
}
function requireDb(env) {
  if (!env.DB) throw new HttpError(503, 'Account storage is not configured yet. Your browser trips are still available.');
  return env.DB;
}
function cookie(token, maxAge) {
  return `${COOKIE}=${token}; Path=/account; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
async function startSession(db, user) {
  const token = random(32);
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5).toISOString();
  await db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?1, ?2, ?3)').bind(await sha256(token), user.id, expires).run();
  return cookie(token, SESSION_DAYS * 86400);
}

export async function signUp(body, env) {
  const db = requireDb(env); const { email, password } = credentials(body);
  if (await db.prepare('SELECT id FROM users WHERE email = ?1').bind(email).first()) throw new HttpError(409, 'An account with this email already exists. Sign in instead.');
  const user = { id: crypto.randomUUID(), email }; const salt = random(16);
  await db.prepare('INSERT INTO users (id, email, salt, password_hash, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(user.id, email, salt, await derive(password, salt), new Date().toISOString()).run();
  return { user, setCookie: await startSession(db, user) };
}
export async function logIn(body, env) {
  const db = requireDb(env); const { email, password } = credentials(body);
  const row = await db.prepare('SELECT id, email, salt, password_hash FROM users WHERE email = ?1').bind(email).first();
  const hash = await derive(password, row?.salt || 'no-such-user');
  if (!row || !same(hash, row.password_hash)) throw new HttpError(401, 'Email or password is incorrect.');
  const user = { id: row.id, email: row.email };
  return { user, setCookie: await startSession(db, user) };
}
function token(request) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const [name, value] = part.trim().split('=');
    if (name === COOKIE && /^[0-9a-f]{64}$/.test(value || '')) return value;
  }
  return null;
}
export async function logOut(request, env) {
  const value = token(request);
  if (value && env.DB) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await sha256(value)).run();
  return cookie('', 0);
}
export async function verifyIdentity(request, env) {
  const db = requireDb(env); const value = token(request);
  if (!value) throw new HttpError(401, 'Sign in to your account.');
  const row = await db.prepare('SELECT u.id, u.email, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?1').bind(await sha256(value)).first();
  if (!row || row.expires_at <= new Date().toISOString()) throw new HttpError(401, 'Your session has expired. Sign in again.');
  return { id: row.id, email: row.email };
}
