// Gemeinsame Helfer: Supabase-Client, sicheres HTML, Formatierung
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const konfiguriert = !SUPABASE_URL.includes('DEIN-PROJEKT') && !SUPABASE_ANON_KEY.includes('DEIN-ANON');
export const sb = konfiguriert ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// ---------- Sicheres HTML ----------
// html`…${wert}…` maskiert alle eingesetzten Werte automatisch.
class Roh { constructor(s) { this.s = s; } toString() { return this.s; } }
export const roh = (s) => new Roh(String(s));
export function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function einsetzen(v) {
  if (v === null || v === undefined || v === false) return '';
  if (v instanceof Roh) return v.s;
  if (Array.isArray(v)) return v.map(einsetzen).join('');
  return esc(v);
}
export function html(teile, ...werte) {
  let aus = '';
  teile.forEach((t, i) => { aus += t; if (i < werte.length) aus += einsetzen(werte[i]); });
  return new Roh(aus);
}

// ---------- Konstanten ----------
export const KATEGORIEN = {
  sehens: { label: 'Sehenswürdigkeit', mehrzahl: 'Sehenswürdigkeiten', farbe: '#F7C9B6' },
  museum: { label: 'Museum', mehrzahl: 'Museen', farbe: '#CFE3F3' },
  cafe: { label: 'Café', mehrzahl: 'Cafés', farbe: '#CDE8DA' },
  restaurant: { label: 'Restaurant', mehrzahl: 'Restaurants', farbe: '#FBE7A8' },
  unterkunft: { label: 'Unterkunft', mehrzahl: 'Unterkünfte', farbe: '#E3D7F1' },
  natur: { label: 'Natur & Aussicht', mehrzahl: 'Natur & Aussicht', farbe: '#9FD4BC' },
  sonstiges: { label: 'Sonstiges', mehrzahl: 'Sonstiges', farbe: '#F6D77A' }
};
export const kat = (id) => KATEGORIEN[id] || KATEGORIEN.sonstiges;

export const STATUS = {
  entwurf: { label: 'Entwurf', farbe: '#FCF4EC' },
  eingereicht: { label: 'Wartet auf Prüfung', farbe: '#FBE7A8' },
  freigegeben: { label: 'Freigegeben', farbe: '#CDE8DA' },
  aenderung: { label: 'Änderung angefordert', farbe: '#CFE3F3' },
  abgelehnt: { label: 'Abgelehnt', farbe: '#F7C9B6' }
};
export const SICHTBARKEIT = {
  oeffentlich: { label: 'Öffentlich', lang: 'alle Besucher' },
  privat: { label: 'Nur für mich', lang: 'nur dich' },
  personen: { label: 'Bestimmte Personen', lang: 'eingeladene Personen' }
};

// ---------- Formatierung ----------
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function datum(wert) {
  if (!wert) return '';
  const d = new Date(wert);
  return isNaN(d) ? '' : `${d.getDate()}. ${MONATE[d.getMonth()]} ${d.getFullYear()}`;
}
export function kuerze(text, laenge = 160) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > laenge ? t.slice(0, laenge - 1).replace(/\s+\S*$/, '') + ' …' : t;
}
export const absaetze = (text) => String(text || '').split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
export const komma = (z) => String(z).replace('.', ',');
export const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

export function bildUrl(pfad) {
  if (!pfad || !sb) return '';
  return sb.storage.from('fotos').getPublicUrl(pfad).data.publicUrl;
}

// ---------- Bausteine ----------
const STERN = 'M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z';
let sternZaehler = 0;
export function sterne(wert, gross = false) {
  const w = Number(wert) || 0;
  const svgs = [1, 2, 3, 4, 5].map((i) => {
    const f = Math.max(0, Math.min(1, w - i + 1)) * 100;
    const id = 'st' + (++sternZaehler);
    return roh(`<svg viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="${id}"><stop offset="${f}%" stop-color="#F6C445"/><stop offset="${f}%" stop-color="#FFFDF9"/></linearGradient></defs><path d="${STERN}" fill="url(#${id})" stroke="#1E2433" stroke-width="1.6" stroke-linejoin="round"/></svg>`);
  });
  return html`<span class="sterne${gross ? ' gross' : ''}" role="img" aria-label="${w ? komma(w) + ' von 5 Sternen' : 'noch nicht bewertet'}">${svgs}</span>`;
}
export const STERN_PFAD = STERN;

export function bewertungKurz(o) {
  return html`<span class="bewertung-kurz">${sterne(o.schnitt)}${o.anzahl
    ? html`${komma(o.schnitt)} · ${mehrzahl(o.anzahl, 'Bewertung', 'Bewertungen')}`
    : html`<span class="leise">Noch keine Bewertung</span>`}</span>`;
}

export function platzhalterBild(name = '') {
  return html`<svg viewBox="0 0 200 140" style="width:100%;height:100%" preserveAspectRatio="xMidYMax slice" role="img" aria-label="Illustration ${name}">
    <rect width="200" height="140" fill="#F7C9B6"/><circle cx="160" cy="36" r="16" fill="#FBE7A8" stroke="#1E2433" stroke-width="2"/>
    <path d="M20 132 V90 L40 70 L60 90 V132 Z M70 132 V60 H95 V132 Z M105 132 V80 Q125 50 145 80 V132 Z M150 132 V96 H180 V132 Z" fill="#FFFDF9" stroke="#1E2433" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M0 132 H200" stroke="#1E2433" stroke-width="2.5"/></svg>`;
}

