"use server";

import { redirect } from "next/navigation";
import { auth, ensureProfile, getCurrentUser } from "@/lib/db/server";

export type FormState = { ok: boolean; message: string } | null;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Envía un código de 6 dígitos al correo. */
export async function sendCode(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, message: "invalidEmail" };
  const { error } = await auth().emailOtp.sendVerificationOtp({ email, type: "sign-in" });
  if (error) return { ok: false, message: "sendError" };
  return { ok: true, message: "checkEmail" };
}

export async function verifyCode(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const otp = String(formData.get("code") ?? "").replace(/\D/g, "");
  const locale = String(formData.get("locale") ?? "es") === "en" ? "en" : "es";
  const next = String(formData.get("next") ?? "");
  const safeNext = /^\/[a-z0-9_-][a-z0-9/_-]*$/i.test(next) ? next : "/perfil";
  if (otp.length !== 6) return { ok: false, message: "invalidCode" };

  const { error } = await auth().signIn.emailOtp({ email, otp });
  if (error) return { ok: false, message: "invalidCode" };
  if (!(await ensureProfile())) return { ok: false, message: "sendError" };
  redirect(`/${locale}${safeNext}`);
}

export async function signOut(formData: FormData) {
  const locale = String(formData.get("locale") ?? "es") === "en" ? "en" : "es";
  await auth().signOut();
  redirect(`/${locale}`);
}

const USERNAME = /^[a-z0-9_]{3,30}$/;

export async function updateProfile(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { db, user } = await getCurrentUser();
  if (!user) return { ok: false, message: "notSignedIn" };

  const text = (key: string, max: number) =>
    String(formData.get(key) ?? "").trim().slice(0, max) || null;

  const username = text("username", 30)?.toLowerCase() ?? null;
  if (username && !USERNAME.test(username)) {
    return { ok: false, message: "invalidUsername" };
  }

  const { error } = await db
    .from("profiles")
    .update({
      username,
      full_name: text("full_name", 120),
      headline: text("headline", 160),
      bio: text("bio", 2000),
      location: text("location", 120),
    })
    .eq("id", user.id);

  if (error?.code === "23505") return { ok: false, message: "usernameTaken" };
  if (error) return { ok: false, message: "saveError" };
  return { ok: true, message: "saved" };
}
