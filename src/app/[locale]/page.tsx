import { use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default function Home({ params }: PageProps<"/[locale]">) {
  const { locale: paramLocale } = use(params);
  setRequestLocale(paramLocale);
  const t = useTranslations("Home");

  const cards = [
    { title: t("people"), text: t("peopleText") },
    { title: t("companies"), text: t("companiesText") },
    { title: t("projects"), text: t("projectsText") },
  ];

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-6 py-10">

      <section className="flex flex-col items-start gap-6 py-24">
        <h1 className="text-5xl font-bold tracking-tight">{t("tagline")}</h1>
        <p className="max-w-2xl text-lg text-zinc-600 dark:text-zinc-400">
          {t("lead")}
        </p>
        <Link
          href="/login"
          className="rounded-full bg-zinc-900 px-6 py-3 text-white dark:bg-white dark:text-zinc-900"
        >
          {t("cta")}
        </Link>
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

      <section className="py-20">
        <h2 className="mb-6 text-3xl font-bold tracking-tight">{t("howTitle")}</h2>
        <ol className="grid gap-6 sm:grid-cols-4">
          {(["declare", "back", "project", "share"] as const).map((step, i) => (
            <li key={step}>
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{i + 1}</p>
              <h3 className="font-semibold">{t(`how.${step}`)}</h3>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t(`how.${step}Text`)}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="pb-20">
        <h2 className="text-3xl font-bold tracking-tight">{t("scoreTitle")}</h2>
        <p className="mt-2 max-w-2xl text-zinc-600 dark:text-zinc-400">{t("scoreLead")}</p>
        <ul className="mt-6 flex max-w-2xl flex-col gap-3 text-sm">
          {([["project", 35], ["test", 25], ["endorsement", 10], ["evidence", 5]] as const).map(([key, points]) => (
            <li key={key} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
              <span>{t(`score.${key}`)}</span>
              <span className="font-semibold">{t("points", { points })}</span>
              <span className="col-span-2 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800">
                <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(points / 35) * 100}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
