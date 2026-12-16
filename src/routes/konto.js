'use strict';
const express = require('express');
const bcrypt = require('bcryptjs');
const { csrfPruefen, meldung, STATUS } = require('../util');
const { angemeldet } = require('../middleware');

const r = express.Router();

// Einfache Bremse gegen Passwort-Raten: max. 10 Versuche pro 15 Minuten.
const versuche = new Map();
function gebremst(schluessel) {
  const jetzt = Date.now();
  const e = versuche.get(schluessel);
  if (!e || jetzt - e.start > 15 * 60 * 1000) { versuche.set(schluessel, { start: jetzt, n: 1 }); return false; }
  e.n += 1;
  return e.n > 10;
}

function adminEmails() {
  return String(process.env.ADMIN_EMAILS || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function anmeldenUndWeiter(req, res, nutzerId, bleiben = false) {
  const ziel = req.session.zurueck && req.session.zurueck.startsWith('/') && !req.session.zurueck.startsWith('//') ? req.session.zurueck : null;
  req.session.regenerate((err) => {
    if (err) return res.status(500).render('fehler', { titel: 'Anmeldung fehlgeschlagen', text: 'Bitte versuche es noch einmal.' });
    req.session.nutzerId = nutzerId;
    if (bleiben) req.session.cookie.maxAge = 30 * 24 * 60 * 60 * 1000;
    const n = req.app.locals.db.prepare('SELECT rolle FROM nutzer WHERE id = ?').get(nutzerId);
    res.redirect(ziel || (n.rolle === 'admin' ? '/admin' : '/meine-hefte'));
  });
}

r.get('/anmelden', (req, res) => {
  if (req.nutzer) return res.redirect('/');
  res.render('anmelden', { titel: 'Anmelden', modus: 'anmelden', werte: {}, fehler: null });
});

r.get('/registrieren', (req, res) => {
  if (req.nutzer) return res.redirect('/');
  res.render('anmelden', { titel: 'Registrieren', modus: 'registrieren', werte: {}, fehler: null });
});

r.post('/anmelden', csrfPruefen, (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const passwort = String(req.body.passwort || '');
  const zeige = (fehler) => res.status(400).render('anmelden', { titel: 'Anmelden', modus: 'anmelden', werte: { email }, fehler });
  if (gebremst(req.ip + '|' + email)) return zeige('Zu viele Versuche. Bitte warte ein paar Minuten.');
  const n = req.app.locals.db.prepare('SELECT * FROM nutzer WHERE email = ?').get(email);
  if (!n || !bcrypt.compareSync(passwort, n.passwort_hash)) return zeige('E-Mail-Adresse oder Passwort stimmt nicht.');
  versuche.delete(req.ip + '|' + email);
  const bleiben = req.body.bleiben === '1';
  anmeldenUndWeiter(req, res, n.id, bleiben);
});

r.post('/registrieren', csrfPruefen, (req, res) => {
  const { db } = req.app.locals;
  const name = String(req.body.name || '').trim().slice(0, 40);
  const email = String(req.body.email || '').trim().toLowerCase();
  const passwort = String(req.body.passwort || '');
  const zeige = (fehler) => res.status(400).render('anmelden', { titel: 'Registrieren', modus: 'registrieren', werte: { name, email }, fehler });
  if (name.length < 2) return zeige('Bitte gib einen Namen mit mindestens 2 Zeichen an.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return zeige('Bitte gib eine gültige E-Mail-Adresse an.');
  if (passwort.length < 8) return zeige('Das Passwort muss mindestens 8 Zeichen lang sein.');
  if (req.body.datenschutz !== '1') return zeige('Bitte akzeptiere die Datenschutzerklärung.');
  if (db.prepare('SELECT 1 FROM nutzer WHERE email = ?').get(email)) return zeige('Mit dieser E-Mail-Adresse gibt es schon ein Konto.');
  const rolle = adminEmails().includes(email) ? 'admin' : 'nutzer';
  const info = db.prepare('INSERT INTO nutzer (name, email, passwort_hash, rolle) VALUES (?, ?, ?, ?)')
    .run(name, email, bcrypt.hashSync(passwort, 11), rolle);
  anmeldenUndWeiter(req, res, info.lastInsertRowid);
});

r.post('/abmelden', csrfPruefen, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('fernweh.sid');
    res.redirect('/');
  });
});

