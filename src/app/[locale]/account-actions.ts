"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { EVIDENCE_BUCKET } from "@/lib/evidence-files";
import { siteUrl } from "@/lib/site";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./actions";

// Confirma la cuenta de GitHub si su perfil público enlaza al perfil de SkillSpace.
export async function linkGithub(_prev: FormState, formData: FormData): Promise<FormState> {
  const handle = String(formData.get("handle") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!/^[a-z0-9-]{1,39}$/.test(handle)) return { ok: false, message: "invalidHandle" };

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, message: "notSignedIn" };
  const { data: profile } = await supabase.from("profiles").select("username").eq("id", auth.user.id).single();
  if (!profile?.username) return { ok: false, message: "needUsername" };

  let github: { bio?: string | null; blog?: string | null };
  try {
    const response = await fetch(`https://api.github.com/users/${handle}`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "SkillSpace" },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 404) return { ok: false, message: "githubNotFound" };
    if (!response.ok) return { ok: false, message: "githubError" };
    github = await response.json();
  } catch {
    return { ok: false, message: "githubError" };
  }

  const host = new URL(siteUrl).host.replace(/[.]/g, "\\.");
  const link = new RegExp(`${host}(/(es|en))?/u/${profile.username}(?![a-z0-9_])`, "i");
  if (!link.test(`${github.bio ?? ""} ${github.blog ?? ""}`)) return { ok: false, message: "githubNoLink" };

  const { error } = await supabase.rpc("link_account", {
    p_token: process.env.SKILLSPACE_GRADER_TOKEN ?? "",
    p_provider: "github",
    p_handle: handle,
  });
  if (error) return { ok: false, message: "githubError" };
  revalidatePath("/[locale]/perfil", "page");
  return { ok: true, message: "githubLinked" };
}

export async function unlinkGithub() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return;
  await supabase.from("linked_accounts").delete().eq("user_id", data.user.id).eq("provider", "github");
  revalidatePath("/[locale]/perfil", "page");
}

export async function deleteAccount(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = String(formData.get("locale")) === "en" ? "en" : "es";
  const word = locale === "en" ? "DELETE" : "BORRAR";
  if (String(formData.get("confirm") ?? "").trim().toUpperCase() !== word) return { ok: false, message: "confirmMismatch" };

  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "notSignedIn" };

  // Los archivos no se borran en cascada: primero ellos, después la cuenta.
  const bucket = supabase.storage.from(EVIDENCE_BUCKET);
  const { data: files, error: listError } = await bucket.list(data.user.id, { limit: 1000 });
  if (listError) return { ok: false, message: "saveError" };
  if (files.length) {
    const { error } = await bucket.remove(files.map((f) => `${data.user.id}/${f.name}`));
    if (error) return { ok: false, message: "saveError" };
  }
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { ok: false, message: "saveError" };
  await supabase.auth.signOut({ scope: "local" });
  redirect(`/${locale}`);
}

export async function reportProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 1000);
  if (reason.length < 10) return { ok: false, message: "short" };
  const supabase = await createClient();
  const { error } = await supabase
    .from("reports")
    .insert({ profile_id: String(formData.get("profile_id") ?? ""), reason });
  if (error?.code === "23505") return { ok: false, message: "duplicate" };
  if (error) return { ok: false, message: "error" };
  return { ok: true, message: "sent" };
}

// La base de datos solo deja resolver reportes a un admin.
export async function resolveReport(reportId: number) {
  const supabase = await createClient();
  await supabase.from("reports").update({ resolved_at: new Date().toISOString() }).eq("id", reportId);
  revalidatePath("/[locale]/admin", "page");
}
