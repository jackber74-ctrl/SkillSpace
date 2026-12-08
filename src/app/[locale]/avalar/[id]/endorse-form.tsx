"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { LEVELS, RELATIONSHIPS } from "@/lib/skills";
import { endorse } from "../../skill-actions";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function EndorseForm({ userSkillId }: { userSkillId: number }) {
  const t = useTranslations("Endorse");
  const ts = useTranslations("Skills");
  const [state, action, pending] = useActionState(endorse, null);

  if (state?.ok) return <p className="rounded-lg bg-emerald-50 p-4 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">{t("thanks")}</p>;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="user_skill_id" value={userSkillId} />
      <label className="flex flex-col gap-1 text-sm">
        {t("level")}
        <select name="level" required defaultValue="" className={input}>
          <option value="" disabled>—</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>{ts("levelShort", { level: l })} · {ts(`levels.${l}`)}: {ts(`levelHelp.${l}`)}</option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("relationship")}
        <select name="relationship" required defaultValue="" className={input}>
          <option value="" disabled>—</option>
          {RELATIONSHIPS.map((r) => <option key={r} value={r}>{t(`rel.${r}`)}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("comment")}
        <textarea name="comment" maxLength={500} rows={4} className={input} />
      </label>
      <p className="text-xs text-zinc-500">{t("honesty")}</p>
      <button type="submit" disabled={pending} className="self-start rounded-full bg-zinc-900 px-6 py-3 text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900">
        {t("submit")}
      </button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
