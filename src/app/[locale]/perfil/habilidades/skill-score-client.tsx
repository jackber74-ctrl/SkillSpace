"use client";

import { SkillScore } from "@/components/skill-badge";
import type { UserSkill } from "@/lib/skills";

export function SkillScoreClient({ us }: { us: UserSkill }) {
  return <SkillScore us={us} />;
}