r.get('/meine-hefte', angemeldet, (req, res) => {
  const { db, q } = req.app.locals;
  const hefte = db.prepare(`SELECT h.*, (SELECT COUNT(*) FROM orte o WHERE o.heft_id = h.id) AS orte_anzahl,
      (SELECT COUNT(*) FROM bewertungen b JOIN orte o ON o.id = b.ort_id WHERE o.heft_id = h.id) AS bewertungen_anzahl
    FROM hefte h WHERE h.nutzer_id = ? ORDER BY h.aktualisiert DESC`).all(req.nutzer.id)
    .map((h) => ({ ...h, bild: q.titelbild(h), statusInfo: STATUS[h.status] }));
  const geteilt = db.prepare(`SELECT h.*, n.name AS autor FROM hefte h JOIN heft_freigaben f ON f.heft_id = h.id JOIN nutzer n ON n.id = h.nutzer_id
    WHERE f.nutzer_id = ? AND h.status = 'freigegeben' AND h.sichtbarkeit = 'personen' ORDER BY h.freigegeben_am DESC`).all(req.nutzer.id);
  const bewertungen = db.prepare(`SELECT b.*, o.name AS ort_name, h.stadt FROM bewertungen b JOIN orte o ON o.id = b.ort_id JOIN hefte h ON h.id = o.heft_id
    WHERE b.nutzer_id = ? ORDER BY b.aktualisiert DESC LIMIT 20`).all(req.nutzer.id);
  res.render('meine-hefte', { titel: 'Meine Reisehefte', hefte, geteilt, bewertungen });
});

r.get('/profil', angemeldet, (req, res) => {
  res.render('profil', { titel: 'Mein Profil', werte: req.nutzer, fehler: null });
});

r.post('/profil', angemeldet, csrfPruefen, (req, res) => {
  const { db } = req.app.locals;
  const name = String(req.body.name || '').trim().slice(0, 40);
  const ueber = String(req.body.ueber_mich || '').trim().slice(0, 600);
  if (name.length < 2) return res.status(400).render('profil', { titel: 'Mein Profil', werte: { ...req.nutzer, name, ueber_mich: ueber }, fehler: 'Bitte gib einen Namen mit mindestens 2 Zeichen an.' });
  db.prepare('UPDATE nutzer SET name = ?, ueber_mich = ? WHERE id = ?').run(name, ueber, req.nutzer.id);
  const alt = String(req.body.passwort_alt || '');
  const neu = String(req.body.passwort_neu || '');
  if (neu) {
    const n = db.prepare('SELECT passwort_hash FROM nutzer WHERE id = ?').get(req.nutzer.id);
    if (!bcrypt.compareSync(alt, n.passwort_hash)) return res.status(400).render('profil', { titel: 'Mein Profil', werte: { ...req.nutzer, name, ueber_mich: ueber }, fehler: 'Das aktuelle Passwort stimmt nicht.' });
    if (neu.length < 8) return res.status(400).render('profil', { titel: 'Mein Profil', werte: { ...req.nutzer, name, ueber_mich: ueber }, fehler: 'Das neue Passwort muss mindestens 8 Zeichen lang sein.' });
    db.prepare('UPDATE nutzer SET passwort_hash = ? WHERE id = ?').run(bcrypt.hashSync(neu, 11), req.nutzer.id);
  }
  meldung(req, 'erfolg', 'Dein Profil wurde gespeichert.');
  res.redirect('/profil');
});

module.exports = r;
