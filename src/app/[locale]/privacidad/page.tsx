import { use } from "react";
import { useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";

const SECTIONS = ["collect", "public", "ai", "providers", "rights", "keep"] as const;

export default function PrivacyPage({ params }: PageProps<"/[locale]/privacidad">) {
  const { locale } = use(params);
  setRequestLocale(locale);
  const t = useTranslations("Privacy");
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-12">
      <h1 className="text-3xl font-bold">{t("title")}</h1>
      <p className="text-zinc-600 dark:text-zinc-400">{t("lead")}</p>
      {SECTIONS.map((s) => (
        <section key={s}>
          <h2 className="mb-1 text-xl font-semibold">{t(`${s}.title`)}</h2>
          <p>{t(`${s}.text`)}</p>
        </section>
      ))}
      {contact && <p>{t("contact")} <a href={`mailto:${contact}`} className="underline">{contact}</a></p>}
    </main>
  );
}
