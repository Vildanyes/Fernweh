// Öffentliche Seiten: Start, Suche, Stadt, Ort (mit Bewertungen), Nutzerprofil, Info-Seiten
import {
  sb, html, roh, daten, nichtGefunden, KATEGORIEN, kat, komma, mehrzahl, kuerze, absaetze, datum,
  heftKachel, ortKachel, platzhalterBild, sterne, fotoStreifen, avatar, bildUrl, STERN_PFAD,
  suchbegriff, fotoHochladen, fotosLoeschen, fehlertext
} from '../lib.js';
import { zeigeKarte } from '../karte.js';
import { zustand, melde, gehe, zeigeMeldungJetzt, istAdmin } from '../app.js';

const OEFFENTLICH = (q) => q.eq('status', 'freigegeben').eq('sichtbarkeit', 'oeffentlich');

function karteHtml(id, punkte, klasse = '') {
  return html`<div class="karte-rahmen"><div id="${id}" class="karte ${klasse}" role="region" aria-label="Karte"></div>
    ${punkte.length ? '' : html`<div class="karte-leer"><span class="papier innen">Noch keine Orte mit Kartenposition. Schreib das erste Reiseheft!</span></div>`}</div>`;
}

// ---------- Startseite ----------
export async function start() {
  const [orte, staedte, hefte, zHefte, zOrte, zBew] = await Promise.all([
    OEFFENTLICH(sb.from('orte_liste').select('id,name,kategorie,lat,lng,stadt,schnitt,anzahl,foto')).not('lat', 'is', null).then(daten),
    sb.from('staedte').select('*').order('hefte', { ascending: false }).order('orte', { ascending: false }).limit(8).then(daten),
    OEFFENTLICH(sb.from('hefte_liste').select('*')).order('freigegeben_am', { ascending: false }).limit(6).then(daten),
    OEFFENTLICH(sb.from('hefte').select('id', { count: 'exact', head: true })),
    OEFFENTLICH(sb.from('orte_liste').select('id', { count: 'exact', head: true })),
    sb.from('bewertungen').select('id', { count: 'exact', head: true })
  ]);
  return {
    titel: '',
    html: html`
<section class="breite held">
  <div class="held-text">
    <p class="dachzeile">Hallo, Weltenbummler!</p>
    <h1>Wohin geht deine nächste <span class="textmarker">Reise?</span></h1>
    <p class="leise" style="margin-top:22px;font-size:20px;max-width:540px">Lies Reisehefte von Menschen, die schon dort waren. Entdecke ihre Lieblingsorte auf der Karte, bewerte, was du selbst besucht hast – und schreib dein eigenes Reiseheft.</p>
    <form class="suchfeld" role="search" data-suche>
      <label for="suche" class="verborgen">Land, Stadt oder Ort suchen</label>
      <input id="suche" type="search" name="q" placeholder="Land, Stadt oder Ort suchen …" required minlength="2">
      <button class="knopf dunkel" type="submit">Entdecken</button>
    </form>
    <div class="statistik">
      <span><strong>${zHefte.count || 0}</strong>Reisehefte</span>
      <span><strong>${zOrte.count || 0}</strong>Orte</span>
      <span><strong>${zBew.count || 0}</strong>Bewertungen</span>
    </div>
  </div>
  <div class="held-bild">${roh(HELD_SVG)}</div>
</section>
<section id="karte" class="breite abschnitt">
  <h2>Die Weltkarte</h2>
  <p class="leise" style="margin:6px 0 20px">Jede Nadel ist ein Ort aus einem Reiseheft. Klick drauf, um mehr zu erfahren.</p>
  ${karteHtml('weltkarte', orte)}
  <div class="legende" aria-label="Legende">${Object.values(KATEGORIEN).map((k) => html`<span><i style="background:${k.farbe}"></i>${k.mehrzahl}</span>`)}</div>
</section>
<section id="ziele" class="breite abschnitt">
  <h2>Beliebte Ziele</h2>
  <p class="leise" style="margin:8px 0 28px">Städte mit den meisten Reiseheften.</p>
  ${staedte.length ? html`<div class="raster eng">${staedte.map((s) => html`
    <a class="papier kachel" href="#/stadt/${s.slug}">
      <div class="kachel-bild" style="height:130px">${platzhalterBild(s.stadt)}</div>
      <div class="kachel-text"><span class="kachel-titel">${s.stadt}</span>
      <span class="leise klein">${s.land} · ${mehrzahl(s.hefte, 'Reiseheft', 'Reisehefte')} · ${mehrzahl(s.orte, 'Ort', 'Orte')}</span></div>
    </a>`)}</div>` : html`<p class="gestrichelt">Noch keine Ziele. Sei die erste Person, die ein Reiseheft schreibt!</p>`}
</section>
<section id="hefte" class="breite abschnitt">
  <h2>Neue Reisehefte</h2>
  <p class="leise" style="margin:8px 0 28px">Frisch geprüft und freigegeben.</p>
  ${hefte.length ? html`<div class="raster">${hefte.map(heftKachel)}</div>` : html`<p class="gestrichelt">Hier erscheinen bald die ersten Reisehefte.</p>`}
</section>
<section class="breite abschnitt">
  <div class="gestrichelt reihe" style="justify-content:space-between;background:#F3EAF8;gap:24px">
    <div style="flex:1 1 420px"><h2 style="font-size:32px">Warst du schon mal irgendwo?</h2>
      <p class="leise" style="margin-top:10px;font-size:19px">Schreib dein Reiseheft: Orte, Fotos, Tipps und Geschichten. Nach der Prüfung durch unser Admin-Team erscheint es auf der Karte.</p></div>
    <a class="knopf dunkel" href="${zustand.nutzer ? '#/heft/neu' : '#/registrieren'}">Reiseheft schreiben</a>
  </div>
</section>`,
    danach: (app) => {
      zeigeKarte(app.querySelector('#weltkarte'), orte, 'orte');
      sucheVerbinden(app);
    }
  };
}

