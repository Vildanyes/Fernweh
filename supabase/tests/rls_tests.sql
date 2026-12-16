-- Tests der Zugriffsregeln (RLS). Läuft in einer Transaktion und ändert nichts dauerhaft.
-- Lokal: psql -d fernweh -f 00_supabase_nachbau.sql, dann ../01_schema.sql, ../02_storage.sql, dann diese Datei.
\set ON_ERROR_STOP 1
\set QUIET 1
begin;
insert into auth.users (id, email, raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','admin@t.de','{"name":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000b','anna@t.de','{"name":"Anna"}'),
 ('00000000-0000-0000-0000-00000000000c','ben@t.de','{"name":"Ben"}'),
 ('00000000-0000-0000-0000-00000000000d','cem@t.de','{}');
update profile set rolle='admin' where id='00000000-0000-0000-0000-00000000000a';
create function pg_temp.als(u text) returns void language plpgsql as $$ begin
  perform set_config('request.jwt.claims', case when u is null then '' else json_build_object('sub', u, 'role','authenticated')::text end, true);
  execute case when u is null then 'set local role anon' else 'set local role authenticated' end; end $$;
create function pg_temp.pruefe(ok boolean, msg text) returns void language plpgsql as $$ begin
  if not ok then raise exception 'FEHLGESCHLAGEN: %', msg; end if; raise notice 'ok: %', msg; end $$;
select pg_temp.pruefe((select name from profile where id='00000000-0000-0000-0000-00000000000d')='cem', 'Profil aus E-Mail');

-- Anna schreibt öffentliches Heft, versucht es selbst freizugeben
select pg_temp.als('00000000-0000-0000-0000-00000000000b');
insert into hefte (titel, stadt, land, einleitung, sichtbarkeit, status, nutzer_id) values ('Wien', 'Wien', 'Österreich', 'Text', 'oeffentlich', 'freigegeben', '00000000-0000-0000-0000-00000000000c');
select pg_temp.pruefe((select status||nutzer_id::text from hefte where titel='Wien') = 'eingereicht00000000-0000-0000-0000-00000000000b', 'Status erzwungen eingereicht, Autor = ich');
insert into orte (heft_id, name, kategorie, lat, lng) select id, 'Café Central', 'cafe', 48.21, 16.36 from hefte where titel='Wien';
insert into fotos (heft_id, pfad) select id, '00000000-0000-0000-0000-00000000000b/a.jpg' from hefte where titel='Wien';
update hefte set titelbild_id = (select id from fotos limit 1) where titel='Wien';
select pg_temp.pruefe((select titelbild_id is not null from hefte where titel='Wien'), 'Titelbild gesetzt');
-- privat
insert into hefte (titel, stadt, land, sichtbarkeit, status) values ('Privat', 'Graz', 'Österreich', 'privat', 'eingereicht');
select pg_temp.pruefe((select status from hefte where titel='Privat')='freigegeben', 'Privat ohne Prüfung');
-- Foto in fremdem Ordner verboten
do $$ begin
  insert into fotos (heft_id, pfad) select id, '00000000-0000-0000-0000-00000000000c/x.jpg' from hefte where titel='Wien';
  raise exception 'FEHLGESCHLAGEN: fremder Ordner erlaubt';
exception when insufficient_privilege then raise notice 'ok: fremder Foto-Ordner verboten'; end $$;

-- Gast sieht nichts
select pg_temp.als(null);
select pg_temp.pruefe((select count(*) from hefte)=0 and (select count(*) from orte)=0 and (select count(*) from orte_liste)=0, 'Gast sieht nichts vor Freigabe');
-- Ben (normaler Nutzer) kann nicht freigeben
select pg_temp.als('00000000-0000-0000-0000-00000000000c');
update hefte set status='freigegeben' where titel='Wien';
select pg_temp.pruefe(true, 'Ben-Update ohne Wirkung (RLS)');
-- Ben kann sich nicht zum Admin machen
update profile set rolle='admin' where id='00000000-0000-0000-0000-00000000000c';
reset role;
select pg_temp.pruefe((select rolle from profile where id='00000000-0000-0000-0000-00000000000c')='nutzer', 'Rolle nicht selbst änderbar');
select pg_temp.pruefe((select status from hefte where titel='Wien')='eingereicht', 'Ben konnte nicht freigeben');

-- Admin gibt frei, versucht Text zu ändern
select pg_temp.als('00000000-0000-0000-0000-00000000000a');
select pg_temp.pruefe((select count(*) from hefte where titel='Wien')=1, 'Admin sieht eingereichtes Heft');
select pg_temp.pruefe((select count(*) from hefte where titel='Privat')=1, 'Admin sieht alles');
update hefte set status='freigegeben', admin_notiz='Super', titel='GEHACKT' where titel='Wien';
reset role;
select pg_temp.pruefe((select titel||status||admin_notiz from hefte where stadt='Wien')='WienfreigegebenSuper', 'Admin ändert nur Status/Notiz');

-- Gast sieht jetzt
select pg_temp.als(null);
select pg_temp.pruefe((select count(*) from orte_liste)=1 and (select count(*) from staedte)=1 and (select count(*) from hefte where titel='Privat')=0, 'Gast sieht freigegebenes, nicht privates');
select pg_temp.pruefe((select bild from hefte_liste)='00000000-0000-0000-0000-00000000000b/a.jpg', 'Titelbild in Liste');

-- Bewertungen
select pg_temp.als('00000000-0000-0000-0000-00000000000c');
insert into bewertungen (ort_id, sterne, text) select id, 4, 'gut' from orte;
select pg_temp.als('00000000-0000-0000-0000-00000000000d');
insert into bewertungen (ort_id, sterne) select id, 5 from orte;
select pg_temp.pruefe((select schnitt::text||'/'||anzahl from orte_liste)='4.5/2', 'Schnitt 4,5 aus 2');
do $$ begin insert into bewertungen (ort_id, sterne) select id, 3 from orte; raise exception 'FEHLGESCHLAGEN: doppelt';
exception when unique_violation then raise notice 'ok: nur eine Bewertung pro Person'; end $$;
select pg_temp.als('00000000-0000-0000-0000-00000000000b');
do $$ begin insert into bewertungen (ort_id, sterne) select id, 5 from orte; raise exception 'FEHLGESCHLAGEN: eigener Ort bewertet';
exception when insufficient_privilege then raise notice 'ok: eigenen Ort nicht bewertbar'; end $$;
-- Anna ändert den Text → erneut prüfen; Bewertungen bleiben
update hefte set einleitung='Neuer Text' where titel='Wien';
select pg_temp.pruefe((select status from hefte where titel='Wien')='eingereicht', 'Textänderung → erneute Prüfung');
reset role;
update hefte set status='freigegeben' where titel='Wien';
select pg_temp.als('00000000-0000-0000-0000-00000000000b');
insert into orte (heft_id, name) select id, 'Prater' from hefte where titel='Wien';
select pg_temp.pruefe((select status from hefte where titel='Wien')='eingereicht', 'Neuer Ort → erneute Prüfung');
select pg_temp.pruefe((select count(*) from bewertungen)=2, 'Bewertungen bleiben');
-- Ben kann Annas Heft nicht ändern/löschen
select pg_temp.als('00000000-0000-0000-0000-00000000000c');
delete from hefte; delete from orte; update orte set name='x';
reset role;
select pg_temp.pruefe((select count(*) from hefte)=2 and (select count(*) from orte where name='x')=0, 'Fremde können nichts löschen/ändern');

-- Teilen mit bestimmten Personen
select pg_temp.als('00000000-0000-0000-0000-00000000000b');
insert into hefte (titel, stadt, land, sichtbarkeit, status) values ('Geteilt', 'Linz', 'Österreich', 'personen', 'eingereicht');
select pg_temp.pruefe((select string_agg(coalesce(id::text,'-'), ',') from nutzer_finden(array['ben@t.de','Cem','gibts@nicht.de'])) = '00000000-0000-0000-0000-00000000000c,00000000-0000-0000-0000-00000000000d,-', 'Personen finden per E-Mail und Name');
insert into heft_freigaben (heft_id, nutzer_id) select id, '00000000-0000-0000-0000-00000000000c' from hefte where titel='Geteilt';
select pg_temp.pruefe((select count(*) from freigaben_von((select id from hefte where titel='Geteilt')))=1, 'Freigaben lesbar für Autorin');
reset role; update hefte set status='freigegeben' where titel='Geteilt';
select pg_temp.als('00000000-0000-0000-0000-00000000000c');
select pg_temp.pruefe((select count(*) from hefte where titel='Geteilt')=1, 'Eingeladener sieht geteiltes Heft');
select pg_temp.pruefe((select count(*) from freigaben_von((select id from hefte where titel='Geteilt')))=0, 'Fremde sehen keine E-Mails');
select pg_temp.pruefe((select count(*) from admin_nutzerliste())=0, 'Nutzerliste nur für Admin');
select pg_temp.als('00000000-0000-0000-0000-00000000000d');
select pg_temp.pruefe((select count(*) from hefte where titel='Geteilt')=0, 'Nicht-Eingeladene sehen es nicht');
select pg_temp.pruefe((select count(*) from staedte where slug='linz')=0, 'Geteiltes Heft nicht in Städten');
select pg_temp.als('00000000-0000-0000-0000-00000000000a');
select pg_temp.pruefe((select count(*) from admin_nutzerliste())=4, 'Admin sieht Nutzerliste');
-- Storage
select pg_temp.als('00000000-0000-0000-0000-00000000000c');
insert into storage.objects (bucket_id, name) values ('fotos', '00000000-0000-0000-0000-00000000000c/b.jpg');
do $$ begin insert into storage.objects (bucket_id, name) values ('fotos', '00000000-0000-0000-0000-00000000000b/hack.jpg'); raise exception 'FEHLGESCHLAGEN storage';
exception when insufficient_privilege then raise notice 'ok: Storage nur eigener Ordner'; end $$;
-- Admin löscht Bewertung
select pg_temp.als('00000000-0000-0000-0000-00000000000a');
delete from bewertungen where sterne = 4;
reset role;
select pg_temp.pruefe((select count(*) from bewertungen)=1, 'Admin kann Bewertung löschen');
rollback;
