# Configurar Supabase para HITTO

Sigue estos pasos **una sola vez**. Tardas ~10 minutos. Es gratis.

---

## 1. Crear la cuenta y el proyecto

1. Entra a **https://supabase.com** y pulsa **Start your project** → inicia sesión con GitHub o con tu correo.
2. Pulsa **New project**.
3. Llena:
   - **Name:** `hitto`
   - **Database Password:** inventa una contraseña fuerte y **guárdala** (la usa la base de datos, no tú a diario).
   - **Region:** elige la más cercana a México (ej. *East US* o *West US*).
4. Pulsa **Create new project** y espera ~2 minutos a que termine de aprovisionar.

---

## 2. Cargar el esquema de la base de datos

1. En el menú izquierdo abre **SQL Editor** → **New query**.
2. Abre el archivo `supabase/schema.sql` de este proyecto, **copia todo** su contenido y pégalo.
3. Pulsa **Run** (abajo a la derecha). Debe decir *Success. No rows returned*.

Esto crea las tablas de perfiles e invitaciones, el **candado de admin único** y las funciones seguras.

---

## 3. Ajustes de autenticación

1. Menú izquierdo → **Authentication** → **Providers** → **Email**: deja **Email** activado.
2. (Recomendado para empezar) En **Authentication → Providers → Email**, **desactiva** *Confirm email*.
   Así puedes registrarte y entrar sin tener que confirmar el correo. Lo puedes reactivar después.

---

## 4. Copiar tus claves

1. Menú izquierdo → **Project Settings** (el engrane) → **API**.
2. Copia estos dos valores:
   - **Project URL** (algo como `https://abcdefgh.supabase.co`)
   - **anon public** key (una cadena larga que empieza con `ey...`)

---

## 5. Pegar las claves en el proyecto

1. En la carpeta del proyecto, copia el archivo `.env.local.example` y renómbralo a **`.env.local`**.
2. Pega tus valores:

   ```
   VITE_SUPABASE_URL=https://abcdefgh.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...   (tu clave anon)
   ```

3. Guarda el archivo.

> La clave `anon` es **pública** por diseño (no es secreta). La seguridad real
> está en las reglas del servidor que ya cargaste en el paso 2.

---

## 6. Avísame

Cuando termines, **dime "listo"** (o pásame la Project URL) y conecto la app:
pantallas de registro/login, registro de Admin único y generación de enlaces
de invitación para entrenadores.