function sucheVerbinden(app) {
  const f = app.querySelector('[data-suche]');
  if (f) f.addEventListener('submit', (e) => { e.preventDefault(); gehe('/suche?q=' + encodeURIComponent(f.q.value.trim())); });
}

// ---------- Suche ----------
export async function suche({ query }) {
  const eingabe = String(query.get('q') || '').trim().slice(0, 80);
  const begriff = suchbegriff(eingabe);
  let erg = { staedte: [], orte: [], hefte: [] };
  if (begriff.length >= 2) {
    const like = `%${begriff}%`;
    const [staedte, orte, hefte] = await Promise.all([
      sb.from('staedte').select('*').or(`stadt.ilike.${like},land.ilike.${like}`).limit(20).then(daten),
      OEFFENTLICH(sb.from('orte_liste').select('*')).or(`name.ilike.${like},adresse.ilike.${like},text.ilike.${like}`).order('name').limit(40).then(daten),
      OEFFENTLICH(sb.from('hefte_liste').select('id,titel,stadt,land,autor')).or(`titel.ilike.${like},einleitung.ilike.${like}`).limit(20).then(daten)
    ]);
    erg = { staedte, orte, hefte };
    if (staedte.length === 1 && !orte.length && !hefte.length) { location.replace('#/stadt/' + staedte[0].slug); return { html: '' }; }
  }
  const leer = begriff && !erg.staedte.length && !erg.orte.length && !erg.hefte.length;
  return {
    titel: eingabe ? `Suche: ${eingabe}` : 'Suche',
    html: html`<section class="breite abschnitt">
      <h1>Suche</h1>
      <form class="suchfeld" role="search" data-suche><label for="suche" class="verborgen">Suchbegriff</label>
        <input id="suche" type="search" name="q" value="${eingabe}" placeholder="Land, Stadt oder Ort …" minlength="2" required>
        <button class="knopf dunkel" type="submit">Suchen</button></form>
      ${leer ? html`<p class="gestrichelt" style="margin-top:32px">Zu „${eingabe}“ haben wir leider nichts gefunden. Vielleicht schreibst du das erste Reiseheft dazu?</p>` : ''}
      ${erg.staedte.length ? html`<h2 style="margin:40px 0 18px">Städte</h2><div class="raster eng">${erg.staedte.map((s) => html`
        <a class="papier kachel" href="#/stadt/${s.slug}"><div class="kachel-text"><span class="kachel-titel">${s.stadt}</span><span class="leise klein">${s.land} · ${mehrzahl(s.hefte, 'Reiseheft', 'Reisehefte')}</span></div></a>`)}</div>` : ''}
      ${erg.orte.length ? html`<h2 style="margin:40px 0 18px">Orte</h2><div class="raster">${erg.orte.map(ortKachel)}</div>` : ''}
      ${erg.hefte.length ? html`<h2 style="margin:40px 0 18px">Reisehefte</h2><ul class="stapel" style="list-style:none;padding:0;margin:0">${erg.hefte.map((h) => html`
        <li><a href="#/heft/${h.id}" style="font-weight:800;font-size:20px">${h.titel}</a> <span class="leise">· ${h.stadt}, ${h.land} · von ${h.autor}</span></li>`)}</ul>` : ''}
    </section>`,
    danach: (app) => sucheVerbinden(app)
  };
}

