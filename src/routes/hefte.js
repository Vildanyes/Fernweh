'use strict';
const express = require('express');
const { betrachter } = require('../abfragen');
const { csrfPruefen, meldung, slugify, zahl, KATEGORIEN, STATUS, SICHTBARKEIT } = require('../util');
const { angemeldet, upload, dateiLoeschen } = require('../middleware');

const r = express.Router();
const MAX_FOTOS_PRO_ORT = 8;
const MAX_FOTOS_HEFT = 10;

function text(wert, max) {
  return String(wert || '').replace(/\r\n/g, '\n').trim().slice(0, max);
}

// Formulardaten in eine saubere Struktur bringen
function leseFormular(body) {
  const orteRoh = body.orte && typeof body.orte === 'object' ? body.orte : {};
  const orte = Object.entries(orteRoh)
    .filter(([, o]) => o && typeof o === 'object')
    .map(([schluessel, o], i) => {
      const lat = zahl(o.lat);
      const lng = zahl(o.lng);
      const gueltig = lat !== null && lng !== null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
      return {
        schluessel: String(schluessel),
        id: Number(o.id) || null,
        name: text(o.name, 120),
        kategorie: KATEGORIEN[o.kategorie] ? o.kategorie : 'sehens',
        text: text(o.text, 6000),
        adresse: text(o.adresse, 200),
        besucht_am: text(o.besucht_am, 40),
        lat: gueltig ? lat : null,
        lng: gueltig ? lng : null,
        reihenfolge: i
      };
    })
    .filter((o) => o.id || o.name || o.text || o.adresse);
  const liste = (w) => (Array.isArray(w) ? w : w ? [w] : []);
  return {
    titel: text(body.titel, 140),
    stadt: text(body.stadt, 80),
    land: text(body.land, 80),
    reisezeit: text(body.reisezeit, 60),
    einleitung: text(body.einleitung, 12000),
    kultur: text(body.kultur, 6000),
    geschichte: text(body.geschichte, 6000),
    kueche: text(body.kueche, 6000),
    sichtbarkeit: SICHTBARKEIT[body.sichtbarkeit] ? body.sichtbarkeit : 'oeffentlich',
    personen: text(body.personen, 1000),
    titelbild: Number(body.titelbild) || null,
    titelbild_id: Number(body.titelbild) || null,
    fotosLoeschen: liste(body.fotos_loeschen).map(Number).filter(Boolean),
    aktion: body.aktion === 'entwurf' ? 'entwurf' : 'einreichen',
    orte
  };
}

function pruefe(daten, aktion) {
  const fehler = [];
  if (!daten.stadt) fehler.push('Bitte gib die Stadt an.');
  if (!daten.land) fehler.push('Bitte gib das Land an.');
  if (!daten.titel) fehler.push('Bitte gib deinem Reiseheft einen Titel.');
  daten.orte.forEach((o, i) => { if (!o.name) fehler.push(`Ort Nr. ${i + 1} braucht einen Namen.`); });
  const hatInhalt = daten.einleitung || daten.kultur || daten.geschichte || daten.kueche || daten.orte.length;
  if (aktion === 'einreichen' && !hatInhalt) fehler.push('Schreib mindestens einen Abschnitt oder füge einen Ort hinzu. Ein einziger reicht!');
  return fehler;
}

function personenAufloesen(db, eingabe, eigeneId) {
  const teile = eingabe.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
  const ids = new Set();
  const unbekannt = [];
  for (const t of teile) {
    let n = db.prepare('SELECT id FROM nutzer WHERE email = ?').get(t.toLowerCase());
    if (!n) {
      const treffer = db.prepare('SELECT id FROM nutzer WHERE name = ? COLLATE NOCASE').all(t);
      if (treffer.length === 1) n = treffer[0];
    }
    if (n && n.id !== eigeneId) ids.add(n.id); else if (!n) unbekannt.push(t);
  }
  return { ids: [...ids], unbekannt };
}

function formularDaten(db, q, heft) {
  if (!heft) {
    return { werte: { titel: '', stadt: '', land: '', reisezeit: '', einleitung: '', kultur: '', geschichte: '', kueche: '', sichtbarkeit: 'oeffentlich', personen: '' }, orte: [], heftFotos: [] };
  }
  const personen = db.prepare('SELECT n.email FROM heft_freigaben f JOIN nutzer n ON n.id = f.nutzer_id WHERE f.heft_id = ?').all(heft.id).map((p) => p.email).join(', ');
  const orte = q.orteVonHeft(heft.id).map((o) => ({ ...o, schluessel: 'o' + o.id, fotos: q.fotosVonOrt(o.id) }));
  return { werte: { ...heft, personen }, orte, heftFotos: q.fotosVonHeftOhneOrt(heft.id) };
}

