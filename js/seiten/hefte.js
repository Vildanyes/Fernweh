// Reiseheft lesen (Blog-Ansicht) und schreiben/bearbeiten
import {
  sb, html, roh, daten, nichtGefunden, SeitenFehler, KATEGORIEN, kat, komma, mehrzahl, absaetze, datum,
  sterne, fotoStreifen, avatar, bildUrl, platzhalterBild, STATUS, SICHTBARKEIT,
  fotoHochladen, fotosLoeschen, fehlertext
} from '../lib.js';
import { zeigeKarte, erstelleKarte, nadel } from '../karte.js';
import { zustand, melde, gehe, zeigeMeldungJetzt, istAdmin, profilLaden } from '../app.js';

// ====================== Ansicht ======================
export async function ansicht({ params: [idText] }) {
  const id = Number(idText);
  const heft = await sb.from('hefte_liste').select('*').eq('id', id).maybeSingle().then(daten);
  if (!heft) throw nichtGefunden('Dieses Reiseheft gibt es nicht oder es ist (noch) nicht für dich sichtbar.');
  const istAutor = !!zustand.nutzer && zustand.nutzer.id === heft.nutzer_id;
  const [orte, fotos, eingeladen] = await Promise.all([
    sb.from('orte_liste').select('*').eq('heft_id', id).order('reihenfolge').order('id').then(daten),
    sb.from('fotos').select('*').eq('heft_id', id).order('id').then(daten),
    istAutor && heft.sichtbarkeit === 'personen' ? sb.rpc('freigaben_von', { h_id: id }).then(daten) : Promise.resolve([])
  ]);
  orte.forEach((o, i) => { o.fotos = fotos.filter((f) => f.ort_id === o.id); o.nummer = i + 1; });
  const titelbild = heft.bild;
  const heftFotos = fotos.filter((f) => !f.ort_id && f.pfad !== titelbild);
  const st = STATUS[heft.status];
  const wissen = [['kultur', 'Kultur', '#E3D7F1'], ['geschichte', 'Geschichte', '#FBE7A8'], ['kueche', 'Lokale Küche', '#F7C9B6']].filter(([f]) => heft[f]);
  const oeffentlichSichtbar = heft.status === 'freigegeben' && heft.sichtbarkeit === 'oeffentlich';

  return {
    titel: heft.titel,
    html: html`
<article>
<header class="schmal heft-kopf">
  ${istAutor || istAdmin() ? html`<div class="statusband" style="background:${st.farbe};margin-bottom:24px">
    <span><strong>Status: ${st.label}</strong> · Sichtbar für: ${SICHTBARKEIT[heft.sichtbarkeit].lang}${eingeladen.length ? ' (' + eingeladen.map((p) => p.name).join(', ') + ')' : ''}</span>
    <span class="reihe">
      ${istAutor ? html`<a class="knopf klein" href="#/heft/${id}/bearbeiten">Bearbeiten</a>` : ''}
      <button class="knopf klein gefahr" type="button" data-heft-loeschen>Löschen</button>
    </span>
    ${heft.admin_notiz && (heft.status === 'aenderung' || heft.status === 'abgelehnt' || istAdmin()) ? html`<p style="flex-basis:100%"><strong>Nachricht vom Admin-Team:</strong> ${heft.admin_notiz}</p>` : ''}
  </div>` : ''}
  <nav aria-label="Brotkrumen" class="leise brotkrumen"><a href="#/" data-springe="hefte">Reisehefte</a><span aria-hidden="true">›</span>
    ${oeffentlichSichtbar ? html`<a href="#/stadt/${heft.stadt_slug}">${heft.stadt}</a>` : html`<span>${heft.stadt}</span>`}</nav>
  <p class="dachzeile" style="margin-top:18px">${heft.stadt}, ${heft.land}${heft.reisezeit ? ' · ' + heft.reisezeit : ''}</p>
  <h1>${heft.titel}</h1>
  <div class="autorzeile">${avatar(heft.autor)}<span>von <a href="#/nutzer/${heft.nutzer_id}" style="font-weight:800">${heft.autor}</a></span>
    <span class="leise">· ${datum(heft.freigegeben_am || heft.aktualisiert)}</span><span class="leise">· ${mehrzahl(orte.length, 'Ort', 'Orte')}</span></div>
</header>
<div class="breite" style="max-width:1100px"><div class="titelbild">${titelbild ? html`<img src="${bildUrl(titelbild)}" alt="Titelbild: ${heft.titel}">` : platzhalterBild(heft.stadt)}</div></div>
<div class="schmal" style="padding-top:40px">
  ${heft.einleitung ? html`<div class="fliesstext initial">${absaetze(heft.einleitung).map((a) => html`<p>${a}</p>`)}</div>` : ''}
  ${fotoStreifen(heftFotos, 'Foto aus dem Reiseheft')}
</div>
${orte.some((o) => o.lat != null) ? html`<section class="breite abschnitt" style="max-width:1100px"><h2 style="margin-bottom:18px">Die Route auf der Karte</h2>
  <div class="karte-rahmen"><div id="heftkarte" class="karte klein" role="region" aria-label="Karte"></div></div></section>` : ''}
${orte.length ? html`<section class="schmal abschnitt"><h2>Die Orte</h2>${orte.map((o) => {
    const k = kat(o.kategorie);
    return html`<div class="ort-eintrag" id="ort-${o.id}">
      <span class="ort-nummer" style="background:${k.farbe}">${o.nummer}</span>
      <div class="reihe" style="gap:10px"><span class="etikett" style="background:${k.farbe}">${k.label}</span>${o.besucht_am ? html`<span class="leise klein">besucht: ${o.besucht_am}</span>` : ''}</div>
      <h3 style="margin-top:10px;font-size:30px"><a href="#/ort/${o.id}" style="text-decoration:none">${o.name}</a></h3>
      ${o.adresse ? html`<p class="klein" style="font-weight:700;margin-top:6px">📍 ${o.adresse}</p>` : ''}
      <p class="bewertung-kurz" style="margin-top:8px">${sterne(o.schnitt)}${o.anzahl ? html`${komma(o.schnitt)} · ${mehrzahl(o.anzahl, 'Bewertung', 'Bewertungen')}` : html`<span class="leise">Noch keine Bewertung</span>`}</p>
      <div class="fliesstext" style="margin-top:14px">${absaetze(o.text).map((a) => html`<p style="font-size:19px">${a}</p>`)}</div>
      ${fotoStreifen(o.fotos, 'Foto: ' + o.name)}
      <p style="margin-top:16px"><a class="knopf klein" href="#/ort/${o.id}?springe=bewerten">${istAutor ? 'Bewertungen ansehen' : 'Warst du auch hier? Bewerten'}</a></p>
    </div>`;
  })}</section>` : ''}
${wissen.length ? html`<section class="breite abschnitt" style="max-width:1100px"><h2 style="margin-bottom:22px">Gut zu wissen</h2>
  <div class="wissen">${wissen.map(([f, t, farbe]) => html`<div style="background:${farbe}"><h3 style="margin-bottom:10px">${t}</h3>${absaetze(heft[f]).map((a) => html`<p style="font-size:17px;margin-bottom:10px">${a}</p>`)}</div>`)}</div></section>` : ''}
</article>
${istAdmin() && heft.status === 'eingereicht' && !istAutor ? html`<section class="schmal abschnitt" id="pruefung">
  <form class="papier innen stapel" style="background:#FBE7A8" data-pruefung>
    <h2 style="font-size:28px">Prüfung durch das Admin-Team</h2>
    <label class="feld">Kommentar an ${heft.autor} (optional)<textarea name="notiz" rows="3" maxlength="2000" placeholder="z. B. Bitte das Foto mit erkennbaren Personen entfernen."></textarea></label>
    <div class="reihe">
      <button class="knopf dunkel" value="freigegeben">Freigeben</button>
      <button class="knopf" value="aenderung">Änderungen anfordern</button>
      <button class="knopf gefahr" value="abgelehnt">Ablehnen</button>
    </div>
  </form></section>` : ''}`,
    danach: (app) => {
      const karte = app.querySelector('#heftkarte');
      if (karte) zeigeKarte(karte, orte, 'route');
      const loeschen = app.querySelector('[data-heft-loeschen]');
      if (loeschen) loeschen.addEventListener('click', () => heftLoeschen(heft));
      const pruefung = app.querySelector('[data-pruefung]');
      if (pruefung) pruefung.addEventListener('submit', async (e) => {
        e.preventDefault();
        const status = e.submitter && e.submitter.value;
        if (!status) return;
        const { error } = await sb.from('hefte').update({ status, admin_notiz: pruefung.notiz.value.trim() }).eq('id', id);
        if (error) { zeigeMeldungJetzt('fehler', fehlertext(error)); return; }
        await profilLaden();
        melde('erfolg', `„${heft.titel}“: ${STATUS[status].label}.`);
        gehe('/admin');
      });
    }
  };
}

