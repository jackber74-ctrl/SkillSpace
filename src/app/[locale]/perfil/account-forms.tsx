"use client";

import { useActionState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { inputClass } from "@/lib/ui";
import { deleteAccount, linkGithub, unlinkGithub } from "../account-actions";

export function GithubLink({ handle, profileUrl }: { handle: string | null; profileUrl: string | null }) {
  const t = useTranslations("Account");
  const [state, action, pending] = useActionState(linkGithub, null);
  const [removing, start] = useTransition();

  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 text-sm dark:border-zinc-800">
      <h2 className="text-xl font-semibold">GitHub</h2>
      {handle ? (
        <p>
          ✓ {t("githubConfirmed", { handle })}{" "}
          <button type="button" disabled={removing} onClick={() => start(() => unlinkGithub())} className="text-red-600 underline">{t("unlink")}</button>
        </p>
      ) : !profileUrl ? (
        <p className="text-zinc-600 dark:text-zinc-400">{t("needUsername")}</p>
      ) : (
        <form action={action} className="flex flex-col gap-3">
          <p className="text-zinc-600 dark:text-zinc-400">{t("githubHelp")}</p>
          <code className="break-all rounded-lg bg-zinc-100 p-2 text-xs dark:bg-zinc-900">{profileUrl}</code>
          <div className="flex gap-2">
            <input name="handle" required maxLength={40} placeholder={t("githubHandle")} aria-label={t("githubHandle")} className={`${inputClass} min-w-0 flex-1`} />
            <button type="submit" disabled={pending} className="rounded-lg border border-zinc-300 px-4 disabled:opacity-60 dark:border-zinc-700">{t("check")}</button>
          </div>
          {state && !state.ok && <p className="text-red-600">{t(state.message)}</p>}
        </form>
      )}
    </section>
  );
}

export function DataAndAccount() {
  const t = useTranslations("Account");
  const locale = useLocale();
  const [state, action, pending] = useActionState(deleteAccount, null);
  return (
    <section className="flex flex-col gap-3 border-t border-zinc-200 pt-6 text-sm dark:border-zinc-800">
      <h2 className="text-xl font-semibold">{t("dataTitle")}</h2>
      <a href="/api/me/export" download className="self-start underline">{t("export")}</a>
      <details>
        <summary className="cursor-pointer text-red-600">{t("delete")}</summary>
        <form action={action} className="mt-3 flex flex-col gap-3">
          <input type="hidden" name="locale" value={locale} />
          <p>{t("deleteHelp")}</p>
          <label className="flex flex-col gap-1">
            {t("deleteConfirm")}
            <input name="confirm" required autoComplete="off" className={inputClass} />
          </label>
          <button type="submit" disabled={pending} className="self-start rounded-full bg-red-600 px-5 py-2 text-white disabled:opacity-60">{t("deleteSubmit")}</button>
          {state && !state.ok && <p className="text-red-600">{t(state.message)}</p>}
        </form>
      </details>
    </section>
  );
}
