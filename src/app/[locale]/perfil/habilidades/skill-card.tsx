"use client";

import { useActionState, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LEVELS, skillName, type UserSkill } from "@/lib/skills";
import { FileUpload } from "./file-upload";
import { SkillScoreClient } from "./skill-score-client";
import { addEvidence, removeEvidence, removeSkill, updateLevel } from "../../skill-actions";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900";

export function SkillCard({ us, origin, testsEnabled }: { us: UserSkill; origin: string; testsEnabled: boolean }) {
  const t = useTranslations("Skills");
  const locale = useLocale();
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [state, action, adding] = useActionState(addEvidence, null);
  const endorseUrl = `${origin}/${locale}/avalar/${us.id}`;

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 className="text-lg font-semibold">{skillName(us.skills, locale)}</h3>
        <div className="flex items-center gap-2 text-sm">
          <select
            defaultValue={us.declared_level}
            disabled={pending}
            onChange={(e) => start(() => updateLevel(us.id, Number(e.target.value)))}
            className={input}
            aria-label={t("yourLevel")}
          >
            {LEVELS.map((l) => (
              <option key={l} value={l}>{t("levelShort", { level: l })} · {t(`levels.${l}`)}</option>
            ))}
          </select>
          <button
            type="button"
            disabled={pending}
            onClick={() => confirm(t("removeConfirm")) && start(() => removeSkill(us.id))}
            className="text-red-600 hover:underline"
          >
            {t("remove")}
          </button>
        </div>
      </div>

      <SkillScoreClient us={us} />

      <div className="rounded-lg bg-zinc-50 p-3 text-sm dark:bg-zinc-900">
        <p className="mb-2 font-medium">{t("askEndorsement")}</p>
        <div className="flex gap-2">
          <input readOnly value={endorseUrl} className={`${input} flex-1`} onFocus={(e) => e.target.select()} />
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(endorseUrl).then(() => setCopied(true))}
            className="rounded-lg border border-zinc-300 px-3 dark:border-zinc-700"
          >
            {copied ? t("copied") : t("copy")}
          </button>
        </div>
        <p className="mt-1 text-xs text-zinc-500">
          {t("endorsementsCount", { count: us.endorsements?.length ?? 0 })}
        </p>
      </div>

      {testsEnabled && (
        <a href={`/${locale}/perfil/habilidades/${us.id}/prueba`} className="self-start text-sm font-medium underline">
          {t("takeTest")}
        </a>
      )}

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{t("evidenceTitle")}</p>
        {(us.evidences ?? []).map((e) => (
          <div key={e.id} className="flex items-center justify-between gap-2 text-sm">
            <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="truncate underline">{e.title}</a>
            <button type="button" disabled={pending} onClick={() => start(() => removeEvidence(e.id))} className="text-xs text-red-600">
              {t("remove")}
            </button>
          </div>
        ))}
        <form action={action} className="flex flex-col gap-2 sm:flex-row">
          <input type="hidden" name="user_skill_id" value={us.id} />
          <input name="title" required minLength={2} maxLength={120} placeholder={t("evidenceName")} className={`${input} sm:w-1/3`} />
          <input name="url" type="url" required placeholder="https://…" className={`${input} flex-1`} />
          <button type="submit" disabled={adding} className="rounded-lg bg-zinc-900 px-3 py-2 text-sm text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900">
            {t("addEvidence")}
          </button>
        </form>
        {state && !state.ok && <p className="text-xs text-red-600">{t(`msg.${state.message}`)}</p>}
        <p className="text-xs text-zinc-500">{t("evidenceHint")}</p>
        <FileUpload userSkillId={us.id} />
      </div>
    </li>
  );
}
