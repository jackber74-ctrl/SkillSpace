import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SkillScore } from "@/components/skill-badge";
import { Link } from "@/i18n/navigation";
import { skillName, type UserSkill } from "@/lib/skills";
import { createClient } from "@/lib/supabase/server";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export default function SearchPage({ params, searchParams }: PageProps<"/[locale]/buscar">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Search");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Results locale={locale} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Row = UserSkill & { profiles: { username: string | null; full_name: string | null; headline: string | null; location: string | null } };

async function Results({ locale, searchParams }: { locale: string; searchParams: PageProps<"/[locale]/buscar">["searchParams"] }) {
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim().replace(/[%_,()]/g, " ").slice(0, 60);
  const min = Math.max(0, Math.min(100, Number(sp.min ?? 0) || 0));
  const t = await getTranslations({ locale, namespace: "Search" });

  let rows: Row[] = [];
  if (q.length >= 2) {
    const supabase = await createClient();
    const { data: skills } = await supabase
      .from("skills")
      .select("id")
      .eq("status", "approved")
      .or(`name_es.ilike.%${q}%,name_en.ilike.%${q}%`)
      .limit(50);
    const ids = (skills ?? []).map((s) => s.id);
    if (ids.length) {
      const { data } = await supabase
        .from("user_skills")
        .select("id, user_id, declared_level, confidence, verified_level, skills(id, slug, name_es, name_en), evidences(id), endorsements(id), profiles!inner(username, full_name, headline, location)")
        .in("skill_id", ids)
        .gte("confidence", min)
        .not("profiles.username", "is", null)
        .order("confidence", { ascending: false })
        .limit(50);
      rows = (data ?? []) as unknown as Row[];
    }
  }

  return (
    <>
      <form className="flex flex-col gap-2 sm:flex-row">
        <input name="q" defaultValue={q} placeholder={t("placeholder")} className={`${input} flex-1`} />
        <select name="min" defaultValue={String(min)} className={input} aria-label={t("minConfidence")}>
          <option value="0">{t("any")}</option>
          <option value="20">{t("atLeast", { value: 20 })}</option>
          <option value="40">{t("atLeast", { value: 40 })}</option>
          <option value="70">{t("atLeast", { value: 70 })}</option>
        </select>
        <button type="submit" className="rounded-lg bg-zinc-900 px-5 py-2 text-white dark:bg-white dark:text-zinc-900">{t("submit")}</button>
      </form>
      {q.length >= 2 && rows.length === 0 && <p className="text-zinc-500">{t("empty")}</p>}
      <ul className="flex flex-col gap-3">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link href={`/u/${r.profiles.username}`} className="text-lg font-semibold underline">
                {r.profiles.full_name ?? `@${r.profiles.username}`}
              </Link>
              <span className="text-sm text-zinc-500">{skillName(r.skills, locale)}{r.profiles.location ? ` · ${r.profiles.location}` : ""}</span>
            </div>
            {r.profiles.headline && <p className="text-sm text-zinc-600 dark:text-zinc-400">{r.profiles.headline}</p>}
            <SkillScore us={r} />
          </li>
        ))}
      </ul>
    </>
  );
}
