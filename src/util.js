'use strict';
const crypto = require('crypto');
const fs = require('fs');

const KATEGORIEN = {
  sehens: { label: 'Sehenswürdigkeit', mehrzahl: 'Sehenswürdigkeiten', farbe: '#F7C9B6' },
  museum: { label: 'Museum', mehrzahl: 'Museen', farbe: '#CFE3F3' },
  cafe: { label: 'Café', mehrzahl: 'Cafés', farbe: '#CDE8DA' },
  restaurant: { label: 'Restaurant', mehrzahl: 'Restaurants', farbe: '#FBE7A8' },
  unterkunft: { label: 'Unterkunft', mehrzahl: 'Unterkünfte', farbe: '#E3D7F1' },
  natur: { label: 'Natur & Aussicht', mehrzahl: 'Natur & Aussicht', farbe: '#CDE8DA' },
  sonstiges: { label: 'Sonstiges', mehrzahl: 'Sonstiges', farbe: '#FBE7A8' }
};

const STATUS = {
  entwurf: { label: 'Entwurf', farbe: '#FCF4EC' },
  eingereicht: { label: 'Wartet auf Prüfung', farbe: '#FBE7A8' },
  freigegeben: { label: 'Freigegeben', farbe: '#CDE8DA' },
  aenderung: { label: 'Änderung angefordert', farbe: '#CFE3F3' },
  abgelehnt: { label: 'Abgelehnt', farbe: '#F7C9B6' }
};

const SICHTBARKEIT = {
  oeffentlich: { label: 'Öffentlich', lang: 'alle Besucher' },
  privat: { label: 'Nur für mich', lang: 'nur dich' },
  personen: { label: 'Bestimmte Personen', lang: 'eingeladene Personen' }
};

function slugify(text) {
  const ersatz = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', ç: 'c', ğ: 'g', ı: 'i', ş: 's', é: 'e', è: 'e', ê: 'e', á: 'a', à: 'a', â: 'a', ã: 'a', í: 'i', ó: 'o', ô: 'o', õ: 'o', ú: 'u', ñ: 'n' };
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[äöüßçğışéèêáàâãíóôõúñ]/g, (z) => ersatz[z])
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'ort';
}

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function datum(sqlDatum) {
  if (!sqlDatum) return '';
  const d = new Date(String(sqlDatum).replace(' ', 'T') + (String(sqlDatum).includes('Z') ? '' : 'Z'));
  if (isNaN(d)) return String(sqlDatum);
  return `${d.getUTCDate()}. ${MONATE[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function kuerze(text, laenge = 160) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  return t.length > laenge ? t.slice(0, laenge - 1).replace(/\s+\S*$/, '') + ' …' : t;
}

function absaetze(text) {
  return String(text || '').split(/\n\s*\n/).map((a) => a.trim()).filter(Boolean);
}

function zahl(wert) {
  if (wert === undefined || wert === null || wert === '') return null;
  const n = Number(String(wert).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function csrfToken(req) {
  if (!req.session.csrf) req.session.csrf = crypto.randomBytes(24).toString('hex');
  return req.session.csrf;
}

function csrfPruefen(req, res, next) {
  const token = (req.body && req.body._csrf) || req.get('x-csrf-token');
  const soll = req.session && req.session.csrf;
  if (!soll || !token || token.length !== soll.length ||
      !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(soll))) {
    (req.files || []).forEach((f) => fs.rm(f.path, { force: true }, () => {}));
    return res.status(403).render('fehler', { titel: 'Sitzung abgelaufen', text: 'Das Formular ist abgelaufen. Bitte lade die Seite neu und versuche es noch einmal.' });
  }
  next();
}

function meldung(req, typ, text) {
  req.session.meldung = { typ, text };
}

function json(wert) {
  return JSON.stringify(wert).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function bild(datei) {
  return datei ? '/uploads/' + encodeURIComponent(datei) : '';
}

module.exports = { json, bild, KATEGORIEN, STATUS, SICHTBARKEIT, slugify, datum, kuerze, absaetze, zahl, csrfToken, csrfPruefen, meldung };
