-- =====================================================================
-- Fernweh – Datenbank für Supabase
-- Im Supabase-Dashboard: SQL Editor → New query → alles einfügen → Run
-- Danach 02_storage.sql ausführen. (Kann gefahrlos erneut ausgeführt werden.)
-- =====================================================================

-- ---------- Hilfsfunktionen ----------
create or replace function public.slugify(t text) returns text
language sql immutable as $$
  select coalesce(nullif(trim(both '-' from regexp_replace(
    translate(
      replace(replace(replace(replace(lower(coalesce(t, '')), 'ä', 'ae'), 'ö', 'oe'), 'ü', 'ue'), 'ß', 'ss'),
      'çğışéèêáàâãíóôõúñ', 'cgiseeeaaaaioooun'),
    '[^a-z0-9]+', '-', 'g')), ''), 'ort');
$$;

-- Läuft die Anfrage über die API (angemeldet/anonym) oder als Admin im SQL Editor?
create or replace function public.ist_api_anfrage() returns boolean
language sql stable as $$ select current_user in ('authenticated', 'anon') $$;

-- ---------- Profile (zu jedem Supabase-Login) ----------
create table if not exists public.profile (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  ueber_mich text not null default '' check (char_length(ueber_mich) <= 600),
  rolle text not null default 'nutzer' check (rolle in ('nutzer', 'admin')),
  erstellt timestamptz not null default now()
);

create or replace function public.ist_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profile where id = auth.uid() and rolle = 'admin');
$$;

-- Neues Konto → Profil anlegen (Name aus den Registrierungsdaten)
create or replace function public.neues_profil() returns trigger
language plpgsql security definer set search_path = public as $$
declare n text := left(trim(coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1))), 40);
begin
  if char_length(n) < 2 then n := 'Reisende*r'; end if;
  insert into public.profile (id, name) values (new.id, n) on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists profil_anlegen on auth.users;
create trigger profil_anlegen after insert on auth.users for each row execute function public.neues_profil();

-- Rolle darf nur ein Admin ändern
create or replace function public.profil_schuetzen() returns trigger
language plpgsql as $$
begin
  if public.ist_api_anfrage() and not public.ist_admin() then
    new.rolle := old.rolle;
  end if;
  new.id := old.id;
  return new;
end $$;
drop trigger if exists profil_schuetzen on public.profile;
create trigger profil_schuetzen before update on public.profile for each row execute function public.profil_schuetzen();

-- ---------- Reisehefte ----------
create table if not exists public.hefte (
  id bigint generated always as identity primary key,
  nutzer_id uuid not null default auth.uid() references public.profile(id) on delete cascade,
  titel text not null check (char_length(titel) between 1 and 140),
  stadt text not null check (char_length(stadt) between 1 and 80),
  land text not null check (char_length(land) between 1 and 80),
  stadt_slug text not null default '',
  reisezeit text not null default '' check (char_length(reisezeit) <= 60),
  einleitung text not null default '' check (char_length(einleitung) <= 12000),
  kultur text not null default '' check (char_length(kultur) <= 6000),
  geschichte text not null default '' check (char_length(geschichte) <= 6000),
  kueche text not null default '' check (char_length(kueche) <= 6000),
  titelbild_id bigint,
  sichtbarkeit text not null default 'oeffentlich' check (sichtbarkeit in ('oeffentlich', 'privat', 'personen')),
  status text not null default 'entwurf' check (status in ('entwurf', 'eingereicht', 'freigegeben', 'aenderung', 'abgelehnt')),
  admin_notiz text not null default '' check (char_length(admin_notiz) <= 2000),
  eingereicht_am timestamptz,
  freigegeben_am timestamptz,
  erstellt timestamptz not null default now(),
  aktualisiert timestamptz not null default now()
);
create index if not exists hefte_stadt_idx on public.hefte (stadt_slug);
create index if not exists hefte_status_idx on public.hefte (status);
create index if not exists hefte_nutzer_idx on public.hefte (nutzer_id);

create table if not exists public.heft_freigaben (
  heft_id bigint not null references public.hefte(id) on delete cascade,
  nutzer_id uuid not null references public.profile(id) on delete cascade,
  primary key (heft_id, nutzer_id)
);

