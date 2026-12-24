import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { skillName, type Skill } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";
import { buttonClass, cardClass } from "@/lib/ui";

export default function ProjectsPage({ params }: PageProps<"/[locale]/proyectos">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Projects");

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      </div>
      <Link href="/proyectos/nuevo" className={buttonClass}>{t("publish")}</Link>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <ProjectLists locale={locale} />
      </Suspense>
    </main>
  );
}

type Row = {
  id: number;
  title: string;
  status: string;
  organizations: { name: string; verified: boolean } | null;
  project_skills: { skills: Skill }[];
  project_members?: { status: string }[];
};

const SELECT = "id, title, status, organizations(name, verified), project_skills(skills(id, slug, name_es, name_en))";

async function ProjectLists({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: "Projects" });
  const { supabase, user } = await getCurrentUser();

  const [open, owned, joined] = await Promise.all([
    supabase.from("projects").select(SELECT).eq("status", "open").order("created_at", { ascending: false }).limit(50),
    user ? supabase.from("projects").select(`${SELECT}, project_members(status)`).eq("owner_id", user.id).order("created_at", { ascending: false }).limit(50) : null,
    user ? supabase.from("project_members").select(`projects(${SELECT})`).eq("user_id", user.id).order("created_at", { ascending: false }).limit(50) : null,
  ]);

  const mine = [
    ...((owned?.data ?? []) as unknown as Row[]),
    ...((joined?.data ?? []) as unknown as { projects: Row }[]).map((m) => m.projects),
  ];
  const others = ((open.data ?? []) as unknown as Row[]).filter((p) => !mine.some((m) => m.id === p.id));

  return (
    <>
      {mine.length > 0 && <ProjectList title={t("mine")} rows={mine} locale={locale} />}
      <ProjectList title={t("open")} rows={others} locale={locale} empty={open.error ? t("err.error") : t("empty")} />
    </>
  );
}

const toReview = (p: Row) => p.project_members?.filter((m) => m.status === "applied").length ?? 0;

function ProjectList({ title, rows, locale, empty }: { title: string; rows: Row[]; locale: string; empty?: string }) {
  const t = useTranslations("Projects");
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      {rows.length === 0 && <p className="text-zinc-500">{empty}</p>}
      <ul className="flex flex-col gap-3">
        {rows.map((p) => (
          <li key={p.id} className={cardClass}>
            <Link href={`/proyectos/${p.id}`} className="text-lg font-semibold underline">{p.title}</Link>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {t(`status.${p.status}`)}
              {p.organizations && ` · ${p.organizations.name}${p.organizations.verified ? " ✓" : ""}`}
            </p>
            {toReview(p) > 0 && <p className="text-sm font-medium text-amber-700 dark:text-amber-400">{t("toReview", { count: toReview(p) })}</p>}
            <p className="mt-2 text-sm">{p.project_skills.map((s) => skillName(s.skills, locale)).join(" · ")}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
