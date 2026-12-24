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
  const q = String(sp.q ?? "").trim().slice(0, 200);
  const min = Math.max(0, Math.min(100, Math.round(Number(sp.min ?? 0)) || 0));
  const t = await getTranslations({ locale, namespace: "Search" });
  const terms = q.split(/[,;]/).map((x) => x.trim()).filter((x) => x.length >= 2).slice(0, 5);

  const people: { userId: string; rows: Row[] }[] = [];
  let failed = false;
  if (terms.length) {
    const supabase = await createClient();
    const { data: matches, error } = await supabase.rpc("search_talent", { p_terms: terms, p_min: min });
    failed = Boolean(error);
    const found = (matches ?? []) as { user_id: string; user_skill_ids: number[] }[];
    if (found.length) {
      const { data, error: rowsError } = await supabase
        .from("user_skills")
        .select("id, user_id, declared_level, confidence, verified_level, skills(id, slug, name_es, name_en), evidences(id), endorsements(id), certifications(public_id, revoked_at, organizations(verified)), profiles!inner(username, full_name, headline, location)")
        .in("id", found.flatMap((m) => m.user_skill_ids))
        .order("confidence", { ascending: false });
      failed = Boolean(rowsError);
      const rows = (data ?? []) as unknown as Row[];
      for (const m of found) {
        const own = rows.filter((r) => r.user_id === m.user_id);
        if (own.length) people.push({ userId: m.user_id, rows: own });
      }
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
      <p className="-mt-3 text-xs text-zinc-500">{t("hint")}</p>
      {failed && <p className="text-red-600">{t("error")}</p>}
      {!failed && terms.length > 0 && people.length === 0 && <p className="text-zinc-500">{t("empty")}</p>}
      <ul className="flex flex-col gap-3">
        {people.map(({ userId, rows }) => {
          const person = rows[0].profiles;
          return (
            <li key={userId} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <Link href={`/u/${person.username}`} className="text-lg font-semibold underline">
                  {person.full_name ?? `@${person.username}`}
                </Link>
                {person.location && <span className="text-sm text-zinc-500">{person.location}</span>}
              </div>
              {person.headline && <p className="text-sm text-zinc-600 dark:text-zinc-400">{person.headline}</p>}
              {rows.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{skillName(r.skills, locale)}</span>
                  <SkillScore us={r} />
                </div>
              ))}
            </li>
          );
        })}
      </ul>
    </>
  );
}
