// Anmelden, Registrieren, Passwort, Meine Reisehefte, Profil
import { sb, html, daten, fehlertext, mehrzahl, kuerze, datum, sterne, bildUrl, platzhalterBild, STATUS, SICHTBARKEIT } from '../lib.js';
import { zustand, melde, gehe, zeigeMeldungJetzt, profilLaden } from '../app.js';

const ruecksprung = () => location.href.split('#')[0];

function nachAnmeldung() {
  const ziel = sessionStorage.getItem('fernweh-zurueck');
  sessionStorage.removeItem('fernweh-zurueck');
  if (ziel && ziel.startsWith('/') && !ziel.startsWith('/anmelden')) return ziel;
  return zustand.profil && zustand.profil.rolle === 'admin' ? '/admin' : '/meine-hefte';
}

function seitenRahmen(modus, inhalt) {
  const anmelden = modus === 'anmelden';
  return html`<section class="breite abschnitt reihe" style="gap:48px;align-items:center">
    <div style="flex:1 1 380px">
      <p class="dachzeile">${anmelden ? 'Schön, dass du da bist!' : 'Willkommen an Bord!'}</p>
      <h1>${anmelden ? 'Pack deinen Koffer.' : 'Werde Teil von Fernweh.'}</h1>
      <p class="leise" style="margin-top:16px;font-size:20px;max-width:460px">${anmelden
        ? 'Melde dich an, um Reisehefte zu schreiben und Orte zu bewerten. Admins gelangen nach der Anmeldung in den Admin-Bereich.'
        : 'Mit einem Konto kannst du eigene Reisehefte schreiben, Orte auf der Karte markieren und die Tipps anderer mit Sternen bewerten.'}</p>
    </div>
    <div class="papier innen" style="flex:1 1 400px;max-width:500px">${inhalt}</div></section>`;
}

export async function anmelden({ params: [modus] }) {
  if (zustand.nutzer) { gehe(nachAnmeldung()); return { html: '' }; }
  const reg = modus === 'registrieren';
  return {
    titel: reg ? 'Registrieren' : 'Anmelden',
    html: seitenRahmen(modus, html`
      <div class="tabs" role="tablist"><a class="tab" href="#/anmelden" aria-selected="${!reg}">Anmelden</a><a class="tab" href="#/registrieren" aria-selected="${reg}">Registrieren</a></div>
      <div data-fehler aria-live="assertive"></div>
      <form class="stapel" data-konto-formular>
        ${reg ? html`<label class="feld">Name <span class="hilfe">So erscheinst du bei deinen Reiseheften und Bewertungen.</span><input type="text" name="name" required minlength="2" maxlength="40" autocomplete="nickname"></label>` : ''}
        <label class="feld">E-Mail-Adresse<input type="email" name="email" required autocomplete="email"></label>
        <label class="feld">Passwort${reg ? html` <span class="hilfe">mindestens 8 Zeichen</span>` : ''}<input type="password" name="passwort" required minlength="${reg ? 8 : 1}" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
        ${reg ? html`<label class="checkbox"><input type="checkbox" name="datenschutz" required>Ich habe die <a href="#/datenschutz" target="_blank">Datenschutzerklärung</a> gelesen und bin einverstanden.</label>`
          : html`<p class="klein"><a href="#/passwort-vergessen">Passwort vergessen?</a></p>`}
        <button class="knopf dunkel" type="submit">${reg ? 'Konto erstellen' : 'Anmelden'}</button>
      </form>`),
    danach: (app) => {
      const form = app.querySelector('[data-konto-formular]');
      const fehler = app.querySelector('[data-fehler]');
      const zeige = (t, typ = 'fehler') => { fehler.innerHTML = html`<div class="meldung ${typ}" role="alert" style="margin-bottom:16px">${t}</div>`.s; };
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = form.email.value.trim().toLowerCase();
        const passwort = form.passwort.value;
        const knopf = form.querySelector('button[type=submit]');
        if (reg) {
          const name = form.name.value.trim();
          if (name.length < 2) return zeige('Bitte gib einen Namen mit mindestens 2 Zeichen an.');
          if (passwort.length < 8) return zeige('Das Passwort muss mindestens 8 Zeichen lang sein.');
          if (!form.datenschutz.checked) return zeige('Bitte akzeptiere die Datenschutzerklärung.');
          knopf.disabled = true;
          const { data, error } = await sb.auth.signUp({ email, password: passwort, options: { data: { name }, emailRedirectTo: ruecksprung() } });
          knopf.disabled = false;
          if (error) return zeige(fehlertext(error));
          if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return zeige('Mit dieser E-Mail-Adresse gibt es schon ein Konto.');
          if (!data.session) {
            form.replaceWith(Object.assign(document.createElement('div'), { innerHTML: html`<div class="meldung erfolg">Fast geschafft! Wir haben dir eine E-Mail an ${email} geschickt. Klicke auf den Link darin, um dein Konto zu bestätigen.</div>`.s }));
            return;
          }
          zustand.nutzer = data.session.user; await profilLaden();
          melde('erfolg', `Willkommen bei Fernweh, ${name}!`);
          gehe(nachAnmeldung());
        } else {
          knopf.disabled = true;
          const { data, error } = await sb.auth.signInWithPassword({ email, password: passwort });
          knopf.disabled = false;
          if (error) return zeige(fehlertext(error));
          zustand.nutzer = data.user; await profilLaden();
          gehe(nachAnmeldung());
        }
      });
    }
  };
}

