import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function SiteFooter() {
  const t = useTranslations("Nav");
  return (
    <footer className="mt-auto border-t border-zinc-200 dark:border-zinc-800">
      <div className="mx-auto max-w-5xl px-6 py-6 text-sm text-zinc-500">
        <Link href="/privacidad" className="hover:underline">{t("privacy")}</Link>
      </div>
    </footer>
  );
}
