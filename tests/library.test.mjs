import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractLocations, mapLayout } from '../itinerator-react/src/services/locations.mjs';
const source = readFileSync(new URL('../itinerator-react/src/services/store.js', import.meta.url), 'utf8');
const store = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('coordinates follow generation latitude/longitude order and reject invalid values', () => {
  const pins = extractLocations('## Locations\n* Kiyomizu-dera: 34.9949, 135.7850\n* Kiyomizu-dera: 34.9949, 135.7850\n* Lisbon: 38.71, -9.14\n* Invalid: 135, 34\n* Bad: 0, 999');
  assert.equal(pins.length, 2); assert.equal(pins[0].latitude, 34.9949); assert.equal(pins[0].longitude, 135.785);
  assert.deepEqual(extractLocations('no locations'), []);
});
test('map fits valid locations and preserves owning itinerary references', () => {
  const points = [{ title: 'Kyoto', latitude: 35, longitude: 135, tripId: 'one' }, { title: 'Lisbon', latitude: 38.71, longitude: -9.14, tripId: 'two' }];
  for (const width of [375, 768, 1440]) {
    const layout = mapLayout(points, width, 405);
    assert.equal(layout.pins.length, 2); assert.ok(layout.tiles.length > 0);
    assert.equal(layout.pins[0].tripId, 'one');
    for (const pin of layout.pins) { assert.ok(Number.isFinite(pin.x) && Number.isFinite(pin.y)); }
  }
  assert.deepEqual(mapLayout([], 375, 405), { tiles: [], pins: [] });
});
test('old browser keys survive, corrupt and incomplete records do not hide generated trips', () => {
  const values = new Map([
    ['itinerator:quiz:old-trip', JSON.stringify({ city: 'Kyoto', itinerary: '## Day 1' })],
    ['itinerator:quiz:broken', '{'], ['itinerator:quiz:draft', JSON.stringify({ city: 'Lisbon' })], ['foreign', 'keep'],
  ]);
  globalThis.localStorage = { get length() { return values.size; }, key: i => [...values.keys()][i], getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value) };
  assert.equal(store.listItineraries().length, 1); assert.equal(store.listItineraries()[0].id, 'old-trip');
  store.saveItinerary('old-trip', '## Day 1\nUpdated');
  assert.equal(store.loadQuiz('old-trip').city, 'Kyoto'); assert.equal(store.tripForAccount('old-trip', 'body').name, 'Kyoto');
  assert.equal(values.get('foreign'), 'keep'); delete globalThis.localStorage;
});

test('resaving an account trip on a new device preserves its metadata and quiz answers', () => {
  // A new device has no local quiz or localStorage dependency for this trip.
  const remote = { id: 'account-trip', name: 'Kyoto, slowly', city: 'Kyoto', timeframe: '5 days', itinerary: 'old text', answers: { city: 'Kyoto', interests: 'history' } };
  const saved = store.tripForAccount(remote.id, 'updated text', remote);
  assert.equal(saved.name, 'Kyoto, slowly'); assert.equal(saved.city, 'Kyoto');
  assert.equal(saved.timeframe, '5 days'); assert.deepEqual(saved.answers, remote.answers);
  assert.equal(saved.itinerary, 'updated text'); assert.equal(remote.itinerary, 'old text');
});
