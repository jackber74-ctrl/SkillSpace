"use client";

import { useActionState, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { sendCode, verifyCode } from "../actions";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";
const button =
  "rounded-full bg-zinc-900 px-6 py-3 text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900";

export function LoginForm() {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const next = useSearchParams().get("next") ?? "";
  const [email, setEmail] = useState("");
  const [sent, send, sending] = useActionState(sendCode, null);
  const [checked, verify, checking] = useActionState(verifyCode, null);

  return (
    <div className="flex flex-col gap-6">
      <form action={send} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          {t("email")}
          <input
            type="email"
            name="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </label>
        <button type="submit" disabled={sending} className={button}>
          {sending ? t("sending") : sent?.ok ? t("resend") : t("sendCode")}
        </button>
        {sent && !sent.ok && <p role="alert" className="text-sm text-red-600">{t(sent.message)}</p>}
      </form>
      {sent?.ok && (
        <form action={verify} className="flex flex-col gap-4">
          <p role="status" className="rounded-lg bg-green-50 p-4 text-green-900 dark:bg-green-950 dark:text-green-100">{t("checkEmail")}</p>
          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="next" value={next} />
          <input type="hidden" name="email" value={email} />
          <label className="flex flex-col gap-1 text-sm">
            {t("code")}
            <input
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              className={`${input} tracking-widest`}
            />
          </label>
          <button type="submit" disabled={checking} className={button}>
            {checking ? t("checking") : t("enter")}
          </button>
          {checked && !checked.ok && <p role="alert" className="text-sm text-red-600">{t(checked.message)}</p>}
        </form>
      )}
    </div>
  );
}
