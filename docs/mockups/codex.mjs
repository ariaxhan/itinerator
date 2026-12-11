import { demoTrips } from '../../itinerator-react/src/services/demo.mjs';
import { extractLocations, mapLayout } from '../../itinerator-react/src/services/locations.mjs';
let selected = demoTrips[0];
let open = false;
const list = document.querySelector('#list');
const detail = document.querySelector('#detail');
const map = document.querySelector('.map');
function render() {
  const query = document.querySelector('.search').value.toLowerCase();
  list.replaceChildren();
  demoTrips.filter(t => `${t.name} ${t.city}`.toLowerCase().includes(query)).forEach((trip) => {
    const button = document.createElement('button'); button.className = 'trip'; button.setAttribute('aria-pressed', String(trip.id === selected.id));
    const index = demoTrips.indexOf(trip) + 1;
    button.innerHTML = `<span class="trip-number">${index}</span><span><span class="trip-name"></span><span class="trip-meta"></span></span><span class="arrow" aria-hidden="true"></span>`;
    button.querySelector('.trip-name').textContent = trip.name;
    button.querySelector('.trip-meta').textContent = `${trip.city} · ${trip.timeframe}`;
    button.onclick = () => { selected = trip; open = true; render(); }; list.append(button);
  });
  if (!list.children.length) { const p=document.createElement('p'); p.className='empty'; p.textContent='No trips match your search.'; list.append(p); }
  detail.replaceChildren();
  const heading = document.createElement('div'); heading.className='detail-heading';
  const h2 = document.createElement('h2'); h2.textContent=selected.name; heading.append(h2);
  const action = document.createElement('button'); action.className='primary'; action.textContent=open?'Close itinerary':'Open itinerary'; action.onclick=()=>{open=!open;render();}; heading.append(action); detail.append(heading);
  const p = document.createElement('p'); p.textContent=selected.itinerary.split('\n')[0].replace(/^#+ /,''); detail.append(p);
  if(open){ const body=document.createElement('div'); body.className='markdown'; body.style.whiteSpace='pre-wrap'; body.textContent=selected.itinerary; detail.append(body); }
  const points=extractLocations(selected.itinerary);
  points.forEach((point,i)=>{const stop=document.createElement('button');stop.className='stop';const title=document.createElement('strong');title.textContent=`${i+1}. ${point.title}`;stop.append(title);stop.onclick=()=>{open=true;render();};detail.append(stop);});
  const layout=mapLayout(points,map.clientWidth,map.clientHeight);
  document.querySelector('#tiles').replaceChildren(...layout.tiles.map(tile=>{const img=new Image();img.src=tile.url;img.alt='';img.className='map-tile';img.style.left=tile.x+'px';img.style.top=tile.y+'px';return img;}));
  document.querySelector('#pins').replaceChildren(...layout.pins.map((point,i)=>{const b=document.createElement('button');b.className='pin';b.style.left=point.x+'px';b.style.top=point.y+'px';b.setAttribute('aria-label',`Open ${selected.name}: ${point.title}`);b.innerHTML=`<span>${i+1}</span>`;b.onclick=()=>{open=true;render();};return b;}));
}
document.querySelector('.search').oninput=render;
document.querySelector('.account').onclick=()=>{document.querySelector('#account').hidden=false;};
new ResizeObserver(render).observe(map);
render();