// ---------- Stadt ----------
export async function stadt({ params: [slug] }) {
  const [hefte, orte] = await Promise.all([
    OEFFENTLICH(sb.from('hefte_liste').select('*')).eq('stadt_slug', slug).order('freigegeben_am', { ascending: false }).then(daten),
    OEFFENTLICH(sb.from('orte_liste').select('*')).eq('stadt_slug', slug).then(daten)
  ]);
  if (!hefte.length) throw nichtGefunden();
  orte.sort((a, b) => (b.schnitt ?? -1) - (a.schnitt ?? -1) || b.anzahl - a.anzahl || a.name.localeCompare(b.name, 'de'));
  const kategorien = Object.entries(KATEGORIEN).map(([id, k]) => ({ id, ...k, orte: orte.filter((o) => o.kategorie === id) })).filter((k) => k.orte.length);
  const { stadt: name, land } = hefte[0];
  const info = { kultur: ['Kultur', '#E3D7F1'], geschichte: ['Geschichte', '#FBE7A8'], kueche: ['Lokale Küche', '#F7C9B6'] };
  const wissen = Object.keys(info).map((feld) => ({ feld, eintraege: hefte.filter((h) => h[feld].trim()).slice(0, 3) })).filter((w) => w.eintraege.length);
  const erster = hefte.find((h) => h.einleitung) || hefte[0];
  return {
    titel: name,
    html: html`
<section class="breite" style="padding-top:12px">
  <nav aria-label="Brotkrumen" class="leise brotkrumen"><a href="#/" data-springe="karte">Weltkarte</a><span aria-hidden="true">›</span><a href="#/suche?q=${encodeURIComponent(land)}">${land}</a><span aria-hidden="true">›</span><span style="color:var(--tinte)">${name}</span></nav>
  <div class="reihe" style="margin-top:24px;gap:40px;align-items:flex-start">
    <div style="flex:1 1 460px;min-width:0">
      <p class="dachzeile">Willkommen in</p>
      <h1 style="font-size:clamp(48px,6vw,80px)">${name}</h1>
      <p class="leise" style="font-weight:700;font-size:20px;margin-top:8px">${land} · ${mehrzahl(hefte.length, 'Reiseheft', 'Reisehefte')} · ${mehrzahl(orte.length, 'Ort', 'Orte')}</p>
      ${erster.einleitung ? html`<p class="leise" style="margin-top:20px;font-size:20px;line-height:1.65">${kuerze(erster.einleitung, 380)}</p>
        <p class="klein" style="margin-top:8px">Aus dem Reiseheft von <a href="#/nutzer/${erster.nutzer_id}">${erster.autor}</a></p>` : ''}
      <div class="reihe" style="margin-top:26px">
        <a class="knopf dunkel" href="#/heft/neu?stadt=${encodeURIComponent(name)}&land=${encodeURIComponent(land)}">Eigenes Reiseheft zu ${name}</a>
        <a class="knopf" href="#/stadt/${slug}?springe=orte">Orte ansehen</a>
      </div>
    </div>
    <div style="flex:1 1 420px;min-width:0">${karteHtml('stadtkarte', orte.filter((o) => o.lat != null), 'klein')}</div>
  </div>
</section>
${wissen.length ? html`<section class="breite abschnitt"><div class="papier innen">
  <h2>Kultur, Geschichte &amp; Küche</h2>
  <p class="leise" style="margin:6px 0 24px">Was Reisende über ${name} und die Menschen hier erzählen.</p>
  <div class="wissen">${wissen.map((w) => html`<div style="background:${info[w.feld][1]}"><h3 style="margin-bottom:10px">${info[w.feld][0]}</h3>
    ${w.eintraege.map((h, i) => html`<p style="font-size:17px;${i ? 'margin-top:14px;padding-top:14px;border-top:1.5px dashed #1E2433' : ''}">${kuerze(h[w.feld], 420)}</p><p class="klein" style="margin-top:6px">— <a href="#/heft/${h.id}">${h.autor}</a></p>`)}</div>`)}</div>
</div></section>` : ''}
<section id="orte" class="breite abschnitt">
  <h2 style="margin-bottom:20px">Orte in ${name}</h2>
  ${kategorien.length ? html`
    <div class="tabs" role="tablist" aria-label="Kategorien">${kategorien.map((k, i) => html`<button type="button" role="tab" class="tab" aria-selected="${i === 0}" data-tab="${k.id}">${k.mehrzahl} (${k.orte.length})</button>`)}</div>
    <p class="leise" style="font-style:italic;margin-bottom:24px">Sortiert nach den Bewertungen der Community.</p>
    ${kategorien.map((k, i) => html`<div class="raster" role="tabpanel" data-panel="${k.id}" ${roh(i ? 'hidden' : '')}>${k.orte.map(ortKachel)}</div>`)}`
  : html`<p class="gestrichelt">In den Reiseheften zu ${name} gibt es noch keine einzelnen Orte.</p>`}
</section>
<section class="breite abschnitt"><h2 style="margin-bottom:24px">Reisehefte zu ${name}</h2><div class="raster">${hefte.map(heftKachel)}</div></section>`,
    danach: (app) => {
      zeigeKarte(app.querySelector('#stadtkarte'), orte, 'orte');
      app.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => {
        app.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === t)));
        app.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== t.dataset.tab; });
      }));
    }
  };
}

