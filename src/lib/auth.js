import { supabase } from "./supabase";

// Traduce los errores técnicos de Supabase a mensajes claros en español.
function friendly(error) {
  if (!error) return null;
  const m = error.message || String(error);
  if (/Invalid login credentials/i.test(m)) return "Correo o contraseña incorrectos.";
  if (/already registered/i.test(m)) return "Ese correo ya está registrado. Inicia sesión.";
  if (/Password should be at least/i.test(m)) return "La contraseña debe tener al menos 6 caracteres.";
  if (/Unable to validate email|invalid format|invalid email/i.test(m)) return "Correo electrónico no válido.";
  if (/Email not confirmed/i.test(m)) return "Tu correo aún no está confirmado. Revisa tu bandeja o desactiva 'Confirm email' en Supabase.";
  return m;
}

// Consigue una sesión utilizable: intenta registrar; si la cuenta ya existe
// (p. ej. un intento previo), inicia sesión con las mismas credenciales.
// Así un registro interrumpido se puede retomar sin borrar nada.
async function ensureSession(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (!error && data.session) return data.session;

  // Cuenta ya existente o confirmación pendiente → probamos iniciar sesión.
  const { data: d2, error: e2 } = await supabase.auth.signInWithPassword({ email, password });
  if (d2?.session) return d2.session;

  if (e2 && /Email not confirmed/i.test(e2.message || "")) {
    throw new Error("Tu correo necesita confirmación. Desactiva 'Confirm email' en Supabase (Authentication → Providers → Email) y vuelve a intentar con el mismo correo y contraseña.");
  }
  if (error && /already registered/i.test(error.message || "")) {
    throw new Error(friendly(e2) || "Ese correo ya está registrado. Revisa tu contraseña.");
  }
  if (!error && !data.session) {
    throw new Error("Tu correo necesita confirmación. Desactiva 'Confirm email' en Supabase (Authentication → Providers → Email) y vuelve a intentar con el mismo correo y contraseña.");
  }
  throw new Error(friendly(error) || friendly(e2) || "No se pudo iniciar sesión.");
}

async function fetchProfile(userId) {
  const { data } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  return data || null;
}

// ─── Sesión ────────────────────────────────────────────────────────────────
export async function getSessionAndProfile() {
  if (!supabase) return { session: null, profile: null };
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { session: null, profile: null };
  return { session, profile: await fetchProfile(session.user.id) };
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut();
}

// ─── Admin ───────────────────────────────────────────────────────────────────
export async function adminExists() {
  const { data, error } = await supabase.rpc("admin_exists");
  if (error) throw new Error(friendly(error));
  return Boolean(data);
}

export async function registerAdmin(email, password, fullName) {
  if (await adminExists())
    throw new Error("Ya existe un administrador. El registro de Admin está cerrado.");

  const session = await ensureSession(email, password);

  const { error: rpcErr } = await supabase.rpc("register_admin", { p_full_name: fullName });
  if (rpcErr) { await supabase.auth.signOut(); throw new Error(friendly(rpcErr)); }

  return await fetchProfile(session.user.id);
}

// ─── Login común (admin o coach) ─────────────────────────────────────────────
export async function login(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendly(error));
  const profile = await fetchProfile(data.user.id);
  if (!profile) {
    await supabase.auth.signOut();
    throw new Error("Esta cuenta no tiene un perfil activo. Si eres entrenador, regístrate con tu enlace de invitación.");
  }
  return profile;
}

// ─── Invitaciones (lado entrenador) ──────────────────────────────────────────
export async function inviteStatus(token) {
  const { data, error } = await supabase.rpc("invite_status", { p_token: token });
  if (error) throw new Error(friendly(error));
  return data; // 'valid' | 'used' | 'expired' | 'invalid'
}

// Rol al que da acceso una invitación: 'coach' | 'athlete' | null.
export async function inviteRole(token) {
  const { data, error } = await supabase.rpc("invite_role", { p_token: token });
  if (error) return null;
  return data;
}

// Registro por invitación (el rol —entrenador o alumno— lo define el enlace).
export async function registerByInvite(email, password, fullName, token) {
  const status = await inviteStatus(token);
  if (status !== "valid") {
    throw new Error({
      used: "Esta invitación ya fue utilizada.",
      expired: "Esta invitación expiró.",
      invalid: "Invitación no válida.",
    }[status] || "Invitación no válida.");
  }

  const session = await ensureSession(email, password);

  const { error: rpcErr } = await supabase.rpc("redeem_invite", { p_token: token, p_full_name: fullName });
  if (rpcErr) { await supabase.auth.signOut(); throw new Error(friendly(rpcErr)); }

  return await fetchProfile(session.user.id);
}

// ─── Invitaciones (lado admin) ───────────────────────────────────────────────
export async function createInvite(email, note) {
  const { data, error } = await supabase.rpc("create_invite", { p_email: email || "", p_note: note || "" });
  if (error) throw new Error(friendly(error));
  return data; // token (uuid)
}

export async function listInvites() {
  const { data, error } = await supabase
    .from("invites")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(friendly(error));
  return data || [];
}
