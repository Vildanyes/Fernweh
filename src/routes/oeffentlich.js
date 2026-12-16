'use strict';
const express = require('express');
const { betrachter } = require('../abfragen');
const { KATEGORIEN } = require('../util');

const r = express.Router();

r.get('/', (req, res) => {
  const { q, db } = req.app.locals;
  const hefte = q.neuesteHefte(6).map((h) => ({ ...h, bild: q.titelbild(h) }));
  const zahlen = db.prepare(`SELECT
      (SELECT COUNT(*) FROM hefte h WHERE h.status='freigegeben' AND h.sichtbarkeit='oeffentlich') AS hefte,
      (SELECT COUNT(*) FROM orte o JOIN hefte h ON h.id=o.heft_id WHERE h.status='freigegeben' AND h.sichtbarkeit='oeffentlich') AS orte,
      (SELECT COUNT(*) FROM bewertungen) AS bewertungen`).get();
  res.render('start', {
    titel: 'Fernweh – Reisehefte aus aller Welt',
    karte: q.kartenOrte(),
    staedte: q.staedte(8),
    hefte,
    zahlen
  });
});

r.get('/suche', (req, res) => {
  const begriff = String(req.query.q || '').trim().slice(0, 80);
  const ergebnis = begriff.length >= 2 ? req.app.locals.q.suche(begriff) : { staedte: [], orte: [], hefte: [] };
  if (begriff && ergebnis.staedte.length === 1 && !ergebnis.orte.length && !ergebnis.hefte.length) {
    return res.redirect('/stadt/' + ergebnis.staedte[0].slug);
  }
  res.render('suche', { titel: begriff ? `Suche: ${begriff}` : 'Suche', begriff, ergebnis });
});

r.get('/stadt/:slug', (req, res, next) => {
  const { q } = req.app.locals;
  const slug = String(req.params.slug);
  const hefte = q.hefteVonStadt(slug);
  if (!hefte.length) return next();
  const orte = q.orteVonStadt(slug);
  const kategorien = Object.entries(KATEGORIEN)
    .map(([id, k]) => ({ id, ...k, orte: orte.filter((o) => o.kategorie === id) }))
    .filter((k) => k.orte.length);
  const wissen = ['kultur', 'geschichte', 'kueche']
    .map((feld) => ({ feld, eintraege: hefte.filter((h) => h[feld].trim()).slice(0, 3).map((h) => ({ text: h[feld], autor: h.autor, heftId: h.id })) }));
  res.render('stadt', {
    titel: `${hefte[0].stadt} – Fernweh`,
    stadt: hefte[0].stadt,
    land: hefte[0].land,
    slug,
    hefte: hefte.map((h) => ({ ...h, bild: q.titelbild(h) })),
    kategorien,
    alleOrte: orte,
    wissen,
    karte: q.kartenOrte(slug),
    aktiveKategorie: kategorien.some((k) => k.id === req.query.kategorie) ? req.query.kategorie : (kategorien[0] && kategorien[0].id)
  });
});

r.get('/ort/:id', (req, res, next) => {
  const { q, db } = req.app.locals;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return next();
  const ort = q.ortSichtbar(id, betrachter(req));
  if (!ort) return next();
  const bewertungen = q.bewertungenVonOrt(id);
  const eigene = req.nutzer ? bewertungen.find((b) => b.nutzer_id === req.nutzer.id) : null;
  const weitere = db.prepare('SELECT id, name, kategorie FROM orte WHERE heft_id = ? AND id != ? ORDER BY reihenfolge, id').all(ort.heft_id, id);
  res.render('ort', {
    titel: `${ort.name} · ${ort.stadt} – Fernweh`,
    ort,
    fotos: q.fotosVonOrt(id),
    bewertungen,
    verteilung: q.verteilung(id),
    eigene,
    weitere,
    darfBewerten: !!req.nutzer && ort.status === 'freigegeben' && ort.autor_id !== req.nutzer.id,
    istAutor: !!req.nutzer && ort.autor_id === req.nutzer.id,
    karte: ort.lat != null ? [{ id: ort.id, name: ort.name, kategorie: ort.kategorie, lat: ort.lat, lng: ort.lng }] : []
  });
});

r.get('/nutzer/:id', (req, res, next) => {
  const { db, q } = req.app.locals;
  const person = db.prepare('SELECT id, name, ueber_mich, erstellt FROM nutzer WHERE id = ?').get(Number(req.params.id));
  if (!person) return next();
  const hefte = db.prepare(`SELECT h.*, (SELECT COUNT(*) FROM orte o WHERE o.heft_id = h.id) AS orte_anzahl FROM hefte h
    WHERE h.nutzer_id = ? AND h.status = 'freigegeben' AND h.sichtbarkeit = 'oeffentlich' ORDER BY h.freigegeben_am DESC`).all(person.id)
    .map((h) => ({ ...h, autor: person.name, bild: q.titelbild(h) }));
  const anzahlBewertungen = db.prepare('SELECT COUNT(*) AS n FROM bewertungen WHERE nutzer_id = ?').get(person.id).n;
  res.render('nutzer', { titel: `${person.name} – Fernweh`, person, hefte, anzahlBewertungen });
});

r.get('/ueber', (req, res) => res.render('seite', { titel: 'Über das Projekt', seite: 'ueber' }));
r.get('/impressum', (req, res) => res.render('seite', { titel: 'Impressum', seite: 'impressum' }));
r.get('/datenschutz', (req, res) => res.render('seite', { titel: 'Datenschutz', seite: 'datenschutz' }));

module.exports = r;
