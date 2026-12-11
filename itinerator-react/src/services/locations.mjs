// The generation prompt specifies latitude, longitude (in that order).
export function extractLocations(text = '') {
  const points = [];
  const seen = new Set();
  const pattern = /^\s*[-*]\s+(.+?):\s*(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$/gm;
  for (const match of text.matchAll(pattern)) {
    const title = match[1].replace(/\*\*/g, '').trim();
    const latitude = Number(match[2]);
    const longitude = Number(match[3]);
    const key = `${title}:${latitude}:${longitude}`;
    if (title && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180 && !seen.has(key)) {
      points.push({ title, latitude, longitude });
      seen.add(key);
    }
    if (points.length === 100) break;
  }
  return points;
}

function project(latitude, longitude, zoom) {
  const scale = 256 * 2 ** zoom;
  const sin = Math.sin(Math.max(-85.0511, Math.min(85.0511, latitude)) * Math.PI / 180);
  return [(longitude + 180) / 360 * scale, (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale];
}

export function mapLayout(locations, width, height, zoomOffset = 0) {
  const valid = locations.filter(p => Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude) <= 90 && Math.abs(p.longitude) <= 180);
  if (!valid.length || width <= 0 || height <= 0) return { tiles: [], pins: [] };
  const fits = z => {
    const xy = valid.map(p => project(p.latitude, p.longitude, z));
    return Math.max(...xy.map(p => p[0])) - Math.min(...xy.map(p => p[0])) < width - 100 && Math.max(...xy.map(p => p[1])) - Math.min(...xy.map(p => p[1])) < height - 100;
  };
  let zoom = 14;
  while (zoom > 1 && !fits(zoom)) zoom--;
  zoom = Math.max(1, Math.min(18, zoom + zoomOffset));
  const xy = valid.map(p => project(p.latitude, p.longitude, zoom));
  const left = (Math.min(...xy.map(p => p[0])) + Math.max(...xy.map(p => p[0]))) / 2 - width / 2;
  const top = (Math.min(...xy.map(p => p[1])) + Math.max(...xy.map(p => p[1]))) / 2 - height / 2;
  const tiles = [];
  for (let x = Math.floor(left / 256); x * 256 < left + width; x++) {
    for (let y = Math.floor(top / 256); y * 256 < top + height; y++) {
      if (y >= 0 && y < 2 ** zoom) tiles.push({ x: x * 256 - left, y: y * 256 - top, url: `https://tile.openstreetmap.org/${zoom}/${((x % 2 ** zoom) + 2 ** zoom) % 2 ** zoom}/${y}.png` });
    }
  }
  return { tiles, pins: valid.map((p, i) => ({ ...p, x: xy[i][0] - left, y: xy[i][1] - top })) };
}
