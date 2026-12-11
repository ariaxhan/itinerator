import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../worker/index.mjs';

const dir = mkdtempSync(join(tmpdir(), 'itinerator-test-'));
const database = join(dir, 'test.sqlite');
const env = {};
function sqlite(sql, values = [], mode = 'all') {
  const output = execFileSync('python3', ['-c', `import sqlite3,json,sys
c=sqlite3.connect(sys.argv[1]); c.row_factory=sqlite3.Row
q=json.loads(sys.stdin.read())
if q['mode']=='script': c.executescript(q['sql']); rows=[]
else:
 r=c.execute(q['sql'],q['values']); rows=[dict(row) for row in r.fetchall()]
c.commit(); print(json.dumps(rows))`, database], { input: JSON.stringify({ sql, values, mode }), encoding: 'utf8' });
  return JSON.parse(output);
}
env.DB = { prepare(sql) { return { bind(...values) { return {
  async all() { return { results: sqlite(sql, values) }; },
  async first() { return sqlite(sql, values)[0] || null; },
  async run() { sqlite(sql, values); return { success: true }; },
}; } }; } };
const migrate = () => { for (const f of ['0001_itineraries.sql', '0002_accounts.sql']) sqlite(readFileSync(new URL(`../worker/migrations/${f}`, import.meta.url), 'utf8'), [], 'script'); };
before(migrate);
after(() => rmSync(dir, { recursive: true, force: true }));
const post = (path, body, origin = 'https://itinerator.org', cookie = '') => worker.fetch(new Request(`https://itinerator.org/account/${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(body) }), env);
const cookieOf = response => response.headers.get('set-cookie')?.split(';')[0] || '';
const sessions = {};
async function sessionFor(sub) {
  if (!sessions[sub]) {
    const response = await post('signup', { email: `${sub}@example.test`, password: 'correct horse' });
    assert.equal(response.status, 200); sessions[sub] = cookieOf(response);
  }
  return sessions[sub];
}

test('signup sets an HttpOnly secure session; session endpoint returns the user', async () => {
  const response = await post('signup', { email: 'New@Example.test', password: 'long enough' });
  assert.equal(response.status, 200);
  const header = response.headers.get('set-cookie');
  assert.match(header, /HttpOnly/); assert.match(header, /Secure/); assert.match(header, /SameSite=Lax/);
  const me = await worker.fetch(new Request('https://itinerator.org/account/session', { headers: { Cookie: cookieOf(response) } }), env);
  assert.equal((await me.json()).user.email, 'new@example.test');
  assert.equal((await post('signup', { email: 'new@example.test', password: 'long enough' })).status, 409);
  const stored = sqlite('SELECT password_hash FROM users WHERE email = ?', ['new@example.test'])[0];
  assert.notEqual(stored.password_hash, 'long enough');
});
test('login checks the password; logout revokes the session', async () => {
  assert.equal((await post('login', { email: 'new@example.test', password: 'wrong password' })).status, 401);
  assert.equal((await post('login', { email: 'nobody@example.test', password: 'long enough' })).status, 401);
  const ok = await post('login', { email: 'new@example.test', password: 'long enough' });
  assert.equal(ok.status, 200);
  const cookie = cookieOf(ok);
  assert.match((await post('logout', {}, undefined, cookie)).headers.get('set-cookie'), /Max-Age=0/);
  const me = await worker.fetch(new Request('https://itinerator.org/account/session', { headers: { Cookie: cookie } }), env);
  assert.equal(me.status, 401);
});
test('missing session, invalid input, cross-origin auth and missing DB fail closed', async () => {
  assert.equal((await worker.fetch(new Request('https://itinerator.org/account/session'), env)).status, 401);
  assert.equal((await worker.fetch(new Request('https://itinerator.org/account/session', { headers: { Cookie: 'itin_session=' + 'a'.repeat(64) } }), env)).status, 401);
  assert.equal((await post('signup', { email: 'bad', password: 'long enough' })).status, 400);
  assert.equal((await post('signup', { email: 'short@example.test', password: 'short' })).status, 400);
  assert.equal((await post('login', { email: 'new@example.test', password: 'long enough' }, 'https://evil.example')).status, 403);
  assert.equal((await worker.fetch(new Request('https://itinerator.org/account/session'), {})).status, 503);
});

const trip = { name: 'Kyoto', city: 'Kyoto', timeframe: '3 days', itinerary: '## Day 1\nKiyomizu-dera', answers: { city: 'Kyoto', privateOtherField: 'discard' }, owner_id: 'other-user' };
async function api(path, { method = 'GET', body, sub = 'user-one', origin = 'https://itinerator.org', contentType = 'application/json' } = {}) {
  const headers = { Cookie: await sessionFor(sub) };
  if (method !== 'GET') { headers.Origin = origin; headers['Content-Type'] = contentType; }
  return worker.fetch(new Request(`https://itinerator.org/account/${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), env);
}
test('real SQLite: owners can share IDs without reading or overwriting each other', async () => {
  assert.equal((await api('itineraries/shared-id', { method: 'PUT', body: trip })).status, 200);
  assert.equal((await api('itineraries/shared-id', { sub: 'user-two' })).status, 404);
  assert.equal((await api('itineraries/shared-id', { method: 'PUT', body: { ...trip, name: 'Lisbon' }, sub: 'user-two' })).status, 200);
  const one = await (await api('itineraries/shared-id')).json();
  const two = await (await api('itineraries/shared-id', { sub: 'user-two' })).json();
  assert.equal(one.itinerary.name, 'Kyoto'); assert.equal(two.itinerary.name, 'Lisbon');
  assert.deepEqual(one.itinerary.answers, { city: 'Kyoto' });
  const list = await (await api('itineraries')).json(); assert.equal(list.itineraries.length, 1); assert.equal(list.itineraries[0].name, 'Kyoto');
  assert.equal((await api('itineraries')).headers.get('cache-control'), 'no-store');
});
test('writes reject cross-origin, malformed, empty and oversized payloads', async () => {
  assert.equal((await api('itineraries/test', { method: 'PUT', body: trip, origin: 'https://other.example' })).status, 403);
  assert.equal((await api('itineraries/test', { method: 'PUT', body: trip, contentType: 'text/plain' })).status, 415);
  assert.equal((await api('itineraries/test', { method: 'PUT', body: '{' })).status, 400);
  assert.equal((await api('itineraries/test', { method: 'PUT', body: { ...trip, itinerary: '' } })).status, 400);
  assert.equal((await api('itineraries/test', { method: 'PUT', body: 'x'.repeat(120001) })).status, 413);
  assert.equal((await api('itineraries/invalid.id', { method: 'PUT', body: trip })).status, 404);
});
test('real SQLite: migration is repeatable and list pages preserve all records', async () => {
  migrate();
  const pagingId = (await (await worker.fetch(new Request('https://itinerator.org/account/session', { headers: { Cookie: await sessionFor('paging-user') } }), env)).json()).user.id;
  for (let i = 0; i < 102; i++) sqlite('INSERT INTO itineraries VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [pagingId, `trip-${String(i).padStart(3, '0')}`, 'Trip', '', '', 'body', '{}', '2026-12-10']);
  const first = await (await api('itineraries', { sub: 'paging-user' })).json();
  const second = await (await api(`itineraries?after=${first.next}`, { sub: 'paging-user' })).json();
  assert.equal(first.itineraries.length, 100); assert.equal(second.itineraries.length, 2); assert.equal(second.next, null);
  assert.equal(new Set([...first.itineraries, ...second.itineraries].map(t => t.id)).size, 102);
});
