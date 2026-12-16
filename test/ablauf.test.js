'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { erstelleApp } = require('../src/app');
const { oeffneDb } = require('../src/db');
const { befuellen } = require('../src/seed');

// Kleinstes gültiges PNG (1×1 Pixel)
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082', 'hex');

let server, basis, uploadDir, db;

class Browser {
  constructor() { this.cookie = ''; }
  async hole(pfad, opts = {}) {
    const res = await fetch(basis + pfad, { redirect: 'manual', ...opts, headers: { ...(opts.headers || {}), cookie: this.cookie } });
    const sc = res.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    const text = await res.text();
    return { status: res.status, ort: res.headers.get('location'), text };
  }
  async csrf(pfad) {
    const r = await this.hole(pfad);
    const m = r.text.match(/name="_csrf" value="([a-f0-9]+)"/);
    assert.ok(m, 'CSRF-Token auf ' + pfad);
    return m[1];
  }
  async sende(pfad, felder, von = pfad, dateien = []) {
    const token = await this.csrf(von);
    if (dateien.length) {
      const fd = new FormData();
      fd.append('_csrf', token);
      for (const [k, v] of Object.entries(felder)) fd.append(k, v);
      for (const [k, name] of dateien) fd.append(k, new Blob([PNG], { type: 'image/png' }), name);
      return this.hole(pfad, { method: 'POST', body: fd });
    }
    return this.hole(pfad, { method: 'POST', body: new URLSearchParams({ _csrf: token, ...felder }) });
  }
}

before(async () => {
  uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fernweh-test-'));
  db = oeffneDb(':memory:');
  befuellen(db);
  const app = erstelleApp({ db, uploadDir });
  await new Promise((ok) => { server = app.listen(0, ok); });
  basis = `http://127.0.0.1:${server.address().port}`;
});
after(() => { server.close(); fs.rmSync(uploadDir, { recursive: true, force: true }); });

test('öffentliche Seiten sind erreichbar und auf Deutsch', async () => {
  const b = new Browser();
  const start = await b.hole('/');
  assert.equal(start.status, 200);
  assert.match(start.text, /<html lang="de">/);
  assert.match(start.text, /Wohin geht deine nächste/);
  assert.match(start.text, /Torre de Belém/); // Karten-Daten
  assert.equal((await b.hole('/stadt/lissabon')).status, 200);
  assert.equal((await b.hole('/stadt/gibtsnicht')).status, 404);
  // Eingereichtes (noch nicht geprüftes) Heft ist nicht öffentlich
  const rom = db.prepare("SELECT id FROM hefte WHERE stadt = 'Rom'").get();
  assert.equal((await b.hole('/heft/' + rom.id)).status, 404);
});

