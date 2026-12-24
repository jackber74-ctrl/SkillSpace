"use client";

import { useActionState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { LEVELS } from "@/lib/skills";
import { buttonClass, cardClass, inputClass } from "@/lib/ui";
import {
  applyToProject,
  certifyContribution,
  closeProject,
  decideApplication,
  revokeCertification,
  withdrawApplication,
} from "../../project-actions";

export function ApplyForm({ projectId }: { projectId: number }) {
  const t = useTranslations("Projects");
  const [state, action, pending] = useActionState(applyToProject, null);
  return (
    <form action={action} className={`${cardClass} flex flex-col gap-3`}>
      <input type="hidden" name="project_id" value={projectId} />
      <label className="flex flex-col gap-1 text-sm">
        {t("applyMessage")}
        <textarea name="message" maxLength={1000} rows={4} className={inputClass} />
      </label>
      <p className="text-xs text-zinc-500">{t("applyNote")}</p>
      <button type="submit" disabled={pending} className={buttonClass}>{t("apply")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}

function ActionButton({ label, run, confirmText, className = "underline" }: {
  label: string;
  run: () => Promise<void>;
  confirmText?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => (!confirmText || confirm(confirmText)) && start(run)}
      className={`${className} disabled:opacity-60`}
    >
      {label}
    </button>
  );
}

export function WithdrawButton({ projectId }: { projectId: number }) {
  const t = useTranslations("Projects");
  return <ActionButton label={t("withdraw")} run={() => withdrawApplication(projectId)} />;
}

export function CloseButton({ projectId }: { projectId: number }) {
  const t = useTranslations("Projects");
  return <ActionButton label={t("close")} confirmText={t("closeConfirm")} run={() => closeProject(projectId)} />;
}

export function RevokeButton({ publicId }: { publicId: string }) {
  const t = useTranslations("Projects");
  return <ActionButton label={t("revoke")} confirmText={t("revokeConfirm")} className="text-red-600 underline" run={() => revokeCertification(publicId)} />;
}

export function DecideButtons({ memberId }: { memberId: number }) {
  const t = useTranslations("Projects");
  return (
    <span className="flex gap-2 text-sm">
      <ActionButton label={t("accept")} className="rounded-lg bg-emerald-600 px-3 py-1 text-white" run={() => decideApplication(memberId, true)} />
      <ActionButton label={t("decline")} className="rounded-lg border border-zinc-300 px-3 py-1 dark:border-zinc-700" run={() => decideApplication(memberId, false)} />
    </span>
  );
}

export function CertifyForm({ memberId, skills }: { memberId: number; skills: { id: number; name: string }[] }) {
  const t = useTranslations("Projects");
  const ts = useTranslations("Skills");
  const [state, action, pending] = useActionState(certifyContribution, null);
  return (
    <form action={action} className="flex flex-col gap-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
      <p className="font-medium">{t("certifyTitle")}</p>
      <input type="hidden" name="member_id" value={memberId} />
      <div className="flex flex-col gap-2 sm:flex-row">
        <select name="skill_id" required aria-label={t("skills")} className={inputClass}>
          {skills.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <select name="level" required defaultValue="" aria-label={t("levelShown")} className={inputClass}>
          <option value="" disabled>{t("levelShown")}</option>
          {LEVELS.map((l) => <option key={l} value={l}>{ts("levelShort", { level: l })}: {ts(`levelHelp.${l}`)}</option>)}
        </select>
      </div>
      <textarea name="summary" required minLength={20} maxLength={600} rows={3} placeholder={t("summaryHint")} aria-label={t("summaryHint")} className={inputClass} />
      <button type="submit" disabled={pending} className={buttonClass}>{t("certify")}</button>
      {state && !state.ok && <p className="text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
