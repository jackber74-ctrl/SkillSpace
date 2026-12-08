import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { headers } from "next/headers";
import { redirect } from "@/i18n/navigation";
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

  const [{ data: skills }, { data: areas }] = await Promise.all([
    supabase.from("user_skills").select(USER_SKILL_SELECT).eq("user_id", user!.id).order("confidence", { ascending: false }),
    supabase.from("skill_areas").select("id, name_es, name_en").order("id"),
  ]);

  const list = (skills ?? []) as unknown as UserSkill[];
  const testsEnabled = aiEnabled();

  return (
    <>
      <AddSkill areas={(areas ?? []).map((a) => ({ id: a.id, name: locale === "es" ? a.name_es : a.name_en }))} />
      <ul className="flex flex-col gap-4">
        {list.map((us) => (
          <SkillCard key={us.id} us={us} origin={origin} testsEnabled={testsEnabled} />
        ))}
      </ul>
    </>
  );
}
