import { Suspense } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LocaleSwitch } from "./locale-switch";

export function SiteHeader() {
  const t = useTranslations("Nav");
  return (
    <header className="border-b border-zinc-200 dark:border-zinc-800">
      <nav className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-4 text-sm">
        <Link href="/" className="text-lg font-semibold">SkillSpace</Link>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-zinc-700 dark:text-zinc-300">
          <Link href="/buscar" className="hover:underline">{t("search")}</Link>
          <Link href="/proyectos" className="hover:underline">{t("projects")}</Link>
          <Link href="/perfil/habilidades" className="hover:underline">{t("mySkills")}</Link>
          <Link href="/perfil" className="hover:underline">{t("profile")}</Link>
          <Suspense fallback={null}>
            <LocaleSwitch />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
