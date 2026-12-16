-- Fernweh – Speicher für Fotos (nach 01_schema.sql ausführen)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', true, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Jede Person lädt nur in den eigenen Ordner <user-id>/… hoch
drop policy if exists "Fernweh Fotos hochladen" on storage.objects;
create policy "Fernweh Fotos hochladen" on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Fernweh eigene Fotos sehen" on storage.objects;
create policy "Fernweh eigene Fotos sehen" on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or public.ist_admin()));
drop policy if exists "Fernweh Fotos löschen" on storage.objects;
create policy "Fernweh Fotos löschen" on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and ((storage.foldername(name))[1] = auth.uid()::text or public.ist_admin()));
