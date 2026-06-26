import { supabase } from "./supabase";

// ─── Rutinas ─────────────────────────────────────────────────────────────────

// Rutinas creadas por el entrenador actual (RLS las limita a las suyas).
export async function listCoachRoutines() {
  const { data, error } = await supabase
    .from("routines")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

// Rutinas asignadas al alumno actual.
export async function listAthleteRoutines() {
  const { data, error } = await supabase
    .from("routines")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) { console.warn("[HITTO] rutinas:", error.message); return []; }
  return data || [];
}

export async function createRoutine(athleteId, name, day) {
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("routines")
    .insert({ coach_id: user.id, athlete_id: athleteId, name, day, exercises: [] })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateRoutineExercises(routineId, exercises) {
  const { error } = await supabase
    .from("routines")
    .update({ exercises })
    .eq("id", routineId);
  if (error) throw new Error(error.message);
}

export async function deleteRoutine(routineId) {
  const { error } = await supabase.from("routines").delete().eq("id", routineId);
  if (error) throw new Error(error.message);
}

// ─── Sesiones ────────────────────────────────────────────────────────────────

// Sesiones de un alumno. Sin argumento: las del alumno actual (RLS).
export async function listSessions(athleteId) {
  let q = supabase.from("sessions").select("*").order("date", { ascending: true });
  if (athleteId) q = q.eq("athlete_id", athleteId);
  const { data, error } = await q;
  if (error) { console.warn("[HITTO] sesiones:", error.message); return []; }
  return data || [];
}

// Guarda (o actualiza) la sesión de hoy para una rutina.
export async function saveSession({ athleteId, routineId, rpe, tss, volume, logs, notes }) {
  const today = new Date().toISOString().slice(0, 10);
  const { error } = await supabase
    .from("sessions")
    .upsert(
      { athlete_id: athleteId, routine_id: routineId, date: today, rpe, tss, volume, logs, notes, updated_at: new Date().toISOString() },
      { onConflict: "athlete_id,routine_id,date" }
    );
  if (error) throw new Error(error.message);
}

// Convierte sesiones en historial diario de TSS para el PMC: [{dateStr,tss}].
export function sessionsToHistory(sessions) {
  const byDate = {};
  (sessions || []).forEach(s => { byDate[s.date] = (byDate[s.date] || 0) + (s.tss || 0); });
  return Object.entries(byDate).map(([dateStr, tss]) => ({ dateStr, tss }));
}