function zeigeFormular(res, opts) {
  res.render('heft-formular', {
    titel: opts.heft ? 'Reiseheft bearbeiten' : 'Neues Reiseheft',
    heft: opts.heft || null,
    werte: opts.werte,
    orte: opts.orte,
    heftFotos: opts.heftFotos || [],
    fehler: opts.fehler || [],
    kategorien: KATEGORIEN,
    sichtbarkeiten: SICHTBARKEIT
  });
}

function speichern(req, heft) {
  const { db } = req.app.locals;
  const daten = leseFormular(req.body);
  const fehler = pruefe(daten, daten.aktion);
  const dateien = req.files || [];
  const heftFotos = dateien.filter((f) => f.fieldname === 'heft_fotos');
  const ortFotos = (schluessel) => dateien.filter((f) => f.fieldname === `ort_fotos_${schluessel}`);

  // Bestehende Orte/Fotos müssen zu diesem Heft gehören
  const eigeneOrtIds = heft ? new Set(db.prepare('SELECT id FROM orte WHERE heft_id = ?').all(heft.id).map((o) => o.id)) : new Set();
  daten.orte.forEach((o) => { if (o.id && !eigeneOrtIds.has(o.id)) o.id = null; });

  if (heft) {
    const vorhandeneHeftFotos = db.prepare('SELECT COUNT(*) AS n FROM fotos WHERE heft_id = ? AND ort_id IS NULL AND bewertung_id IS NULL').get(heft.id).n;
    if (vorhandeneHeftFotos + heftFotos.length > MAX_FOTOS_HEFT) fehler.push(`Pro Reiseheft sind höchstens ${MAX_FOTOS_HEFT} allgemeine Fotos erlaubt.`);
  } else if (heftFotos.length > MAX_FOTOS_HEFT) fehler.push(`Pro Reiseheft sind höchstens ${MAX_FOTOS_HEFT} allgemeine Fotos erlaubt.`);
  daten.orte.forEach((o) => {
    const bestehend = o.id ? db.prepare('SELECT COUNT(*) AS n FROM fotos WHERE ort_id = ? AND bewertung_id IS NULL').get(o.id).n : 0;
    if (bestehend + ortFotos(o.schluessel).length > MAX_FOTOS_PRO_ORT) fehler.push(`„${o.name || 'Ort'}“: höchstens ${MAX_FOTOS_PRO_ORT} Fotos pro Ort.`);
  });

  if (fehler.length) {
    dateien.forEach((f) => dateiLoeschen(req, f.filename));
    return { fehler, daten };
  }

  const personen = daten.sichtbarkeit === 'personen' ? personenAufloesen(db, daten.personen, req.nutzer.id) : { ids: [], unbekannt: [] };
  let status;
  if (daten.aktion === 'entwurf') status = 'entwurf';
  else status = daten.sichtbarkeit === 'privat' ? 'freigegeben' : 'eingereicht';

  const zuLoeschendeDateien = [];
  const heftId = db.transaction(() => {
    let id;
    const felder = {
      titel: daten.titel, stadt: daten.stadt, land: daten.land, stadt_slug: slugify(daten.stadt), reisezeit: daten.reisezeit,
      einleitung: daten.einleitung, kultur: daten.kultur, geschichte: daten.geschichte, kueche: daten.kueche,
      sichtbarkeit: daten.sichtbarkeit, status
    };
    if (heft) {
      id = heft.id;
      db.prepare(`UPDATE hefte SET titel=@titel, stadt=@stadt, land=@land, stadt_slug=@stadt_slug, reisezeit=@reisezeit,
        einleitung=@einleitung, kultur=@kultur, geschichte=@geschichte, kueche=@kueche, sichtbarkeit=@sichtbarkeit, status=@status,
        aktualisiert=datetime('now'),
        eingereicht_am = CASE WHEN @status = 'eingereicht' THEN datetime('now') ELSE eingereicht_am END,
        freigegeben_am = CASE WHEN @status = 'freigegeben' THEN COALESCE(freigegeben_am, datetime('now')) ELSE freigegeben_am END
        WHERE id=@id`).run({ ...felder, id });
    } else {
      id = Number(db.prepare(`INSERT INTO hefte (nutzer_id, titel, stadt, land, stadt_slug, reisezeit, einleitung, kultur, geschichte, kueche, sichtbarkeit, status, eingereicht_am, freigegeben_am)
        VALUES (@uid, @titel, @stadt, @land, @stadt_slug, @reisezeit, @einleitung, @kultur, @geschichte, @kueche, @sichtbarkeit, @status,
        CASE WHEN @status='eingereicht' THEN datetime('now') END, CASE WHEN @status='freigegeben' THEN datetime('now') END)`)
        .run({ ...felder, uid: req.nutzer.id }).lastInsertRowid);
    }

    // Orte: aktualisieren, anlegen, entfernte löschen
    const behalten = new Set();
    for (const o of daten.orte) {
      let ortId = o.id;
      if (ortId) {
        db.prepare('UPDATE orte SET name=@name, kategorie=@kategorie, text=@text, adresse=@adresse, lat=@lat, lng=@lng, besucht_am=@besucht_am, reihenfolge=@reihenfolge WHERE id=@id AND heft_id=@heft')
          .run({ ...o, id: ortId, heft: id });
      } else {
        ortId = Number(db.prepare('INSERT INTO orte (heft_id, name, kategorie, text, adresse, lat, lng, besucht_am, reihenfolge) VALUES (@heft, @name, @kategorie, @text, @adresse, @lat, @lng, @besucht_am, @reihenfolge)')
          .run({ ...o, heft: id }).lastInsertRowid);
      }
      behalten.add(ortId);
      for (const f of ortFotos(o.schluessel)) {
        db.prepare('INSERT INTO fotos (heft_id, ort_id, datei) VALUES (?, ?, ?)').run(id, ortId, f.filename);
      }
    }
    for (const alteId of eigeneOrtIds) {
      if (!behalten.has(alteId)) {
        db.prepare('SELECT datei FROM fotos WHERE ort_id = ?').all(alteId).forEach((f) => zuLoeschendeDateien.push(f.datei));
        db.prepare('DELETE FROM orte WHERE id = ?').run(alteId);
      }
    }
    for (const f of heftFotos) db.prepare('INSERT INTO fotos (heft_id, datei) VALUES (?, ?)').run(id, f.filename);

    for (const fotoId of daten.fotosLoeschen) {
      const f = db.prepare('SELECT * FROM fotos WHERE id = ? AND heft_id = ? AND bewertung_id IS NULL').get(fotoId, id);
      if (f) { zuLoeschendeDateien.push(f.datei); db.prepare('DELETE FROM fotos WHERE id = ?').run(f.id); }
    }
    const titelbild = daten.titelbild && db.prepare('SELECT id FROM fotos WHERE id = ? AND heft_id = ? AND bewertung_id IS NULL').get(daten.titelbild, id);
    db.prepare('UPDATE hefte SET titelbild_id = ? WHERE id = ?').run(titelbild ? titelbild.id : null, id);

    db.prepare('DELETE FROM heft_freigaben WHERE heft_id = ?').run(id);
    for (const pid of personen.ids) db.prepare('INSERT OR IGNORE INTO heft_freigaben (heft_id, nutzer_id) VALUES (?, ?)').run(id, pid);
    return id;
  })();
  zuLoeschendeDateien.forEach((d) => dateiLoeschen(req, d));

  let text2;
  if (status === 'entwurf') text2 = 'Dein Entwurf wurde gespeichert.';
  else if (status === 'eingereicht') text2 = 'Danke! Dein Reiseheft wurde zur Prüfung eingereicht. Sobald ein Admin es freigibt, ist es sichtbar.';
  else text2 = 'Dein privates Reiseheft wurde gespeichert.';
  if (personen.unbekannt.length) text2 += ` Diese Personen haben wir nicht gefunden: ${personen.unbekannt.join(', ')}.`;
  meldung(req, personen.unbekannt.length ? 'hinweis' : 'erfolg', text2);
  return { heftId };
}

