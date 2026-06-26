import { supabase } from "./supabase";

const BUCKET = "exercise-videos";

// Detecta el tipo de enlace y extrae el ID. Devuelve {kind,url} o null si no se reconoce.
export function parseVideoUrl(raw) {
  const s = (raw || "").trim();
  if (!s) return null;

  // YouTube: watch?v= / youtu.be / embed / shorts
  let m = s.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/);
  if (m) return { kind: "youtube", url: m[1] };
  // ID de YouTube "pelón" (11 caracteres)
  if (/^[\w-]{11}$/.test(s)) return { kind: "youtube", url: s };

  // Vimeo: vimeo.com/123456789
  m = s.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (m) return { kind: "vimeo", url: m[1] };

  return null;
}

// Construye la URL para reproducir, según el tipo.
export function embedFor(kind, url) {
  if (kind === "youtube") return `https://www.youtube.com/embed/${url}`;
  if (kind === "vimeo") return `https://player.vimeo.com/video/${url}`;
  return url; // file: URL pública directa
}

// Devuelve un mapa { exercise_id: {kind,url,storage_path} }.
export async function listExerciseVideos() {
  if (!supabase) return {};
  const { data, error } = await supabase.from("exercise_videos").select("*");
  if (error) { console.warn("[HITTO] No se pudieron cargar los videos:", error.message); return {}; }
  const map = {};
  (data || []).forEach(v => { map[v.exercise_id] = v; });
  return map;
}

// Guarda un enlace (YouTube/Vimeo) para un ejercicio.
export async function setVideoLink(exerciseId, rawUrl) {
  const parsed = parseVideoUrl(rawUrl);
  if (!parsed) throw new Error("Enlace no reconocido. Pega una URL de YouTube o Vimeo.");
  const { data: { user } } = await supabase.auth.getUser();
  const { error } = await supabase.from("exercise_videos").upsert({
    exercise_id: exerciseId,
    kind: parsed.kind,
    url: parsed.url,
    storage_path: null,
    updated_by: user?.id ?? null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return parsed;
}

// Sube un archivo de video y lo asocia al ejercicio.
export async function uploadVideoFile(exerciseId, file, onProgress) {
  if (!file) throw new Error("No se seleccionó ningún archivo.");
  if (!file.type.startsWith("video/")) throw new Error("El archivo debe ser un video (MP4, MOV, WebM…).");
  const MAX = 100 * 1024 * 1024; // 100 MB
  if (file.size > MAX) throw new Error("El video supera 100 MB. Súbelo a YouTube/Vimeo y pega el enlace, o comprímelo.");

  const ext = (file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${exerciseId}/${Date.now()}.${ext}`;

  onProgress?.("subiendo");
  const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: true,
    contentType: file.type,
  });
  if (upErr) throw new Error(upErr.message);

  const { data: { publicUrl } } = supabase.storage.from(BUCKET).getPublicUrl(path);
  const { data: { user } } = await supabase.auth.getUser();

  const { error } = await supabase.from("exercise_videos").upsert({
    exercise_id: exerciseId,
    kind: "file",
    url: publicUrl,
    storage_path: path,
    updated_by: user?.id ?? null,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return { kind: "file", url: publicUrl };
}

// Quita el video personalizado de un ejercicio (vuelve al video por defecto).
export async function removeVideo(exerciseId, storagePath) {
  if (storagePath) {
    await supabase.storage.from(BUCKET).remove([storagePath]);
  }
  const { error } = await supabase.from("exercise_videos").delete().eq("exercise_id", exerciseId);
  if (error) throw new Error(error.message);
}
