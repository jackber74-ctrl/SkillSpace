import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { cardClass } from "@/lib/ui";
import { OrganizationForm } from "./organization-form";

export default function OrganizationsPage({ params }: PageProps<"/[locale]/perfil/organizaciones">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Organizations");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-10">
      <div>
        <h1 className="text-3xl font-bold">{t("title")}</h1>
        <p className="mt-2 text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <Organizations locale={locale} />
      </Suspense>
    </main>
  );
}

async function Organizations({ locale }: { locale: string }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect({ href: "/login?next=/perfil/organizaciones", locale });
  const t = await getTranslations({ locale, namespace: "Organizations" });
  const { data } = await supabase
    .from("organizations")
    .select("id, name, website, verified")
    .eq("owner_id", user!.id)
    .order("created_at");
  return (
    <>
      {(data ?? []).map((o) => (
        <div key={o.id} className={cardClass}>
          <p className="font-semibold">{o.name}</p>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            {o.website && `${o.website} · `}{o.verified ? `✓ ${t("verified")}` : t("pending")}
          </p>
        </div>
      ))}
      <OrganizationForm key={data?.length ?? 0} />
    </>
  );
}
