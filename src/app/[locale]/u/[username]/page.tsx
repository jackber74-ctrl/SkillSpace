import { Suspense, use } from "react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { createClient, type Profile } from "@/lib/supabase/server";

export default function PublicProfilePage({
  params,
}: PageProps<"/[locale]/u/[username]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-6 py-12">
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <PublicProfile params={params} />
      </Suspense>
    </main>
  );
}

async function PublicProfile({
  params,
}: {
  params: PageProps<"/[locale]/u/[username]">["params"];
}) {
  const { locale, username } = await params;
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "Profile" });

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, full_name, headline, bio, location")
    .eq("username", username.toLowerCase())
    .maybeSingle<Profile>();

  if (!profile) notFound();

  return (
    <>
      <h1 className="text-4xl font-bold">{profile.full_name ?? `@${profile.username}`}</h1>
      <p className="text-zinc-500">@{profile.username}{profile.location ? ` · ${profile.location}` : ""}</p>
      {profile.headline && <p className="text-xl">{profile.headline}</p>}
      {profile.bio && <p className="whitespace-pre-line text-zinc-700 dark:text-zinc-300">{profile.bio}</p>}
      <section className="mt-8 rounded-xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">
        {t("skillsSoon")}
      </section>
    </>
  );
}
