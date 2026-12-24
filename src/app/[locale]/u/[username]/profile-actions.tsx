"use client";

import { useActionState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { inputClass } from "@/lib/ui";
import { reportProfile } from "../../account-actions";
import { moderateEvidence } from "../../skill-actions";

export function ReportForm({ profileId }: { profileId: string }) {
  const t = useTranslations("Report");
  const [state, action, pending] = useActionState(reportProfile, null);
  if (state?.ok) return <p className="mt-8 text-sm text-zinc-500">{t("sent")}</p>;
  return (
    <details className="mt-8 text-sm text-zinc-500">
      <summary className="cursor-pointer">{t("title")}</summary>
      <form action={action} className="mt-3 flex flex-col gap-2">
        <input type="hidden" name="profile_id" value={profileId} />
        <textarea name="reason" required minLength={10} maxLength={1000} rows={3} placeholder={t("placeholder")} aria-label={t("placeholder")} className={inputClass} />
        <button type="submit" disabled={pending} className="self-start underline disabled:opacity-60">{t("submit")}</button>
        {state && !state.ok && <p className="text-red-600">{t(state.message)}</p>}
      </form>
    </details>
  );
}

export function ModerateButton({ evidenceId }: { evidenceId: number }) {
  const t = useTranslations("Report");
  const [pending, start] = useTransition();
  return (
    <button type="button" disabled={pending} onClick={() => confirm(t("moderateConfirm")) && start(() => moderateEvidence(evidenceId))} className="ml-2 text-xs text-red-600">
      {t("moderate")}
    </button>
  );
}
