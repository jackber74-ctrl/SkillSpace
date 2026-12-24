import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { skillName, type Skill } from "@/lib/skills";
import { getCurrentUser } from "@/lib/supabase/server";
import { buttonClass, cardClass } from "@/lib/ui";
import { ApplyForm, CertifyForm, CloseButton, DecideButtons, RevokeButton, WithdrawButton } from "./project-forms";

export default function ProjectPage({ params }: PageProps<"/[locale]/proyectos/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <ProjectDetail params={params} />
      </Suspense>
    </main>
  );
}

type Person = { username: string | null; full_name: string | null };
type Project = {
  id: number;
  owner_id: string | null;
  title: string;
  description: string;
  status: string;
  profiles: Person | null;
  organizations: { name: string; website: string | null; verified: boolean } | null;
  project_skills: { min_level: number; skills: Skill }[];
};
type Member = { id: number; user_id: string; message: string | null; status: string; profiles: Person };
type Certified = {
  public_id: string;
  level: number;
  revoked_at: string | null;
  user_skills: { user_id: string; skill_id: number; skills: Skill; profiles: Person };
};

async function ProjectDetail({ params }: { params: PageProps<"/[locale]/proyectos/[id]">["params"] }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const projectId = Number(id);
  if (!Number.isSafeInteger(projectId) || projectId < 1) notFound();

  const t = await getTranslations({ locale, namespace: "Projects" });
  const ts = await getTranslations({ locale, namespace: "Skills" });
  const te = await getTranslations({ locale, namespace: "Endorse" });
  const { supabase, user } = await getCurrentUser();

  const { data } = await supabase
    .from("projects")
    .select("id, owner_id, title, description, status, profiles(username, full_name), organizations(name, website, verified), project_skills(min_level, skills(id, slug, name_es, name_en))")
    .eq("id", projectId)
    .maybeSingle();
  if (!data) notFound();
  const project = data as unknown as Project;
  const isOwner = Boolean(user) && user?.id === project.owner_id;

  const [{ data: memberRows }, { data: certifiedRows }] = await Promise.all([
    user
      ? supabase.from("project_members").select("id, user_id, message, status, profiles(username, full_name)").eq("project_id", projectId).order("created_at")
      : { data: [] },
    supabase.from("certifications").select("public_id, level, revoked_at, user_skills(user_id, skill_id, skills(id, slug, name_es, name_en), profiles(username, full_name))").eq("project_id", projectId).order("created_at"),
  ]);
  const members = (memberRows ?? []) as unknown as Member[];
  const certified = (certifiedRows ?? []) as unknown as Certified[];
  const application = members.find((m) => m.user_id === user?.id);

  const personName = (p: Person) => p.full_name ?? (p.username ? `@${p.username}` : te("someone"));
  const personLink = (p: Person) =>
    p.username ? <Link href={`/u/${p.username}`} className="font-medium underline">{personName(p)}</Link> : personName(p);
  const skills = project.project_skills;

  return (
    <>
      <div>
        <Link href="/proyectos" className="text-sm underline">← {t("title")}</Link>
        <h1 className="mt-2 text-3xl font-bold">{project.title}</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {t(`status.${project.status}`)} · {project.organizations ? project.organizations.name : project.profiles ? personLink(project.profiles) : te("someone")}
          {project.organizations?.verified && ` ✓ ${t("verifiedOrg")}`}
        </p>
      </div>
      <p className="whitespace-pre-line">{project.description}</p>

      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("skills")}</h2>
        <ul className="flex flex-wrap gap-2 text-sm">
          {skills.map((s) => (
            <li key={s.skills.id} className="rounded-full border border-zinc-300 px-3 py-1 dark:border-zinc-700">
              {skillName(s.skills, locale)} · {t("fromLevel", { level: s.min_level })}
            </li>
          ))}
        </ul>
      </section>

      {!isOwner && project.status === "open" && !application && (
        user ? <ApplyForm projectId={project.id} /> : (
          <Link href={`/login?next=/proyectos/${project.id}`} className={buttonClass}>{t("signInToApply")}</Link>
        )
      )}
      {application && (
        <div className={`${cardClass} flex flex-wrap items-center justify-between gap-3 text-sm`}>
          <span>{t(`application.${application.status}`)}</span>
          {application.status === "applied" && <WithdrawButton projectId={project.id} />}
        </div>
      )}

      {isOwner && (
        <section className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">{t("team")}</h2>
            <span className="flex gap-4 text-sm">
              <Link
                href={`/buscar?q=${encodeURIComponent(skills.slice(0, 5).map((s) => skillName(s.skills, locale).replace(/[,;]/g, " ")).join(", "))}`}
                className="underline"
              >
                {t("findTalent")}
              </Link>
              {project.status === "open" && <CloseButton projectId={project.id} />}
            </span>
          </div>
          {members.length === 0 && <p className="text-zinc-500">{t("noApplications")}</p>}
          {members.map((m) => {
            const pendingSkills = skills.filter(
              (s) => !certified.some((c) => c.user_skills.user_id === m.user_id && c.user_skills.skill_id === s.skills.id),
            );
            return (
              <div key={m.id} className={`${cardClass} flex flex-col gap-3`}>
                <p className="text-sm">{personLink(m.profiles)} · {t(`member.${m.status}`)}</p>
                {m.message && <p className="whitespace-pre-line text-sm text-zinc-600 dark:text-zinc-400">{m.message}</p>}
                {m.status === "applied" && <DecideButtons memberId={m.id} />}
                {m.status === "accepted" && pendingSkills.length > 0 && (
                  <CertifyForm
                    key={pendingSkills.length}
                    memberId={m.id}
                    skills={pendingSkills.map((s) => ({ id: s.skills.id, name: skillName(s.skills, locale) }))}
                  />
                )}
              </div>
            );
          })}
        </section>
      )}

      {certified.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-semibold">{t("certified")}</h2>
          <ul className="flex flex-col gap-2 text-sm">
            {certified.map((c) => (
              <li key={c.public_id} className="flex flex-wrap items-center gap-2">
                {personLink(c.user_skills.profiles)} · {skillName(c.user_skills.skills, locale)} · {ts("levelShort", { level: c.level })}
                <Link href={`/credencial/${c.public_id}`} className="underline">{t("viewCredential")}</Link>
                {c.revoked_at ? <span className="text-red-600">{t("revoked")}</span> : isOwner && <RevokeButton publicId={c.public_id} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
