/* Fernweh – Karten mit Leaflet + OpenStreetMap */
(function () {
  'use strict';
  if (!window.L) return;

  var FARBEN = { sehens: '#F7C9B6', museum: '#CFE3F3', cafe: '#CDE8DA', restaurant: '#FBE7A8', unterkunft: '#E3D7F1', natur: '#9FD4BC', sonstiges: '#F6D77A' };
  var LABEL = { sehens: 'Sehenswürdigkeit', museum: 'Museum', cafe: 'Café', restaurant: 'Restaurant', unterkunft: 'Unterkunft', natur: 'Natur & Aussicht', sonstiges: 'Sonstiges' };

  function nadel(kategorie, nummer, aktiv) {
    var farbe = FARBEN[kategorie] || '#E8836B';
    var text = nummer ? '<text x="16" y="19" text-anchor="middle" font-family="Georgia,serif" font-size="13" font-weight="800" fill="#1E2433">' + nummer + '</text>'
      : '<circle cx="16" cy="15" r="4.5" fill="#FFFDF9" stroke="#1E2433" stroke-width="2"/>';
    var svg = '<svg width="32" height="42" viewBox="0 0 32 42" aria-hidden="true"><path d="M16 40 C9 29 3 23 3 15 C3 7.5 9 2.5 16 2.5 C23 2.5 29 7.5 29 15 C29 23 23 29 16 40 Z" fill="' + farbe + '" stroke="' + (aktiv ? '#B4472B' : '#1E2433') + '" stroke-width="' + (aktiv ? 3.5 : 2.5) + '" stroke-linejoin="round"/>' + text + '</svg>';
    return L.divIcon({ className: 'nadel', html: svg, iconSize: [32, 42], iconAnchor: [16, 40], popupAnchor: [0, -36] });
  }

  function el(tag, attrs, kinder) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kinder || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }

  function popup(p) {
    var bewertung = p.anzahl ? ('★ ' + String(p.schnitt).replace('.', ',') + ' · ' + p.anzahl + (p.anzahl === 1 ? ' Bewertung' : ' Bewertungen')) : 'Noch keine Bewertung';
    return el('div', {}, [
      p.foto ? el('img', { class: 'pop-bild', src: '/uploads/' + encodeURIComponent(p.foto), alt: '' }) : null,
      el('span', { class: 'pop-titel', text: p.name }),
      el('span', { text: (LABEL[p.kategorie] || '') + (p.stadt ? ' · ' + p.stadt : '') }),
      el('br'),
      el('span', { text: bewertung }),
      el('br'),
      el('a', { class: 'knopf', href: '/ort/' + p.id, text: 'Ort ansehen' })
    ]);
  }

  function erstelleKarte(div) {
    var karte = L.map(div, { scrollWheelZoom: false, worldCopyJump: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>-Mitwirkende'
    }).addTo(karte);
    karte.on('focus', function () { karte.scrollWheelZoom.enable(); });
    karte.on('blur', function () { karte.scrollWheelZoom.disable(); });
    return karte;
  }

  window.Fernweh = window.Fernweh || {};
  window.Fernweh.nadel = nadel;
  window.Fernweh.karten = {};
  window.Fernweh.erstelleKarte = erstelleKarte;

  document.querySelectorAll('[data-karte]').forEach(function (div) {
    var modus = div.getAttribute('data-karte');
    var datenEl = document.getElementById(div.getAttribute('data-punkte-id'));
    var punkte = [];
    try { punkte = JSON.parse(datenEl ? datenEl.textContent : '[]'); } catch (e) { punkte = []; }
    var karte = erstelleKarte(div);
    window.Fernweh.karten[div.id] = karte;

    if (modus === 'auswahl') { karte.setView([30, 10], 2); return; }

    var gruppe = [];
    punkte.forEach(function (p, i) {
      var m = L.marker([p.lat, p.lng], { icon: nadel(p.kategorie, modus === 'route' ? i + 1 : null), title: p.name, alt: p.name }).addTo(karte);
      if (modus !== 'einzeln') m.bindPopup(popup(p));
      gruppe.push([p.lat, p.lng]);
    });
    if (modus === 'route' && gruppe.length > 1) {
      L.polyline(gruppe, { color: '#1E2433', weight: 2.5, dashArray: '4 9', lineCap: 'round' }).addTo(karte);
    }
    if (!gruppe.length) karte.setView([30, 10], 2);
    else if (gruppe.length === 1) karte.setView(gruppe[0], modus === 'einzeln' ? 15 : 13);
    else karte.fitBounds(gruppe, { padding: [40, 40], maxZoom: 15 });
  });
})();
