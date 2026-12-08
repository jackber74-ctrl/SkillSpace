import { use } from "react";
import { useLocale, useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default function Home({ params }: PageProps<"/[locale]">) {
  const { locale: paramLocale } = use(params);
  setRequestLocale(paramLocale);
  const t = useTranslations("Home");
  const locale = useLocale();
  const other = locale === "es" ? "en" : "es";

  const cards = [
    { title: t("people"), text: t("peopleText") },
    { title: t("companies"), text: t("companiesText") },
    { title: t("projects"), text: t("projectsText") },
  ];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">
      <header className="flex items-center justify-between">
        <span className="text-lg font-semibold">SkillSpace</span>
        <Link
          href="/"
          locale={other}
          className="text-sm text-zinc-600 hover:underline dark:text-zinc-400"
        >
          {t("switch")}
        </Link>
      </header>

      <section className="flex flex-col items-start gap-6 py-24">
        <h1 className="text-5xl font-bold tracking-tight">{t("tagline")}</h1>
        <p className="max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          {t("lead")}
        </p>
        <button
          disabled
          className="rounded-full bg-zinc-900 px-6 py-3 text-white opacity-80 dark:bg-white dark:text-zinc-900"
        >
          {t("cta")} · {t("soon")}
        </button>
      </section>

      <section className="grid gap-6 sm:grid-cols-3">
        {cards.map((card) => (
          <div
            key={card.title}
            className="rounded-xl border border-zinc-200 p-6 dark:border-zinc-800"
          >
            <h2 className="mb-2 font-semibold">{card.title}</h2>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              {card.text}
            </p>
          </div>
        ))}
      </section>
    </main>
  );
}
