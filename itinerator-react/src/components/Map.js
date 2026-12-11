import React, { useEffect, useRef, useState } from 'react';
import { mapLayout } from '../services/locations.mjs';
import '../css/dashboard.css';

export default function Map({ locations = [], onSelect }) {
  const ref = useRef(null);
  const [size, setSize] = useState([0, 0]);
  const [zoom, setZoom] = useState(0);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(() => setSize([ref.current.clientWidth, ref.current.clientHeight]));
    observer.observe(ref.current); return () => observer.disconnect();
  }, []);
  useEffect(() => { setZoom(0); setTileError(false); }, [locations]);
  const layout = mapLayout(locations, ...size, zoom);
  return <div className="library map-shell"><div ref={ref} className="map" role="region" aria-label="Itinerary locations">
    {layout.tiles.map(tile => <img key={`${tile.url}:${tile.x}:${tile.y}`} className="map-tile" style={{ left: tile.x, top: tile.y }} src={tile.url} alt="" onError={() => setTileError(true)} />)}
    {layout.pins.map((p, i) => <button key={`${p.title}:${i}`} type="button" className="pin" style={{ left: p.x, top: p.y }} aria-label={`Open ${p.tripName || 'itinerary'}: ${p.title}`} onClick={() => onSelect?.(p)}><span>{i + 1}</span></button>)}
    {!!layout.pins.length && <div className="zoom"><button type="button" aria-label="Zoom in" disabled={zoom >= 4} onClick={() => setZoom(z => z + 1)}>+</button><button type="button" aria-label="Zoom out" disabled={zoom <= -4} onClick={() => setZoom(z => z - 1)}>−</button></div>}
    {!layout.pins.length && <p className="map-message">No valid coordinates in these itineraries yet. You can still open every trip from the list.</p>}
    {tileError && <p className="map-message">Map tiles are unavailable. Location pins and the trip list are still usable.</p>}
    <div className="attribution">© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></div>
  </div></div>;
}
