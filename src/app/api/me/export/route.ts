import { USER_SKILL_SELECT } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";

// Copia de los datos de la persona, para que pueda llevárselos.
export async function GET() {
  const { supabase, user } = await getCurrentUser();
  if (!user) return Response.json({ error: "not_signed_in" }, { status: 401 });

  const own = (table: string, column: string, select = "*") => supabase.from(table).select(select).eq(column, user.id);
  const queries = {
    profile: own("profiles", "id"),
    skills: own("user_skills", "user_id", USER_SKILL_SELECT),
    tests: own("skill_tests", "user_id", "id, user_skill_id, locale, task, answer, followup_question, followup_answer, score, level, feedback, status, created_at, graded_at"),
    endorsements_given: own("endorsements", "endorser_id"),
    organizations: own("organizations", "owner_id"),
    projects: own("projects", "owner_id"),
    applications: own("project_members", "user_id"),
    certifications_given: own("certifications", "certifier_id"),
    linked_accounts: own("linked_accounts", "user_id"),
  };
  const results = await Promise.all(Object.values(queries));
  if (results.some((r) => r.error)) return Response.json({ error: "export_failed" }, { status: 500 });

  const body = {
    exported_at: new Date().toISOString(),
    email: user.email,
    ...Object.fromEntries(Object.keys(queries).map((key, i) => [key, results[i].data])),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": 'attachment; filename="skillspace-datos.json"',
      "Cache-Control": "private, no-store",
    },
  });
}
