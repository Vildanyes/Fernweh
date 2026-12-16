/* Fernweh – kleine Helfer im Browser */
(function () {
  'use strict';

  // Sicherheitsabfrage vor dem Löschen
  document.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-bestaetigen]');
    if (f && !window.confirm(f.getAttribute('data-bestaetigen'))) e.preventDefault();
  });

  // Vorschau ausgewählter Fotos
  document.addEventListener('change', function (e) {
    var input = e.target;
    if (!input.matches || !input.matches('input[type=file][data-vorschau]')) return;
    var ziel = input.closest('label').nextElementSibling;
    if (!ziel || !ziel.classList.contains('vorschau')) return;
    ziel.textContent = '';
    Array.prototype.forEach.call(input.files || [], function (datei) {
      var fig = document.createElement('figure');
      var img = document.createElement('img');
      img.alt = '';
      img.src = URL.createObjectURL(datei);
      var cap = document.createElement('figcaption');
      cap.textContent = datei.size > 6 * 1024 * 1024 ? '⚠ zu groß (max. 6 MB)' : datei.name;
      fig.appendChild(img); fig.appendChild(cap); ziel.appendChild(fig);
    });
  });

  // Leuchtkasten für Fotos
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-galerie] a');
    if (!a) return;
    e.preventDefault();
    var box = document.createElement('div');
    box.className = 'leuchtkasten';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Foto vergrößert');
    var img = document.createElement('img');
    img.src = a.getAttribute('href');
    img.alt = (a.querySelector('img') || {}).alt || '';
    box.appendChild(img);
    function zu() { box.remove(); document.removeEventListener('keydown', taste); }
    function taste(ev) { if (ev.key === 'Escape') zu(); }
    box.addEventListener('click', zu);
    document.addEventListener('keydown', taste);
    document.body.appendChild(box);
  });

  // ---------- Formular "Reiseheft" ----------
  var formular = document.getElementById('heft-formular');
  if (!formular) return;

  var liste = formular.querySelector('[data-orte-liste]');
  var vorlage = document.getElementById('ort-vorlage');
  var karte = window.Fernweh && window.Fernweh.karten && window.Fernweh.karten.formkarte;
  var marker = new Map();
  var aktiv = null;
  var zaehler = 0;

  // Sichtbarkeit
  var personen = formular.querySelector('[data-personen]');
  var hauptKnopf = formular.querySelector('[data-haupt-knopf]');
  formular.querySelectorAll('[data-sicht]').forEach(function (r) {
    r.addEventListener('change', function () {
      personen.hidden = r.value !== 'personen';
      hauptKnopf.textContent = r.value === 'privat' ? 'Speichern' : 'Zur Prüfung einreichen';
    });
  });

  function bloecke() { return Array.prototype.slice.call(liste.querySelectorAll('[data-ort-block]')); }

  function nummerieren() {
    bloecke().forEach(function (b, i) {
      var m = marker.get(b);
      if (m) m.setIcon(window.Fernweh.nadel(b.querySelector('[data-kategorie]').value, i + 1, b === aktiv));
    });
  }

  function setzePosition(block, lat, lng, verschieben) {
    lat = Math.round(lat * 1e6) / 1e6; lng = Math.round(lng * 1e6) / 1e6;
    block.querySelector('[data-lat]').value = lat;
    block.querySelector('[data-lng]').value = lng;
    block.querySelector('[data-koord]').textContent = '📍 Position gesetzt (' + lat.toFixed(4) + ', ' + lng.toFixed(4) + ')';
    if (!karte) return;
    var m = marker.get(block);
    if (m) m.setLatLng([lat, lng]);
    else {
      m = L.marker([lat, lng], { draggable: true, icon: window.Fernweh.nadel('sehens', 1) }).addTo(karte);
      m.on('dragend', function () { var p = m.getLatLng(); setzePosition(block, p.lat, p.lng, false); });
      m.on('click', function () { aktivieren(block); block.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      marker.set(block, m);
    }
    nummerieren();
    if (verschieben) karte.setView([lat, lng], Math.max(karte.getZoom(), 15));
  }

  function aktivieren(block) {
    aktiv = block;
    bloecke().forEach(function (b) {
      b.classList.toggle('aktiv', b === block);
      var k = b.querySelector('[data-auf-karte]');
      k.textContent = b === block ? 'Jetzt in die Karte klicken …' : 'Auf der Karte wählen';
    });
    nummerieren();
  }

  if (karte) {
    karte.on('click', function (e) {
      if (!aktiv) return;
      setzePosition(aktiv, e.latlng.lat, e.latlng.lng, false);
    });
  }

  function einrichten(block) {
    var name = block.querySelector('[data-name]');
    var titel = block.querySelector('[data-ort-titel]');
    name.addEventListener('input', function () { titel.textContent = name.value || 'Neuer Ort'; });
    block.querySelector('[data-kategorie]').addEventListener('change', nummerieren);
    block.querySelector('[data-auf-karte]').addEventListener('click', function () {
      aktivieren(block);
      if (karte) karte.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    block.querySelector('[data-entfernen]').addEventListener('click', function () {
      if ((name.value || block.querySelector('textarea').value) && !window.confirm('Diesen Ort aus dem Reiseheft entfernen?')) return;
      var m = marker.get(block);
      if (m) { m.remove(); marker.delete(block); }
      if (aktiv === block) aktiv = null;
      block.remove();
      nummerieren();
    });
    block.querySelector('[data-hoch]').addEventListener('click', function () {
      if (block.previousElementSibling) { liste.insertBefore(block, block.previousElementSibling); nummerieren(); }
    });
    block.querySelector('[data-runter]').addEventListener('click', function () {
      if (block.nextElementSibling) { liste.insertBefore(block.nextElementSibling, block); nummerieren(); }
    });

    // Adresssuche über Nominatim (OpenStreetMap)
    var treffer = block.querySelector('[data-treffer]');
    block.querySelector('[data-adresse-suchen]').addEventListener('click', function () {
      var stadt = formular.querySelector('[name=stadt]').value;
      var land = formular.querySelector('[name=land]').value;
      var adresse = block.querySelector('[data-adresse]').value || name.value;
      if (!adresse) { window.alert('Bitte gib zuerst einen Namen oder eine Adresse ein.'); return; }
      var anfrage = [adresse, stadt, land].filter(Boolean).join(', ');
      treffer.hidden = false;
      treffer.innerHTML = '<li><button type="button" disabled>Suche läuft …</button></li>';
      fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=de&q=' + encodeURIComponent(anfrage))
        .then(function (r) { return r.json(); })
        .then(function (liste2) {
          treffer.textContent = '';
          if (!liste2.length) {
            var li = document.createElement('li'); var b = document.createElement('button'); b.type = 'button'; b.disabled = true;
            b.textContent = 'Nichts gefunden. Wähle die Position einfach direkt auf der Karte.'; li.appendChild(b); treffer.appendChild(li); return;
          }
          liste2.forEach(function (t) {
            var li = document.createElement('li'); var b = document.createElement('button'); b.type = 'button';
            b.textContent = t.display_name;
            b.addEventListener('click', function () {
              setzePosition(block, Number(t.lat), Number(t.lon), true);
              if (!block.querySelector('[data-adresse]').value) block.querySelector('[data-adresse]').value = t.display_name.split(',').slice(0, 3).join(',');
              treffer.hidden = true;
            });
            li.appendChild(b); treffer.appendChild(li);
          });
        })
        .catch(function () { treffer.textContent = ''; treffer.hidden = true; window.alert('Die Adresssuche ist gerade nicht erreichbar. Wähle die Position direkt auf der Karte.'); });
    });

    var lat = block.querySelector('[data-lat]').value;
    var lng = block.querySelector('[data-lng]').value;
    if (lat !== '' && lng !== '') setzePosition(block, Number(lat), Number(lng), false);
  }

  bloecke().forEach(einrichten);
  if (karte && marker.size) {
    var g = L.featureGroup(Array.from(marker.values()));
    karte.fitBounds(g.getBounds(), { padding: [40, 40], maxZoom: 15 });
  }

  function neuerOrt(fokus) {
    zaehler += 1;
    var html = vorlage.innerHTML.replace(/__S__/g, 'n' + Date.now().toString(36) + zaehler);
    var tmp = document.createElement('div');
    tmp.innerHTML = html.trim();
    var block = tmp.firstElementChild;
    liste.appendChild(block);
    einrichten(block);
    if (fokus !== false) {
      aktivieren(block);
      block.querySelector('[data-name]').focus();
    }
    return block;
  }
  formular.querySelector('[data-ort-hinzufuegen]').addEventListener('click', function () { neuerOrt(true); });
  if (!bloecke().length) neuerOrt(false);

  // Ohne Ort-Namen nicht abschicken (leere neue Blöcke werden ignoriert)
  formular.addEventListener('submit', function () {
    bloecke().forEach(function (b) {
      var leer = !b.querySelector('[data-name]').value && !b.querySelector('textarea').value && !b.querySelector('[data-adresse]').value && !b.querySelector('input[name$="[id]"]');
      if (leer) b.querySelectorAll('input, select, textarea').forEach(function (x) { x.disabled = true; });
    });
  });
})();