async function heftLoeschen(heft) {
  if (!window.confirm('Dieses Reiseheft wirklich löschen? Alle Orte, Fotos und Bewertungen gehen verloren.')) return;
  const fotos = await sb.from('fotos').select('pfad').eq('heft_id', heft.id).then(daten);
  const { error } = await sb.from('hefte').delete().eq('id', heft.id);
  if (error) { zeigeMeldungJetzt('fehler', fehlertext(error)); return; }
  await fotosLoeschen(fotos.map((f) => f.pfad).filter((p) => istAdmin() || p.startsWith(zustand.nutzer.id + '/')));
  melde('erfolg', `Das Reiseheft „${heft.titel}“ wurde gelöscht.`);
  gehe(zustand.nutzer.id === heft.nutzer_id ? '/meine-hefte' : '/admin');
}

// ====================== Formular ======================
const ABSCHNITTE = [
  ['kultur', 'Kultur', 'Traditionen, Musik, Feste, Alltag', 'Was sollte man über die Menschen hier wissen?', '#E3D7F1'],
  ['geschichte', 'Geschichte', 'Wichtige Ereignisse kurz erklärt', 'Ein kurzer Blick in die Vergangenheit …', '#FBE7A8'],
  ['kueche', 'Lokale Küche', 'Typische Gerichte und wo man sie isst', 'z. B. Bacalhau, Bifana …', '#F7C9B6']
];

