'use strict';
const session = require('express-session');

// Kleiner Session-Store auf Basis der SQLite-Datenbank.
class SqliteStore extends session.Store {
  constructor(db) {
    super();
    this.db = db;
    this.holen = db.prepare('SELECT daten FROM sitzungen WHERE sid = ? AND ablauf > ?');
    this.setzen = db.prepare('INSERT INTO sitzungen (sid, daten, ablauf) VALUES (?, ?, ?) ON CONFLICT(sid) DO UPDATE SET daten = excluded.daten, ablauf = excluded.ablauf');
    this.loeschen = db.prepare('DELETE FROM sitzungen WHERE sid = ?');
    this.aufraeumen = db.prepare('DELETE FROM sitzungen WHERE ablauf <= ?');
    const t = setInterval(() => this.aufraeumen.run(Date.now()), 60 * 60 * 1000);
    t.unref();
  }
  ablauf(sess) {
    const exp = sess && sess.cookie && sess.cookie.expires;
    return exp ? new Date(exp).getTime() : Date.now() + 24 * 60 * 60 * 1000;
  }
  get(sid, cb) {
    try {
      const z = this.holen.get(sid, Date.now());
      cb(null, z ? JSON.parse(z.daten) : null);
    } catch (e) { cb(e); }
  }
  set(sid, sess, cb) {
    try { this.setzen.run(sid, JSON.stringify(sess), this.ablauf(sess)); cb && cb(null); } catch (e) { cb && cb(e); }
  }
  touch(sid, sess, cb) { this.set(sid, sess, cb); }
  destroy(sid, cb) {
    try { this.loeschen.run(sid); cb && cb(null); } catch (e) { cb && cb(e); }
  }
}

module.exports = { SqliteStore };
