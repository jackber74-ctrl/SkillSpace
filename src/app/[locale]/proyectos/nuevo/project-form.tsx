"use client";

import { useActionState, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LEVELS, skillName, type Skill } from "@/lib/skills";
import { buttonClass, inputClass } from "@/lib/ui";
import { createProject } from "../../project-actions";
import { searchSkills } from "../../skill-actions";

const MAX_SKILLS = 8;

export function ProjectForm({ organizations }: { organizations: { id: number; name: string; verified: boolean }[] }) {
  const t = useTranslations("Projects");
  const ts = useTranslations("Skills");
  const locale = useLocale();
  const [state, action, pending] = useActionState(createProject, null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Skill[]>([]);
  const [chosen, setChosen] = useState<Skill[]>([]);
  const [, start] = useTransition();

  function search(value: string) {
    setQuery(value);
    start(async () => setResults((await searchSkills(value)).filter((s) => s.status === "approved")));
  }

  function choose(skill: Skill) {
    setChosen([...chosen, skill]);
    setQuery("");
    setResults([]);
  }

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="locale" value={locale} />
      <label className="flex flex-col gap-1 text-sm">
        {t("name")}
        <input name="title" required minLength={4} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("description")}
        <textarea name="description" required minLength={20} maxLength={4000} rows={6} value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("descriptionHint")} className={inputClass} />
      </label>

      <div className="flex flex-col gap-2 text-sm">
        <label className="flex flex-col gap-1">
          {t("skills")}
          <input
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
            disabled={chosen.length >= MAX_SKILLS}
            placeholder={ts("searchPlaceholder")}
            className={inputClass}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {results.filter((s) => !chosen.some((c) => c.id === s.id)).map((s) => (
            <button key={s.id} type="button" onClick={() => choose(s)} className="rounded-full border border-zinc-300 px-3 py-1 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
              + {skillName(s, locale)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {chosen.map((s) => (
            <span key={s.id} className="rounded-full bg-zinc-900 px-3 py-1 text-white dark:bg-white dark:text-zinc-900">
              <input type="hidden" name="skill_id" value={s.id} />
              {skillName(s, locale)}{" "}
              <button type="button" aria-label={t("removeSkill", { skill: skillName(s, locale) })} onClick={() => setChosen(chosen.filter((c) => c.id !== s.id))}>×</button>
            </span>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        {t("minLevel")}
        <select name="min_level" defaultValue="3" className={inputClass}>
          {LEVELS.map((l) => <option key={l} value={l}>{ts("levelShort", { level: l })} · {ts(`levels.${l}`)}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t("publishAs")}
        <select name="organization_id" defaultValue="" className={inputClass}>
          <option value="">{t("asPerson")}</option>
          {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}{o.verified ? " ✓" : ""}</option>)}
        </select>
      </label>
      <p className="text-xs text-zinc-500">
        {t("weightNote")} <Link href="/perfil/organizaciones" className="underline">{t("manageOrganizations")}</Link>
      </p>
      <button type="submit" disabled={pending || chosen.length === 0} className={buttonClass}>{t("publish")}</button>
      {state && !state.ok && <p className="text-sm text-red-600">{t(`err.${state.message}`)}</p>}
    </form>
  );
}
