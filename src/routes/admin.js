'use strict';
const express = require('express');
const { csrfPruefen, meldung, STATUS, SICHTBARKEIT } = require('../util');
const { nurAdmin } = require('../middleware');

const r = express.Router();
r.use(nurAdmin);

r.get('/', (req, res) => {
  const { db, q } = req.app.locals;
  const basis = `SELECT h.*, n.name AS autor,
      (SELECT COUNT(*) FROM orte o WHERE o.heft_id = h.id) AS orte_anzahl,
      (SELECT COUNT(*) FROM fotos f WHERE f.heft_id = h.id AND f.bewertung_id IS NULL) AS fotos_anzahl,
      (SELECT COUNT(*) FROM heft_freigaben x WHERE x.heft_id = h.id) AS personen_anzahl
    FROM hefte h JOIN nutzer n ON n.id = h.nutzer_id`;
  const offen = db.prepare(`${basis} WHERE h.status = 'eingereicht' ORDER BY h.eingereicht_am`).all();
  const erledigt = db.prepare(`${basis} WHERE h.status IN ('freigegeben','aenderung','abgelehnt') AND h.sichtbarkeit != 'privat' ORDER BY h.aktualisiert DESC LIMIT 15`).all();
  const zier = (h) => ({ ...h, bild: q.titelbild(h), statusInfo: STATUS[h.status], sichtInfo: SICHTBARKEIT[h.sichtbarkeit] });
  res.render('admin', { titel: 'Admin: Prüfung', tab: 'pruefung', offen: offen.map(zier), erledigt: erledigt.map(zier) });
});

r.post('/heft/:id/entscheiden', csrfPruefen, (req, res) => {
  const { db, q } = req.app.locals;
  const heft = q.heftRoh(Number(req.params.id));
  const entscheidung = { freigeben: 'freigegeben', aenderung: 'aenderung', ablehnen: 'abgelehnt' }[req.body.entscheidung];
  if (!heft || !entscheidung) return res.status(400).render('fehler', { titel: 'Ungültige Anfrage', text: 'Reiseheft oder Entscheidung unbekannt.' });
  const notiz = String(req.body.notiz || '').trim().slice(0, 2000);
  db.prepare(`UPDATE hefte SET status = ?, admin_notiz = ?, freigegeben_am = CASE WHEN ? = 'freigegeben' THEN datetime('now') ELSE freigegeben_am END WHERE id = ?`)
    .run(entscheidung, notiz, entscheidung, heft.id);
  meldung(req, 'erfolg', `„${heft.titel}“: ${STATUS[entscheidung].label}.`);
  res.redirect('/admin');
});

r.get('/nutzer', (req, res) => {
  const { db } = req.app.locals;
  const nutzer = db.prepare(`SELECT n.id, n.name, n.email, n.rolle, n.erstellt,
      (SELECT COUNT(*) FROM hefte h WHERE h.nutzer_id = n.id) AS hefte,
      (SELECT COUNT(*) FROM bewertungen b WHERE b.nutzer_id = n.id) AS bewertungen
    FROM nutzer n ORDER BY n.erstellt DESC`).all();
  res.render('admin', { titel: 'Admin: Nutzer', tab: 'nutzer', nutzerListe: nutzer });
});

r.post('/nutzer/:id/rolle', csrfPruefen, (req, res) => {
  const { db } = req.app.locals;
  const id = Number(req.params.id);
  const rolle = req.body.rolle === 'admin' ? 'admin' : 'nutzer';
  if (id === req.nutzer.id) {
    meldung(req, 'fehler', 'Deine eigene Rolle kannst du nicht ändern.');
  } else {
    db.prepare('UPDATE nutzer SET rolle = ? WHERE id = ?').run(rolle, id);
    meldung(req, 'erfolg', 'Rolle geändert.');
  }
  res.redirect('/admin/nutzer');
});

r.get('/bewertungen', (req, res) => {
  const { db } = req.app.locals;
  const liste = db.prepare(`SELECT b.*, n.name AS autor, o.name AS ort_name, h.stadt FROM bewertungen b
    JOIN nutzer n ON n.id = b.nutzer_id JOIN orte o ON o.id = b.ort_id JOIN hefte h ON h.id = o.heft_id
    ORDER BY b.erstellt DESC LIMIT 100`).all();
  res.render('admin', { titel: 'Admin: Bewertungen', tab: 'bewertungen', bewertungen: liste });
});

module.exports = r;
