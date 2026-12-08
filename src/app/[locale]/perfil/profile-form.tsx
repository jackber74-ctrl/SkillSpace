"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import type { Profile } from "@/lib/supabase/server";
import { updateProfile } from "../actions";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function ProfileForm({ profile }: { profile: Profile }) {
  const t = useTranslations("Profile");
  const [state, action, pending] = useActionState(updateProfile, null);

  const field = (name: keyof Profile, max: number, area = false) => (
    <label className="flex flex-col gap-1 text-sm">
      {t(name)}
      {area ? (
        <textarea name={name} maxLength={max} rows={5} defaultValue={profile[name] ?? ""} className={input} />
      ) : (
        <input name={name} maxLength={max} defaultValue={profile[name] ?? ""} className={input} />
      )}
    </label>
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      {field("username", 30)}
      <p className="-mt-3 text-xs text-zinc-500">{t("usernameHint")}</p>
      {field("full_name", 120)}
      {field("headline", 160)}
      {field("location", 120)}
      {field("bio", 2000, true)}
      <button
        type="submit"
        disabled={pending}
        className="self-start rounded-full bg-zinc-900 px-6 py-3 text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900"
      >
        {pending ? t("saving") : t("save")}
      </button>
      {state && (
        <p className={`text-sm ${state.ok ? "text-green-700" : "text-red-600"}`}>
          {t(state.message)}
        </p>
      )}
    </form>
  );
}