export async function passwortVergessen() {
  return {
    titel: 'Passwort vergessen',
    html: html`<section class="schmal abschnitt"><h1>Passwort vergessen?</h1>
      <p class="leise" style="margin:12px 0 24px">Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegen kannst.</p>
      <form class="papier innen stapel" data-vergessen><label class="feld">E-Mail-Adresse<input type="email" name="email" required autocomplete="email"></label>
      <button class="knopf dunkel" type="submit" style="align-self:flex-start">Link anfordern</button></form></section>`,
    danach: (app) => {
      const form = app.querySelector('[data-vergessen]');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const { error } = await sb.auth.resetPasswordForEmail(form.email.value.trim(), { redirectTo: ruecksprung() });
        if (error) return zeigeMeldungJetzt('fehler', fehlertext(error));
        form.innerHTML = html`<p class="meldung erfolg">Wenn es ein Konto mit dieser Adresse gibt, ist die E-Mail unterwegs. Schau auch im Spam-Ordner nach.</p>`.s;
      });
    }
  };
}

export async function passwortNeu() {
  return {
    titel: 'Neues Passwort',
    html: html`<section class="schmal abschnitt"><h1>Neues Passwort festlegen</h1>
      <form class="papier innen stapel" style="margin-top:24px" data-neu><label class="feld">Neues Passwort <span class="hilfe">mindestens 8 Zeichen</span><input type="password" name="passwort" required minlength="8" autocomplete="new-password"></label>
      <button class="knopf dunkel" type="submit" style="align-self:flex-start">Speichern</button></form></section>`,
    danach: (app) => {
      const form = app.querySelector('[data-neu]');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (form.passwort.value.length < 8) return zeigeMeldungJetzt('fehler', 'Das Passwort muss mindestens 8 Zeichen lang sein.');
        const { error } = await sb.auth.updateUser({ password: form.passwort.value });
        if (error) return zeigeMeldungJetzt('fehler', fehlertext(error));
        melde('erfolg', 'Dein neues Passwort ist gespeichert.');
        gehe('/meine-hefte');
      });
    }
  };
}

