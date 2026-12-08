"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok: boolean; message: string } | null;

export async function signInWithEmail(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const locale = String(formData.get("locale") ?? "es");
  const next = String(formData.get("next") ?? "");
  const safeNext = /^\/[a-z0-9/_-]*$/i.test(next) ? next : "";
  if (!email.includes("@")) return { ok: false, message: "invalidEmail" };

  const h = await headers();
  const origin =
    h.get("origin") ?? `https://${h.get("x-forwarded-host") ?? h.get("host")}`;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}/${locale}/auth/confirm${safeNext ? `?next=${encodeURIComponent(safeNext)}` : ""}`,
    },
  });

  if (error) return { ok: false, message: "sendError" };
  return { ok: true, message: "checkEmail" };
}

export async function signOut(formData: FormData) {
  const locale = String(formData.get("locale") ?? "es");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${locale}`);
}

const USERNAME = /^[a-z0-9_]{3,30}$/;

export async function updateProfile(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "notSignedIn" };

  const text = (key: string, max: number) =>
    String(formData.get(key) ?? "").trim().slice(0, max) || null;

  const username = text("username", 30)?.toLowerCase() ?? null;
  if (username && !USERNAME.test(username)) {
    return { ok: false, message: "invalidUsername" };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      username,
      full_name: text("full_name", 120),
      headline: text("headline", 160),
      bio: text("bio", 2000),
      location: text("location", 120),
    })
    .eq("id", data.user.id);

  if (error?.code === "23505") return { ok: false, message: "usernameTaken" };
  if (error) return { ok: false, message: "saveError" };
  return { ok: true, message: "saved" };
}
