"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./actions";

const KNOWN_ERRORS = [
  "not_signed_in",
  "invalid_skills",
  "not_owner",
  "project_limit",
  "not_open",
  "need_username",
  "application_limit",
  "organization_limit",
];

function failure(error: { code?: string; message: string }, duplicate = "error"): FormState {
  if (error.code === "23505") return { ok: false, message: duplicate };
  if (error.code === "23514") return { ok: false, message: "invalid" };
  return { ok: false, message: KNOWN_ERRORS.find((e) => error.message.includes(e)) ?? "error" };
}

const text = (formData: FormData, key: string, max: number) =>
  String(formData.get(key) ?? "").trim().slice(0, max);

function refreshProject() {
  revalidatePath("/[locale]/proyectos/[id]", "page");
}

export async function createProject(_prev: FormState, formData: FormData): Promise<FormState> {
  const locale = String(formData.get("locale")) === "en" ? "en" : "es";
  const title = text(formData, "title", 120);
  const description = text(formData, "description", 4000);
  const level = Number(formData.get("min_level"));
  const skillIds = [...new Set(formData.getAll("skill_id").map(Number))].filter(Number.isInteger);
  if (title.length < 4 || description.length < 20) return { ok: false, message: "invalid" };
  if (skillIds.length < 1 || skillIds.length > 8) return { ok: false, message: "invalid_skills" };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_project", {
    p_title: title,
    p_description: description,
    p_organization_id: Number(formData.get("organization_id")) || null,
    p_skill_ids: skillIds,
    p_min_level: level >= 1 && level <= 5 ? level : 3,
  });
  if (error) return failure(error);
  redirect(`/${locale}/proyectos/${data}`);
}

export async function applyToProject(_prev: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("apply_to_project", {
    p_project_id: Number(formData.get("project_id")),
    p_message: text(formData, "message", 1000),
  });
  if (error) return failure(error, "already_applied");
  refreshProject();
  return { ok: true, message: "applied" };
}

export async function withdrawApplication(projectId: number) {
  const supabase = await createClient();
  await supabase.rpc("withdraw_application", { p_project_id: projectId });
  refreshProject();
}

export async function decideApplication(memberId: number, accept: boolean) {
  const supabase = await createClient();
  await supabase.rpc("decide_application", { p_member_id: memberId, p_accept: accept });
  refreshProject();
}

export async function closeProject(projectId: number) {
  const supabase = await createClient();
  await supabase.rpc("close_project", { p_project_id: projectId });
  refreshProject();
}

export async function certifyContribution(_prev: FormState, formData: FormData): Promise<FormState> {
  const level = Number(formData.get("level"));
  const summary = text(formData, "summary", 600);
  if (!(level >= 1 && level <= 5) || summary.length < 20) return { ok: false, message: "invalid_certification" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("certify_contribution", {
    p_member_id: Number(formData.get("member_id")),
    p_skill_id: Number(formData.get("skill_id")),
    p_level: level,
    p_summary: summary,
  });
  if (error) return failure(error, "already_certified");
  refreshProject();
  return { ok: true, message: "certified" };
}

export async function revokeCertification(publicId: string) {
  const supabase = await createClient();
  await supabase.rpc("revoke_certification", { p_public_id: publicId });
  refreshProject();
  revalidatePath("/[locale]/credencial/[id]", "page");
}

export async function createOrganization(_prev: FormState, formData: FormData): Promise<FormState> {
  const name = text(formData, "name", 120);
  const website = text(formData, "website", 300) || null;
  if (name.length < 2 || (website && !/^https?:\/\/\S+\.\S+/.test(website))) return { ok: false, message: "invalid" };
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { ok: false, message: "not_signed_in" };
  const { error } = await supabase.from("organizations").insert({
    owner_id: data.user.id,
    name,
    website,
    description: text(formData, "description", 1000) || null,
  });
  if (error) return failure(error);
  revalidatePath("/[locale]/perfil/organizaciones", "page");
  return { ok: true, message: "organization_created" };
}

// La base de datos solo deja cambiar "verified" a un admin.
export async function verifyOrganization(organizationId: number, verified: boolean) {
  const supabase = await createClient();
  await supabase.from("organizations").update({ verified }).eq("id", organizationId);
  revalidatePath("/[locale]/admin", "page");
}