export async function meineHefte() {
  const uid = zustand.nutzer.id;
  const [hefte, freigaben, bewertungen] = await Promise.all([
    sb.from('hefte_liste').select('*').eq('nutzer_id', uid).order('aktualisiert', { ascending: false }).then(daten),
    sb.from('heft_freigaben').select('heft_id').eq('nutzer_id', uid).then(daten),
    sb.from('bewertungen_liste').select('*').eq('nutzer_id', uid).order('aktualisiert', { ascending: false }).limit(20).then(daten)
  ]);
  const geteilt = freigaben.length
    ? await sb.from('hefte_liste').select('id,titel,stadt,autor').in('id', freigaben.map((f) => f.heft_id)).eq('status', 'freigegeben').then(daten) : [];
  return {
    titel: 'Meine Reisehefte',
    html: html`<section class="breite abschnitt">
      <div class="reihe" style="justify-content:space-between;align-items:flex-end">
        <div><p class="dachzeile">Hallo, ${zustand.profil.name}!</p><h1>Meine Reisehefte</h1></div>
        <a class="knopf dunkel" href="#/heft/neu">+ Neues Reiseheft</a></div>
      ${hefte.length ? html`<div class="raster" style="margin-top:32px">${hefte.map((h) => {
        const st = STATUS[h.status];
        return html`<div class="papier kachel">
          <a class="kachel-bild" href="#/heft/${h.id}">${h.bild ? html`<img src="${bildUrl(h.bild)}" alt="">` : platzhalterBild(h.stadt)}</a>
          <div class="kachel-text">
            <span class="reihe" style="gap:8px"><span class="etikett" style="background:${st.farbe}">${st.label}</span><span class="etikett">${SICHTBARKEIT[h.sichtbarkeit].label}</span></span>
            <a class="kachel-titel" href="#/heft/${h.id}" style="text-decoration:none">${h.titel}</a>
            <span class="leise klein">${h.stadt}, ${h.land} · ${mehrzahl(h.orte_anzahl, 'Ort', 'Orte')} · ${mehrzahl(h.bewertungen_anzahl, 'Bewertung', 'Bewertungen')}</span>
            ${h.admin_notiz && (h.status === 'aenderung' || h.status === 'abgelehnt') ? html`<span class="klein" style="background:#FBE7A8;padding:8px 10px;border-radius:10px"><strong>Admin:</strong> ${h.admin_notiz}</span>` : ''}
            <span class="reihe" style="margin-top:8px"><a class="knopf klein" href="#/heft/${h.id}/bearbeiten">Bearbeiten</a><a class="knopf klein" href="#/heft/${h.id}">Ansehen</a></span>
          </div></div>`;
      })}</div>` : html`<div class="gestrichelt" style="margin-top:32px"><h2 style="font-size:28px">Noch kein Reiseheft</h2>
        <p class="leise" style="margin:10px 0 18px">Wo warst du zuletzt? Schreib darüber – ein Ort oder ein Absatz reicht für den Anfang.</p><a class="knopf dunkel" href="#/heft/neu">Erstes Reiseheft schreiben</a></div>`}
      ${geteilt.length ? html`<h2 style="margin:56px 0 18px">Mit mir geteilt</h2><ul class="stapel" style="list-style:none;padding:0;margin:0">${geteilt.map((h) => html`
        <li><a href="#/heft/${h.id}" style="font-weight:800;font-size:20px">${h.titel}</a> <span class="leise">· ${h.stadt} · von ${h.autor}</span></li>`)}</ul>` : ''}
      ${bewertungen.length ? html`<h2 style="margin:56px 0 18px">Meine Bewertungen</h2><div class="papier innen">${bewertungen.map((b) => html`
        <div class="bewertung"><span class="reihe" style="justify-content:space-between"><a href="#/ort/${b.ort_id}" style="font-weight:800">${b.ort_name}</a><span class="leise klein">${b.stadt} · ${datum(b.aktualisiert)}</span></span>
        ${sterne(b.sterne)}${b.text ? html`<p class="leise">${kuerze(b.text, 200)}</p>` : ''}</div>`)}</div>` : ''}
    </section>`
  };
}

export async function profil() {
  const p = zustand.profil;
  return {
    titel: 'Mein Profil',
    html: html`<section class="schmal abschnitt"><h1>Mein Profil</h1>
      <p class="leise" style="margin:10px 0 26px">Angemeldet als ${zustand.nutzer.email}${p.rolle === 'admin' ? ' · Admin' : ''} · <a href="#/nutzer/${p.id}">Öffentliches Profil ansehen</a></p>
      <form class="papier innen stapel" data-profil>
        <label class="feld">Name<input type="text" name="name" value="${p.name}" required minlength="2" maxlength="40"></label>
        <label class="feld">Über mich <span class="hilfe">optional, erscheint auf deinem öffentlichen Profil</span><textarea name="ueber_mich" rows="4" maxlength="600">${p.ueber_mich}</textarea></label>
        <h2 style="font-size:24px;margin-top:10px">Passwort ändern</h2>
        <label class="feld">Neues Passwort <span class="hilfe">leer lassen, um es nicht zu ändern</span><input type="password" name="passwort" minlength="8" autocomplete="new-password"></label>
        <button class="knopf dunkel" type="submit" style="align-self:flex-start">Speichern</button>
      </form></section>`,
    danach: (app) => {
      const form = app.querySelector('[data-profil]');
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = form.name.value.trim();
        if (name.length < 2) return zeigeMeldungJetzt('fehler', 'Bitte gib einen Namen mit mindestens 2 Zeichen an.');
        const { error } = await sb.from('profile').update({ name, ueber_mich: form.ueber_mich.value.trim().slice(0, 600) }).eq('id', p.id);
        if (error) return zeigeMeldungJetzt('fehler', fehlertext(error));
        if (form.passwort.value) {
          if (form.passwort.value.length < 8) return zeigeMeldungJetzt('fehler', 'Das neue Passwort muss mindestens 8 Zeichen lang sein.');
          const r = await sb.auth.updateUser({ password: form.passwort.value });
          if (r.error) return zeigeMeldungJetzt('fehler', fehlertext(r.error));
        }
        await profilLaden();
        melde('erfolg', 'Dein Profil wurde gespeichert.');
        gehe('/profil');
      });
    }
  };
}
