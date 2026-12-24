import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { getCurrentUser, type Profile } from "@/lib/supabase/server";
import { signOut } from "../actions";
import { siteUrl } from "@/lib/site";
import { DataAndAccount, GithubLink } from "./account-forms";
import { ProfileForm } from "./profile-form";

export default function ProfilePage({ params }: PageProps<"/[locale]/perfil">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Profile");

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-12">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <ProfileEditor locale={locale} />
      </Suspense>
    </main>
  );
}

async function ProfileEditor({ locale }: { locale: string }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect({ href: "/login", locale });

  const t = await getTranslations({ locale, namespace: "Profile" });
  const [{ data: profile }, { data: github }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, username, full_name, headline, bio, location")
      .eq("id", user!.id)
      .single<Profile>(),
    supabase.from("linked_accounts").select("handle").eq("user_id", user!.id).maybeSingle(),
  ]);

  if (!profile) return <p className="text-red-600">{t("saveError")}</p>;

  return (
    <>
      <div className="flex items-center justify-between text-sm text-zinc-600 dark:text-zinc-400">
        <span>{user!.email}</span>
        <form action={signOut}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="hover:underline">{t("signOut")}</button>
        </form>
      </div>
      <Link href="/perfil/habilidades" className="rounded-lg border border-zinc-200 p-4 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
        {t("manageSkills")} →
      </Link>
      <Link href="/perfil/organizaciones" className="rounded-lg border border-zinc-200 p-4 text-sm font-medium hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
        {t("manageOrganizations")} →
      </Link>
      {profile.username && (
        <Link href={`/u/${profile.username}`} className="text-sm underline">
          {t("viewPublic")}
        </Link>
      )}
      <ProfileForm profile={profile} />
      <GithubLink
        handle={github?.handle ?? null}
        profileUrl={profile.username ? `${siteUrl}/${locale}/u/${profile.username}` : null}
      />
      <DataAndAccount />
    </>
  );
}
