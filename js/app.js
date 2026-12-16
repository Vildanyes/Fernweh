// Fernweh – Start, Navigation (Hash-Router) und Anmeldestatus
import { sb, konfiguriert, html, roh, esc, SeitenFehler, nichtGefunden } from './lib.js';
import * as oeffentlich from './seiten/oeffentlich.js';
import * as hefte from './seiten/hefte.js';
import * as konto from './seiten/konto.js';
import * as admin from './seiten/admin.js';

// Zustand, den alle Seiten lesen können
export const zustand = { nutzer: null, profil: null, offenePruefungen: 0 };
let meldung = null;
export function melde(typ, text) { meldung = { typ, text }; }
export function zeigeMeldungJetzt(typ, text) {
  const ziel = document.getElementById('meldung');
  ziel.innerHTML = html`<div class="breite"><div class="meldung ${typ}" role="status">${text}</div></div>`.s;
  ziel.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
export function gehe(pfad) {
  if (location.hash === '#' + pfad) zeigeSeite(); else location.hash = pfad;
}
export const istAdmin = () => zustand.profil && zustand.profil.rolle === 'admin';

const ROUTEN = [
  [/^\/$/, oeffentlich.start],
  [/^\/suche$/, oeffentlich.suche],
  [/^\/stadt\/([a-z0-9-]+)$/, oeffentlich.stadt],
  [/^\/ort\/(\d+)$/, oeffentlich.ort],
  [/^\/nutzer\/([0-9a-f-]{36})$/, oeffentlich.nutzer],
  [/^\/(ueber|impressum|datenschutz)$/, oeffentlich.statisch],
  [/^\/heft\/neu$/, hefte.formular, true],
  [/^\/heft\/(\d+)$/, hefte.ansicht],
  [/^\/heft\/(\d+)\/bearbeiten$/, hefte.formular, true],
  [/^\/meine-hefte$/, konto.meineHefte, true],
  [/^\/profil$/, konto.profil, true],
  [/^\/(anmelden|registrieren)$/, konto.anmelden],
  [/^\/passwort-vergessen$/, konto.passwortVergessen],
  [/^\/passwort-neu$/, konto.passwortNeu, true],
  [/^\/admin(?:\/(nutzer|bewertungen))?$/, admin.seite, true]
];

function kopf() {
  const n = zustand.profil;
  const pfad = aktuellerPfad().pfad;
  const aktiv = (p) => roh(pfad === p ? 'aria-current="page"' : '');
  return html`
  <header class="breite kopf">
    <a href="#/" class="logo" aria-label="Fernweh – zur Startseite"><img src="img/logo.svg" width="44" height="44" alt=""><span>Fernweh</span></a>
    <nav class="hauptnav" aria-label="Hauptnavigation">
      <a href="#/" data-springe="karte">Karte</a>
      <a href="#/" data-springe="ziele">Beliebte Ziele</a>
      <a href="#/" data-springe="hefte">Reisehefte</a>
      ${n ? html`
        <a href="#/heft/neu" ${aktiv('/heft/neu')}>Reiseheft schreiben</a>
        <a href="#/meine-hefte" ${aktiv('/meine-hefte')}>Meine Reisehefte</a>
        ${n.rolle === 'admin' ? html`<a href="#/admin">Admin${zustand.offenePruefungen ? html`<span class="zaehler" aria-label="${zustand.offenePruefungen} offene Prüfungen">${zustand.offenePruefungen}</span>` : ''}</a>` : ''}`
      : html`<a href="#/ueber" ${aktiv('/ueber')}>Über das Projekt</a>`}
    </nav>
    <div class="kopf-aktionen">
      ${n ? html`
        <a href="#/profil" class="reihe" style="text-decoration:none;font-weight:700;gap:8px"><span class="avatar" aria-hidden="true">${n.name.charAt(0).toUpperCase()}</span>${n.name}</a>
        <button class="knopf klein" type="button" data-abmelden>Abmelden</button>`
      : html`<a class="knopf" href="#/anmelden">Anmelden</a><a class="knopf dunkel" href="#/registrieren">Registrieren</a>`}
    </div>
  </header>`;
}

function aktuellerPfad() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [pfad, query = ''] = h.split('?');
  return { pfad: pfad || '/', query: new URLSearchParams(query) };
}

let renderNummer = 0;
export async function zeigeSeite() {
  const nummer = ++renderNummer;
  const app = document.getElementById('app');
  const { pfad, query } = aktuellerPfad();
  document.getElementById('kopf').innerHTML = kopf().s;
  const m = meldung; meldung = null;
  document.getElementById('meldung').innerHTML = m ? html`<div class="breite"><div class="meldung ${m.typ}" role="status">${m.text}</div></div>`.s : '';

  let ergebnis;
  try {
    if (!konfiguriert) throw new SeitenFehler('Fast geschafft!', 'Trage in js/config.js die URL und den „anon“-Schlüssel deines Supabase-Projekts ein. Eine Anleitung steht in der README.', 200);
    const treffer = ROUTEN.map(([re, fn, login]) => ({ m: pfad.match(re), fn, login })).find((r) => r.m);
    if (!treffer) throw nichtGefunden();
    if (treffer.login && !zustand.nutzer) {
      sessionStorage.setItem('fernweh-zurueck', pfad);
      location.hash = '/anmelden';
      return;
    }
    app.setAttribute('aria-busy', 'true');
    ergebnis = await treffer.fn({ params: treffer.m.slice(1), query, pfad });
  } catch (e) {
    if (!(e instanceof SeitenFehler)) console.error(e);
    const f = e instanceof SeitenFehler ? e : new SeitenFehler('Da ist etwas schiefgelaufen', 'Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es später noch einmal.', 500);
    ergebnis = { titel: f.titel, html: fehlerSeite(f) };
  }
  if (nummer !== renderNummer) return; // inzwischen weiternavigiert
  app.removeAttribute('aria-busy');
  document.title = ergebnis.titel ? `${ergebnis.titel} – Fernweh` : 'Fernweh – Reisehefte aus aller Welt';
  app.innerHTML = String(ergebnis.html);
  window.scrollTo(0, 0);
  if (ergebnis.danach) {
    try { await ergebnis.danach(app); } catch (e) { console.error(e); }
  }
  const springe = query.get('springe');
  if (springe) { const z = document.getElementById(springe); if (z) z.scrollIntoView({ block: 'start' }); }
}

