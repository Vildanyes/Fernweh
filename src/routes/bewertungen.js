'use strict';
const express = require('express');
const { betrachter } = require('../abfragen');
const { csrfPruefen, meldung } = require('../util');
const { angemeldet, upload, dateiLoeschen } = require('../middleware');

const r = express.Router();
const MAX_FOTOS = 4;

r.post('/ort/:id/bewertung', angemeldet, upload, csrfPruefen, (req, res) => {
  const { db, q } = req.app.locals;
  const dateien = (req.files || []).filter((f) => f.fieldname === 'fotos');
  (req.files || []).filter((f) => f.fieldname !== 'fotos').forEach((f) => dateiLoeschen(req, f.filename));
  const abbrechen = (status, titel, text) => {
    dateien.forEach((f) => dateiLoeschen(req, f.filename));
    return res.status(status).render('fehler', { titel, text });
  };
  const id = Number(req.params.id);
  const ort = q.ortSichtbar(id, betrachter(req));
  if (!ort) return abbrechen(404, 'Ort nicht gefunden', 'Diesen Ort gibt es nicht oder er ist nicht sichtbar.');
  if (ort.status !== 'freigegeben') return abbrechen(400, 'Noch nicht möglich', 'Bewertungen sind erst nach der Freigabe des Reisehefts möglich.');
  if (ort.autor_id === req.nutzer.id) return abbrechen(400, 'Eigener Ort', 'Deine eigenen Orte kannst du nicht bewerten.');

  const sterne = Number(req.body.sterne);
  const text = String(req.body.text || '').replace(/\r\n/g, '\n').trim().slice(0, 3000);
  const besucht = String(req.body.besucht_am || '').trim().slice(0, 40);
  if (!Number.isInteger(sterne) || sterne < 1 || sterne > 5) {
    dateien.forEach((f) => dateiLoeschen(req, f.filename));
    meldung(req, 'fehler', 'Bitte wähle zwischen 1 und 5 Sternen.');
    return res.redirect(`/ort/${id}#bewerten`);
  }

  const vorhanden = db.prepare('SELECT * FROM bewertungen WHERE ort_id = ? AND nutzer_id = ?').get(id, req.nutzer.id);
  const bisher = vorhanden ? db.prepare('SELECT COUNT(*) AS n FROM fotos WHERE bewertung_id = ?').get(vorhanden.id).n : 0;
  if (bisher + dateien.length > MAX_FOTOS) {
    dateien.forEach((f) => dateiLoeschen(req, f.filename));
    meldung(req, 'fehler', `Pro Bewertung sind höchstens ${MAX_FOTOS} Fotos erlaubt.`);
    return res.redirect(`/ort/${id}#bewerten`);
  }

  db.transaction(() => {
    let bid;
    if (vorhanden) {
      db.prepare("UPDATE bewertungen SET sterne = ?, text = ?, besucht_am = ?, aktualisiert = datetime('now') WHERE id = ?").run(sterne, text, besucht, vorhanden.id);
      bid = vorhanden.id;
    } else {
      bid = db.prepare('INSERT INTO bewertungen (ort_id, nutzer_id, sterne, text, besucht_am) VALUES (?, ?, ?, ?, ?)').run(id, req.nutzer.id, sterne, text, besucht).lastInsertRowid;
    }
    for (const f of dateien) db.prepare('INSERT INTO fotos (bewertung_id, datei) VALUES (?, ?)').run(bid, f.filename);
  })();
  meldung(req, 'erfolg', vorhanden ? 'Deine Bewertung wurde aktualisiert.' : 'Danke für deine Bewertung!');
  res.redirect(`/ort/${id}#bewertungen`);
});

r.post('/bewertung/:id/loeschen', angemeldet, csrfPruefen, (req, res) => {
  const { db } = req.app.locals;
  const b = db.prepare('SELECT * FROM bewertungen WHERE id = ?').get(Number(req.params.id));
  if (!b || (b.nutzer_id !== req.nutzer.id && req.nutzer.rolle !== 'admin')) {
    return res.status(404).render('fehler', { titel: 'Bewertung nicht gefunden', text: 'Diese Bewertung gibt es nicht.' });
  }
  const fotos = db.prepare('SELECT datei FROM fotos WHERE bewertung_id = ?').all(b.id);
  db.prepare('DELETE FROM bewertungen WHERE id = ?').run(b.id);
  fotos.forEach((f) => dateiLoeschen(req, f.datei));
  meldung(req, 'erfolg', 'Die Bewertung wurde gelöscht.');
  const zurueck = String(req.body.zurueck || '');
  res.redirect(zurueck.startsWith('/') && !zurueck.startsWith('//') ? zurueck : `/ort/${b.ort_id}#bewertungen`);
});

module.exports = r;
