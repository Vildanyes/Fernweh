'use strict';
// Beispieldaten für die Entwicklung: npm run seed
const bcrypt = require('bcryptjs');
const { oeffneDb } = require('./db');
const { slugify } = require('./util');

function befuellen(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM nutzer').get().n) {
    console.log('Datenbank enthält schon Daten – nichts geändert.');
    return;
  }
  const hash = bcrypt.hashSync('reisen123', 10);
  const nutzer = (name, email, rolle = 'nutzer', ueber = '') =>
    Number(db.prepare('INSERT INTO nutzer (name, email, passwort_hash, rolle, ueber_mich) VALUES (?, ?, ?, ?, ?)').run(name, email, hash, rolle, ueber).lastInsertRowid);

  const admin = nutzer('Admin-Team', 'admin@fernweh.test', 'admin');
  const anna = nutzer('Anna', 'anna@fernweh.test', 'nutzer', 'Reise am liebsten mit dem Zug und immer auf der Suche nach dem besten Café der Stadt.');
  const mehmet = nutzer('Mehmet', 'mehmet@fernweh.test', 'nutzer', 'Fotograf aus Leidenschaft. Zwischen Istanbul und Berlin zu Hause.');
  const lena = nutzer('Lena', 'lena@fernweh.test');

  const heft = (uid, d, orte, status = 'freigegeben', sicht = 'oeffentlich') => {
    const id = Number(db.prepare(`INSERT INTO hefte (nutzer_id, titel, stadt, land, stadt_slug, reisezeit, einleitung, kultur, geschichte, kueche, sichtbarkeit, status, eingereicht_am, freigegeben_am)
      VALUES (@uid, @titel, @stadt, @land, @slug, @reisezeit, @einleitung, @kultur, @geschichte, @kueche, @sicht, @status, datetime('now','-3 days'), CASE WHEN @status='freigegeben' THEN datetime('now','-2 days') END)`)
      .run({ uid, slug: slugify(d.stadt), kultur: '', geschichte: '', kueche: '', reisezeit: '', sicht, status, ...d }).lastInsertRowid);
    return orte.map((o, i) => Number(db.prepare('INSERT INTO orte (heft_id, name, kategorie, text, adresse, lat, lng, besucht_am, reihenfolge) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, o[0], o[1], o[2], o[3], o[4], o[5], o[6] || '', i).lastInsertRowid));
  };

  const lissabon = heft(anna, {
    titel: 'Drei Tage zwischen Kacheln und Pastéis', stadt: 'Lissabon', land: 'Portugal', reisezeit: 'Mai 2026',
    einleitung: 'Lissabon hat mich vom ersten Moment an verzaubert. Die Stadt liegt auf sieben Hügeln am Ufer des Tejo, und hinter jeder Ecke wartet ein neuer Aussichtspunkt.\n\nIch war drei Tage dort, bin viel zu Fuß gegangen und habe mehr Pastéis de Nata gegessen, als ich zugeben möchte. Hier sind meine Lieblingsorte.',
    kultur: 'Fado ist die traditionelle Musik der Stadt, oft melancholisch und voller Gefühl. Typisch sind auch die bemalten Kacheln (Azulejos) an vielen Hausfassaden.',
    geschichte: '1755 zerstörte ein schweres Erdbeben große Teile der Stadt. Die Unterstadt Baixa wurde danach mit geraden Straßen neu aufgebaut.',
    kueche: 'Probieren solltest du Pastel de Nata, Bacalhau in vielen Varianten, gegrillte Sardinen im Sommer und eine Bifana.'
  }, [
    ['Torre de Belém', 'sehens', 'Der Turm aus dem 16. Jahrhundert steht direkt am Tejo. Am besten früh morgens kommen, dann ist die Schlange kurz.', 'Av. Brasília, 1400-038 Lissabon', 38.6916, -9.2160, 'Mai 2026'],
    ['Mosteiro dos Jerónimos', 'sehens', 'Ein beeindruckendes Kloster im manuelinischen Stil. Der Kreuzgang ist einfach wunderschön.', 'Praça do Império, 1400-206 Lissabon', 38.6979, -9.2068],
    ['Pastéis de Belém', 'cafe', 'Hier gibt es die berühmten Puddingtörtchen, am besten noch warm mit Zimt. Drinnen ist es oft schneller als an der Theke draußen.', 'R. de Belém 84-92, 1300-085 Lissabon', 38.6975, -9.2032],
    ['Museu Nacional do Azulejo', 'museum', 'Alles über die typischen portugiesischen Fliesen, untergebracht in einem alten Kloster. Unbedingt das große Lissabon-Panorama anschauen!', 'R. Me. Deus 4, 1900-312 Lissabon', 38.7247, -9.1135],
    ['Miradouro da Senhora do Monte', 'natur', 'Der schönste Aussichtspunkt der Stadt, besonders zum Sonnenuntergang.', 'Largo Monte, 1170-253 Lissabon', 38.7191, -9.1330],
    ['A Brasileira', 'cafe', 'Ein historisches Café im Viertel Chiado. Teuer, aber die Einrichtung lohnt sich.', 'R. Garrett 120, 1200-273 Lissabon', 38.7108, -9.1420]
  ]);

  const istanbul = heft(mehmet, {
    titel: 'Istanbul: Zwei Kontinente, ein Wochenende', stadt: 'Istanbul', land: 'Türkei', reisezeit: 'Oktober 2026',
    einleitung: 'Istanbul ist laut, voll und wunderschön. Mit der Fähre von Europa nach Asien zu fahren und dabei einen Çay zu trinken, gehört für mich zu den schönsten Momenten des Reisens.',
    kueche: 'Simit zum Frühstück, Balık Ekmek am Hafen von Eminönü und danach Baklava – so sieht ein perfekter Tag aus.'
  }, [
    ['Hagia Sophia', 'sehens', 'Fast 1500 Jahre Geschichte unter einer riesigen Kuppel. Schultern und Knie bedecken, Frauen brauchen ein Kopftuch.', 'Sultan Ahmet, Ayasofya Meydanı No:1, Fatih', 41.0086, 28.9802],
    ['Galataturm', 'sehens', 'Von oben sieht man das Goldene Horn und den Bosporus. Tickets am besten online kaufen.', 'Bereketzade, Galata Kulesi, Beyoğlu', 41.0256, 28.9741],
    ['Fähre Eminönü – Kadıköy', 'natur', 'Die günstigste Bosporus-Tour der Welt: 20 Minuten, Möwen und Blick auf die Altstadt.', 'Eminönü İskelesi, Fatih', 41.0177, 28.9744],
    ['Karaköy Güllüoğlu', 'cafe', 'Die beste Baklava, die ich je gegessen habe. Mit Pistazien bestellen!', 'Kemankeş Karamustafa Paşa, Mumhane Cd. No:171, Beyoğlu', 41.0229, 28.9790]
  ]);

  heft(lena, {
    titel: 'Rom mit Kindern', stadt: 'Rom', land: 'Italien', reisezeit: 'August 2026',
    einleitung: 'Rom im Hochsommer mit zwei Kindern – anstrengend, aber es hat sich gelohnt. Hier meine Tipps für Familien.'
  }, [
    ['Kolosseum', 'sehens', 'Mit Zeitfenster-Ticket fast ohne Wartezeit. Die Kinder fanden die Gladiatoren-Geschichten großartig.', 'Piazza del Colosseo, 1, 00184 Roma', 41.8902, 12.4922]
  ], 'eingereicht');

  const bew = (ort, uid, sterne, text, besucht = '') => db.prepare('INSERT INTO bewertungen (ort_id, nutzer_id, sterne, text, besucht_am) VALUES (?, ?, ?, ?, ?)').run(ort, uid, sterne, text, besucht);
  bew(lissabon[0], mehmet, 4, 'Schön, aber sehr voll. Am Wasser entlang zum Turm spazieren lohnt sich.', 'Juni 2026');
  bew(lissabon[0], lena, 5, 'Toller Ort für Fotos bei Sonnenuntergang!');
  bew(lissabon[2], mehmet, 5, 'Die besten Pastéis der Stadt, ohne Diskussion.', 'Juni 2026');
  bew(lissabon[2], lena, 5, 'Lange Schlange, aber es geht schnell. Unbedingt probieren!');
  bew(lissabon[5], lena, 3, 'Schöne Einrichtung, aber der Kaffee ist für den Preis nur okay.');
  bew(istanbul[0], anna, 5, 'Atemberaubend. Ich war zwei Stunden drin und hätte bleiben können.', 'September 2026');
  bew(istanbul[2], anna, 5, 'Für ein paar Lira die schönste Aussicht der Stadt.');
  bew(istanbul[3], lena, 4, 'Sehr lecker, aber man muss oft lange anstehen.');
  console.log('Beispieldaten angelegt. Logins (Passwort jeweils "reisen123"):');
  console.log('  admin@fernweh.test (Admin), anna@fernweh.test, mehmet@fernweh.test, lena@fernweh.test');
  return { admin };
}

if (require.main === module) befuellen(oeffneDb());
module.exports = { befuellen };
