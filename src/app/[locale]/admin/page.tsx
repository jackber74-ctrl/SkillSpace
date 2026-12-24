import { Suspense, use } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { Link } from "@/i18n/navigation";
import { ResolveButton, ReviewButtons, VerifyButton } from "./review-buttons";

export default function AdminPage({ params }: PageProps<"/[locale]/admin">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Admin locale={locale} />
      </Suspense>
    </main>
  );
}

async function Admin({ locale }: { locale: string }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) notFound();
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", user.id).single();
  if (!me?.is_admin) notFound();

  const t = await getTranslations({ locale, namespace: "Admin" });
  const [{ data: pending }, { count: people }, { count: skills }, { count: endorsements }, { data: organizations }, { data: reports }] = await Promise.all([
    supabase.from("skills").select("id, name_es, name_en, created_at, skill_areas(name_es, name_en)").eq("status", "pending").order("created_at"),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase.from("user_skills").select("id", { count: "exact", head: true }),
    supabase.from("endorsements").select("id", { count: "exact", head: true }),
    supabase.from("organizations").select("id, name, website, description, verified").order("verified").order("created_at"),
    supabase.from("reports").select("id, reason, profiles!reports_profile_id_fkey(username, full_name)").is("resolved_at", null).order("created_at"),
  ]);

  return (
    <>
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        {t("stats", { people: people ?? 0, skills: skills ?? 0, endorsements: endorsements ?? 0 })}
      </p>
      <h2 className="text-xl font-semibold">{t("pending")}</h2>
      {(pending ?? []).length === 0 && <p className="text-zinc-500">{t("none")}</p>}
      <ul className="flex flex-col gap-2">
        {(pending ?? []).map((s) => (
          <li key={s.id} className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
            <span>
              <strong>{s.name_es}</strong> / {s.name_en}
              <span className="ml-2 text-xs text-zinc-500">
                {(s.skill_areas as unknown as { name_es: string; name_en: string })[locale === "es" ? "name_es" : "name_en"]}
              </span>
            </span>
            <ReviewButtons skillId={s.id} />
          </li>
        ))}
      </ul>
      <h2 className="text-xl font-semibold">{t("reports")}</h2>
      {(reports ?? []).length === 0 && <p className="text-zinc-500">{t("noReports")}</p>}
      <ul className="flex flex-col gap-2">
        {(reports ?? []).map((r) => {
          const person = r.profiles as unknown as { username: string | null; full_name: string | null };
          return (
            <li key={r.id} className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
              <span>
                {person.username ? <Link href={`/u/${person.username}`} className="font-semibold underline">{person.full_name ?? `@${person.username}`}</Link> : person.full_name}
                <span className="block text-zinc-500">{r.reason}</span>
              </span>
              <ResolveButton reportId={r.id} />
            </li>
          );
        })}
      </ul>
      <h2 className="text-xl font-semibold">{t("organizations")}</h2>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t("organizationsHelp")}</p>
      {(organizations ?? []).length === 0 && <p className="text-zinc-500">{t("noOrganizations")}</p>}
      <ul className="flex flex-col gap-2">
        {(organizations ?? []).map((o) => (
          <li key={o.id} className="flex items-center justify-between gap-4 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <span>
              <strong>{o.name}</strong>
              {o.website && <> · <a href={o.website} target="_blank" rel="noopener noreferrer nofollow" className="underline">{o.website}</a></>}
              {o.description && <span className="block text-zinc-500">{o.description}</span>}
            </span>
            <VerifyButton organizationId={o.id} verified={o.verified} />
          </li>
        ))}
      </ul>
    </>
  );
}
