"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { EVIDENCE_BUCKET, uploadedFile } from "@/lib/evidence-files";
import type { Skill } from "@/lib/skills";
import type { FormState } from "./actions";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

async function removeFiles(supabase: Supabase, evidences: { url: string }[] | null) {
  const paths = (evidences ?? []).flatMap((e) => uploadedFile(e.url)?.path ?? []);
  if (paths.length) await supabase.storage.from(EVIDENCE_BUCKET).remove(paths);
}

function refresh() {
  revalidatePath("/[locale]/perfil/habilidades", "page");
}

export async function searchSkills(query: string): Promise<Skill[]> {
  const q = query.trim().replace(/[%_,()]/g, " ").slice(0, 60);
  if (q.length < 2) return [];
  const supabase = await createClient();
  const { data } = await supabase
    .from("skills")
    .select("id, slug, name_es, name_en, status")
    .or(`name_es.ilike.%${q}%,name_en.ilike.%${q}%`)
    .neq("status", "rejected")
    .order("name_es")
    .limit(12);
  return (data ?? []) as Skill[];
}

export async function addSkill(skillId: number, level: number): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, message: "notSignedIn" };
  if (!(level >= 1 && level <= 5)) return { ok: false, message: "invalid" };
  const { error } = await supabase
    .from("user_skills")
    .insert({ user_id: user.id, skill_id: skillId, declared_level: level });
  if (error?.code === "23505") return { ok: false, message: "alreadyAdded" };
  if (error) return { ok: false, message: "error" };
  refresh();
  return { ok: true, message: "added" };
}

export async function proposeSkill(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, message: "notSignedIn" };
  const nameEs = String(formData.get("name_es") ?? "").trim().slice(0, 80);
  const nameEn = String(formData.get("name_en") ?? "").trim().slice(0, 80) || nameEs;
  const areaId = Number(formData.get("area_id"));
  const level = Number(formData.get("level") ?? 3);
  if (nameEs.length < 2 || !areaId) return { ok: false, message: "invalid" };

  const slug = `${nameEn}-${Date.now().toString(36)}`
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

  const { data, error } = await supabase
    .from("skills")
    .insert({ slug, area_id: areaId, name_es: nameEs, name_en: nameEn, status: "pending", proposed_by: user.id })
    .select("id")
    .single();
  if (error || !data) return { ok: false, message: "error" };

  await supabase
    .from("user_skills")
    .insert({ user_id: user.id, skill_id: data.id, declared_level: level >= 1 && level <= 5 ? level : 3 });
  refresh();
  return { ok: true, message: "proposed" };
}

export async function updateLevel(userSkillId: number, level: number) {
  const { supabase, user } = await requireUser();
  if (!user || !(level >= 1 && level <= 5)) return;
  await supabase.from("user_skills").update({ declared_level: level }).eq("id", userSkillId).eq("user_id", user.id);
  refresh();
}

export async function removeSkill(userSkillId: number) {
  const { supabase, user } = await requireUser();
  if (!user) return;
  const { data } = await supabase.from("evidences").select("url").eq("user_skill_id", userSkillId).eq("user_id", user.id);
  const { error } = await supabase.from("user_skills").delete().eq("id", userSkillId).eq("user_id", user.id);
  if (!error) await removeFiles(supabase, data);
  refresh();
}

export async function addEvidence(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, message: "notSignedIn" };
  const userSkillId = Number(formData.get("user_skill_id"));
  const url = String(formData.get("url") ?? "").trim().slice(0, 500);
  const title = String(formData.get("title") ?? "").trim().slice(0, 120);
  const description = String(formData.get("description") ?? "").trim().slice(0, 500) || null;
  if (!/^https?:\/\/\S+\.\S+/.test(url)) return { ok: false, message: "invalidUrl" };
  if (title.length < 2) return { ok: false, message: "invalid" };

  const { error } = await supabase
    .from("evidences")
    .insert({ user_skill_id: userSkillId, user_id: user.id, url, title, description });
  if (error) return { ok: false, message: "error" };
  refresh();
  return { ok: true, message: "evidenceAdded" };
}

export async function removeEvidence(evidenceId: number) {
  const { supabase, user } = await requireUser();
  if (!user) return;
  const { data } = await supabase.from("evidences").delete().eq("id", evidenceId).eq("user_id", user.id).select("url");
  await removeFiles(supabase, data);
  refresh();
}

// Las reglas de la base de datos solo dejan borrar evidencias ajenas a un admin.
export async function moderateEvidence(evidenceId: number) {
  const { supabase, user } = await requireUser();
  if (!user) return;
  const { data } = await supabase.from("evidences").delete().eq("id", evidenceId).select("url");
  await removeFiles(supabase, data);
  revalidatePath("/[locale]/u/[username]", "page");
}

export async function endorse(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, message: "notSignedIn" };
  const userSkillId = Number(formData.get("user_skill_id"));
  const level = Number(formData.get("level"));
  const relationship = String(formData.get("relationship") ?? "");
  const comment = String(formData.get("comment") ?? "").trim().slice(0, 500) || null;
  if (!(level >= 1 && level <= 5) || !relationship) return { ok: false, message: "invalid" };

  const { error } = await supabase
    .from("endorsements")
    .insert({ user_skill_id: userSkillId, endorser_id: user.id, level, relationship, comment });
  if (error?.code === "23505") return { ok: false, message: "alreadyEndorsed" };
  if (error?.message?.includes("endorsement_limit")) return { ok: false, message: "limit" };
  if (error) return { ok: false, message: "cannotEndorse" };
  revalidatePath("/[locale]/u/[username]", "page");
  return { ok: true, message: "endorsed" };
}

export async function reviewSkill(skillId: number, status: "approved" | "rejected") {
  const { supabase, user } = await requireUser();
  if (!user) return;
  await supabase.from("skills").update({ status }).eq("id", skillId);
  revalidatePath("/[locale]/admin", "page");
}