function fotoVorschau(fotos, titelbildId) {
  if (!fotos.length) return '';
  return html`<div class="vorschau">${fotos.map((f) => html`<figure><img src="${bildUrl(f.pfad)}" alt="">
    <label class="checkbox"><input type="checkbox" data-foto-loeschen="${f.id}">löschen</label>
    <label class="checkbox"><input type="radio" name="titelbild" value="${f.id}" ${roh(titelbildId === f.id ? 'checked' : '')}>Titelbild</label></figure>`)}</div>`;
}

function ortBlock(o) {
  return html`<div class="ort-block" data-ort-block ${roh(o.id ? `data-ort-id="${Number(o.id)}"` : '')} data-lat="${o.lat ?? ''}" data-lng="${o.lng ?? ''}">
    <div class="ort-block-kopf"><strong data-ort-titel>${o.name || 'Neuer Ort'}</strong>
      <span class="reihe" style="gap:8px">
        <button type="button" class="knopf klein" data-hoch aria-label="Nach oben">↑</button>
        <button type="button" class="knopf klein" data-runter aria-label="Nach unten">↓</button>
        <button type="button" class="knopf klein gefahr" data-entfernen>Entfernen</button></span></div>
    <div class="raster-2">
      <label class="feld">Name des Ortes<input type="text" data-feld="name" value="${o.name || ''}" maxlength="120" placeholder="z. B. Torre de Belém"></label>
      <label class="feld">Kategorie<select data-feld="kategorie">${Object.entries(KATEGORIEN).map(([id, k]) => html`<option value="${id}" ${roh(o.kategorie === id ? 'selected' : '')}>${k.label}</option>`)}</select></label>
    </div>
    <label class="feld">Adresse <span class="hilfe">Tipp: Mit „Suchen“ findest du die Position auf der Karte.</span>
      <span class="ortsuche"><input type="text" data-feld="adresse" value="${o.adresse || ''}" maxlength="200" placeholder="Straße, Ort"><button type="button" class="knopf klein" data-adresse-suchen>Suchen</button></span></label>
    <ul class="suchtreffer" data-treffer hidden></ul>
    <div class="reihe" style="justify-content:space-between"><span class="koord" data-koord>Noch keine Position auf der Karte</span>
      <button type="button" class="knopf klein akzent" data-auf-karte>Auf der Karte wählen</button></div>
    <label class="feld">Deine Erfahrung<textarea data-feld="text" rows="5" maxlength="6000" placeholder="Was hast du hier erlebt? Was sollte man wissen? Tipps zu Preisen, Öffnungszeiten …">${o.text || ''}</textarea></label>
    <label class="feld">Wann warst du dort? <span class="hilfe">optional</span><input type="text" data-feld="besucht_am" value="${o.besucht_am || ''}" maxlength="40" placeholder="z. B. Mai 2026"></label>
    ${fotoVorschau(o.fotos || [], o.titelbild_id)}
    <label class="foto-upload">📷 Fotos zu diesem Ort <span class="hilfe klein" style="font-weight:400">(JPG, PNG, WebP · max. 8)</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-vorschau data-ort-fotos></label>
    <div class="vorschau" aria-live="polite"></div>
  </div>`;
}