export function heftKachel(h) {
  return html`<a class="papier kachel" href="#/heft/${h.id}">
    <div class="kachel-bild">${h.bild ? html`<img src="${bildUrl(h.bild)}" alt="" loading="lazy">` : platzhalterBild(h.stadt)}</div>
    <div class="kachel-text">
      <span class="leise klein">${h.stadt}, ${h.land}${h.reisezeit ? ' · ' + h.reisezeit : ''}</span>
      <span class="kachel-titel">${h.titel}</span>
      ${h.einleitung ? html`<span class="leise" style="font-size:16px">${kuerze(h.einleitung, 120)}</span>` : ''}
      <span class="klein" style="font-weight:700;margin-top:4px">von ${h.autor} · ${mehrzahl(h.orte_anzahl, 'Ort', 'Orte')}</span>
    </div></a>`;
}

export function ortKachel(o) {
  const k = kat(o.kategorie);
  return html`<a class="papier kachel" href="#/ort/${o.id}">
    <div class="kachel-bild" style="background:${k.farbe}">${o.foto ? html`<img src="${bildUrl(o.foto)}" alt="" loading="lazy">` : html`<span style="font-style:italic;font-weight:700">${k.label}</span>`}</div>
    <div class="kachel-text">
      <span class="etikett" style="align-self:flex-start;background:${k.farbe}">${k.label}</span>
      <span class="kachel-titel">${o.name}</span>
      ${bewertungKurz(o)}
      ${o.text ? html`<span class="leise" style="font-size:16px">${kuerze(o.text, 110)}</span>` : ''}
      ${o.adresse ? html`<span class="klein" style="font-weight:700">📍 ${o.adresse}</span>` : ''}
    </div></a>`;
}

export function fotoStreifen(fotos, alt) {
  if (!fotos || !fotos.length) return '';
  return html`<div class="fotostreifen" data-galerie>${fotos.map((f) => html`<a href="${bildUrl(f.pfad)}"><img src="${bildUrl(f.pfad)}" alt="${alt}" loading="lazy"></a>`)}</div>`;
}

export function avatar(name, gross = false) {
  return html`<span class="avatar" aria-hidden="true"${gross ? roh(' style="width:80px;height:80px;font-size:36px"') : ''}>${String(name || '?').charAt(0).toUpperCase()}</span>`;
}

// ---------- Fehlerbehandlung ----------
export class SeitenFehler extends Error {
  constructor(titel, text, status = 404) { super(titel); this.titel = titel; this.text = text; this.status = status; }
}
export function nichtGefunden(text = 'Diesen Ort gibt es (noch) nicht auf unserer Karte. Vielleicht wurde er verschoben oder ist nicht öffentlich.') {
  return new SeitenFehler('Seite nicht gefunden', text);
}
// Supabase-Antwort prüfen
export function daten({ data, error }) {
  if (error) { console.error(error); throw new SeitenFehler('Da ist etwas schiefgelaufen', fehlertext(error), 500); }
  return data;
}
export function fehlertext(error) {
  const m = (error && (error.message || error.error_description)) || '';
  if (/Invalid login credentials/i.test(m)) return 'E-Mail-Adresse oder Passwort stimmt nicht.';
  if (/Email not confirmed/i.test(m)) return 'Bitte bestätige zuerst deine E-Mail-Adresse (Link in der E-Mail).';
  if (/already registered|already exists/i.test(m)) return 'Mit dieser E-Mail-Adresse gibt es schon ein Konto.';
  if (/Password should be at least/i.test(m)) return 'Das Passwort muss mindestens 8 Zeichen lang sein.';
  if (/rate limit|too many/i.test(m)) return 'Zu viele Versuche. Bitte warte ein paar Minuten.';
  if (/row-level security|permission denied/i.test(m)) return 'Dafür fehlt dir die Berechtigung.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Keine Verbindung zum Server. Bitte prüfe deine Internetverbindung.';
  return 'Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es noch einmal.' + (m ? ` (${m})` : '');
}

// ---------- Fotos vor dem Hochladen verkleinern (entfernt auch GPS-Daten) ----------
export async function fotoVorbereiten(datei) {
  if (!/^image\/(jpeg|png|webp)$/.test(datei.type)) throw new Error(`„${datei.name}“ ist kein unterstütztes Bild (JPG, PNG, WebP).`);
  if (datei.size > 20 * 1024 * 1024) throw new Error(`„${datei.name}“ ist zu groß (max. 20 MB).`);
  try {
    const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' });
    const max = 1600;
    const f = Math.min(1, max / Math.max(bild.width, bild.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f);
    c.getContext('2d').drawImage(bild, 0, 0, c.width, c.height);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
    if (blob) return { blob, endung: 'jpg', typ: 'image/jpeg' };
  } catch (e) { /* Browser kann das Bild nicht lesen → Original verwenden */ }
  if (datei.size > 6 * 1024 * 1024) throw new Error(`„${datei.name}“ ist zu groß (max. 6 MB).`);
  return { blob: datei, endung: datei.type.split('/')[1].replace('jpeg', 'jpg'), typ: datei.type };
}

export async function fotoHochladen(nutzerId, datei) {
  const { blob, endung, typ } = await fotoVorbereiten(datei);
  const pfad = `${nutzerId}/${crypto.randomUUID()}.${endung}`;
  const { error } = await sb.storage.from('fotos').upload(pfad, blob, { contentType: typ, cacheControl: '604800' });
  if (error) throw new Error('Foto konnte nicht hochgeladen werden: ' + fehlertext(error));
  return pfad;
}

export async function fotosLoeschen(pfade) {
  if (pfade.length) await sb.storage.from('fotos').remove(pfade);
}

// Text für PostgREST-Filter entschärfen
export const suchbegriff = (s) => String(s || '').replace(/[,()%*\\:"'.]/g, ' ').trim().slice(0, 80);
