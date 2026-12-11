import React, { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Link, useNavigate } from 'react-router-dom';
import Map from '../components/Map';
import { listItineraries } from '../services/store';
import { getSession, listAccountTrips, saveAccountTrip, logOut } from '../services/account';
import { extractLocations } from '../services/locations.mjs';
import { demoTrips } from '../services/demo.mjs';
import '../css/dashboard.css';

export default function Dashboard({ demo = false }) {
  const navigate = useNavigate();
  const [trips, setTrips] = useState(demo ? demoTrips : []);
  const [selected, setSelected] = useState(demo ? demoTrips[0] : null);
  const [user, setUser] = useState(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(!demo);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (demo) return;
    let active = true;
    async function load() {
      let local = [];
      try { local = listItineraries(); } catch { if (active) setNotice('Browser storage is unavailable. Account trips may still load.'); }
      if (active) { setTrips(local); setSelected(local[0] || null); }
      try {
        const identity = await getSession();
        if (active) setUser(identity);
        if (identity) {
          const account = await listAccountTrips();
          const combined = [...account, ...local.filter(t => !account.some(a => a.id === t.id))];
          if (active) { setTrips(combined); setSelected(combined[0] || null); }
        }
      } catch (error) { if (active) setNotice(error.message); }
      finally { if (active) setLoading(false); }
    }
    load(); return () => { active = false; };
  }, [demo]);
  const filtered = useMemo(() => trips.filter(t => `${t.name} ${t.city} ${t.timeframe}`.toLowerCase().includes(query.toLowerCase())), [trips, query]);
  const pins = useMemo(() => filtered.flatMap(t => extractLocations(t.itinerary).map(p => ({ ...p, tripId: t.id, tripName: t.name }))), [filtered]);
  const selectedPins = useMemo(() => selected ? extractLocations(selected.itinerary) : [], [selected]);
  function choose(trip) { setSelected(trip); setOpen(true); }
  async function sync() {
    const trip = selected;
    setSaving(true); setNotice('');
    try {
      await saveAccountTrip(trip.id, trip);
      setTrips(all => all.map(t => t.id === trip.id ? { ...t, source: 'account' } : t));
      setSelected(t => t?.id === trip.id ? { ...t, source: 'account' } : t); setNotice(`${trip.name} is saved to your account.`);
    } catch (error) { setNotice(error.message); }
    finally { setSaving(false); }
  }
  return <div className="library"><nav><Link className="brand" to="/">Itinerator</Link><Link to="/dashboard">My itineraries</Link><Link to="/quiz">Plan a trip</Link>{user ? <button type="button" className="account text-button" onClick={async () => { try { await logOut(); } catch {} setUser(null); setTrips(t => t.filter(x => x.source !== 'account')); }}>Sign out</button> : <Link className="account" to="/login">Account</Link>}</nav><main>
    <div className="intro"><div><h1>Your next chapter.</h1><p>Every trip you have imagined, in one place.</p></div><input className="search" type="search" aria-label="Search destinations or trips" placeholder="Search destinations or trips" value={query} onChange={e => setQuery(e.target.value)} /></div>
    {notice && <p className="notice" role="status">{notice}</p>}
    {!demo && <p className="notice">{user ? `Signed in as ${user.email}. Choose a device trip to sync it to your account.` : <>Your device library. <Link to="/login">Sign in</Link> to save trips across devices.</>}</p>}
    <div className="workspace"><section className="trip-list"><h2>{demo ? 'Demo trips' : 'My itineraries'}</h2>{loading && <p role="status">Loading your library…</p>}
      {filtered.map((trip, index) => <button type="button" key={trip.id} className="trip" aria-pressed={selected?.id === trip.id} onClick={() => choose(trip)}><span className="trip-number">{index + 1}</span><span><span className="trip-name">{trip.name}</span><span className="trip-meta">{[trip.city, trip.timeframe].filter(Boolean).join(' · ')}{!demo && ` · ${trip.source === 'account' ? 'Account' : 'This device'}`}</span></span><span className="arrow" aria-hidden="true" /></button>)}
      {!loading && !filtered.length && <div className="empty">{trips.length ? <p>No trips match your search.</p> : <><p>Your next adventure starts here.</p><Link to="/quiz">Plan your first trip</Link></>}</div>}
    </section><section><Map locations={pins} onSelect={p => choose(trips.find(t => t.id === p.tripId))} />
      {selected && <article className="detail"><div className="detail-heading"><h2>{selected.name}</h2><button className="primary" type="button" onClick={() => { if (demo) setOpen(v => !v); else navigate(`/results/${selected.id}${selected.source === 'account' ? '?source=account' : ''}`); }}>{demo && open ? 'Close itinerary' : 'Open itinerary'}</button></div><p>{selected.itinerary.split('\n').find(l => l.startsWith('#'))?.replace(/^#+\s*/, '') || selected.timeframe}</p>
        {!demo && selected.source === 'device' && user && <button className="text-button" type="button" disabled={saving} onClick={sync}>{saving ? 'Saving…' : 'Save this device trip to my account'}</button>}
        {open && <div className="markdown"><ReactMarkdown>{selected.itinerary}</ReactMarkdown></div>}
        {selectedPins.map((p, i) => <button key={`${p.title}:${i}`} className="stop" type="button" onClick={() => setOpen(true)}><strong>{i + 1}. {p.title}</strong><small>{p.latitude.toFixed(4)}, {p.longitude.toFixed(4)}</small><span className="arrow" aria-hidden="true" /></button>)}
      </article>}
    </section></div><footer>{demo ? 'Demo preview — sample trips, not account data. ' : 'Guest trips stay on this device until you choose to sync them. '}Coordinates are generated by AI and may be inaccurate. Verify locations before traveling.</footer>
  </main></div>;
}
