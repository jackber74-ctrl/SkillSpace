import { Suspense } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { SkillScore } from "@/components/skill-badge";
import { Link } from "@/i18n/navigation";
import { skillName, USER_SKILL_SELECT, type UserSkill } from "@/lib/skills";
import { createClient, type Profile } from "@/lib/supabase/server";

export default function PublicProfilePage({ params }: PageProps<"/[locale]/u/[username]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-6 py-12">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <PublicProfile params={params} />
      </Suspense>
    </main>
  );
}

async function PublicProfile({ params }: { params: PageProps<"/[locale]/u/[username]">["params"] }) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Profile" });
  const ts = await getTranslations({ locale, namespace: "Skills" });
  const te = await getTranslations({ locale, namespace: "Endorse" });
  const tc = await getTranslations({ locale, namespace: "Credential" });

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, headline, bio, location")
    .eq("username", username.toLowerCase())
    .maybeSingle<Profile>();
  if (!profile) notFound();

  const { data } = await supabase
    .from("user_skills")
    .select(USER_SKILL_SELECT)
    .eq("user_id", profile.id)
    .order("confidence", { ascending: false });
  const skills = (data ?? []) as unknown as UserSkill[];

  return (
    <>
      <h1 className="text-4xl font-bold">{profile.full_name ?? `@${profile.username}`}</h1>
      <p className="text-zinc-500">@{profile.username}{profile.location ? ` · ${profile.location}` : ""}</p>
      {profile.headline && <p className="text-xl">{profile.headline}</p>}
      {profile.bio && <p className="whitespace-pre-line text-zinc-700 dark:text-zinc-300">{profile.bio}</p>}

      <h2 className="mt-8 text-2xl font-semibold">{ts("mapTitle")}</h2>
      {skills.length === 0 && <p className="text-zinc-500">{t("noSkills")}</p>}
      <ul className="flex flex-col gap-4">
        {skills.map((us) => (
          <li key={us.id} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold">{skillName(us.skills, locale)}</h3>
              <Link href={`/avalar/${us.id}`} className="text-sm underline">{te("cta")}</Link>
            </div>
            <SkillScore us={us} />
            {(us.certifications ?? []).filter((c) => !c.revoked_at).map((c) => (
              <div key={c.public_id} className="rounded-lg bg-violet-50 p-3 text-sm dark:bg-violet-950/40">
                <p>{c.summary}</p>
                <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  {c.organizations?.name ?? c.profiles?.full_name ?? (c.profiles?.username ? `@${c.profiles.username}` : te("someone"))}
                  {c.organizations?.verified && ` ✓ ${tc("verifiedOrg")}`}
                  {" · "}{c.projects?.title} · {ts("levelShort", { level: c.level })}
                  {" · "}<Link href={`/credencial/${c.public_id}`} className="underline">{tc("view")}</Link>
                </p>
              </div>
            ))}
            {(us.evidences ?? []).length > 0 && (
              <ul className="flex flex-col gap-1 text-sm">
                {us.evidences!.map((e) => (
                  <li key={e.id}>
                    <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="underline">{e.title}</a>
                  </li>
                ))}
              </ul>
            )}
            {(us.endorsements ?? []).map((e) => (
              <blockquote key={e.id} className="border-l-2 border-zinc-300 pl-3 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
                {e.comment && <p>“{e.comment}”</p>}
                <p className="text-xs">
                  {e.profiles?.username ? (
                    <Link href={`/u/${e.profiles.username}`} className="underline">{e.profiles.full_name ?? `@${e.profiles.username}`}</Link>
                  ) : (e.profiles?.full_name ?? te("someone"))}
                  {" · "}{te(`rel.${e.relationship}`)} · {ts("levelShort", { level: e.level })}
                </p>
              </blockquote>
            ))}
          </li>
        ))}
      </ul>
    </>
  );
}