function eigenesHeft(req, res, next) {
  const heft = req.app.locals.q.heftRoh(Number(req.params.id));
  if (!heft || heft.nutzer_id !== req.nutzer.id) {
    (req.files || []).forEach((f) => dateiLoeschen(req, f.filename));
    return res.status(404).render('fehler', { titel: 'Reiseheft nicht gefunden', text: 'Dieses Reiseheft gibt es nicht oder es gehört dir nicht.' });
  }
  req.heft = heft;
  next();
}

r.get('/heft/neu', angemeldet, (req, res) => {
  const { db, q } = req.app.locals;
  const d = formularDaten(db, q, null);
  if (req.query.stadt) d.werte.stadt = String(req.query.stadt).slice(0, 80);
  if (req.query.land) d.werte.land = String(req.query.land).slice(0, 80);
  zeigeFormular(res, d);
});

r.post('/heft/neu', angemeldet, upload, csrfPruefen, (req, res) => {
  const erg = speichern(req, null);
  if (erg.fehler) {
    return res.status(400).render('heft-formular', {
      titel: 'Neues Reiseheft', heft: null, werte: erg.daten, orte: erg.daten.orte.map((o) => ({ ...o, fotos: [] })), heftFotos: [],
      fehler: erg.fehler.concat(req.files && req.files.length ? ['Ausgewählte Fotos bitte noch einmal auswählen.'] : []),
      kategorien: KATEGORIEN, sichtbarkeiten: SICHTBARKEIT
    });
  }
  res.redirect('/heft/' + erg.heftId);
});

