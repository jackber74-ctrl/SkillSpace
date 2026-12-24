import { Suspense, use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { LoginForm } from "./login-form";

export default function LoginPage({ params }: PageProps<"/[locale]/login">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Auth");

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
      <p className="text-xs text-zinc-500">
        {t.rich("consent", { link: (chunks) => <Link href="/privacidad" className="underline">{chunks}</Link> })}
      </p>
    </main>
  );
}
