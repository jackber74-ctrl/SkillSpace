import "server-only";
import { createAuthServer, extractNeonAuthCookies } from "@neon/auth/server";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";
import { cache } from "react";

/**
 * Cuentas (Neon Auth) y datos (Neon Data API). La base aplica los permisos de cada persona
 * con RLS: aquí solo se envía su token, o el de visitante si no ha entrado.
 */
// Los nombres SKILLSPACE_* mandan sobre los que pone la integración de Vercel, que puede apuntar a otra base
const authUrl = process.env.SKILLSPACE_AUTH_URL || process.env.NEON_AUTH_BASE_URL || "";
const dataUrl = process.env.SKILLSPACE_DATA_API_URL || process.env.NEON_DATA_API_URL || "";
const secret = process.env.NEON_AUTH_COOKIE_SECRET ?? "";
export const dbConfigured = Boolean(authUrl && dataUrl && secret);

async function requestContext() {
  const store = await cookies();
  const head = await headers();
  return {
    // Se leen del almacén y no de la cabecera: así incluyen las que se acaban de crear al entrar
    getCookies: () => extractNeonAuthCookies(store.getAll().map((c) => `${c.name}=${encodeURIComponent(c.value)}`).join("; ")),
    setCookie: (name: string, value: string, options: object) => {
      try {
        store.set(name, value, options);
      } catch {
        // Una página no puede escribir cookies; las renuevan las acciones y el cierre de sesión.
      }
    },
    getHeader: (name: string) => head.get(name),
    getOrigin: () => head.get("origin") ?? `https://${head.get("x-forwarded-host") ?? head.get("host")}`,
    getFramework: () => "nextjs",
  };
}

let server: ReturnType<typeof createAuthServer> | undefined;
export function auth() {
  if (!dbConfigured) throw new Error("Faltan SKILLSPACE_AUTH_URL, SKILLSPACE_DATA_API_URL o NEON_AUTH_COOKIE_SECRET");
  return (server ??= createAuthServer({ baseUrl: authUrl, cookieSecret: secret, context: requestContext }));
}

type Claims = { sub: string; email?: string; exp?: number };
const claimsOf = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8")) as Claims;

async function fetchToken(): Promise<string | null> {
  const store = await cookies();
  if (!store.getAll().some((c) => c.name.startsWith("__Secure-neon-auth"))) return null;
  const { data } = await auth().token();
  return data?.token ?? null;
}

// El token de visitante no lleva datos de nadie: se reutiliza hasta poco antes de vencer
let visitor: { token: string; until: number } | undefined;
async function visitorToken(): Promise<string> {
  await io();
  if (visitor && visitor.until > Date.now()) return visitor.token;
  const { data, error } = await auth().getAnonymousToken();
  if (!data?.token) throw new Error(`Sin token de visitante: ${error?.message ?? "respuesta vacía"}`);
  visitor = { token: data.token, until: (claimsOf(data.token).exp ?? 0) * 1000 - 60_000 };
  return visitor.token;
}

// Las páginas tratan un fallo como lista vacía: sin este registro, una base caída parecería "sin resultados"
const loggedFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  if (!res.ok) console.error("Data API", res.status, (await res.clone().text()).slice(0, 300));
  return res;
};

function dataClient(token: string) {
  return new NeonPostgrestClient({
    dataApiUrl: dataUrl,
    options: { global: { fetch: loggedFetch, headers: { Authorization: `Bearer ${token}` } } },
  });
}

async function connect() {
  const token = await fetchToken();
  const claims = token ? claimsOf(token) : null;
  return {
    db: dataClient(token ?? (await visitorToken())),
    user: claims ? { id: claims.sub, email: claims.email ?? "" } : null,
  };
}

/** Cliente de datos y persona que hace la petición. Se calcula una vez por página. */
export const getCurrentUser = cache(connect);
export const createClient = async () => (await getCurrentUser()).db;

/** Al entrar por primera vez se crea el perfil vacío. Usa la sesión recién abierta. */
export async function ensureProfile(): Promise<boolean> {
  const { db, user } = await connect();
  if (!user) return false;
  const { error } = await db.from("profiles").upsert({ id: user.id }, { onConflict: "id", ignoreDuplicates: true });
  return !error;
}

export type Profile = {
  id: string;
  username: string | null;
  full_name: string | null;
  headline: string | null;
  bio: string | null;
  location: string | null;
};
