"use client";

import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { startTest, submitTest } from "../../../../test-actions";

const btn = "self-start rounded-full bg-zinc-900 px-6 py-3 text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900";

export function StartTestForm({ userSkillId }: { userSkillId: number }) {
  const t = useTranslations("Test");
  const locale = useLocale();
  const [state, action, pending] = useActionState(startTest, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="user_skill_id" value={userSkillId} />
      <input type="hidden" name="locale" value={locale} />
      <button type="submit" disabled={pending} className={btn}>{pending ? t("generating") : t("start")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}

export function AnswerForm({ testId }: { testId: number }) {
  const t = useTranslations("Test");
  const [state, action, pending] = useActionState(submitTest, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="test_id" value={testId} />
      <textarea
        name="answer"
        required
        minLength={40}
        maxLength={8000}
        rows={14}
        placeholder={t("answerPlaceholder")}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
      />
      <button type="submit" disabled={pending} className={btn}>{pending ? t("grading") : t("submit")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