r.get('/heft/:id/bearbeiten', angemeldet, eigenesHeft, (req, res) => {
  const { db, q } = req.app.locals;
  zeigeFormular(res, { heft: req.heft, ...formularDaten(db, q, req.heft) });
});

r.post('/heft/:id/bearbeiten', angemeldet, upload, csrfPruefen, eigenesHeft, (req, res) => {
  const { db, q } = req.app.locals;
  const erg = speichern(req, req.heft);
  if (erg.fehler) {
    const alt = formularDaten(db, q, req.heft);
    const fotosNachOrt = new Map(alt.orte.map((o) => [o.id, o.fotos]));
    return res.status(400).render('heft-formular', {
      titel: 'Reiseheft bearbeiten', heft: req.heft, werte: erg.daten,
      orte: erg.daten.orte.map((o) => ({ ...o, fotos: (o.id && fotosNachOrt.get(o.id)) || [] })),
      heftFotos: alt.heftFotos,
      fehler: erg.fehler.concat(req.files && req.files.length ? ['Neu ausgewählte Fotos bitte noch einmal auswählen.'] : []),
      kategorien: KATEGORIEN, sichtbarkeiten: SICHTBARKEIT
    });
  }
  res.redirect('/heft/' + erg.heftId);
});

r.post('/heft/:id/loeschen', angemeldet, csrfPruefen, (req, res) => {
  const { db, q } = req.app.locals;
  const heft = q.heftRoh(Number(req.params.id));
  if (!heft || (heft.nutzer_id !== req.nutzer.id && req.nutzer.rolle !== 'admin')) {
    return res.status(404).render('fehler', { titel: 'Reiseheft nicht gefunden', text: 'Dieses Reiseheft gibt es nicht.' });
  }
  const dateien = db.prepare('SELECT datei FROM fotos WHERE heft_id = ? OR ort_id IN (SELECT id FROM orte WHERE heft_id = ?) OR bewertung_id IN (SELECT b.id FROM bewertungen b JOIN orte o ON o.id = b.ort_id WHERE o.heft_id = ?)').all(heft.id, heft.id, heft.id);
  db.prepare('DELETE FROM hefte WHERE id = ?').run(heft.id);
  dateien.forEach((f) => dateiLoeschen(req, f.datei));
  meldung(req, 'erfolg', `Das Reiseheft „${heft.titel}“ wurde gelöscht.`);
  res.redirect(req.nutzer.rolle === 'admin' && heft.nutzer_id !== req.nutzer.id ? '/admin' : '/meine-hefte');
});

// Reiseheft lesen (Blog-Ansicht)
r.get('/heft/:id', (req, res, next) => {
  const { db, q } = req.app.locals;
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return next();
  const heft = q.heftSichtbar(id, betrachter(req));
  if (!heft) return next();
  const orte = q.orteVonHeft(id).map((o) => ({ ...o, fotos: q.fotosVonOrt(o.id) }));
  const istAutor = !!req.nutzer && req.nutzer.id === heft.nutzer_id;
  const istAdmin = !!req.nutzer && req.nutzer.rolle === 'admin';
  const eingeladen = heft.sichtbarkeit === 'personen'
    ? db.prepare('SELECT n.name FROM heft_freigaben f JOIN nutzer n ON n.id = f.nutzer_id WHERE f.heft_id = ?').all(id).map((p) => p.name) : [];
  res.render('heft', {
    titel: `${heft.titel} – Fernweh`,
    heft,
    orte,
    titelbild: q.titelbild(heft),
    heftFotos: q.fotosVonHeftOhneOrt(id),
    istAutor,
    istAdmin,
    eingeladen,
    statusInfo: STATUS[heft.status],
    sichtInfo: SICHTBARKEIT[heft.sichtbarkeit],
    karte: orte.filter((o) => o.lat != null).map((o) => ({ id: o.id, name: o.name, kategorie: o.kategorie, lat: o.lat, lng: o.lng, schnitt: o.schnitt, anzahl: o.anzahl }))
  });
});

module.exports = r;
