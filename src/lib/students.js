import { supabase } from "./supabase";

// El entrenador genera un enlace de invitación para un alumno.
export async function createAthleteInvite(note) {
  const { data, error } = await supabase.rpc("create_athlete_invite", { p_note: note || "" });
  if (error) throw new Error(error.message);
  return data; // token (uuid)
}

// Alumnos del entrenador actual (RLS solo devuelve los suyos).
export async function listMyAthletes() {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("role", "athlete")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

// Invitaciones de alumno generadas por el entrenador actual.
export async function listMyAthleteInvites() {
  const { data, error } = await supabase
    .from("invites")
    .select("*")
    .eq("role", "athlete")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}
