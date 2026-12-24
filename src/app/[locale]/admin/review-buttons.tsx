"use client";

import { useTransition } from "react";
import { useTranslations } from "next-intl";
import { resolveReport } from "../account-actions";
import { verifyOrganization } from "../project-actions";
import { reviewSkill } from "../skill-actions";

export function ReviewButtons({ skillId }: { skillId: number }) {
  const t = useTranslations("Admin");
  const [pending, start] = useTransition();
  return (
    <span className="flex gap-2 text-sm">
      <button disabled={pending} onClick={() => start(() => reviewSkill(skillId, "approved"))} className="rounded-lg bg-emerald-600 px-3 py-1 text-white">{t("approve")}</button>
      <button disabled={pending} onClick={() => start(() => reviewSkill(skillId, "rejected"))} className="rounded-lg border border-zinc-300 px-3 py-1 dark:border-zinc-700">{t("reject")}</button>
    </span>
  );
}

export function VerifyButton({ organizationId, verified }: { organizationId: number; verified: boolean }) {
  const t = useTranslations("Admin");
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      onClick={() => start(() => verifyOrganization(organizationId, !verified))}
      className={`shrink-0 rounded-lg px-3 py-1 ${verified ? "border border-zinc-300 dark:border-zinc-700" : "bg-emerald-600 text-white"}`}
    >
      {verified ? t("unverify") : t("verify")}
    </button>
  );
}

export function ResolveButton({ reportId }: { reportId: number }) {
  const t = useTranslations("Admin");
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} onClick={() => start(() => resolveReport(reportId))} className="shrink-0 rounded-lg border border-zinc-300 px-3 py-1 dark:border-zinc-700">
      {t("resolve")}
    </button>
  );
}
