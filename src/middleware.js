'use strict';
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');

function angemeldet(req, res, next) {
  if (!req.nutzer) {
    req.session.zurueck = req.originalUrl;
    return res.redirect('/anmelden');
  }
  next();
}

function nurAdmin(req, res, next) {
  if (!req.nutzer) return angemeldet(req, res, next);
  if (req.nutzer.rolle !== 'admin') {
    return res.status(403).render('fehler', { titel: 'Kein Zugriff', text: 'Dieser Bereich ist nur für Admins.' });
  }
  next();
}

const ENDUNGEN = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

function upload(req, res, next) {
  const dir = req.app.locals.uploadDir;
  const m = multer({
    storage: multer.diskStorage({
      destination: dir,
      filename: (r, file, cb) => cb(null, crypto.randomBytes(16).toString('hex') + ENDUNGEN[file.mimetype])
    }),
    limits: { fileSize: 6 * 1024 * 1024, files: 60, fields: 2000 },
    fileFilter: (r, file, cb) => {
      if (ENDUNGEN[file.mimetype]) return cb(null, true);
      const e = new Error(`„${file.originalname}“ ist kein unterstütztes Bild. Erlaubt sind JPG, PNG und WebP.`);
      e.uploadFehler = true;
      cb(e);
    }
  }).any();
  m(req, res, (err) => {
    if (err) return next(err);
    // Echte Bilddatei? Magische Bytes prüfen.
    for (const f of req.files || []) {
      const kopf = Buffer.alloc(12);
      const fd = fs.openSync(f.path, 'r');
      fs.readSync(fd, kopf, 0, 12, 0);
      fs.closeSync(fd);
      const ok = (kopf[0] === 0xff && kopf[1] === 0xd8) ||
        kopf.slice(0, 4).toString('hex') === '89504e47' ||
        (kopf.slice(0, 4).toString() === 'RIFF' && kopf.slice(8, 12).toString() === 'WEBP');
      if (!ok) {
        (req.files || []).forEach((x) => fs.rmSync(x.path, { force: true }));
        const e = new Error(`„${f.originalname}“ scheint kein gültiges Bild zu sein.`);
        e.uploadFehler = true;
        return next(e);
      }
    }
    next();
  });
}

function dateiLoeschen(req, datei) {
  if (!datei || datei.includes('/') || datei.includes('..')) return;
  fs.rm(path.join(req.app.locals.uploadDir, datei), { force: true }, () => {});
}

module.exports = { angemeldet, nurAdmin, upload, dateiLoeschen };