function fehlerSeite(f) {
  return html`<section class="schmal abschnitt" style="text-align:center">
    <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" style="margin:0 auto 20px;display:block"><circle cx="60" cy="60" r="50" fill="#CFE3F3" stroke="#1E2433" stroke-width="3"/><path d="M60 20 L70 60 L60 100 L50 60 Z" fill="#F7C9B6" stroke="#1E2433" stroke-width="3" stroke-linejoin="round"/><circle cx="60" cy="60" r="5" fill="#1E2433"/></svg>
    <h1 style="font-size:44px">${f.titel}</h1>
    <p class="leise" style="margin:16px auto 28px;max-width:560px;font-size:20px">${f.text}</p>
    <a class="knopf dunkel" href="#/">Zur Startseite</a></section>`;
}

export async function profilLaden() {
  zustand.profil = null; zustand.offenePruefungen = 0;
  if (!zustand.nutzer) return;
  const { data } = await sb.from('profile').select('*').eq('id', zustand.nutzer.id).maybeSingle();
  zustand.profil = data || { id: zustand.nutzer.id, name: zustand.nutzer.email.split('@')[0], rolle: 'nutzer', ueber_mich: '' };
  if (zustand.profil.rolle === 'admin') {
    const { count } = await sb.from('hefte').select('id', { count: 'exact', head: true }).eq('status', 'eingereicht');
    zustand.offenePruefungen = count || 0;
  }
}

// ---------- Globale Klicks ----------
document.addEventListener('click', async (e) => {
  const springe = e.target.closest('[data-springe]');
  if (springe) {
    const ziel = springe.getAttribute('data-springe');
    if (aktuellerPfad().pfad === '/') { e.preventDefault(); const z = document.getElementById(ziel); if (z) z.scrollIntoView({ behavior: 'smooth' }); return; }
    e.preventDefault(); location.hash = '/?springe=' + ziel; return;
  }
  if (e.target.closest('[data-abmelden]')) {
    await sb.auth.signOut();
    melde('erfolg', 'Du bist abgemeldet. Bis bald!');
    gehe('/');
    return;
  }
  const a = e.target.closest('[data-galerie] a');
  if (a) {
    e.preventDefault();
    const box = document.createElement('div');
    box.className = 'leuchtkasten'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Foto vergrößert');
    const img = document.createElement('img'); img.src = a.getAttribute('href'); img.alt = (a.querySelector('img') || {}).alt || '';
    box.appendChild(img);
    const zu = () => { box.remove(); document.removeEventListener('keydown', taste); };
    const taste = (ev) => { if (ev.key === 'Escape') zu(); };
    box.addEventListener('click', zu); document.addEventListener('keydown', taste);
    document.body.appendChild(box);
  }
});

// Fotovorschau bei Dateiauswahl
document.addEventListener('change', (e) => {
  const input = e.target;
  if (!input.matches || !input.matches('input[type=file][data-vorschau]')) return;
  const ziel = input.closest('label').nextElementSibling;
  if (!ziel || !ziel.classList.contains('vorschau')) return;
  ziel.textContent = '';
  Array.from(input.files || []).forEach((datei) => {
    const fig = document.createElement('figure');
    const img = document.createElement('img'); img.alt = ''; img.src = URL.createObjectURL(datei);
    const cap = document.createElement('figcaption'); cap.textContent = datei.name;
    fig.append(img, cap); ziel.appendChild(fig);
  });
});

// ---------- Start ----------
async function starten() {
  document.getElementById('jahr').textContent = new Date().getFullYear();
  if (konfiguriert) {
    const { data } = await sb.auth.getSession();
    zustand.nutzer = data.session ? data.session.user : null;
    await profilLaden();
    let ersterLauf = true;
    sb.auth.onAuthStateChange(async (ereignis, session) => {
      if (ersterLauf && ereignis === 'INITIAL_SESSION') { ersterLauf = false; return; }
      const vorher = zustand.nutzer && zustand.nutzer.id;
      zustand.nutzer = session ? session.user : null;
      if (ereignis === 'PASSWORD_RECOVERY') { await profilLaden(); location.hash = '/passwort-neu'; return; }
      if ((zustand.nutzer && zustand.nutzer.id) !== vorher) { await profilLaden(); zeigeSeite(); }
    });
    // Rückkehr aus Bestätigungs-E-Mail (#access_token=… oder #error=…)
    if (!location.hash.startsWith('#/')) {
      const h = new URLSearchParams(location.hash.slice(1));
      if (h.get('error_description')) melde('fehler', 'Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.');
      else if (zustand.nutzer && h.get('type') === 'recovery') { history.replaceState(null, '', '#/passwort-neu'); }
      else if (zustand.nutzer) melde('erfolg', `Willkommen bei Fernweh, ${zustand.profil.name}! Deine E-Mail-Adresse ist bestätigt.`);
      if (!location.hash.startsWith('#/')) history.replaceState(null, '', '#/');
    }
  }
  window.addEventListener('hashchange', zeigeSeite);
  zeigeSeite();
}
starten();
export { esc };
