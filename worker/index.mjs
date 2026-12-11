import { verifyIdentity, signUp, logIn, logOut, HttpError } from './auth.mjs';

const MAX_BYTES = 120000;
const ID = /^[A-Za-z0-9_-]{1,100}$/;
const HEADERS = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' };
const json = (data, status = 200, extra = {}) => Response.json(data, { status, headers: { ...HEADERS, ...extra } });

async function readJson(request, max = MAX_BYTES) {
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') throw new HttpError(415, 'Send JSON.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'An itinerary is required.');
  let bytes = 0; const chunks = [];
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    bytes += value.byteLength;
    if (bytes > max) { await reader.cancel(); throw new HttpError(413, 'This itinerary is too large to sync.'); }
    chunks.push(value);
  }
  const body = new Uint8Array(bytes); let at = 0;
  for (const chunk of chunks) { body.set(chunk, at); at += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(body)); } catch { throw new HttpError(400, 'Invalid JSON.'); }
}

async function readTrip(request) {
  const trip = await readJson(request);
  if (!trip || Array.isArray(trip) || typeof trip.itinerary !== 'string' || !trip.itinerary.trim() || trip.itinerary.length > 100000) throw new HttpError(400, 'A generated itinerary is required.');
  for (const [key, max] of [['name', 200], ['city', 200], ['timeframe', 100]]) {
    if (typeof trip[key] !== 'string' || trip[key].length > max) throw new HttpError(400, `Invalid ${key}.`);
  }
  // Only generation inputs, never client-supplied ownership or arbitrary metadata.
  const answers = {};
  for (const key of ['city', 'timeframe', 'activities', 'budget', 'companions', 'interests', 'requirements', 'transportation', 'visitedBefore', 'weather', 'startingAddress', 'destinationAddress', 'packingList']) {
    if (typeof trip.answers?.[key] === 'string') answers[key] = trip.answers[key].slice(0, 2000);
  }
  return { ...trip, answers };
}

export default {
  async fetch(request, env) {
    try {
      const url = new URL(request.url);
      if (!url.pathname.startsWith('/account/')) return json({ error: 'Not found.' }, 404);
      if (!['GET', 'PUT', 'POST'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);
      if (request.method !== 'GET' && request.headers.get('Origin') !== url.origin) throw new HttpError(403, 'Use the same-origin app.');
      if (request.method === 'POST') {
        if (url.pathname === '/account/logout') return json({ signedOut: true }, 200, { 'Set-Cookie': await logOut(request, env) });
        const action = { '/account/signup': signUp, '/account/login': logIn }[url.pathname];
        if (!action) return json({ error: 'Not found.' }, 404);
        const { user, setCookie } = await action(await readJson(request, 4000), env);
        return json({ user }, 200, { 'Set-Cookie': setCookie });
      }
      const user = await verifyIdentity(request, env);
      if (url.pathname === '/account/session' && request.method === 'GET') return json({ user });
      if (!env.DB) throw new HttpError(503, 'Account storage is not configured yet. Your browser trips are still available.');
      if (url.pathname === '/account/itineraries' && request.method === 'GET') {
        const after = url.searchParams.get('after') || '';
        if (after && !ID.test(after)) throw new HttpError(400, 'Invalid page cursor.');
        const { results } = await env.DB.prepare('SELECT id, name, city, timeframe, itinerary, answers, updated_at FROM itineraries WHERE owner_id = ?1 AND id > ?2 ORDER BY id LIMIT 101').bind(user.id, after).all();
        const page = results.slice(0, 100);
        return json({ itineraries: page.map(row => ({ ...row, answers: JSON.parse(row.answers) })), next: results.length > 100 ? page[99].id : null });
      }
      const match = url.pathname.match(/^\/account\/itineraries\/([A-Za-z0-9_-]{1,100})$/);
      if (!match) return json({ error: 'Not found.' }, 404);
      const id = match[1];
      if (request.method === 'GET') {
        const trip = await env.DB.prepare('SELECT id, name, city, timeframe, itinerary, answers, updated_at FROM itineraries WHERE owner_id = ?1 AND id = ?2').bind(user.id, id).first();
        return trip ? json({ itinerary: { ...trip, answers: JSON.parse(trip.answers) } }) : json({ error: 'Itinerary not found.' }, 404);
      }
      const trip = await readTrip(request);
      await env.DB.prepare('INSERT INTO itineraries (owner_id, id, name, city, timeframe, itinerary, answers, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8) ON CONFLICT(owner_id, id) DO UPDATE SET name=excluded.name, city=excluded.city, timeframe=excluded.timeframe, itinerary=excluded.itinerary, answers=excluded.answers, updated_at=excluded.updated_at').bind(user.id, id, trip.name, trip.city, trip.timeframe, trip.itinerary, JSON.stringify(trip.answers), new Date().toISOString()).run();
      return json({ saved: true, id });
    } catch (error) {
      return json({ error: error instanceof HttpError ? error.message : 'Account storage is temporarily unavailable. Your browser copy is safe.' }, error instanceof HttpError ? error.status : 503);
    }
  },
};
