"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { buttonClass, inputClass } from "@/lib/ui";
import { createOrganization } from "../../project-actions";

export function OrganizationForm() {
  const t = useTranslations("Organizations");
  const [state, action, pending] = useActionState(createOrganization, null);
  return (
    <form action={action} className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{t("new")}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t("name")}
        <input name="name" required minLength={2} maxLength={120} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("website")}
        <input name="website" type="url" maxLength={300} placeholder="https://…" className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("description")}
        <textarea name="description" maxLength={1000} rows={3} className={inputClass} />
      </label>
      <button type="submit" disabled={pending} className={buttonClass}>{t("create")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
