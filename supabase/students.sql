-- ============================================================================
--  HITTO — Alumnos reales (invitados por su entrenador) y ejercicios propios
-- ----------------------------------------------------------------------------
--  • Cada ENTRENADOR genera enlaces de invitación para sus ALUMNOS.
--  • El alumno se registra con ese enlace y queda ligado a ese entrenador.
--  • El entrenador ve automáticamente a sus alumnos.
--  • Cada entrenador puede crear sus propios EJERCICIOS (además de los base).
--
--  Seguro de re-ejecutar.  Supabase → SQL Editor → pega todo → Run.
-- ============================================================================

-- ─── 1) Perfiles: permitir rol 'athlete' y guardar a qué entrenador pertenece ─
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('admin','coach','athlete'));
alter table public.profiles
  add column if not exists coach_id uuid references auth.users(id);


-- ─── 2) Invitaciones: ahora llevan rol y (para alumnos) su entrenador ────────
alter table public.invites
  add column if not exists role text not null default 'coach';
alter table public.invites drop constraint if exists invites_role_check;
alter table public.invites
  add constraint invites_role_check check (role in ('coach','athlete'));
alter table public.invites
  add column if not exists coach_id uuid references auth.users(id);


-- ─── 3) Un entrenador genera invitaciones para SUS alumnos ───────────────────
create or replace function public.create_athlete_invite(p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare new_token uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and role in ('coach','admin')) then
    raise exception 'Solo un entrenador puede invitar alumnos.';
  end if;

  insert into public.invites (created_by, role, coach_id, note)
  values (auth.uid(), 'athlete', auth.uid(), nullif(p_note, ''))
  returning token into new_token;

  return new_token;
end;
$$;


-- ─── 4) Canjear invitación (ahora reconoce alumno o entrenador) ──────────────
create or replace function public.redeem_invite(p_token uuid, p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare inv public.invites;
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión antes de canjear la invitación.';
  end if;

  select * into inv from public.invites where token = p_token for update;

  if inv.token is null then raise exception 'Invitación no válida.'; end if;
  if inv.used_by is not null then raise exception 'Esta invitación ya fue utilizada.'; end if;
  if inv.expires_at is not null and inv.expires_at < now() then raise exception 'Esta invitación expiró.'; end if;
  if inv.email is not null
     and lower(inv.email) <> lower((select email from auth.users where id = auth.uid())) then
    raise exception 'Esta invitación es para otro correo electrónico.';
  end if;

  insert into public.profiles (id, role, full_name, email, coach_id)
  values (
    auth.uid(), inv.role, nullif(p_full_name, ''),
    (select email from auth.users where id = auth.uid()),
    case when inv.role = 'athlete' then inv.coach_id else null end
  );

  update public.invites set used_by = auth.uid(), used_at = now() where token = p_token;
end;
$$;


-- ─── 5) Saber el rol de una invitación (público, para mostrar el registro) ───
create or replace function public.invite_role(p_token uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select role from public.invites where token = p_token;
$$;


-- ─── 6) Reglas de lectura ────────────────────────────────────────────────────
-- Perfiles: ves el tuyo; el admin ve todos; el entrenador ve a SUS alumnos.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (
    auth.uid() = id
    or public.is_admin(auth.uid())
    or (role = 'athlete' and coach_id = auth.uid())
  );

-- Invitaciones: el admin ve todas; cada quien ve las que generó.
drop policy if exists invites_select_admin on public.invites;
drop policy if exists invites_select on public.invites;
create policy invites_select on public.invites
  for select using (public.is_admin(auth.uid()) or created_by = auth.uid());


-- ─── 7) Ejercicios propios de cada entrenador ────────────────────────────────
create table if not exists public.exercises (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references auth.users(id),
  name       text not null,
  muscle     text,
  created_at timestamptz not null default now()
);

alter table public.exercises enable row level security;

-- El dueño ve y administra los suyos; el admin los ve todos.
drop policy if exists exercises_select on public.exercises;
create policy exercises_select on public.exercises
  for select using (owner_id = auth.uid() or public.is_admin(auth.uid()));

drop policy if exists exercises_write on public.exercises;
create policy exercises_write on public.exercises
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

grant select, insert, update, delete on public.exercises to authenticated;


-- ─── 8) Permisos de ejecución ────────────────────────────────────────────────
grant execute on function public.create_athlete_invite(text) to authenticated;
grant execute on function public.invite_role(uuid)           to anon, authenticated;

-- ============================================================================
--  FIN. Ya puedes: invitar alumnos por enlace, verlos ligados a su entrenador,
--  y crear ejercicios propios.
-- ============================================================================