create table if not exists public.orte (
  id bigint generated always as identity primary key,
  heft_id bigint not null references public.hefte(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  kategorie text not null default 'sehens' check (kategorie in ('sehens', 'museum', 'cafe', 'restaurant', 'unterkunft', 'natur', 'sonstiges')),
  text text not null default '' check (char_length(text) <= 6000),
  adresse text not null default '' check (char_length(adresse) <= 200),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  besucht_am text not null default '' check (char_length(besucht_am) <= 40),
  reihenfolge int not null default 0
);
create index if not exists orte_heft_idx on public.orte (heft_id);

create table if not exists public.bewertungen (
  id bigint generated always as identity primary key,
  ort_id bigint not null references public.orte(id) on delete cascade,
  nutzer_id uuid not null default auth.uid() references public.profile(id) on delete cascade,
  sterne int not null check (sterne between 1 and 5),
  text text not null default '' check (char_length(text) <= 3000),
  besucht_am text not null default '' check (char_length(besucht_am) <= 40),
  erstellt timestamptz not null default now(),
  aktualisiert timestamptz not null default now(),
  unique (ort_id, nutzer_id)
);
create index if not exists bewertungen_ort_idx on public.bewertungen (ort_id);

-- Fotos liegen im Storage-Bucket "fotos"; hier steht nur der Pfad.
create table if not exists public.fotos (
  id bigint generated always as identity primary key,
  nutzer_id uuid not null default auth.uid() references public.profile(id) on delete cascade,
  heft_id bigint references public.hefte(id) on delete cascade,
  ort_id bigint references public.orte(id) on delete cascade,
  bewertung_id bigint references public.bewertungen(id) on delete cascade,
  pfad text not null,
  erstellt timestamptz not null default now(),
  check ((heft_id is not null and bewertung_id is null) or (heft_id is null and ort_id is null and bewertung_id is not null))
);
create index if not exists fotos_heft_idx on public.fotos (heft_id);
create index if not exists fotos_ort_idx on public.fotos (ort_id);
create index if not exists fotos_bew_idx on public.fotos (bewertung_id);

-- ---------- Regeln für Reisehefte (Prüfung durch Admins) ----------
create or replace function public.heft_vor_speichern() returns trigger
language plpgsql as $$
declare
  ist_eigentuemer boolean;
begin
  new.stadt_slug := public.slugify(new.stadt);
  new.aktualisiert := now();

  if not public.ist_api_anfrage() then
    -- SQL Editor / Dashboard: alles erlaubt
    if new.status = 'freigegeben' and new.freigegeben_am is null then new.freigegeben_am := now(); end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.nutzer_id := auth.uid();
    ist_eigentuemer := true;
  else
    new.nutzer_id := old.nutzer_id;
    ist_eigentuemer := old.nutzer_id = auth.uid();
  end if;

  if not ist_eigentuemer then
    -- Admin prüft fremdes Heft: nur Status und Kommentar ändern
    if not public.ist_admin() then raise exception 'Keine Berechtigung'; end if;
    new.titel := old.titel; new.stadt := old.stadt; new.land := old.land; new.stadt_slug := old.stadt_slug;
    new.reisezeit := old.reisezeit; new.einleitung := old.einleitung; new.kultur := old.kultur;
    new.geschichte := old.geschichte; new.kueche := old.kueche; new.sichtbarkeit := old.sichtbarkeit;
    new.titelbild_id := old.titelbild_id; new.erstellt := old.erstellt; new.eingereicht_am := old.eingereicht_am;
    if new.status = 'freigegeben' and old.status <> 'freigegeben' then new.freigegeben_am := now(); end if;
    return new;
  end if;

  -- Autor*in: Kommentar des Admin-Teams bleibt, Status nur 'entwurf' oder 'eingereicht'
  if tg_op = 'UPDATE' then
    new.admin_notiz := old.admin_notiz;
    new.erstellt := old.erstellt;
    new.freigegeben_am := old.freigegeben_am;
    new.eingereicht_am := old.eingereicht_am;
  else
    new.admin_notiz := '';
    new.erstellt := now();
    new.freigegeben_am := null;
    new.eingereicht_am := null;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    if new.status <> 'entwurf' then
      new.status := case when new.sichtbarkeit = 'privat' then 'freigegeben' else 'eingereicht' end;
    end if;
  elsif old.status = 'freigegeben' and (
      new.titel, new.stadt, new.land, new.reisezeit, new.einleitung, new.kultur, new.geschichte, new.kueche, new.sichtbarkeit
    ) is distinct from (
      old.titel, old.stadt, old.land, old.reisezeit, old.einleitung, old.kultur, old.geschichte, old.kueche, old.sichtbarkeit
    ) then
    -- Inhalt eines freigegebenen Hefts geändert → erneut prüfen (außer privat)
    new.status := case when new.sichtbarkeit = 'privat' then 'freigegeben' else 'eingereicht' end;
  end if;

  if new.status = 'eingereicht' and (tg_op = 'INSERT' or old.status <> 'eingereicht') then new.eingereicht_am := now(); end if;
  if new.status = 'freigegeben' and new.freigegeben_am is null then new.freigegeben_am := now(); end if;

  -- Titelbild muss zu diesem Heft gehören
  if new.titelbild_id is not null and not exists (
      select 1 from public.fotos f where f.id = new.titelbild_id and f.heft_id = new.id) then
    new.titelbild_id := null;
  end if;
  return new;
end $$;
drop trigger if exists heft_vor_speichern on public.hefte;
create trigger heft_vor_speichern before insert or update on public.hefte for each row execute function public.heft_vor_speichern();

-- Neue/geänderte Orte oder Fotos in einem freigegebenen Heft → erneut prüfen
create or replace function public.heft_erneut_pruefen() returns trigger
language plpgsql set search_path = public as $$
begin
  if public.ist_api_anfrage() and new.heft_id is not null then
    update public.hefte set status = 'eingereicht', eingereicht_am = now()
      where id = new.heft_id and status = 'freigegeben' and sichtbarkeit <> 'privat' and nutzer_id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists ort_geaendert on public.orte;
create trigger ort_geaendert after insert or update on public.orte for each row execute function public.heft_erneut_pruefen();
drop trigger if exists foto_neu on public.fotos;
create trigger foto_neu after insert on public.fotos for each row execute function public.heft_erneut_pruefen();

create or replace function public.bewertung_vor_speichern() returns trigger
language plpgsql as $$
begin
  if public.ist_api_anfrage() then
    if tg_op = 'INSERT' then new.nutzer_id := auth.uid(); new.erstellt := now();
    else new.nutzer_id := old.nutzer_id; new.ort_id := old.ort_id; new.erstellt := old.erstellt; end if;
  end if;
  new.aktualisiert := now();
  return new;
end $$;
drop trigger if exists bewertung_vor_speichern on public.bewertungen;
create trigger bewertung_vor_speichern before insert or update on public.bewertungen for each row execute function public.bewertung_vor_speichern();

-- ---------- Zugriffsregeln (Row Level Security) ----------
alter table public.profile enable row level security;
alter table public.hefte enable row level security;
alter table public.heft_freigaben enable row level security;
alter table public.orte enable row level security;
alter table public.fotos enable row level security;
alter table public.bewertungen enable row level security;

-- Sichtbarkeit eines Hefts (security definer, damit sich Regeln nicht gegenseitig aufrufen)
create or replace function public.heft_sichtbar(h_id bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.hefte h where h.id = h_id and (
      h.nutzer_id = auth.uid() or public.ist_admin() or
      (h.status = 'freigegeben' and (h.sichtbarkeit = 'oeffentlich' or
        (h.sichtbarkeit = 'personen' and exists (select 1 from public.heft_freigaben f where f.heft_id = h.id and f.nutzer_id = auth.uid()))))
    ));
$$;
create or replace function public.heft_gehoert_mir(h_id bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.hefte where id = h_id and nutzer_id = auth.uid());
$$;

drop policy if exists "Profile lesen" on public.profile;
create policy "Profile lesen" on public.profile for select using (true);
drop policy if exists "Eigenes Profil ändern" on public.profile;
create policy "Eigenes Profil ändern" on public.profile for update using (id = auth.uid() or public.ist_admin());

drop policy if exists "Hefte lesen" on public.hefte;
-- Direkt auf den Spalten, damit auch ein gerade angelegtes Heft zurückgegeben werden kann
create policy "Hefte lesen" on public.hefte for select using (
  nutzer_id = auth.uid() or public.ist_admin() or
  (status = 'freigegeben' and (sichtbarkeit = 'oeffentlich' or
    (sichtbarkeit = 'personen' and exists (select 1 from public.heft_freigaben f where f.heft_id = id and f.nutzer_id = auth.uid())))));
drop policy if exists "Hefte anlegen" on public.hefte;
create policy "Hefte anlegen" on public.hefte for insert to authenticated with check (nutzer_id = auth.uid());
drop policy if exists "Hefte ändern" on public.hefte;
create policy "Hefte ändern" on public.hefte for update to authenticated using (nutzer_id = auth.uid() or public.ist_admin());
drop policy if exists "Hefte löschen" on public.hefte;
create policy "Hefte löschen" on public.hefte for delete to authenticated using (nutzer_id = auth.uid() or public.ist_admin());

drop policy if exists "Freigaben lesen" on public.heft_freigaben;
create policy "Freigaben lesen" on public.heft_freigaben for select using (nutzer_id = auth.uid() or public.heft_gehoert_mir(heft_id) or public.ist_admin());
drop policy if exists "Freigaben verwalten" on public.heft_freigaben;
create policy "Freigaben verwalten" on public.heft_freigaben for all to authenticated using (public.heft_gehoert_mir(heft_id)) with check (public.heft_gehoert_mir(heft_id));

drop policy if exists "Orte lesen" on public.orte;
create policy "Orte lesen" on public.orte for select using (public.heft_sichtbar(heft_id));
drop policy if exists "Orte verwalten" on public.orte;
create policy "Orte verwalten" on public.orte for all to authenticated using (public.heft_gehoert_mir(heft_id)) with check (public.heft_gehoert_mir(heft_id));

drop policy if exists "Bewertungen lesen" on public.bewertungen;
create policy "Bewertungen lesen" on public.bewertungen for select using (
  exists (select 1 from public.orte o where o.id = ort_id and public.heft_sichtbar(o.heft_id)));
drop policy if exists "Bewertung schreiben" on public.bewertungen;
create policy "Bewertung schreiben" on public.bewertungen for insert to authenticated with check (
  nutzer_id = auth.uid() and exists (
    select 1 from public.orte o join public.hefte h on h.id = o.heft_id
    where o.id = ort_id and h.status = 'freigegeben' and h.nutzer_id <> auth.uid() and public.heft_sichtbar(h.id)));
drop policy if exists "Bewertung ändern" on public.bewertungen;
create policy "Bewertung ändern" on public.bewertungen for update to authenticated using (nutzer_id = auth.uid());
drop policy if exists "Bewertung löschen" on public.bewertungen;
create policy "Bewertung löschen" on public.bewertungen for delete to authenticated using (nutzer_id = auth.uid() or public.ist_admin());

drop policy if exists "Fotos lesen" on public.fotos;
create policy "Fotos lesen" on public.fotos for select using (
  (heft_id is not null and public.heft_sichtbar(heft_id)) or
  (bewertung_id is not null and exists (select 1 from public.bewertungen b where b.id = bewertung_id)));
drop policy if exists "Fotos hochladen" on public.fotos;
create policy "Fotos hochladen" on public.fotos for insert to authenticated with check (
  nutzer_id = auth.uid() and split_part(pfad, '/', 1) = auth.uid()::text and (
    (heft_id is not null and public.heft_gehoert_mir(heft_id) and
      (ort_id is null or exists (select 1 from public.orte o where o.id = ort_id and o.heft_id = fotos.heft_id))) or
    (bewertung_id is not null and exists (select 1 from public.bewertungen b where b.id = bewertung_id and b.nutzer_id = auth.uid()))));
drop policy if exists "Fotos löschen" on public.fotos;
create policy "Fotos löschen" on public.fotos for delete to authenticated using (nutzer_id = auth.uid() or public.ist_admin());

-- ---------- Ansichten für die Website (Regeln gelten weiter: security_invoker) ----------
create or replace view public.orte_liste with (security_invoker = true) as
select o.*, h.titel as heft_titel, h.stadt, h.land, h.stadt_slug, h.status, h.sichtbarkeit,
  h.nutzer_id as autor_id, p.name as autor,
  (select round(avg(b.sterne)::numeric, 1) from public.bewertungen b where b.ort_id = o.id) as schnitt,
  (select count(*) from public.bewertungen b where b.ort_id = o.id)::int as anzahl,
  (select f.pfad from public.fotos f where f.ort_id = o.id order by f.id limit 1) as foto
from public.orte o join public.hefte h on h.id = o.heft_id join public.profile p on p.id = h.nutzer_id;

create or replace view public.hefte_liste with (security_invoker = true) as
select h.*, p.name as autor,
  (select count(*) from public.orte o where o.heft_id = h.id)::int as orte_anzahl,
  (select count(*) from public.bewertungen b join public.orte o on o.id = b.ort_id where o.heft_id = h.id)::int as bewertungen_anzahl,
  (select count(*) from public.fotos f where f.heft_id = h.id)::int as fotos_anzahl,
  coalesce(
    (select f.pfad from public.fotos f where f.id = h.titelbild_id),
    (select f.pfad from public.fotos f where f.heft_id = h.id order by f.ort_id is not null, f.id limit 1)) as bild
from public.hefte h join public.profile p on p.id = h.nutzer_id;

create or replace view public.staedte with (security_invoker = true) as
select h.stadt_slug as slug, max(h.stadt) as stadt, max(h.land) as land,
  count(distinct h.id)::int as hefte, count(o.id)::int as orte, max(h.freigegeben_am) as zuletzt
from public.hefte h left join public.orte o on o.heft_id = h.id
where h.status = 'freigegeben' and h.sichtbarkeit = 'oeffentlich'
group by h.stadt_slug;

create or replace view public.bewertungen_liste with (security_invoker = true) as
select b.*, p.name as autor, o.name as ort_name, h.stadt
from public.bewertungen b join public.profile p on p.id = b.nutzer_id
join public.orte o on o.id = b.ort_id join public.hefte h on h.id = o.heft_id;

-- ---------- Funktionen für die Website ----------
-- Personen zum Teilen finden (E-Mail oder eindeutiger Name)
create or replace function public.nutzer_finden(eingaben text[])
returns table (eingabe text, id uuid)
language sql stable security definer set search_path = public, auth as $$
  select e, coalesce(
    (select u.id from auth.users u where lower(u.email) = lower(trim(e)) limit 1),
    (select p.id from public.profile p where lower(p.name) = lower(trim(e))
       and (select count(*) from public.profile p2 where lower(p2.name) = lower(trim(e))) = 1))
  from unnest(eingaben) as e
  where auth.uid() is not null;
$$;

-- E-Mail-Adressen der Eingeladenen (nur für den Autor eines Hefts)
create or replace function public.freigaben_von(h_id bigint)
returns table (nutzer_id uuid, email text, name text)
language sql stable security definer set search_path = public, auth as $$
  select f.nutzer_id, u.email::text, p.name from public.heft_freigaben f
  join auth.users u on u.id = f.nutzer_id join public.profile p on p.id = f.nutzer_id
  where f.heft_id = h_id and public.heft_gehoert_mir(h_id);
$$;

-- Nutzerliste mit E-Mail für den Admin-Bereich
create or replace function public.admin_nutzerliste()
returns table (id uuid, name text, email text, rolle text, erstellt timestamptz, hefte int, bewertungen int)
language sql stable security definer set search_path = public, auth as $$
  select p.id, p.name, u.email::text, p.rolle, p.erstellt,
    (select count(*) from public.hefte h where h.nutzer_id = p.id)::int,
    (select count(*) from public.bewertungen b where b.nutzer_id = p.id)::int
  from public.profile p join auth.users u on u.id = p.id
  where public.ist_admin() order by p.erstellt desc;
$$;

-- ---------- Rechte für die API ----------
grant usage on schema public to anon, authenticated;
grant select on public.profile, public.hefte, public.heft_freigaben, public.orte, public.fotos, public.bewertungen,
  public.orte_liste, public.hefte_liste, public.staedte, public.bewertungen_liste to anon, authenticated;
grant update (name, ueber_mich, rolle) on public.profile to authenticated;
grant insert, update, delete on public.hefte, public.heft_freigaben, public.orte, public.fotos, public.bewertungen to authenticated;
revoke execute on function public.nutzer_finden(text[]), public.freigaben_von(bigint), public.admin_nutzerliste() from public, anon;
grant execute on function public.nutzer_finden(text[]), public.freigaben_von(bigint), public.admin_nutzerliste() to authenticated;
