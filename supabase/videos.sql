-- ============================================================================
--  HITTO — Biblioteca de videos de ejercicios
-- ----------------------------------------------------------------------------
--  Permite que el entrenador asocie a cada ejercicio un video:
--    • un enlace de YouTube / Vimeo, o
--    • un archivo MP4 subido a Supabase Storage.
--  Los alumnos (sin cuenta) pueden VER los videos; solo el staff puede editarlos.
--
--  CÓMO USARLO: Supabase → SQL Editor → New query → pega todo → Run.
-- ============================================================================

-- ─── ¿Es admin o entrenador? (staff) ────────────────────────────────────────
create or replace function public.is_staff(uid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where id = uid and role in ('admin','coach'));
$$;
grant execute on function public.is_staff(uuid) to authenticated;


-- ─── Tabla de videos por ejercicio ──────────────────────────────────────────
-- exercise_id coincide con el id del ejercicio en la app (ej. 'squat').
-- kind = 'youtube' | 'vimeo'  → url guarda el ID del video.
-- kind = 'file'               → url guarda la URL pública del archivo en Storage.
create table if not exists public.exercise_videos (
  exercise_id text primary key,
  kind        text not null check (kind in ('youtube','vimeo','file')),
  url         text not null,
  storage_path text,                       -- ruta interna en Storage (para poder borrar)
  updated_by  uuid references auth.users(id),
  updated_at  timestamptz not null default now()
);

alter table public.exercise_videos enable row level security;

-- Lectura pública (los alumnos no tienen cuenta).
drop policy if exists ev_select on public.exercise_videos;
create policy ev_select on public.exercise_videos
  for select using (true);

-- Solo el staff (admin/coach) puede crear, editar o borrar.
drop policy if exists ev_write on public.exercise_videos;
create policy ev_write on public.exercise_videos
  for all to authenticated
  using (public.is_staff(auth.uid()))
  with check (public.is_staff(auth.uid()));

grant select on public.exercise_videos to anon, authenticated;
grant insert, update, delete on public.exercise_videos to authenticated;


-- ─── Bucket de Storage para los MP4 ─────────────────────────────────────────
-- Límite de 100 MB y solo formatos de video, IMPUESTO EN EL SERVIDOR
-- (no se puede saltar desde el navegador).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'exercise-videos', 'exercise-videos', true,
  104857600,  -- 100 MB
  array['video/mp4','video/webm','video/quicktime','video/x-m4v','video/ogg']
)
on conflict (id) do update set
  public            = excluded.public,
  file_size_limit   = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Lectura pública de los archivos.
drop policy if exists "videos lectura publica" on storage.objects;
create policy "videos lectura publica" on storage.objects
  for select using (bucket_id = 'exercise-videos');

-- Subir / actualizar / borrar: solo staff autenticado.
drop policy if exists "videos suben staff" on storage.objects;
create policy "videos suben staff" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'exercise-videos' and public.is_staff(auth.uid()));

drop policy if exists "videos actualizan staff" on storage.objects;
create policy "videos actualizan staff" on storage.objects
  for update to authenticated
  using (bucket_id = 'exercise-videos' and public.is_staff(auth.uid()));

drop policy if exists "videos borran staff" on storage.objects;
create policy "videos borran staff" on storage.objects
  for delete to authenticated
  using (bucket_id = 'exercise-videos' and public.is_staff(auth.uid()));

-- ============================================================================
--  FIN. Ya puedes asociar videos (enlace o archivo) a cada ejercicio.
-- ============================================================================
