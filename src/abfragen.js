'use strict';
// Gemeinsame Datenbank-Abfragen, inkl. Sichtbarkeitsregeln.
//
// Ein Reiseheft ist sichtbar, wenn
//  - der Betrachter der Autor ist oder Admin ist, oder
//  - es freigegeben + öffentlich ist, oder
//  - es freigegeben + "bestimmte Personen" ist und der Betrachter eingeladen wurde.

function sichtbarSql(alias = 'h') {
  return `(${alias}.nutzer_id = @uid OR @admin = 1 OR (${alias}.status = 'freigegeben' AND (${alias}.sichtbarkeit = 'oeffentlich' OR (${alias}.sichtbarkeit = 'personen' AND EXISTS (SELECT 1 FROM heft_freigaben f WHERE f.heft_id = ${alias}.id AND f.nutzer_id = @uid)))))`;
}

// Nur öffentlich freigegebene Inhalte (für Karte, Ortsseiten, Startseite)
const OEFFENTLICH = `(h.status = 'freigegeben' AND h.sichtbarkeit = 'oeffentlich')`;

function betrachter(req) {
  const n = req.nutzer;
  return { uid: n ? n.id : -1, admin: n && n.rolle === 'admin' ? 1 : 0 };
}

function erstelleAbfragen(db) {
  const q = {};

  q.heftSichtbar = (id, b) => db.prepare(`
    SELECT h.*, n.name AS autor, n.id AS autor_id
    FROM hefte h JOIN nutzer n ON n.id = h.nutzer_id
    WHERE h.id = @id AND ${sichtbarSql()}`).get({ id, ...b });

  q.heftRoh = (id) => db.prepare('SELECT * FROM hefte WHERE id = ?').get(id);

  q.orteVonHeft = (heftId) => db.prepare(`
    SELECT o.*,
      (SELECT ROUND(AVG(sterne), 1) FROM bewertungen b WHERE b.ort_id = o.id) AS schnitt,
      (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) AS anzahl
    FROM orte o WHERE o.heft_id = ? ORDER BY o.reihenfolge, o.id`).all(heftId);

  q.fotosVonOrt = (ortId) => db.prepare('SELECT * FROM fotos WHERE ort_id = ? AND bewertung_id IS NULL ORDER BY id').all(ortId);
  q.fotosVonHeftOhneOrt = (heftId) => db.prepare('SELECT * FROM fotos WHERE heft_id = ? AND ort_id IS NULL AND bewertung_id IS NULL ORDER BY id').all(heftId);

  q.titelbild = (heft) => {
    if (heft.titelbild_id) {
      const f = db.prepare('SELECT * FROM fotos WHERE id = ? AND heft_id = ?').get(heft.titelbild_id, heft.id);
      if (f) return f;
    }
    return db.prepare('SELECT * FROM fotos WHERE heft_id = ? AND bewertung_id IS NULL ORDER BY ort_id IS NOT NULL, id LIMIT 1').get(heft.id) || null;
  };

  q.ortSichtbar = (id, b) => db.prepare(`
    SELECT o.*, h.titel AS heft_titel, h.stadt, h.land, h.stadt_slug, h.nutzer_id AS autor_id, h.status, h.sichtbarkeit, n.name AS autor,
      (SELECT ROUND(AVG(sterne), 1) FROM bewertungen b WHERE b.ort_id = o.id) AS schnitt,
      (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) AS anzahl
    FROM orte o JOIN hefte h ON h.id = o.heft_id JOIN nutzer n ON n.id = h.nutzer_id
    WHERE o.id = @id AND ${sichtbarSql()}`).get({ id, ...b });

  q.bewertungenVonOrt = (ortId) => {
    const liste = db.prepare(`
      SELECT b.*, n.name AS autor FROM bewertungen b JOIN nutzer n ON n.id = b.nutzer_id
      WHERE b.ort_id = ? ORDER BY b.erstellt DESC, b.id DESC`).all(ortId);
    const fotos = db.prepare('SELECT * FROM fotos WHERE bewertung_id = ?');
    return liste.map((b) => ({ ...b, fotos: fotos.all(b.id) }));
  };

  q.verteilung = (ortId) => {
    const zeilen = db.prepare('SELECT sterne, COUNT(*) AS n FROM bewertungen WHERE ort_id = ? GROUP BY sterne').all(ortId);
    const v = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    zeilen.forEach((z) => { v[z.sterne] = z.n; });
    return v;
  };

  // Alle öffentlichen Orte mit Koordinaten für die Weltkarte
  q.kartenOrte = (stadtSlug) => db.prepare(`
    SELECT o.id, o.name, o.kategorie, o.lat, o.lng, h.stadt, h.land, h.stadt_slug,
      (SELECT ROUND(AVG(sterne), 1) FROM bewertungen b WHERE b.ort_id = o.id) AS schnitt,
      (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) AS anzahl,
      (SELECT datei FROM fotos f WHERE f.ort_id = o.id AND f.bewertung_id IS NULL ORDER BY f.id LIMIT 1) AS foto
    FROM orte o JOIN hefte h ON h.id = o.heft_id
    WHERE ${OEFFENTLICH} AND o.lat IS NOT NULL AND o.lng IS NOT NULL
      ${stadtSlug ? 'AND h.stadt_slug = @slug' : ''}`).all(stadtSlug ? { slug: stadtSlug } : {});

  q.staedte = (limit = 100) => db.prepare(`
    SELECT h.stadt_slug AS slug, MAX(h.stadt) AS stadt, MAX(h.land) AS land,
      COUNT(DISTINCT h.id) AS hefte, COUNT(o.id) AS orte,
      AVG(o.lat) AS lat, AVG(o.lng) AS lng
    FROM hefte h LEFT JOIN orte o ON o.heft_id = h.id
    WHERE ${OEFFENTLICH}
    GROUP BY h.stadt_slug ORDER BY hefte DESC, orte DESC, stadt LIMIT ?`).all(limit);

  q.neuesteHefte = (limit = 6) => db.prepare(`
    SELECT h.*, n.name AS autor, (SELECT COUNT(*) FROM orte o WHERE o.heft_id = h.id) AS orte_anzahl
    FROM hefte h JOIN nutzer n ON n.id = h.nutzer_id
    WHERE ${OEFFENTLICH} ORDER BY h.freigegeben_am DESC, h.id DESC LIMIT ?`).all(limit);

  q.hefteVonStadt = (slug) => db.prepare(`
    SELECT h.*, n.name AS autor, (SELECT COUNT(*) FROM orte o WHERE o.heft_id = h.id) AS orte_anzahl
    FROM hefte h JOIN nutzer n ON n.id = h.nutzer_id
    WHERE ${OEFFENTLICH} AND h.stadt_slug = ? ORDER BY h.freigegeben_am DESC, h.id DESC`).all(slug);

  q.orteVonStadt = (slug) => db.prepare(`
    SELECT o.*, n.name AS autor, h.titel AS heft_titel,
      (SELECT ROUND(AVG(sterne), 1) FROM bewertungen b WHERE b.ort_id = o.id) AS schnitt,
      (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) AS anzahl,
      (SELECT datei FROM fotos f WHERE f.ort_id = o.id AND f.bewertung_id IS NULL ORDER BY f.id LIMIT 1) AS foto
    FROM orte o JOIN hefte h ON h.id = o.heft_id JOIN nutzer n ON n.id = h.nutzer_id
    WHERE ${OEFFENTLICH} AND h.stadt_slug = ?
    ORDER BY (SELECT AVG(sterne) FROM bewertungen b WHERE b.ort_id = o.id) IS NULL,
             (SELECT AVG(sterne) FROM bewertungen b WHERE b.ort_id = o.id) DESC,
             (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) DESC, o.name`).all(slug);

  q.suche = (begriff) => {
    const like = `%${begriff.replace(/[%_]/g, '')}%`;
    const staedte = db.prepare(`
      SELECT h.stadt_slug AS slug, MAX(h.stadt) AS stadt, MAX(h.land) AS land, COUNT(DISTINCT h.id) AS hefte
      FROM hefte h WHERE ${OEFFENTLICH} AND (h.stadt LIKE @like OR h.land LIKE @like)
      GROUP BY h.stadt_slug ORDER BY hefte DESC LIMIT 20`).all({ like });
    const orte = db.prepare(`
      SELECT o.id, o.name, o.kategorie, o.text, h.stadt, h.land,
        (SELECT ROUND(AVG(sterne), 1) FROM bewertungen b WHERE b.ort_id = o.id) AS schnitt,
        (SELECT COUNT(*) FROM bewertungen b WHERE b.ort_id = o.id) AS anzahl
      FROM orte o JOIN hefte h ON h.id = o.heft_id
      WHERE ${OEFFENTLICH} AND (o.name LIKE @like OR o.adresse LIKE @like OR o.text LIKE @like)
      ORDER BY o.name LIMIT 40`).all({ like });
    const hefte = db.prepare(`
      SELECT h.id, h.titel, h.stadt, h.land, n.name AS autor FROM hefte h JOIN nutzer n ON n.id = h.nutzer_id
      WHERE ${OEFFENTLICH} AND (h.titel LIKE @like OR h.einleitung LIKE @like)
      ORDER BY h.freigegeben_am DESC LIMIT 20`).all({ like });
    return { staedte, orte, hefte };
  };

  return q;
}

module.exports = { erstelleAbfragen, betrachter, sichtbarSql };
