import { createClient } from "@supabase/supabase-js";

// Las claves se leen desde el archivo .env.local (no se suben a git).
// Copia .env.local.example a .env.local y pega ahí tus valores de Supabase.
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && anonKey);

if (!supabaseConfigured) {
  // No reventamos la app: mostramos un aviso claro en consola.
  console.warn(
    "[HITTO] Falta configurar Supabase. Crea el archivo .env.local con " +
      "VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (ver .env.local.example)."
  );
}

export const supabase = supabaseConfigured ? createClient(url, anonKey) : null;
