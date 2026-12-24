"use server";

import { revalidatePath } from "next/cache";
import { aiEnabled, generateTest, gradeAnswer } from "@/lib/ai";
import { skillName, type Skill } from "@/lib/skills";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./actions";

const token = () => process.env.SKILLSPACE_GRADER_TOKEN ?? "";

export async function startTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!aiEnabled()) return { ok: false, message: "disabled" };
  const userSkillId = Number(formData.get("user_skill_id"));
  const locale = String(formData.get("locale") ?? "es") === "en" ? "en" : "es";
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, message: "notSignedIn" };

  const { data: us } = await supabase
    .from("user_skills")
    .select("id, declared_level, skills(name_es, name_en)")
    .eq("id", userSkillId)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!us) return { ok: false, message: "notFound" };

  let test;
  try {
    test = await generateTest(skillName(us.skills as unknown as Skill, "en"), us.declared_level, locale);
  } catch {
    return { ok: false, message: "aiError" };
  }

  const { error } = await supabase.rpc("start_skill_test", {
    p_token: token(),
    p_user_skill_id: userSkillId,
    p_locale: locale,
    p_task: test.task,
    p_rubric: test.rubric,
  });
  if (error?.message.includes("test_limit")) return { ok: false, message: "limit" };
  if (error) return { ok: false, message: "error" };
  revalidatePath("/[locale]/perfil/habilidades/[id]/prueba", "page");
  return { ok: true, message: "started" };
}

export async function submitTest(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!aiEnabled()) return { ok: false, message: "disabled" };
  const testId = Number(formData.get("test_id"));
  const answer = String(formData.get("answer") ?? "").trim().slice(0, 8000);
  if (answer.length < 40) return { ok: false, message: "tooShort" };

  const supabase = await createClient();
  const { data: test } = await supabase
    .from("skill_tests")
    .select("id, task, locale, status, user_skills(skills(name_en))")
    .eq("id", testId)
    .maybeSingle();
  if (!test || test.status !== "open") return { ok: false, message: "notOpen" };

  const { data: rubric } = await supabase.rpc("get_skill_test_rubric", {
    p_token: token(),
    p_test_id: testId,
  });
  if (!rubric) return { ok: false, message: "notOpen" };

  const skill = (test.user_skills as unknown as { skills: { name_en: string } }).skills.name_en;
  let grade;
  try {
    grade = await gradeAnswer(skill, test.task, rubric, answer, test.locale);
  } catch {
    return { ok: false, message: "aiError" };
  }

  const { error } = await supabase.rpc("grade_skill_test", {
    p_token: token(),
    p_test_id: testId,
    p_answer: answer,
    p_score: grade.score,
    p_level: grade.level,
    p_feedback: grade.feedback,
  });
  if (error) return { ok: false, message: "notOpen" };
  revalidatePath("/[locale]/perfil/habilidades/[id]/prueba", "page");
  revalidatePath("/[locale]/perfil/habilidades", "page");
  return { ok: true, message: "graded" };
}
