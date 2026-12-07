insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('medical-records', 'medical-records', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp']),
  ('hospital-verification', 'hospital-verification', false, 10485760, array['application/pdf','image/jpeg','image/png']),
  ('identity-documents', 'identity-documents', false, 5242880, array['application/pdf','image/jpeg','image/png']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy medical_records_owner_read on storage.objects for select using (
  bucket_id = 'medical-records' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy medical_records_owner_insert on storage.objects for insert with check (
  bucket_id = 'medical-records' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy medical_records_owner_delete on storage.objects for delete using (
  bucket_id = 'medical-records' and (storage.foldername(name))[1] = auth.uid()::text
);

create policy identity_owner_read on storage.objects for select using (
  bucket_id = 'identity-documents' and (storage.foldername(name))[1] = auth.uid()::text
);
create policy identity_owner_insert on storage.objects for insert with check (
  bucket_id = 'identity-documents' and (storage.foldername(name))[1] = auth.uid()::text
);

create policy avatar_owner_all on storage.objects for all using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text
);

create policy platform_admin_read_private_documents on storage.objects for select using (
  public.is_platform_admin() and bucket_id in ('identity-documents', 'hospital-verification')
);