test('kompletter Ablauf: schreiben, prüfen, bewerten', async () => {
  const autorin = new Browser();
  let r = await autorin.sende('/registrieren', { name: 'Zeynep', email: 'zeynep@test.de', passwort: 'geheim1234', datenschutz: '1' });
  assert.equal(r.status, 302);

  r = await autorin.sende('/heft/neu', {
    titel: 'Wien im Winter', stadt: 'Wien', land: 'Österreich', einleitung: 'Kaffeehäuser und Schnee.',
    sichtbarkeit: 'oeffentlich', aktion: 'einreichen',
    'orte[n1][name]': 'Café Central', 'orte[n1][kategorie]': 'cafe', 'orte[n1][text]': 'Melange trinken!',
    'orte[n1][adresse]': 'Herrengasse 14', 'orte[n1][lat]': '48.2104', 'orte[n1][lng]': '16.3655'
  }, '/heft/neu', [['ort_fotos_n1', 'cafe.png'], ['heft_fotos', 'wien.png']]);
  assert.equal(r.status, 302, r.text.slice(0, 500));
  const heftId = Number(r.ort.split('/').pop());
  const heft = db.prepare('SELECT * FROM hefte WHERE id = ?').get(heftId);
  assert.equal(heft.status, 'eingereicht');
  assert.equal(heft.stadt_slug, 'wien');
  const ort = db.prepare('SELECT * FROM orte WHERE heft_id = ?').get(heftId);
  assert.equal(ort.lat, 48.2104);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM fotos WHERE heft_id = ?').get(heftId).n, 2);

  // Gast sieht es noch nicht
  const gast = new Browser();
  assert.equal((await gast.hole('/heft/' + heftId)).status, 404);
  assert.equal((await gast.hole('/ort/' + ort.id)).status, 404);

  // Admin gibt frei
  const admin = new Browser();
  await admin.sende('/anmelden', { email: 'admin@fernweh.test', passwort: 'reisen123' });
  const liste = await admin.hole('/admin');
  assert.match(liste.text, /Wien im Winter/);
  r = await admin.sende(`/admin/heft/${heftId}/entscheiden`, { entscheidung: 'freigeben', notiz: '' }, `/heft/${heftId}`);
  assert.equal(r.status, 302);
  assert.equal((await gast.hole('/heft/' + heftId)).status, 200);
  assert.match((await gast.hole('/stadt/wien')).text, /Café Central/);

  // Autorin darf eigenen Ort nicht bewerten
  r = await autorin.hole('/ort/' + ort.id);
  assert.doesNotMatch(r.text, /name="sterne"/);

  // Andere Person bewertet mit Foto
  const anna = new Browser();
  await anna.sende('/anmelden', { email: 'anna@fernweh.test', passwort: 'reisen123' });
  r = await anna.sende(`/ort/${ort.id}/bewertung`, { sterne: '4', text: 'Sehr gemütlich.' }, `/ort/${ort.id}`, [['fotos', 'ich.png']]);
  assert.equal(r.status, 302);
  r = await anna.sende(`/ort/${ort.id}/bewertung`, { sterne: '2', text: 'Beim zweiten Mal leider voll.' }, `/ort/${ort.id}`);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bewertungen WHERE ort_id = ?').get(ort.id).n, 1, 'eine Bewertung pro Person');
  const lena = new Browser();
  await lena.sende('/anmelden', { email: 'lena@fernweh.test', passwort: 'reisen123' });
  await lena.sende(`/ort/${ort.id}/bewertung`, { sterne: '5', text: 'Top!' }, `/ort/${ort.id}`);
  const seite = await gast.hole('/ort/' + ort.id);
  assert.match(seite.text, /3,5/);
  assert.match(seite.text, /2 Bewertungen/);

  // Ungültige Sterne werden abgelehnt
  await lena.sende(`/ort/${ort.id}/bewertung`, { sterne: '9' }, `/ort/${ort.id}`);
  assert.equal(db.prepare('SELECT sterne FROM bewertungen WHERE ort_id = ? AND nutzer_id = (SELECT id FROM nutzer WHERE email = ?)').get(ort.id, 'lena@fernweh.test').sterne, 5);

  // Bearbeiten erhält Bewertungen, Ort-ID bleibt gleich
  r = await autorin.sende(`/heft/${heftId}/bearbeiten`, {
    titel: 'Wien im Winter (neu)', stadt: 'Wien', land: 'Österreich', einleitung: 'Kaffeehäuser.', sichtbarkeit: 'oeffentlich', aktion: 'einreichen',
    [`orte[o${ort.id}][id]`]: String(ort.id), [`orte[o${ort.id}][name]`]: 'Café Central', [`orte[o${ort.id}][kategorie]`]: 'cafe',
    [`orte[o${ort.id}][lat]`]: '48.2104', [`orte[o${ort.id}][lng]`]: '16.3655'
  }, `/heft/${heftId}/bearbeiten`, [['heft_fotos', 'noch.png']]);
  assert.equal(r.status, 302);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bewertungen WHERE ort_id = ?').get(ort.id).n, 2);
  assert.equal(db.prepare('SELECT status FROM hefte WHERE id = ?').get(heftId).status, 'eingereicht');
});

