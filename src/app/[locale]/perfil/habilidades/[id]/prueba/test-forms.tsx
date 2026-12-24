"use client";

import { useActionState, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { startTest, submitFollowup, submitTest } from "../../../../test-actions";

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
      <button type="submit" disabled={pending} className={btn}>{pending ? t("reading") : t("submit")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}

const FOLLOWUP_SECONDS = 300;

export function FollowupForm({ testId, startedAt }: { testId: number; startedAt: string }) {
  const t = useTranslations("Test");
  const [state, action, pending] = useActionState(submitFollowup, null);
  const [answer, setAnswer] = useState("");
  const [left, setLeft] = useState(FOLLOWUP_SECONDS);

  useEffect(() => {
    const end = Date.parse(startedAt) + FOLLOWUP_SECONDS * 1000;
    const tick = () => setLeft(Math.min(FOLLOWUP_SECONDS, Math.max(0, Math.round((end - Date.now()) / 1000))));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [startedAt]);

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="test_id" value={testId} />
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{t("followupLead")}</p>
      <p className={`text-sm font-medium ${left < 60 ? "text-red-600" : ""}`}>
        {left > 0 ? t("timeLeft", { time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` }) : t("timeUp")}
      </p>
      <textarea
        name="answer"
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        maxLength={2000}
        rows={6}
        placeholder={t("answerPlaceholder")}
        aria-label={t("followupTitle")}
        className="rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
      />
      <button type="submit" disabled={pending} className={btn}>{pending ? t("grading") : t("finish")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
