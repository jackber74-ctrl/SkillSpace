"use client";

import { useActionState, useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LEVELS, skillName, type Skill } from "@/lib/skills";
import { addSkill, proposeSkill, searchSkills } from "../../skill-actions";

const input =
  "rounded-lg border border-zinc-300 px-3 py-2 text-base dark:border-zinc-700 dark:bg-zinc-900";

export function AddSkill({ areas }: { areas: { id: number; name: string }[] }) {
  const t = useTranslations("Skills");
  const locale = useLocale();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Skill[]>([]);
  const [level, setLevel] = useState(3);
  const [message, setMessage] = useState<string | null>(null);
  const [proposing, setProposing] = useState(false);
  const [pending, start] = useTransition();
  const [proposal, proposeAction, proposePending] = useActionState(proposeSkill, null);

  function search(value: string) {
    setQuery(value);
    setMessage(null);
    start(async () => setResults(await searchSkills(value)));
  }

  function add(skill: Skill) {
    start(async () => {
      const res = await addSkill(skill.id, level);
      setMessage(res ? t(`msg.${res.message}`) : null);
      if (res?.ok) {
        setQuery("");
        setResults([]);
      }
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-200 p-5 dark:border-zinc-800">
      <h2 className="font-semibold">{t("addTitle")}</h2>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className={`${input} flex-1`}
        />
        <select value={level} onChange={(e) => setLevel(Number(e.target.value))} className={input} aria-label={t("yourLevel")}>
          {LEVELS.map((l) => (
            <option key={l} value={l}>{t("levelShort", { level: l })} · {t(`levels.${l}`)}</option>
          ))}
        </select>
      </div>
      {results.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {results.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => add(s)}
                className="rounded-full border border-zinc-300 px-3 py-1 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                + {skillName(s, locale)}
                {s.status === "pending" && ` (${t("pending")})`}
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.length >= 2 && !pending && results.length === 0 && (
        <p className="text-sm text-zinc-500">{t("noResults")}</p>
      )}
      {message && <p className="text-sm text-zinc-700 dark:text-zinc-300">{message}</p>}

      <button type="button" onClick={() => setProposing(!proposing)} className="self-start text-sm underline">
        {t("proposeToggle")}
      </button>
      {proposing && (
        <form action={proposeAction} className="flex flex-col gap-2">
          <input name="name_es" required minLength={2} maxLength={80} placeholder={t("nameEs")} className={input} />
          <input name="name_en" maxLength={80} placeholder={t("nameEn")} className={input} />
          <select name="area_id" required className={input} defaultValue="">
            <option value="" disabled>{t("area")}</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
          <input type="hidden" name="level" value={level} />
          <button type="submit" disabled={proposePending} className="self-start rounded-full bg-zinc-900 px-5 py-2 text-sm text-white disabled:opacity-60 dark:bg-white dark:text-zinc-900">
            {t("proposeSubmit")}
          </button>
          {proposal && <p className="text-sm">{t(`msg.${proposal.message}`)}</p>}
        </form>
      )}
    </section>
  );
}