test('Sichtbarkeit: privat und bestimmte Personen', async () => {
  const mehmet = new Browser();
  await mehmet.sende('/anmelden', { email: 'mehmet@fernweh.test', passwort: 'reisen123' });
  let r = await mehmet.sende('/heft/neu', { titel: 'Geheimtipps Izmir', stadt: 'Izmir', land: 'Türkei', einleitung: 'Nur für mich.', sichtbarkeit: 'privat', aktion: 'einreichen' });
  const privatId = Number(r.ort.split('/').pop());
  r = await mehmet.sende('/heft/neu', { titel: 'Für Anna', stadt: 'Ankara', land: 'Türkei', einleitung: 'Geteilt.', sichtbarkeit: 'personen', personen: 'anna@fernweh.test, unbekannt@x.de', aktion: 'einreichen' });
  const geteiltId = Number(r.ort.split('/').pop());

  const anna = new Browser();
  await anna.sende('/anmelden', { email: 'anna@fernweh.test', passwort: 'reisen123' });
  const lena = new Browser();
  await lena.sende('/anmelden', { email: 'lena@fernweh.test', passwort: 'reisen123' });

  assert.equal((await mehmet.hole('/heft/' + privatId)).status, 200);
  assert.equal((await anna.hole('/heft/' + privatId)).status, 404);
  assert.equal((await anna.hole('/heft/' + geteiltId)).status, 404, 'vor der Prüfung unsichtbar');

  const admin = new Browser();
  await admin.sende('/anmelden', { email: 'admin@fernweh.test', passwort: 'reisen123' });
  await admin.sende(`/admin/heft/${geteiltId}/entscheiden`, { entscheidung: 'freigeben' }, `/heft/${geteiltId}`);
  assert.equal((await anna.hole('/heft/' + geteiltId)).status, 200);
  assert.equal((await lena.hole('/heft/' + geteiltId)).status, 404);
  assert.doesNotMatch((await new Browser().hole('/')).text, /Für Anna/);
});

test('Schutz: CSRF, fremde Hefte, falsche Dateien, Login', async () => {
  const lena = new Browser();
  await lena.sende('/anmelden', { email: 'lena@fernweh.test', passwort: 'reisen123' });
  let r = await lena.hole('/heft/neu', { method: 'POST', body: new URLSearchParams({ titel: 'x', stadt: 'x', land: 'x' }) });
  assert.equal(r.status, 403);
  const annasHeft = db.prepare("SELECT id FROM hefte WHERE stadt = 'Lissabon'").get().id;
  assert.equal((await lena.hole(`/heft/${annasHeft}/bearbeiten`)).status, 404);
  assert.equal((await lena.hole('/admin')).status, 403);

  // Datei mit Bild-Endung, aber kein Bild
  const token = await lena.csrf('/heft/neu');
  const fd = new FormData();
  fd.append('_csrf', token);
  fd.append('titel', 'Test'); fd.append('stadt', 'Bern'); fd.append('land', 'Schweiz'); fd.append('einleitung', 'x');
  fd.append('heft_fotos', new Blob(['<script>alert(1)</script>'], { type: 'image/png' }), 'boese.png');
  r = await lena.hole('/heft/neu', { method: 'POST', body: fd });
  assert.equal(r.status, 400);
  assert.equal(fs.readdirSync(uploadDir).filter((f) => !db.prepare('SELECT 1 FROM fotos WHERE datei = ?').get(f)).length, 0, 'keine verwaisten Dateien');

  const gast = new Browser();
  r = await gast.sende('/anmelden', { email: 'anna@fernweh.test', passwort: 'falsch' });
  assert.equal(r.status, 400);
  assert.match(r.text, /stimmt nicht/);
  assert.equal((await gast.hole('/heft/neu')).ort, '/anmelden');
});

test('HTML in Nutzertexten wird maskiert', async () => {
  const anna = new Browser();
  await anna.sende('/anmelden', { email: 'anna@fernweh.test', passwort: 'reisen123' });
  const ortId = db.prepare("SELECT id FROM orte WHERE name = 'Hagia Sophia'").get().id;
  await anna.sende(`/ort/${ortId}/bewertung`, { sterne: '5', text: '<img src=x onerror=alert(1)>' }, `/ort/${ortId}`);
  const r = await new Browser().hole('/ort/' + ortId);
  assert.doesNotMatch(r.text, /<img src=x/);
  assert.match(r.text, /&lt;img src=x/);
});