// ---------- Ort mit Bewertungen ----------
export async function ort({ params: [idText] }) {
  const id = Number(idText);
  const o = await sb.from('orte_liste').select('*').eq('id', id).maybeSingle().then(daten);
  if (!o) throw nichtGefunden();
  const [fotos, bewertungen, weitere] = await Promise.all([
    sb.from('fotos').select('*').eq('ort_id', id).order('id').then(daten),
    sb.from('bewertungen_liste').select('*').eq('ort_id', id).order('erstellt', { ascending: false }).then(daten),
    sb.from('orte').select('id,name,kategorie').eq('heft_id', o.heft_id).neq('id', id).order('reihenfolge').then(daten)
  ]);
  const bewFotos = bewertungen.length ? await sb.from('fotos').select('*').in('bewertung_id', bewertungen.map((b) => b.id)).order('id').then(daten) : [];
  bewertungen.forEach((b) => { b.fotos = bewFotos.filter((f) => f.bewertung_id === b.id); });
  const ich = zustand.nutzer;
  const eigene = ich ? bewertungen.find((b) => b.nutzer_id === ich.id) : null;
  const istAutor = !!ich && o.autor_id === ich.id;
  const darfBewerten = !!ich && o.status === 'freigegeben' && !istAutor;
  const verteilung = [5, 4, 3, 2, 1].map((s) => ({ s, n: bewertungen.filter((b) => b.sterne === s).length }));
  const oeffentlichSichtbar = o.status === 'freigegeben' && o.sichtbarkeit === 'oeffentlich';
  const k = kat(o.kategorie);

  return {
    titel: `${o.name} · ${o.stadt}`,
    html: html`
<section class="breite" style="padding-top:12px">
  <nav aria-label="Brotkrumen" class="leise brotkrumen"><a href="#/" data-springe="karte">Weltkarte</a><span aria-hidden="true">›</span>
    ${oeffentlichSichtbar ? html`<a href="#/stadt/${o.stadt_slug}">${o.stadt}</a>` : html`<span>${o.stadt}</span>`}<span aria-hidden="true">›</span><span style="color:var(--tinte)">${o.name}</span></nav>
  <div class="reihe" style="margin-top:24px;gap:40px;align-items:flex-start">
    <div style="flex:1 1 480px;min-width:0">
      <span class="etikett" style="background:${k.farbe}">${k.label}</span>
      <h1 style="margin-top:14px">${o.name}</h1>
      <p class="leise" style="font-weight:700;margin-top:8px">${o.stadt}, ${o.land}</p>
      <div class="bewertung-kurz" style="margin-top:16px;font-size:20px">${sterne(o.schnitt, true)}
        ${o.anzahl ? html`<span><strong>${komma(o.schnitt)}</strong> · ${mehrzahl(o.anzahl, 'Bewertung', 'Bewertungen')}</span>` : html`<span class="leise">Noch keine Bewertung</span>`}</div>
      ${o.adresse ? html`<p style="margin-top:14px;font-weight:700">📍 ${o.adresse}</p>` : ''}
      ${o.lat != null ? html`<p class="klein" style="margin-top:6px"><a href="https://www.openstreetmap.org/?mlat=${o.lat}&mlon=${o.lng}#map=17/${o.lat}/${o.lng}" target="_blank" rel="noopener">Auf OpenStreetMap öffnen ↗</a></p>` : ''}
      <div class="papier innen" style="margin-top:24px">
        <p class="klein leise" style="margin-bottom:10px">Aus dem Reiseheft <a href="#/heft/${o.heft_id}" style="font-weight:800">„${o.heft_titel}“</a> von <a href="#/nutzer/${o.autor_id}">${o.autor}</a>${o.besucht_am ? ' · besucht: ' + o.besucht_am : ''}</p>
        <div class="fliesstext">${absaetze(o.text).map((a) => html`<p style="font-size:19px">${a}</p>`)}</div>
      </div>
    </div>
    <div style="flex:1 1 380px;min-width:0" class="stapel">
      ${o.lat != null ? karteHtml('ortkarte', [o], 'klein') : ''}
      ${weitere.length ? html`<div class="gestrichelt" style="padding:22px"><h3 style="font-size:20px;margin-bottom:10px">Mehr aus diesem Reiseheft</h3>
        <ul style="margin:0;padding-left:20px">${weitere.map((w) => html`<li><a href="#/ort/${w.id}">${w.name}</a> <span class="leise klein">· ${kat(w.kategorie).label}</span></li>`)}</ul></div>` : ''}
    </div>
  </div>
  ${fotos.length ? html`<div style="margin-top:32px">${fotoStreifen(fotos, 'Foto: ' + o.name)}</div>` : ''}
</section>

<section class="breite abschnitt" id="bewertungen">
  <div class="reihe" style="gap:40px;align-items:flex-start">
    <div style="flex:1 1 300px;min-width:0" class="stapel">
      <h2>Bewertungen</h2>
      <div class="papier innen stapel" style="gap:10px">${verteilung.map(({ s, n }) => {
        const anteil = o.anzahl ? Math.round((n / o.anzahl) * 100) : 0;
        return html`<div class="balken"><span>${s} ${s === 1 ? 'Stern' : 'Sterne'}</span><span class="balken-spur" role="img" aria-label="${anteil} Prozent"><span style="width:${anteil}%"></span></span><span>${n}</span></div>`;
      })}</div>
      <div id="bewerten">${darfBewerten ? bewertungsFormular(eigene)
        : !ich ? html`<div class="gestrichelt"><p><strong>Warst du schon hier?</strong> <a href="#/anmelden" data-zurueck="/ort/${id}">Melde dich an</a> oder <a href="#/registrieren">registriere dich</a>, um diesen Ort mit Sternen zu bewerten.</p></div>`
        : istAutor ? html`<div class="gestrichelt"><p class="leise">Das ist dein eigener Ort – bewerten können ihn andere Reisende.</p></div>`
        : html`<div class="gestrichelt"><p class="leise">Bewertungen sind möglich, sobald das Reiseheft freigegeben ist.</p></div>`}</div>
    </div>
    <div style="flex:2 1 520px;min-width:0">
      ${bewertungen.length ? html`<div class="papier innen">${bewertungen.map((b) => html`
        <div class="bewertung">
          <div class="reihe" style="justify-content:space-between">
            <span class="reihe" style="gap:10px">${avatar(b.autor)}<a href="#/nutzer/${b.nutzer_id}" style="font-weight:800">${b.autor}</a></span>
            <span class="leise klein">${datum(b.erstellt)}${b.besucht_am ? ' · besucht: ' + b.besucht_am : ''}</span>
          </div>
          ${sterne(b.sterne)}
          ${absaetze(b.text).map((a) => html`<p>${a}</p>`)}
          ${fotoStreifen(b.fotos, 'Foto von ' + b.autor)}
          ${ich && (ich.id === b.nutzer_id || istAdmin()) ? html`<button class="link-knopf klein" type="button" data-bewertung-loeschen="${b.id}" style="align-self:flex-start">Bewertung löschen</button>` : ''}
        </div>`)}</div>` : html`<p class="gestrichelt">Noch keine Bewertungen. Sei die erste Person, die diesen Ort bewertet!</p>`}
    </div>
  </div>
</section>`,
    danach: (app) => {
      if (o.lat != null) zeigeKarte(app.querySelector('#ortkarte'), [o], 'einzeln');
      const form = app.querySelector('[data-bewertungs-formular]');
      if (form) form.addEventListener('submit', (e) => { e.preventDefault(); bewertungSpeichern(form, id, eigene); });
      app.querySelectorAll('[data-bewertung-loeschen]').forEach((knopf) => knopf.addEventListener('click', () =>
        bewertungLoeschen(Number(knopf.dataset.bewertungLoeschen), bewertungen, '/ort/' + id)));
      app.querySelectorAll('[data-zurueck]').forEach((a) => a.addEventListener('click', () => sessionStorage.setItem('fernweh-zurueck', a.dataset.zurueck)));
    }
  };
}

