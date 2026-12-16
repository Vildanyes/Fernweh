// Admin-Bereich: Prüfung, Bewertungen, Nutzer
import { sb, html, roh, daten, SeitenFehler, fehlertext, datum, kuerze, sterne, bildUrl, platzhalterBild, STATUS, SICHTBARKEIT, mehrzahl } from '../lib.js';
import { zustand, melde, gehe, zeigeMeldungJetzt, istAdmin } from '../app.js';
import { bewertungLoeschen } from './oeffentlich.js';

export async function seite({ params: [tab = 'pruefung'] }) {
  if (!istAdmin()) throw new SeitenFehler('Kein Zugriff', 'Dieser Bereich ist nur für Admins.', 403);
  const t = tab || 'pruefung';
  let inhalt; let danach;
  if (t === 'pruefung') {
    const [offen, erledigt] = await Promise.all([
      sb.from('hefte_liste').select('*').eq('status', 'eingereicht').order('eingereicht_am').then(daten),
      sb.from('hefte_liste').select('*').in('status', ['freigegeben', 'aenderung', 'abgelehnt']).neq('sichtbarkeit', 'privat').order('aktualisiert', { ascending: false }).limit(15).then(daten)
    ]);
    inhalt = html`<p class="leise" style="margin-bottom:24px;max-width:760px">Prüfe Texte und Fotos von öffentlichen und geteilten Reiseheften, bevor andere sie sehen. Private Reisehefte erscheinen hier nicht. Öffne ein Reiseheft, um es zu lesen und zu entscheiden.</p>
      ${offen.length ? html`<div class="raster">${offen.map((h) => html`<div class="papier kachel">
        <a class="kachel-bild" href="#/heft/${h.id}?springe=pruefung">${h.bild ? html`<img src="${bildUrl(h.bild)}" alt="">` : platzhalterBild(h.stadt)}</a>
        <div class="kachel-text">
          <span class="etikett" style="align-self:flex-start;background:${STATUS[h.status].farbe}">${STATUS[h.status].label}</span>
          <span class="kachel-titel">${h.titel}</span>
          <span class="leise klein">${h.stadt}, ${h.land} · von ${h.autor}</span>
          <span class="klein">${mehrzahl(h.orte_anzahl, 'Ort', 'Orte')} · ${mehrzahl(h.fotos_anzahl, 'Foto', 'Fotos')} · Sichtbarkeit: ${SICHTBARKEIT[h.sichtbarkeit].label}</span>
          <span class="klein leise">Eingereicht am ${datum(h.eingereicht_am)}</span>
          <a class="knopf dunkel klein" style="margin-top:8px;align-self:flex-start" href="#/heft/${h.id}?springe=pruefung">Prüfen</a>
        </div></div>`)}</div>` : html`<p class="gestrichelt">Alles erledigt – keine offenen Prüfungen. ☕</p>`}
      ${erledigt.length ? html`<h2 style="margin:48px 0 16px;font-size:28px">Zuletzt bearbeitet</h2>
        <div class="papier innen" style="overflow-x:auto"><table class="tabelle"><thead><tr><th>Reiseheft</th><th>Autor</th><th>Status</th><th>Kommentar</th></tr></thead>
        <tbody>${erledigt.map((h) => html`<tr><td><a href="#/heft/${h.id}">${h.titel}</a><br><span class="leise klein">${h.stadt}</span></td><td>${h.autor}</td>
          <td><span class="etikett" style="background:${STATUS[h.status].farbe}">${STATUS[h.status].label}</span></td><td class="leise">${h.admin_notiz}</td></tr>`)}</tbody></table></div>` : ''}`;
  } else if (t === 'nutzer') {
    const liste = await sb.rpc('admin_nutzerliste').then(daten);
    inhalt = html`<div class="papier innen" style="overflow-x:auto"><table class="tabelle">
      <thead><tr><th>Name</th><th>E-Mail</th><th>Dabei seit</th><th>Reisehefte</th><th>Bewertungen</th><th>Rolle</th></tr></thead>
      <tbody>${liste.map((n) => html`<tr><td><a href="#/nutzer/${n.id}">${n.name}</a></td><td>${n.email}</td><td>${datum(n.erstellt)}</td><td>${n.hefte}</td><td>${n.bewertungen}</td>
        <td>${n.id === zustand.nutzer.id ? html`<span class="etikett">Admin (du)</span>` : html`<span class="reihe" style="gap:8px">
          <label class="verborgen" for="rolle-${n.id}">Rolle</label>
          <select id="rolle-${n.id}" data-rolle="${n.id}" style="width:auto;padding:6px 10px;font-size:15px"><option value="nutzer" ${roh(n.rolle === 'nutzer' ? 'selected' : '')}>Nutzer</option><option value="admin" ${roh(n.rolle === 'admin' ? 'selected' : '')}>Admin</option></select></span>`}</td></tr>`)}</tbody></table></div>`;
    danach = (app) => app.querySelectorAll('[data-rolle]').forEach((s) => s.addEventListener('change', async () => {
      const { error } = await sb.from('profile').update({ rolle: s.value }).eq('id', s.dataset.rolle);
      if (error) zeigeMeldungJetzt('fehler', fehlertext(error)); else zeigeMeldungJetzt('erfolg', 'Rolle geändert.');
    }));
  } else {
    const liste = await sb.from('bewertungen_liste').select('*').order('erstellt', { ascending: false }).limit(100).then(daten);
    inhalt = html`<p class="leise" style="margin-bottom:20px">Die neuesten 100 Bewertungen. Unpassende Bewertungen kannst du hier löschen.</p>
      ${liste.length ? html`<div class="papier innen" style="overflow-x:auto"><table class="tabelle"><thead><tr><th>Ort</th><th>Von</th><th>Sterne</th><th>Text</th><th></th></tr></thead>
      <tbody>${liste.map((b) => html`<tr><td><a href="#/ort/${b.ort_id}">${b.ort_name}</a><br><span class="leise klein">${b.stadt} · ${datum(b.erstellt)}</span></td>
        <td>${b.autor}</td><td>${sterne(b.sterne)}</td><td class="leise">${kuerze(b.text, 160)}</td>
        <td><button class="knopf klein gefahr" type="button" data-loeschen="${b.id}">Löschen</button></td></tr>`)}</tbody></table></div>` : html`<p class="gestrichelt">Noch keine Bewertungen.</p>`}`;
    danach = (app) => app.querySelectorAll('[data-loeschen]').forEach((k) => k.addEventListener('click', () => bewertungLoeschen(Number(k.dataset.loeschen), liste, '/admin/bewertungen')));
  }
  const titel = { pruefung: 'Eingereichte Reisehefte', nutzer: 'Nutzer', bewertungen: 'Bewertungen' }[t];
  return {
    titel: 'Admin: ' + titel,
    html: html`<section class="breite abschnitt"><p class="dachzeile">Admin-Bereich</p><h1>${titel}</h1>
      <nav class="tabs admin-nav" aria-label="Admin-Navigation">
        <a class="tab" href="#/admin" aria-selected="${t === 'pruefung'}">Prüfung${zustand.offenePruefungen ? ` (${zustand.offenePruefungen})` : ''}</a>
        <a class="tab" href="#/admin/bewertungen" aria-selected="${t === 'bewertungen'}">Bewertungen</a>
        <a class="tab" href="#/admin/nutzer" aria-selected="${t === 'nutzer'}">Nutzer</a></nav>
      ${inhalt}</section>`,
    danach
  };
}
