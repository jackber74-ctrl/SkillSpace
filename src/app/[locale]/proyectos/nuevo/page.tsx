import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getCurrentUser } from "@/lib/supabase/server";
import { ProjectForm } from "./project-form";

export default function NewProjectPage({ params }: PageProps<"/[locale]/proyectos/nuevo">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Projects");
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-6 py-10">
      <h1 className="text-3xl font-bold">{t("publish")}</h1>
      <Suspense fallback={<p className="text-zinc-500">…</p>}>
        <NewProject locale={locale} />
      </Suspense>
    </main>
  );
}

async function NewProject({ locale }: { locale: string }) {
  const { supabase, user } = await getCurrentUser();
  if (!user) redirect({ href: "/login?next=/proyectos/nuevo", locale });
  const { data } = await supabase
    .from("organizations")
    .select("id, name, verified")
    .eq("owner_id", user!.id)
    .order("name");
  return <ProjectForm organizations={data ?? []} />;
}