export async function formular({ params: [idText], query }) {
  let heft = null;
  let orte = [];
  let heftFotos = [];
  let personen = '';
  if (idText) {
    heft = await sb.from('hefte').select('*').eq('id', Number(idText)).maybeSingle().then(daten);
    if (!heft || heft.nutzer_id !== zustand.nutzer.id) throw new SeitenFehler('Reiseheft nicht gefunden', 'Dieses Reiseheft gibt es nicht oder es gehört dir nicht.');
    const [o, f, p] = await Promise.all([
      sb.from('orte').select('*').eq('heft_id', heft.id).order('reihenfolge').order('id').then(daten),
      sb.from('fotos').select('*').eq('heft_id', heft.id).order('id').then(daten),
      sb.rpc('freigaben_von', { h_id: heft.id }).then(daten)
    ]);
    orte = o.map((x) => ({ ...x, fotos: f.filter((y) => y.ort_id === x.id), titelbild_id: heft.titelbild_id }));
    heftFotos = f.filter((y) => !y.ort_id);
    personen = p.map((x) => x.email).join(', ');
  }
  const w = heft || { titel: '', stadt: query.get('stadt') || '', land: query.get('land') || '', reisezeit: '', einleitung: '', kultur: '', geschichte: '', kueche: '', sichtbarkeit: 'oeffentlich' };

  return {
    titel: heft ? 'Reiseheft bearbeiten' : 'Neues Reiseheft',
    html: html`
<section class="breite" style="padding-top:8px;padding-bottom:40px">
  <p class="dachzeile">Teile deine Reise!</p>
  <h1>${heft ? 'Reiseheft bearbeiten' : 'Neues Reiseheft schreiben'}</h1>
  <p class="leise" style="margin:14px 0 30px;font-size:20px;max-width:760px">Erzähl von einer Stadt, die du besucht hast. Du musst nicht alles ausfüllen: Ein einziger Abschnitt oder ein einziger Ort reicht schon. Jeden Ort kannst du auf der Karte markieren.</p>
  ${heft && heft.admin_notiz && (heft.status === 'aenderung' || heft.status === 'abgelehnt') ? html`<div class="meldung hinweis" style="margin-bottom:22px"><span><strong>Nachricht vom Admin-Team:</strong> ${heft.admin_notiz}</span></div>` : ''}
  <div data-fehler></div>
  <form id="heft-formular" novalidate>
    <div class="formular-layout">
      <div class="formular-haupt">
        <div class="papier innen stapel">
          <label class="feld">Titel deines Reisehefts<input type="text" name="titel" value="${w.titel}" maxlength="140" required placeholder="z. B. Drei Tage zwischen Kacheln und Pastéis"></label>
          <div class="raster-2">
            <label class="feld">Stadt<input type="text" name="stadt" value="${w.stadt}" maxlength="80" required placeholder="z. B. Lissabon"></label>
            <label class="feld">Land<input type="text" name="land" value="${w.land}" maxlength="80" required placeholder="z. B. Portugal"></label>
          </div>
          <label class="feld">Reisezeit <span class="hilfe">optional</span><input type="text" name="reisezeit" value="${w.reisezeit}" maxlength="60" placeholder="z. B. Mai 2026"></label>
        </div>
        <details class="abschnitt-box" open>
          <summary style="background:#FBE7A8"><span><span class="titel">Reisebericht</span><span class="hilfe">Deine Geschichte: Wie war die Reise? Was macht die Stadt besonders?</span></span></summary>
          <div class="inhalt">
            <label class="feld"><span class="verborgen">Reisebericht</span><textarea name="einleitung" rows="9" maxlength="12000" placeholder="Leere Zeile = neuer Absatz …">${w.einleitung}</textarea></label>
            ${fotoVorschau(heftFotos, heft && heft.titelbild_id)}
            <label class="foto-upload">📷 Allgemeine Fotos <span class="hilfe klein" style="font-weight:400">(max. 10 · das erste wird Titelbild, wenn du keins wählst)</span><input type="file" accept="image/jpeg,image/png,image/webp" multiple data-vorschau data-heft-fotos></label>
            <div class="vorschau" aria-live="polite"></div>
          </div>
        </details>
        <div class="papier innen stapel" style="background:#F3EAF8">
          <div><h2 style="font-size:28px">Besuchte Orte</h2>
            <p class="leise" style="margin-top:6px">Sehenswürdigkeiten, Museen, Cafés, Unterkünfte … Jeder Ort bekommt eine Nadel auf der Karte und kann von anderen bewertet werden.</p></div>
          <p class="klein" style="font-weight:700">Klicke bei einem Ort auf „Auf der Karte wählen“ und dann in die Karte. Nadeln kannst du verschieben.</p>
          <div class="karte-rahmen"><div id="formkarte" class="karte formular" role="region" aria-label="Karte zum Markieren der Orte"></div></div>
          <div class="stapel" data-orte-liste>${orte.map(ortBlock)}</div>
          <button type="button" class="knopf dunkel" data-ort-hinzufuegen style="align-self:flex-start">+ Ort hinzufügen</button>
        </div>
        ${ABSCHNITTE.map(([feld, t, h, ph, farbe]) => html`<details class="abschnitt-box" ${roh(w[feld] ? 'open' : '')}>
          <summary style="background:${farbe}"><span><span class="titel">${t}</span><span class="hilfe">${h}</span></span></summary>
          <div class="inhalt"><label class="feld"><span class="verborgen">${t}</span><textarea name="${feld}" rows="5" maxlength="6000" placeholder="${ph}">${w[feld]}</textarea></label></div></details>`)}
      </div>
      <aside class="formular-seite">
        <fieldset class="papier innen stapel" style="margin:0;gap:12px">
          <legend style="float:left;padding:0;font-weight:800;font-size:24px;margin-bottom:4px">Wer darf es sehen?</legend>
          ${[['oeffentlich', 'Öffentlich', 'Alle sehen es auf der Karte und der Ortsseite. Wird vorher von einem Admin geprüft.'], ['privat', 'Nur für mich', 'Zum Beispiel als Reiseplanung oder Tagebuch. Keine Prüfung nötig.'], ['personen', 'Bestimmte Personen', 'Nur eingeladene Personen sehen es. Wird vorher geprüft.']].map(([id, t, txt]) => html`
          <label class="sicht-option"><input type="radio" name="sichtbarkeit" value="${id}" ${roh(w.sichtbarkeit === id ? 'checked' : '')}><span><strong style="display:block;font-size:18px">${t}</strong><span class="leise klein">${txt}</span></span></label>`)}
          <label class="feld" data-personen ${roh(w.sichtbarkeit === 'personen' ? '' : 'hidden')}>Personen einladen <span class="hilfe">E-Mail-Adressen oder Namen, mit Komma getrennt. Die Personen brauchen ein Fernweh-Konto.</span>
            <textarea name="personen" rows="2">${personen}</textarea></label>
        </fieldset>
        <div class="papier innen stapel" style="gap:14px">
          <h2 style="font-size:24px">Speichern</h2>
          <button class="knopf" type="submit" value="entwurf">Als Entwurf speichern</button>
          <button class="knopf dunkel" type="submit" value="einreichen" data-haupt-knopf>${w.sichtbarkeit === 'privat' ? 'Speichern' : 'Zur Prüfung einreichen'}</button>
          <p class="klein leise" data-fortschritt aria-live="polite"></p>
          ${heft && heft.status === 'freigegeben' && heft.sichtbarkeit !== 'privat' ? html`<p class="klein leise">Hinweis: Nach Änderungen wird dein Reiseheft erneut geprüft. Bewertungen bleiben erhalten.</p>` : ''}
        </div>
        <div class="papier innen" style="background:#CDE8DA;box-shadow:none"><h2 style="font-size:22px;margin-bottom:12px">So geht es weiter</h2>
          <ol style="margin:0;padding-left:22px;font-size:17px" class="stapel"><li>Du schreibst dein Reiseheft und markierst die Orte.</li><li>Du wählst, wer es sehen darf.</li><li>Öffentlich oder geteilt: Ein Admin prüft Texte und Fotos.</li><li>Nach der Freigabe erscheinen deine Orte auf der Karte und andere können sie bewerten.</li></ol></div>
        <p class="gestrichelt klein leise" style="padding:18px">Lade nur Fotos hoch, die du selbst gemacht hast. Fremde Personen sollten nicht gut erkennbar sein. Fotos werden automatisch verkleinert, Standortdaten entfernt. Mehr in der <a href="#/datenschutz">Datenschutzerklärung</a>.</p>
      </aside>
    </div>
  </form>
</section>`,
    danach: (app) => formularVerbinden(app, heft, orte.map((o) => o.id))
  };
}

