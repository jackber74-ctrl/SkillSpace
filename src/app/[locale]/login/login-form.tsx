"use client";

import { useActionState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { signInWithEmail } from "../actions";

export function LoginForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [state, action, pending] = useActionState(signInWithEmail, null);
  const next = useSearchParams().get("next") ?? "";

  if (state?.ok) {
    return <p className="rounded-lg bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100">{t(state.message)}</p>;
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <label className="flex flex-col gap-1 text-sm">
        {t("email")}
        <input
          type="email"
          name="email"
          required
          autoComplete="email"
          className="rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded-full bg-zinc-900 px-6 py-3 text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
      >
        {pending ? t("sending") : t("sendLink")}
      </button>
      {state && !state.ok && (
        <p className="text-sm text-red-600">{t(state.message)}</p>
      )}
    </form>
  );
}
