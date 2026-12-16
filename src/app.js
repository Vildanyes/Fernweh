'use strict';
const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const { oeffneDb } = require('./db');
const { SqliteStore } = require('./session-store');
const { erstelleAbfragen } = require('./abfragen');
const util = require('./util');

function erstelleApp(optionen = {}) {
  const db = optionen.db || oeffneDb(optionen.dbDatei);
  const uploadDir = optionen.uploadDir || process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads');
  fs.mkdirSync(uploadDir, { recursive: true });

  const app = express();
  app.locals.db = db;
  app.locals.q = erstelleAbfragen(db);
  app.locals.uploadDir = uploadDir;

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, '..', 'views'));
  if (process.env.TRUST_PROXY) app.set('trust proxy', 1);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org', 'https://*.tile.openstreetmap.org'],
        connectSrc: ["'self'", 'https://nominatim.openstreetmap.org'],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        upgradeInsecureRequests: null
      }
    },
    crossOriginEmbedderPolicy: false
  }));

  app.use('/static', express.static(path.join(__dirname, '..', 'public'), { maxAge: '1h' }));
  app.use('/static/leaflet', express.static(path.join(__dirname, '..', 'node_modules', 'leaflet', 'dist'), { maxAge: '7d' }));
  app.use('/uploads', express.static(uploadDir, { maxAge: '7d' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  const geheim = process.env.SESSION_SECRET || 'nur-fuer-die-entwicklung-bitte-aendern';
  if (!process.env.SESSION_SECRET && process.env.NODE_ENV === 'production') {
    throw new Error('Bitte SESSION_SECRET setzen.');
  }
  app.use(session({
    store: new SqliteStore(db),
    secret: geheim,
    name: 'fernweh.sid',
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !!process.env.TRUST_PROXY }
  }));

  // Angemeldeten Nutzer laden + Helfer für die Templates
  app.use((req, res, next) => {
    req.nutzer = null;
    if (req.session.nutzerId) {
      req.nutzer = db.prepare('SELECT id, name, email, rolle, ueber_mich FROM nutzer WHERE id = ?').get(req.session.nutzerId) || null;
      if (!req.nutzer) delete req.session.nutzerId;
    }
    res.locals.nutzer = req.nutzer;
    res.locals.pfad = req.path;
    res.locals.csrf = () => util.csrfToken(req);
    res.locals.meldung = req.session.meldung || null;
    delete req.session.meldung;
    res.locals.u = util;
    res.locals.offeneFreigaben = req.nutzer && req.nutzer.rolle === 'admin'
      ? db.prepare("SELECT COUNT(*) AS n FROM hefte WHERE status = 'eingereicht'").get().n : 0;
    next();
  });

  app.use(require('./routes/oeffentlich'));
  app.use(require('./routes/konto'));
  app.use(require('./routes/hefte'));
  app.use(require('./routes/bewertungen'));
  app.use('/admin', require('./routes/admin'));

  app.use((req, res) => {
    res.status(404).render('fehler', { titel: 'Seite nicht gefunden', text: 'Diesen Ort gibt es (noch) nicht auf unserer Karte. Vielleicht wurde er verschoben oder ist nicht öffentlich.' });
  });

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err && (err.code === 'LIMIT_FILE_SIZE' || err.code === 'LIMIT_FILE_COUNT' || err.name === 'MulterError' || err.uploadFehler)) {
      return res.status(400).render('fehler', { titel: 'Problem beim Hochladen', text: err.uploadFehler ? err.message : 'Ein Foto ist zu groß oder es sind zu viele Fotos. Erlaubt sind JPG, PNG oder WebP bis 6 MB.' });
    }
    console.error(err);
    res.status(500).render('fehler', { titel: 'Da ist etwas schiefgelaufen', text: 'Ein unerwarteter Fehler ist aufgetreten. Bitte versuche es später noch einmal.' });
  });

  return app;
}

module.exports = { erstelleApp };
