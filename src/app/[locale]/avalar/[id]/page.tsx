import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { skillName, type Skill } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";
import { EndorseForm } from "./endorse-form";

export default function EndorsePage({ params }: PageProps<"/[locale]/avalar/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-12">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Endorse params={params} />
      </Suspense>
    </main>
  );
}

async function Endorse({ params }: { params: PageProps<"/[locale]/avalar/[id]">["params"] }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Endorse" });
  const userSkillId = Number(id);
  if (!Number.isInteger(userSkillId)) notFound();

  const { supabase, user } = await getCurrentUser();
  const { data } = await supabase
    .from("user_skills")
    .select("id, user_id, skills(name_es, name_en), profiles(username, full_name)")
    .eq("id", userSkillId)
    .maybeSingle();
  if (!data) notFound();

  const skill = data.skills as unknown as Skill;
  const person = data.profiles as unknown as { username: string | null; full_name: string | null };
  const name = person.full_name ?? (person.username ? `@${person.username}` : t("someone"));

  return (
    <>
      <h1 className="text-3xl font-bold">{t("title", { name, skill: skillName(skill, locale) })}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      {!user ? (
        <Link href={`/login?next=/avalar/${userSkillId}`} className="self-start rounded-full bg-zinc-900 px-6 py-3 text-white dark:bg-white dark:text-zinc-900">
          {t("signInToEndorse")}
        </Link>
      ) : user.id === data.user_id ? (
        <p className="rounded-lg bg-amber-50 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-100">{t("ownSkill")}</p>
      ) : (
        <EndorseForm userSkillId={userSkillId} />
      )}
    </>
  );
}
