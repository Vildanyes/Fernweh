'use strict';
// Verwendung: node src/cli.js admin <email>   → macht ein Konto zum Admin
const { oeffneDb } = require('./db');

const [befehl, email] = process.argv.slice(2);
if (befehl !== 'admin' || !email) {
  console.log('Verwendung: npm run admin -- <email>');
  process.exit(1);
}
const db = oeffneDb();
const info = db.prepare("UPDATE nutzer SET rolle = 'admin' WHERE email = ?").run(email.toLowerCase());
console.log(info.changes ? `${email} ist jetzt Admin.` : `Kein Konto mit ${email} gefunden.`);
