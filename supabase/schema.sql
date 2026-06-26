-- ============================================================================
--  HITTO — Autenticación, Admin único e invitaciones para entrenadores
-- ----------------------------------------------------------------------------
--  CÓMO USARLO:
--    1. Entra a tu proyecto en https://supabase.com
--    2. Menú izquierdo → "SQL Editor" → "New query"
--    3. Pega TODO este archivo y pulsa "Run".
--    Es seguro volver a ejecutarlo: usa "if not exists" / "or replace".
-- ============================================================================

-- ─── 1) PERFILES ────────────────────────────────────────────────────────────
-- Extiende auth.users con el rol y el nombre. Un usuario = un perfil.
create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  role       text not null check (role in ('admin','coach')),
  full_name  text,
  email      text,
  created_at timestamptz not null default now()
);

-- 🔒 CANDADO DE ADMIN ÚNICO:
-- Este índice hace IMPOSIBLE que exista más de una fila con role = 'admin'.
-- El primero que se registre como admin gana; cualquier intento posterior falla.
create unique index if not exists one_admin_only
  on public.profiles (role)
  where role = 'admin';


-- ─── 2) INVITACIONES ────────────────────────────────────────────────────────
-- Cada fila es un "enlace" que el admin genera para que un entrenador se registre.
-- El "token" es lo que viaja en la URL:  .../registro?invite=<token>
create table if not exists public.invites (
  token      uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id),
  email      text,           -- opcional: restringe la invitación a un correo concreto
  note       text,           -- opcional: nombre/etiqueta del entrenador
  used_by    uuid references auth.users(id),
  used_at    timestamptz,
  expires_at timestamptz,    -- opcional: vencimiento
  created_at timestamptz not null default now()
);


-- ─── 3) HELPER: ¿este usuario es admin? ─────────────────────────────────────
-- SECURITY DEFINER evita la recursión de RLS al consultar profiles.
create or replace function public.is_admin(uid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where id = uid and role = 'admin');
$$;


-- ─── 4) REGLAS DE SEGURIDAD (RLS) ───────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.invites  enable row level security;

-- Perfiles: cada quien lee el suyo; el admin lee todos.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (auth.uid() = id or public.is_admin(auth.uid()));

-- Invitaciones: solo el admin puede listarlas.
drop policy if exists invites_select_admin on public.invites;
create policy invites_select_admin on public.invites
  for select using (public.is_admin(auth.uid()));

-- (No se permiten INSERT/UPDATE/DELETE directos: todo pasa por las funciones de abajo.)


-- ─── 5) REGISTRAR ADMIN (solo si todavía no existe ninguno) ─────────────────
create or replace function public.register_admin(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Debes iniciar sesión antes de registrar el perfil.';
  end if;
  if exists (select 1 from public.profiles where role = 'admin') then
    raise exception 'Ya existe un administrador. El registro de Admin está cerrado.';
  end if;

  insert into public.profiles (id, role, full_name, email)
  values (
    auth.uid(), 'admin', nullif(p_full_name, ''),
    (select email from auth.users where id = auth.uid())
  );
end;
$$;


-- ─── 6) CREAR INVITACIÓN (solo admin) ───────────────────────────────────────
create or replace function public.create_invite(p_email text, p_note text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare new_token uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Solo el administrador puede generar invitaciones.';
  end if;

  insert into public.invites (created_by, email, note)
  values (auth.uid(), nullif(p_email, ''), nullif(p_note, ''))
  returning token into new_token;

  return new_token;
end;
$$;


-- ─── 7) ESTADO DE UNA INVITACIÓN (público, para mostrar mensaje en el registro)
-- Devuelve: 'valid' | 'used' | 'expired' | 'invalid'
create or replace function public.invite_status(p_token uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare inv public.invites;
begin
  select * into inv from public.invites where token = p_token;
  if inv.token is null then return 'invalid'; end if;
  if inv.used_by is not null then return 'used'; end if;
  if inv.expires_at is not null and inv.expires_at < now() then return 'expired'; end if;
  return 'valid';
end;
$$;


-- ─── 8) CANJEAR INVITACIÓN → crea el perfil de entrenador ───────────────────
-- El entrenador ya debe estar autenticado (registrado en Auth) al llamarla.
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

  -- Bloquea la fila para evitar canjes simultáneos.
  select * into inv from public.invites where token = p_token for update;

  if inv.token is null then
    raise exception 'Invitación no válida.';
  end if;
  if inv.used_by is not null then
    raise exception 'Esta invitación ya fue utilizada.';
  end if;
  if inv.expires_at is not null and inv.expires_at < now() then
    raise exception 'Esta invitación expiró.';
  end if;
  if inv.email is not null
     and lower(inv.email) <> lower((select email from auth.users where id = auth.uid())) then
    raise exception 'Esta invitación es para otro correo electrónico.';
  end if;

  insert into public.profiles (id, role, full_name, email)
  values (
    auth.uid(), 'coach', nullif(p_full_name, ''),
    (select email from auth.users where id = auth.uid())
  );

  update public.invites
    set used_by = auth.uid(), used_at = now()
    where token = p_token;
end;
$$;


-- ─── 9) ¿YA EXISTE UN ADMIN? (público, para la pantalla de registro) ────────
create or replace function public.admin_exists()
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where role = 'admin');
$$;


-- ─── 10) PERMISOS DE EJECUCIÓN ──────────────────────────────────────────────
grant execute on function public.invite_status(uuid)             to anon, authenticated;
grant execute on function public.admin_exists()                  to anon, authenticated;
grant execute on function public.register_admin(text)            to authenticated;
grant execute on function public.create_invite(text, text)       to authenticated;
grant execute on function public.redeem_invite(uuid, text)       to authenticated;
grant execute on function public.is_admin(uuid)                  to authenticated;

-- ============================================================================
--  FIN. Tras ejecutar esto, tu base de datos ya tiene:
--   • Tabla de perfiles con candado de admin único.
--   • Tabla de invitaciones.
--   • Funciones seguras para registrar admin, crear y canjear invitaciones.
-- ============================================================================
