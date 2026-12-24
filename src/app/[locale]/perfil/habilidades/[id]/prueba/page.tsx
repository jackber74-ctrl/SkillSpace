import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link, redirect } from "@/i18n/navigation";
import { aiEnabled } from "@/lib/ai";
import { skillName, type Skill } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";
import { AnswerForm, FollowupForm, StartTestForm } from "./test-forms";

export default function TestPage({ params }: PageProps<"/[locale]/perfil/habilidades/[id]/prueba">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Test params={params} />
      </Suspense>
    </main>
  );
}

async function Test({ params }: { params: PageProps<"/[locale]/perfil/habilidades/[id]/prueba">["params"] }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Test" });
  const userSkillId = Number(id);
  if (!Number.isInteger(userSkillId)) notFound();

  const { supabase, user } = await getCurrentUser();
  if (!user) redirect({ href: `/login?next=/perfil/habilidades/${userSkillId}/prueba`, locale });

  const { data: us } = await supabase
    .from("user_skills")
    .select("id, skills(name_es, name_en)")
    .eq("id", userSkillId)
    .eq("user_id", user!.id)
    .maybeSingle();
  if (!us) notFound();

  const { data: tests } = await supabase
    .from("skill_tests")
    .select("id, task, status, score, level, feedback, created_at, followup_question, followup_started_at")
    .eq("user_skill_id", userSkillId)
    .order("created_at", { ascending: false })
    .limit(5);

  const open = (tests ?? []).find((x) => x.status === "open");
  const followup = (tests ?? []).find((x) => x.status === "followup");
  const graded = (tests ?? []).filter((x) => x.status === "graded");
  const name = skillName(us.skills as unknown as Skill, locale);

  return (
    <>
      <Link href="/perfil/habilidades" className="text-sm underline">← {t("back")}</Link>
      <h1 className="text-3xl font-bold">{t("title", { skill: name })}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t("lead")}</p>

      {!aiEnabled() ? (
        <p className="rounded-lg bg-amber-50 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t("err.disabled")}</p>
      ) : followup ? (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold">{t("followupTitle")}</h2>
          <div className="whitespace-pre-line rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">{followup.followup_question}</div>
          <FollowupForm testId={followup.id} startedAt={followup.followup_started_at} />
        </section>
      ) : open ? (
        <section className="flex flex-col gap-4">
          <div className="whitespace-pre-line rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">{open.task}</div>
          <AnswerForm testId={open.id} />
        </section>
      ) : (
        <StartTestForm userSkillId={userSkillId} />
      )}

      {graded.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">{t("results")}</h2>
          {graded.map((g) => (
            <div key={g.id} className="rounded-xl border border-zinc-200 p-4 text-sm dark:border-zinc-800">
              <p className="font-medium">{t("score", { score: g.score ?? 0, level: g.level ?? 1 })}</p>
              <p className="mt-1 text-zinc-600 dark:text-zinc-400">{g.feedback}</p>
            </div>
          ))}
        </section>
      )}
    </>
  );
}
