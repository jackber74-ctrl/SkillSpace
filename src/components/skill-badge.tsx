import { useTranslations } from "next-intl";
import { skillState, type UserSkill } from "@/lib/skills";

const tone: Record<string, string> = {
  demonstrated: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  validated: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  endorsed: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  withEvidence: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  declared: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
};

export function SkillScore({ us }: { us: UserSkill }) {
  const t = useTranslations("Skills");
  const state = skillState(us);
  const level = us.verified_level ?? us.declared_level;

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className={`rounded-full px-2 py-0.5 font-medium ${tone[state]}`}>
        {t(`state.${state}`)}
      </span>
      <span className="text-zinc-600 dark:text-zinc-400">
        {t("levelShort", { level })} · {t(`levels.${level}`)}
        {!us.verified_level && ` (${t("declaredLevel")})`}
      </span>
      <span className="flex items-center gap-1 text-zinc-600 dark:text-zinc-400" title={t("confidenceHelp")}>
        <span className="inline-block h-1.5 w-16 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <span className="block h-full bg-emerald-500" style={{ width: `${us.confidence}%` }} />
        </span>
        {t("confidence", { value: us.confidence })}
      </span>
    </div>
  );
}
