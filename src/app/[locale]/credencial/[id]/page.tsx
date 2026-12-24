import type { Metadata } from "next";
import { Suspense } from "react";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { Link } from "@/i18n/navigation";
import { getCredential, signingEnabled } from "@/lib/credentials";
import { siteUrl } from "@/lib/site";
import { skillName } from "@/lib/skills";
import { cardClass } from "@/lib/ui";

export async function generateMetadata({ params }: PageProps<"/[locale]/credencial/[id]">): Promise<Metadata> {
  const { locale, id } = await params;
  const row = await getCredential(id);
  if (!row) return {};
  const t = await getTranslations({ locale, namespace: "Metadata" });
  const person = row.user_skills.profiles;
  return {
    title: `${skillName(row.user_skills.skills, locale)} · SkillSpace`,
    description: t("credentialDescription", { name: person.full_name ?? `@${person.username}`, level: row.level }),
  };
}

export default function CredentialPage({ params }: PageProps<"/[locale]/credencial/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-12">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Credential params={params} />
      </Suspense>
    </main>
  );
}

async function Credential({ params }: { params: PageProps<"/[locale]/credencial/[id]">["params"] }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const row = await getCredential(id);
  if (!row) notFound();

  const t = await getTranslations({ locale, namespace: "Credential" });
  const ts = await getTranslations({ locale, namespace: "Skills" });
  const te = await getTranslations({ locale, namespace: "Endorse" });
  const format = await getFormatter({ locale });

  const person = row.user_skills.profiles;
  const personName = person.full_name ?? (person.username ? `@${person.username}` : te("someone"));
  const skill = skillName(row.user_skills.skills, locale);
  const certifier = row.organizations?.name ?? row.certifier?.full_name ?? (row.certifier?.username ? `@${row.certifier.username}` : te("someone"));
  const issued = new Date(row.created_at);

  const linkedIn = new URL("https://www.linkedin.com/profile/add");
  linkedIn.search = new URLSearchParams({
    startTask: "CERTIFICATION_NAME",
    name: `${skill}, ${ts("levelShort", { level: row.level })}`,
    organizationName: "SkillSpace",
    issueYear: String(issued.getUTCFullYear()),
    issueMonth: String(issued.getUTCMonth() + 1),
    certUrl: `${siteUrl}/${locale}/credencial/${row.public_id}`,
    certId: row.public_id,
  }).toString();

  const facts: [string, React.ReactNode][] = [
    [t("person"), person.username ? <Link key="p" href={`/u/${person.username}`} className="underline">{personName}</Link> : personName],
    [t("level"), `${ts("levelShort", { level: row.level })} · ${ts(`levels.${row.level}`)}`],
    [t("certifiedBy"), `${certifier}${row.organizations?.verified ? ` ✓ ${t("verifiedOrg")}` : ` (${t("unverified")})`}`],
    [t("project"), row.projects ? <Link key="j" href={`/proyectos/${row.projects.id}`} className="underline">{row.projects.title}</Link> : "—"],
    [t("date"), format.dateTime(issued, { dateStyle: "long", timeZone: "UTC" })],
  ];

  return (
    <>
      <p className={`self-start rounded-full px-3 py-1 text-sm font-medium ${row.revoked_at ? "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-200" : "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"}`}>
        {row.revoked_at ? t("revoked") : t("valid")}
      </p>
      <h1 className="text-3xl font-bold">{skill}</h1>
      <div className={cardClass}>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          {facts.map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-zinc-500">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <blockquote className="mt-4 border-l-2 border-zinc-300 pl-3 dark:border-zinc-700">{row.summary}</blockquote>
      </div>
      {!row.revoked_at && (
        <div className="flex flex-wrap gap-4 text-sm">
          <a href={linkedIn.toString()} target="_blank" rel="noopener noreferrer" className="rounded-full bg-zinc-900 px-5 py-2 text-white dark:bg-white dark:text-zinc-900">{t("addToLinkedIn")}</a>
          {signingEnabled() && (
            <a href={`/api/credentials/${row.public_id}?format=jwt`} className="rounded-full border border-zinc-300 px-5 py-2 dark:border-zinc-700">{t("download")}</a>
          )}
        </div>
      )}
      <p className="text-xs text-zinc-500">{t("explain")}</p>
    </>
  );
}
