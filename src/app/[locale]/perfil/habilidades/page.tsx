import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { Link, redirect } from "@/i18n/navigation";
import { USER_SKILL_SELECT, type UserSkill } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";
import { aiEnabled } from "@/lib/ai";
import { AddSkill } from "./add-skill";
import { SkillCard } from "./skill-card";

export default function MySkillsPage({ params }: PageProps<"/[locale]/perfil/habilidades">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Skills");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <MySkills locale={locale} />
      </Suspense>
    </main>
  );
}

async function MySkills({ locale }: { locale: string }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect({ href: "/login?next=/perfil/habilidades", locale });

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  const [{ data: skills }, { data: areas }, { data: profile }, { count: applications }] = await Promise.all([
    supabase.from("user_skills").select(USER_SKILL_SELECT).eq("user_id", user!.id).order("confidence", { ascending: false }),
    supabase.from("skill_areas").select("id, name_es, name_en").order("id"),
    supabase.from("profiles").select("username").eq("id", user!.id).single(),
    supabase.from("project_members").select("id", { count: "exact", head: true }).eq("user_id", user!.id),
  ]);

  const list = (skills ?? []) as unknown as UserSkill[];
  const testsEnabled = aiEnabled();
  const t = await getTranslations({ locale, namespace: "Skills" });
  const steps = [
    { key: "username", done: Boolean(profile?.username), href: "/perfil" },
    { key: "skill", done: list.length > 0 },
    { key: "evidence", done: list.some((s) => (s.evidences?.length ?? 0) > 0) },
    { key: "endorsement", done: list.some((s) => (s.endorsements?.length ?? 0) > 0) },
    { key: "project", done: (applications ?? 0) > 0, href: "/proyectos" },
  ];

  return (
    <>
      {steps.some((s) => !s.done) && (
        <section className="rounded-xl bg-emerald-50 p-5 text-sm dark:bg-emerald-950/40">
          <h2 className="mb-2 font-semibold">{t("stepsTitle", { done: steps.filter((s) => s.done).length, total: steps.length })}</h2>
          <ul className="flex flex-col gap-1">
            {steps.map((s) => (
              <li key={s.key} className={s.done ? "text-zinc-500 line-through" : ""}>
                {s.done ? "✓" : "○"} {s.href && !s.done ? <Link href={s.href} className="underline">{t(`steps.${s.key}`)}</Link> : t(`steps.${s.key}`)}
              </li>
            ))}
          </ul>
        </section>
      )}
      <AddSkill areas={(areas ?? []).map((a) => ({ id: a.id, name: locale === "es" ? a.name_es : a.name_en }))} />
      <ul className="flex flex-col gap-4">
        {list.map((us) => (
          <SkillCard key={us.id} us={us} origin={origin} testsEnabled={testsEnabled} />
        ))}
      </ul>
    </>
  );
}
