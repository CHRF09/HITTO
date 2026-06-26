-- ============================================================================
--  HITTO — Rutinas reales por alumno y sesiones (PMC real)
-- ----------------------------------------------------------------------------
--  • El ENTRENADOR crea rutinas y se las asigna a un ALUMNO suyo.
--  • El ALUMNO ve sus rutinas y registra sus sesiones (peso/reps/RPE).
--  • De esas sesiones sale el PMC real (CTL/ATL/TSB) que ve el entrenador.
--
--  Seguro de re-ejecutar.  Supabase → SQL Editor → pega todo → Run.
-- ============================================================================

-- ─── Helper: ¿este alumno es MÍO (del entrenador actual)? ────────────────────
create or replace function public.is_my_athlete(aid uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (select 1 from public.profiles where id = aid and coach_id = auth.uid());
$$;
grant execute on function public.is_my_athlete(uuid) to authenticated;


-- ─── 1) Rutinas ──────────────────────────────────────────────────────────────
-- exercises (jsonb) = [{exId,name,muscle,sets,reps,rir,notes}, ...]
-- Guardamos name/muscle dentro para que el alumno los vea aunque el ejercicio
-- sea propio del entrenador (privado).
create table if not exists public.routines (
  id         uuid primary key default gen_random_uuid(),
  coach_id   uuid not null references auth.users(id),
  athlete_id uuid not null references auth.users(id),
  name       text not null,
  day        text,
  exercises  jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.routines enable row level security;

-- El entrenador ve/gestiona las suyas; el alumno ve las que le asignaron.
drop policy if exists routines_select on public.routines;
create policy routines_select on public.routines
  for select using (
    coach_id = auth.uid() or athlete_id = auth.uid() or public.is_admin(auth.uid())
  );

-- Solo el entrenador dueño escribe, y solo para SUS alumnos.
drop policy if exists routines_write on public.routines;
create policy routines_write on public.routines
  for all to authenticated
  using (coach_id = auth.uid())
  with check (coach_id = auth.uid() and public.is_my_athlete(athlete_id));

grant select, insert, update, delete on public.routines to authenticated;


-- ─── 2) Sesiones registradas por el alumno ───────────────────────────────────
-- logs (jsonb) = { exId: [{set,kg,reps}, ...], ... }
create table if not exists public.sessions (
  id         uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references auth.users(id),
  routine_id uuid references public.routines(id) on delete set null,
  date       date not null default current_date,
  rpe        int,
  tss        int,
  volume     numeric,
  logs       jsonb not null default '{}'::jsonb,
  notes      text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Una sesión por rutina por día (al re-guardar el mismo día, se actualiza).
create unique index if not exists sessions_one_per_day
  on public.sessions (athlete_id, routine_id, date);

alter table public.sessions enable row level security;

-- El alumno ve las suyas; su entrenador las ve (para el PMC); el admin todas.
drop policy if exists sessions_select on public.sessions;
create policy sessions_select on public.sessions
  for select using (
    athlete_id = auth.uid() or public.is_my_athlete(athlete_id) or public.is_admin(auth.uid())
  );

-- Solo el alumno dueño registra/edita sus sesiones.
drop policy if exists sessions_write on public.sessions;
create policy sessions_write on public.sessions
  for all to authenticated
  using (athlete_id = auth.uid())
  with check (athlete_id = auth.uid());

grant select, insert, update, delete on public.sessions to authenticated;

-- ============================================================================
--  FIN. Ya puedes: asignar rutinas a alumnos, que las vean y registren
--  sesiones, y ver su PMC real.
-- ============================================================================