function bewertungsFormular(eigene) {
  return html`<form class="papier innen stapel" data-bewertungs-formular>
    <h3>${eigene ? 'Deine Bewertung ändern' : 'Warst du auch hier?'}</h3>
    <fieldset class="sterne-wahl"><legend class="verborgen">Wie viele Sterne gibst du?</legend>
      ${[5, 4, 3, 2, 1].map((s) => html`<input type="radio" id="stern-${s}" name="sterne" value="${s}" ${roh(eigene && eigene.sterne === s ? 'checked' : '')} required>
        <label for="stern-${s}" title="${s} ${s === 1 ? 'Stern' : 'Sterne'}"><span class="verborgen">${s} ${s === 1 ? 'Stern' : 'Sterne'}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STERN_PFAD}" stroke-linejoin="round"/></svg></label>`)}
    </fieldset>
    <label class="feld">Dein Kommentar<textarea name="text" rows="4" maxlength="3000" placeholder="Was hat dir gefallen? Was sollte man wissen?">${eigene ? eigene.text : ''}</textarea></label>
    <label class="feld">Wann warst du dort? <span class="hilfe">optional, z. B. „August 2026“</span><input type="text" name="besucht_am" maxlength="40" value="${eigene ? eigene.besucht_am : ''}"></label>
    <label class="foto-upload">📷 Eigene Fotos (bis zu 4)<input type="file" name="fotos" accept="image/jpeg,image/png,image/webp" multiple data-vorschau></label>
    <div class="vorschau" aria-live="polite"></div>
    <button class="knopf dunkel" type="submit">${eigene ? 'Bewertung aktualisieren' : 'Bewertung abschicken'}</button>
  </form>`;
}

async function bewertungSpeichern(form, ortId, eigene) {
  const knopf = form.querySelector('button[type=submit]');
  const sterneWert = Number((form.querySelector('input[name=sterne]:checked') || {}).value);
  if (!sterneWert) { zeigeMeldungJetzt('fehler', 'Bitte wähle zwischen 1 und 5 Sternen.'); return; }
  const dateien = Array.from(form.fotos.files || []);
  const bisher = eigene ? eigene.fotos.length : 0;
  if (bisher + dateien.length > 4) { zeigeMeldungJetzt('fehler', 'Pro Bewertung sind höchstens 4 Fotos erlaubt.'); return; }
  knopf.disabled = true; knopf.textContent = 'Wird gespeichert …';
  try {
    const felder = { sterne: sterneWert, text: form.text.value.trim().slice(0, 3000), besucht_am: form.besucht_am.value.trim().slice(0, 40) };
    let bid;
    if (eigene) {
      const { error } = await sb.from('bewertungen').update(felder).eq('id', eigene.id);
      if (error) throw error;
      bid = eigene.id;
    } else {
      const { data, error } = await sb.from('bewertungen').insert({ ...felder, ort_id: ortId }).select('id').single();
      if (error) throw error;
      bid = data.id;
    }
    for (const d of dateien) {
      const pfad = await fotoHochladen(zustand.nutzer.id, d);
      const { error } = await sb.from('fotos').insert({ bewertung_id: bid, pfad });
      if (error) { await fotosLoeschen([pfad]); throw error; }
    }
    melde('erfolg', eigene ? 'Deine Bewertung wurde aktualisiert.' : 'Danke für deine Bewertung!');
    gehe(`/ort/${ortId}?springe=bewertungen`);
  } catch (e) {
    console.error(e);
    zeigeMeldungJetzt('fehler', e.message && !e.code ? e.message : fehlertext(e));
    knopf.disabled = false; knopf.textContent = eigene ? 'Bewertung aktualisieren' : 'Bewertung abschicken';
  }
}

export async function bewertungLoeschen(id, liste, zurueck) {
  if (!window.confirm('Diese Bewertung löschen?')) return;
  const fotos = await sb.from('fotos').select('pfad').eq('bewertung_id', id).then(daten);
  const { error } = await sb.from('bewertungen').delete().eq('id', id);
  if (error) { zeigeMeldungJetzt('fehler', fehlertext(error)); return; }
  await fotosLoeschen(fotos.map((f) => f.pfad));
  melde('erfolg', 'Die Bewertung wurde gelöscht.');
  gehe(zurueck);
}

// ---------- Öffentliches Profil ----------
export async function nutzer({ params: [id] }) {
  const person = await sb.from('profile').select('id,name,ueber_mich,erstellt').eq('id', id).maybeSingle().then(daten);
  if (!person) throw nichtGefunden();
  const [hefte, bew] = await Promise.all([
    OEFFENTLICH(sb.from('hefte_liste').select('*')).eq('nutzer_id', id).order('freigegeben_am', { ascending: false }).then(daten),
    sb.from('bewertungen').select('id', { count: 'exact', head: true }).eq('nutzer_id', id)
  ]);
  return {
    titel: person.name,
    html: html`<section class="breite abschnitt">
      <div class="reihe" style="gap:20px">${avatar(person.name, true)}
        <div><h1 style="font-size:48px">${person.name}</h1><p class="leise">Dabei seit ${datum(person.erstellt)} · ${mehrzahl(hefte.length, 'Reiseheft', 'Reisehefte')} · ${mehrzahl(bew.count || 0, 'Bewertung', 'Bewertungen')}</p></div></div>
      ${person.ueber_mich ? html`<p style="margin-top:20px;max-width:700px;font-size:19px">${person.ueber_mich}</p>` : ''}
      <h2 style="margin:44px 0 22px">Reisehefte</h2>
      ${hefte.length ? html`<div class="raster">${hefte.map(heftKachel)}</div>` : html`<p class="gestrichelt">Noch keine öffentlichen Reisehefte.</p>`}
    </section>`
  };
}

// ---------- Info-Seiten ----------
export async function statisch({ params: [seite] }) {
  const inhalte = {
    ueber: ['Über das Projekt', html`<p class="dachzeile">Über das Projekt</p><h1>Reisehefte statt Reiseführer</h1>
      <div class="stapel" style="margin-top:24px;font-size:20px">
        <p>Fernweh ist eine Sammlung von Reiseheften: persönliche Berichte von Menschen, die eine Stadt wirklich besucht haben. Jedes Reiseheft erzählt eine Reise – mit den Orten, die man gesehen hat, Fotos und ehrlichen Tipps.</p>
        <p>Alle Orte erscheinen als Nadeln auf der Weltkarte. Wer später selbst dort war, kann den Ort mit 1 bis 5 Sternen bewerten und einen Kommentar oder Fotos hinzufügen. So entsteht mit der Zeit ein Bild davon, welche Orte sich wirklich lohnen.</p>
        <p>Damit alles fair und freundlich bleibt, prüft unser Admin-Team jedes öffentliche Reiseheft, bevor es erscheint.</p>
        <p><a class="knopf dunkel" href="${zustand.nutzer ? '#/heft/neu' : '#/registrieren'}">Mitmachen</a></p></div>`],
    impressum: ['Impressum', html`<h1>Impressum</h1><div class="stapel" style="margin-top:24px">
      <p><strong>Angaben gemäß § 5 DDG</strong></p><p>[Vor- und Nachname]<br>[Straße und Hausnummer]<br>[PLZ und Ort]</p>
      <p><strong>Kontakt</strong><br>E-Mail: [E-Mail-Adresse]</p>
      <p class="leise klein">Platzhalter: Bitte vor der Veröffentlichung mit echten Angaben ersetzen.</p></div>`],
    datenschutz: ['Datenschutz', html`<h1>Datenschutz</h1><div class="stapel" style="margin-top:24px">
      <p><strong>Welche Daten speichern wir?</strong> Für dein Konto: Name, E-Mail-Adresse und ein verschlüsseltes Passwort. Außerdem die Inhalte, die du selbst einstellst: Reisehefte, Orte, Fotos und Bewertungen. Gespeichert wird alles bei unserem Datenbank-Anbieter Supabase.</p>
      <p><strong>Lokaler Speicher:</strong> Damit du angemeldet bleibst, speichert dein Browser ein Anmelde-Token. Es gibt kein Tracking und keine Werbung.</p>
      <p><strong>Karten:</strong> Die Karte wird von OpenStreetMap geladen. Dabei wird deine IP-Adresse an die Server der OpenStreetMap Foundation übermittelt. Für die Adresssuche beim Schreiben eines Reisehefts wird Nominatim (OpenStreetMap) verwendet.</p>
      <p><strong>Fotos:</strong> Fotos werden vor dem Hochladen verkleinert; dabei werden Standortdaten (GPS) aus den Bildern entfernt. Bitte lade nur eigene Fotos hoch, auf denen keine fremden Personen gut erkennbar sind. Hochgeladene Fotos sind über ihre Adresse abrufbar.</p>
      <p><strong>Löschen:</strong> Du kannst deine Reisehefte und Bewertungen jederzeit selbst löschen.</p>
      <p class="leise klein">Platzhalter: Bitte vor der Veröffentlichung von einer fachkundigen Person prüfen lassen.</p></div>`]
  };
  const [titel, inhalt] = inhalte[seite];
  return { titel, html: html`<section class="schmal abschnitt">${inhalt}</section>` };
}

const HELD_SVG = `<svg viewBox="0 0 420 380" style="width:100%;max-width:440px;height:auto" aria-hidden="true">
<circle cx="330" cy="70" r="40" fill="#FBE7A8" stroke="#1E2433" stroke-width="2.5"/>
<g stroke="#1E2433" stroke-width="2.5" stroke-linecap="round"><path d="M330 12 v-8"/><path d="M378 30 l7 -6"/><path d="M390 75 h9"/><path d="M282 30 l-7 -6"/></g>
<path d="M40 120 q10 -26 36 -18 q12 -22 38 -8 q26 -4 26 20 q0 16 -18 18 h-70 q-20 0 -12 -12 z" fill="#FFFDF9" stroke="#1E2433" stroke-width="2.5"/>
<path d="M260 250 q8 -20 30 -14 q12 -18 32 -6 q22 -2 22 16 q0 14 -16 14 h-58 q-16 0 -10 -10 z" fill="#FFFDF9" stroke="#1E2433" stroke-width="2.5"/>
<path d="M175 70 C110 70 95 150 140 195 L165 225 L195 225 L220 195 C265 150 245 70 175 70 Z" fill="#F7C9B6" stroke="#1E2433" stroke-width="2.5"/>
<path d="M175 70 C150 90 145 170 165 225 M175 70 C200 90 205 170 195 225" fill="none" stroke="#1E2433" stroke-width="2"/>
<path d="M118 150 q57 18 114 0" fill="none" stroke="#1E2433" stroke-width="2" stroke-dasharray="6 6"/>
<path d="M165 225 L168 252 M195 225 L192 252" stroke="#1E2433" stroke-width="2"/>
<rect x="160" y="252" width="40" height="30" rx="5" fill="#CDE8DA" stroke="#1E2433" stroke-width="2.5"/>
<path d="M30 330 C110 300 160 360 250 320 S 370 300 400 330" fill="none" stroke="#1E2433" stroke-width="2.5" stroke-dasharray="2 10" stroke-linecap="round"/>
<g transform="translate(330 300) rotate(-12)"><path d="M0 0 L40 -6 L48 -2 L40 2 Z" fill="#CFE3F3" stroke="#1E2433" stroke-width="2.2" stroke-linejoin="round"/><path d="M18 -3 L10 -18 L18 -18 L28 -4 M18 0 L12 12 L20 12 L28 1" fill="#CFE3F3" stroke="#1E2433" stroke-width="2.2" stroke-linejoin="round"/></g></svg>`;