function formularVerbinden(app, heft, alteOrtIds) {
  const form = app.querySelector('#heft-formular');
  const liste = form.querySelector('[data-orte-liste]');
  const karte = erstelleKarte(form.querySelector('#formkarte'));
  karte.setView([30, 10], 2);
  const marker = new Map();
  let aktiv = null;

  // Sichtbarkeit
  form.querySelectorAll('input[name=sichtbarkeit]').forEach((r) => r.addEventListener('change', () => {
    form.querySelector('[data-personen]').hidden = r.value !== 'personen';
    form.querySelector('[data-haupt-knopf]').textContent = r.value === 'privat' ? 'Speichern' : 'Zur Prüfung einreichen';
  }));

  const bloecke = () => Array.from(liste.querySelectorAll('[data-ort-block]'));
  const nummerieren = () => bloecke().forEach((b, i) => {
    const m = marker.get(b);
    if (m) m.setIcon(nadel(b.querySelector('[data-feld=kategorie]').value, i + 1, b === aktiv));
  });

  function setzePosition(block, lat, lng, zentrieren) {
    lat = Math.round(lat * 1e6) / 1e6; lng = Math.round(lng * 1e6) / 1e6;
    block.dataset.lat = lat; block.dataset.lng = lng;
    block.querySelector('[data-koord]').textContent = `📍 Position gesetzt (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
    let m = marker.get(block);
    if (m) m.setLatLng([lat, lng]);
    else {
      m = L.marker([lat, lng], { draggable: true, icon: nadel('sehens', 1) }).addTo(karte);
      m.on('dragend', () => { const p = m.getLatLng(); setzePosition(block, p.lat, p.lng, false); });
      m.on('click', () => { aktivieren(block); block.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      marker.set(block, m);
    }
    nummerieren();
    if (zentrieren) karte.setView([lat, lng], Math.max(karte.getZoom(), 15));
  }

  function aktivieren(block) {
    aktiv = block;
    bloecke().forEach((b) => {
      b.classList.toggle('aktiv', b === block);
      b.querySelector('[data-auf-karte]').textContent = b === block ? 'Jetzt in die Karte klicken …' : 'Auf der Karte wählen';
    });
    nummerieren();
  }
  karte.on('click', (e) => { if (aktiv) setzePosition(aktiv, e.latlng.lat, e.latlng.lng, false); });

  function einrichten(block) {
    const name = block.querySelector('[data-feld=name]');
    name.addEventListener('input', () => { block.querySelector('[data-ort-titel]').textContent = name.value || 'Neuer Ort'; });
    block.querySelector('[data-feld=kategorie]').addEventListener('change', nummerieren);
    block.querySelector('[data-auf-karte]').addEventListener('click', () => {
      aktivieren(block);
      karte.getContainer().scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    block.querySelector('[data-entfernen]').addEventListener('click', () => {
      if ((name.value || block.querySelector('textarea').value) && !window.confirm('Diesen Ort aus dem Reiseheft entfernen?')) return;
      const m = marker.get(block);
      if (m) { m.remove(); marker.delete(block); }
      if (aktiv === block) aktiv = null;
      block.remove(); nummerieren();
    });
    block.querySelector('[data-hoch]').addEventListener('click', () => { if (block.previousElementSibling) { liste.insertBefore(block, block.previousElementSibling); nummerieren(); } });
    block.querySelector('[data-runter]').addEventListener('click', () => { if (block.nextElementSibling) { liste.insertBefore(block.nextElementSibling, block); nummerieren(); } });

    // Adresssuche über Nominatim (OpenStreetMap)
    const treffer = block.querySelector('[data-treffer]');
    block.querySelector('[data-adresse-suchen]').addEventListener('click', async () => {
      const adresse = block.querySelector('[data-feld=adresse]').value || name.value;
      if (!adresse) { window.alert('Bitte gib zuerst einen Namen oder eine Adresse ein.'); return; }
      const anfrage = [adresse, form.stadt.value, form.land.value].filter(Boolean).join(', ');
      treffer.hidden = false;
      treffer.innerHTML = '<li><button type="button" disabled>Suche läuft …</button></li>';
      try {
        const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=de&q=' + encodeURIComponent(anfrage));
        const ergebnisse = await r.json();
        treffer.textContent = '';
        const eintrag = (text, beiKlick) => {
          const li = document.createElement('li'); const b = document.createElement('button');
          b.type = 'button'; b.textContent = text; if (beiKlick) b.addEventListener('click', beiKlick); else b.disabled = true;
          li.appendChild(b); treffer.appendChild(li);
        };
        if (!ergebnisse.length) eintrag('Nichts gefunden. Wähle die Position einfach direkt auf der Karte.');
        ergebnisse.forEach((t) => eintrag(t.display_name, () => {
          setzePosition(block, Number(t.lat), Number(t.lon), true);
          const feld = block.querySelector('[data-feld=adresse]');
          if (!feld.value) feld.value = t.display_name.split(',').slice(0, 3).join(',');
          treffer.hidden = true;
        }));
      } catch (e) {
        treffer.hidden = true;
        window.alert('Die Adresssuche ist gerade nicht erreichbar. Wähle die Position direkt auf der Karte.');
      }
    });
    if (block.dataset.lat !== '' && block.dataset.lng !== '') setzePosition(block, Number(block.dataset.lat), Number(block.dataset.lng), false);
  }

  bloecke().forEach(einrichten);
  if (marker.size) karte.fitBounds(L.featureGroup(Array.from(marker.values())).getBounds(), { padding: [40, 40], maxZoom: 15 });

  function neuerOrt(fokus) {
    const tmp = document.createElement('div');
    tmp.innerHTML = ortBlock({ kategorie: 'sehens' }).s;
    const block = tmp.firstElementChild;
    liste.appendChild(block);
    einrichten(block);
    if (fokus) { aktivieren(block); block.querySelector('[data-feld=name]').focus(); }
  }
  form.querySelector('[data-ort-hinzufuegen]').addEventListener('click', () => neuerOrt(true));
  if (!bloecke().length) neuerOrt(false);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const aktion = e.submitter && e.submitter.value === 'entwurf' ? 'entwurf' : 'einreichen';
    speichern(form, heft, alteOrtIds, aktion);
  });
}

function zeigeFehler(form, fehler) {
  const ziel = form.parentElement.querySelector('[data-fehler]');
  ziel.innerHTML = fehler.length ? html`<div class="fehlerliste" role="alert" style="margin-bottom:22px"><strong>Bitte prüfe noch Folgendes:</strong><ul>${fehler.map((f) => html`<li>${f}</li>`)}</ul></div>`.s : '';
  if (fehler.length) ziel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function speichern(form, heft, alteOrtIds, aktion) {
  const t = (n, max) => String(form[n].value || '').replace(/\r\n/g, '\n').trim().slice(0, max);
  const werte = {
    titel: t('titel', 140), stadt: t('stadt', 80), land: t('land', 80), reisezeit: t('reisezeit', 60),
    einleitung: t('einleitung', 12000), kultur: t('kultur', 6000), geschichte: t('geschichte', 6000), kueche: t('kueche', 6000),
    sichtbarkeit: form.querySelector('input[name=sichtbarkeit]:checked').value
  };
  const orte = Array.from(form.querySelectorAll('[data-ort-block]')).map((b, i) => {
    const f = (n) => b.querySelector(`[data-feld=${n}]`).value.trim();
    return {
      block: b, id: b.dataset.ortId ? Number(b.dataset.ortId) : null,
      daten: {
        name: f('name').slice(0, 120), kategorie: f('kategorie'), text: f('text').slice(0, 6000), adresse: f('adresse').slice(0, 200),
        besucht_am: f('besucht_am').slice(0, 40), reihenfolge: i,
        lat: b.dataset.lat !== '' ? Number(b.dataset.lat) : null, lng: b.dataset.lng !== '' ? Number(b.dataset.lng) : null
      },
      dateien: Array.from(b.querySelector('[data-ort-fotos]').files || [])
    };
  }).filter((o) => o.id || o.daten.name || o.daten.text || o.daten.adresse || o.dateien.length);
  const heftDateien = Array.from(form.querySelector('[data-heft-fotos]').files || []);
  const fotosWeg = Array.from(form.querySelectorAll('[data-foto-loeschen]:checked')).map((c) => Number(c.dataset.fotoLoeschen));
  const titelWahl = form.querySelector('input[name=titelbild]:checked');

  const fehler = [];
  if (!werte.titel) fehler.push('Bitte gib deinem Reiseheft einen Titel.');
  if (!werte.stadt) fehler.push('Bitte gib die Stadt an.');
  if (!werte.land) fehler.push('Bitte gib das Land an.');
  orte.forEach((o, i) => { if (!o.daten.name) fehler.push(`Ort Nr. ${i + 1} braucht einen Namen.`); });
  orte.forEach((o) => { if (o.dateien.length + o.block.querySelectorAll('[data-foto-loeschen]:not(:checked)').length > 8) fehler.push(`„${o.daten.name || 'Ort'}“: höchstens 8 Fotos pro Ort.`); });
  const heftFotosNachher = heftDateien.length + form.querySelectorAll('.formular-haupt > details:first-of-type [data-foto-loeschen]:not(:checked)').length;
  if (heftFotosNachher > 10) fehler.push('Pro Reiseheft sind höchstens 10 allgemeine Fotos erlaubt.');
  const hatInhalt = werte.einleitung || werte.kultur || werte.geschichte || werte.kueche || orte.length;
  if (aktion === 'einreichen' && !hatInhalt) fehler.push('Schreib mindestens einen Abschnitt oder füge einen Ort hinzu. Ein einziger reicht!');
  zeigeFehler(form, fehler);
  if (fehler.length) return;

  const knoepfe = form.querySelectorAll('button[type=submit]');
  const fortschritt = form.querySelector('[data-fortschritt]');
  knoepfe.forEach((k) => { k.disabled = true; });
  const melden = (text) => { fortschritt.textContent = text; };
  const uid = zustand.nutzer.id;
  try {
    // 1) Reiseheft
    melden('Reiseheft wird gespeichert …');
    const status = aktion === 'entwurf' ? 'entwurf' : 'eingereicht';
    let heftId = heft ? heft.id : (form.dataset.heftId ? Number(form.dataset.heftId) : null);
    if (heftId) {
      const { error } = await sb.from('hefte').update({ ...werte, status }).eq('id', heftId);
      if (error) throw error;
    } else {
      const { data, error } = await sb.from('hefte').insert({ ...werte, status }).select('id').single();
      if (error) throw error;
      heftId = data.id;
      form.dataset.heftId = heftId; // bei erneutem Versuch nicht doppelt anlegen
    }

    // 2) Eingeladene Personen
    let unbekannt = [];
    await sb.from('heft_freigaben').delete().eq('heft_id', heftId);
    if (werte.sichtbarkeit === 'personen') {
      const eingaben = String(form.personen.value).split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
      if (eingaben.length) {
        const gefunden = await sb.rpc('nutzer_finden', { eingaben }).then(daten);
        unbekannt = gefunden.filter((g) => !g.id).map((g) => g.eingabe);
        const ids = [...new Set(gefunden.filter((g) => g.id && g.id !== uid).map((g) => g.id))];
        if (ids.length) {
          const { error } = await sb.from('heft_freigaben').insert(ids.map((nutzer_id) => ({ heft_id: heftId, nutzer_id })));
          if (error) throw error;
        }
      }
    }

    // 3) Orte
    melden('Orte werden gespeichert …');
    const behalten = new Set();
    for (const o of orte) {
      if (o.id) {
        const { error } = await sb.from('orte').update(o.daten).eq('id', o.id);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from('orte').insert({ ...o.daten, heft_id: heftId }).select('id').single();
        if (error) throw error;
        o.id = data.id;
        o.block.dataset.ortId = data.id; // falls etwas später fehlschlägt, nicht doppelt anlegen
      }
      behalten.add(o.id);
    }
    const weg = alteOrtIds.filter((id) => !behalten.has(id));
    if (weg.length) {
      const alteFotos = await sb.from('fotos').select('pfad').in('ort_id', weg).then(daten);
      const { error } = await sb.from('orte').delete().in('id', weg);
      if (error) throw error;
      await fotosLoeschen(alteFotos.map((f) => f.pfad));
    }

    // 4) Fotos löschen
    if (fotosWeg.length) {
      const alt = await sb.from('fotos').select('id,pfad').in('id', fotosWeg).eq('heft_id', heftId).then(daten);
      await sb.from('fotos').delete().in('id', alt.map((f) => f.id));
      await fotosLoeschen(alt.map((f) => f.pfad));
    }

    // 5) Neue Fotos hochladen
    form._fertig = form._fertig || new WeakSet(); // bei erneutem Versuch keine Fotos doppelt hochladen
    const aufgaben = [...heftDateien.map((d) => ({ d, ort_id: null })), ...orte.flatMap((o) => o.dateien.map((d) => ({ d, ort_id: o.id })))]
      .filter((a) => !form._fertig.has(a.d));
    let nr = 0;
    for (const a of aufgaben) {
      melden(`Foto ${++nr} von ${aufgaben.length} wird hochgeladen …`);
      const pfad = await fotoHochladen(uid, a.d);
      const { error } = await sb.from('fotos').insert({ heft_id: heftId, ort_id: a.ort_id, pfad });
      if (error) { await fotosLoeschen([pfad]); throw error; }
      form._fertig.add(a.d);
    }

    // 6) Titelbild
    const titelId = titelWahl && !fotosWeg.includes(Number(titelWahl.value)) ? Number(titelWahl.value) : null;
    await sb.from('hefte').update({ titelbild_id: titelId }).eq('id', heftId);

    const neu = await sb.from('hefte').select('status').eq('id', heftId).single().then(daten);
    let text = neu.status === 'entwurf' ? 'Dein Entwurf wurde gespeichert.'
      : neu.status === 'eingereicht' ? 'Danke! Dein Reiseheft wurde zur Prüfung eingereicht. Sobald ein Admin es freigibt, ist es sichtbar.'
      : 'Dein privates Reiseheft wurde gespeichert.';
    if (unbekannt.length) text += ` Diese Personen haben wir nicht gefunden: ${unbekannt.join(', ')}.`;
    melde(unbekannt.length ? 'hinweis' : 'erfolg', text);
    gehe('/heft/' + heftId);
  } catch (e) {
    console.error(e);
    melden('');
    zeigeFehler(form, [e.code || e.details || /row-level|Failed to fetch/.test(e.message || '') ? fehlertext(e) : (e.message || fehlertext(e))]);
    knoepfe.forEach((k) => { k.disabled = false; });
  }
}
