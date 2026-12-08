"use client";

import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

export function LocaleSwitch() {
  const locale = useLocale();
  const pathname = usePathname();
  const other = locale === "es" ? "en" : "es";
  return (
    <Link href={pathname} locale={other} className="hover:underline">
      {other === "en" ? "English" : "Español"}
    </Link>
  );
}
