// Karten mit Leaflet + OpenStreetMap
import { bildUrl, kat, komma } from './lib.js';

export function nadel(kategorie, nummer, aktiv) {
  const farbe = kat(kategorie).farbe;
  const innen = nummer
    ? `<text x="16" y="19" text-anchor="middle" font-family="Georgia,serif" font-size="13" font-weight="800" fill="#1E2433">${Number(nummer)}</text>`
    : '<circle cx="16" cy="15" r="4.5" fill="#FFFDF9" stroke="#1E2433" stroke-width="2"/>';
  const svg = `<svg width="32" height="42" viewBox="0 0 32 42" aria-hidden="true"><path d="M16 40 C9 29 3 23 3 15 C3 7.5 9 2.5 16 2.5 C23 2.5 29 7.5 29 15 C29 23 23 29 16 40 Z" fill="${farbe}" stroke="${aktiv ? '#B4472B' : '#1E2433'}" stroke-width="${aktiv ? 3.5 : 2.5}" stroke-linejoin="round"/>${innen}</svg>`;
  return L.divIcon({ className: 'nadel', html: svg, iconSize: [32, 42], iconAnchor: [16, 40], popupAnchor: [0, -36] });
}

function el(tag, attrs = {}, kinder = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (k === 'text') e.textContent = v; else e.setAttribute(k, v); }
  kinder.filter(Boolean).forEach((c) => e.appendChild(c));
  return e;
}

function popup(p) {
  const bew = p.anzahl ? `★ ${komma(p.schnitt)} · ${p.anzahl} ${p.anzahl === 1 ? 'Bewertung' : 'Bewertungen'}` : 'Noch keine Bewertung';
  return el('div', {}, [
    p.foto ? el('img', { class: 'pop-bild', src: bildUrl(p.foto), alt: '' }) : null,
    el('span', { class: 'pop-titel', text: p.name }),
    el('span', { text: kat(p.kategorie).label + (p.stadt ? ' · ' + p.stadt : '') }),
    el('br'), el('span', { text: bew }), el('br'),
    el('a', { class: 'knopf', href: '#/ort/' + p.id, text: 'Ort ansehen' })
  ]);
}

export function erstelleKarte(div) {
  const karte = L.map(div, { scrollWheelZoom: false, worldCopyJump: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'
  }).addTo(karte);
  karte.on('focus', () => karte.scrollWheelZoom.enable());
  karte.on('blur', () => karte.scrollWheelZoom.disable());
  return karte;
}

// modus: 'orte' (Popups), 'route' (nummeriert + Linie), 'einzeln'
export function zeigeKarte(div, punkte, modus = 'orte') {
  if (!div || !window.L) return null;
  const karte = erstelleKarte(div);
  const gruppe = [];
  punkte.filter((p) => p.lat != null && p.lng != null).forEach((p, i) => {
    const m = L.marker([p.lat, p.lng], { icon: nadel(p.kategorie, modus === 'route' ? (p.nummer || i + 1) : null), title: p.name, alt: p.name }).addTo(karte);
    if (modus !== 'einzeln') m.bindPopup(() => popup(p));
    gruppe.push([p.lat, p.lng]);
  });
  if (modus === 'route' && gruppe.length > 1) L.polyline(gruppe, { color: '#1E2433', weight: 2.5, dashArray: '4 9', lineCap: 'round' }).addTo(karte);
  if (!gruppe.length) karte.setView([30, 10], 2);
  else if (gruppe.length === 1) karte.setView(gruppe[0], modus === 'einzeln' ? 15 : 13);
  else karte.fitBounds(gruppe, { padding: [40, 40], maxZoom: 15 });
  return karte;
}
