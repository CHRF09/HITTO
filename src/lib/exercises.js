import { supabase } from "./supabase";

// Ejercicios propios del entrenador actual (los base viven en el código).
export async function listMyExercises() {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("exercises")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) { console.warn("[HITTO] No se pudieron cargar los ejercicios:", error.message); return []; }
  return data || [];
}

export async function addExercise(name, muscle) {
  if (!name?.trim()) throw new Error("Escribe el nombre del ejercicio.");
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase
    .from("exercises")
    .insert({ owner_id: user.id, name: name.trim(), muscle: (muscle || "").trim() || null })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function deleteExercise(id) {
  const { error } = await supabase.from("exercises").delete().eq("id", id);
  if (error) throw new Error(error.message);
}
