export type Skill = {
  id: number;
  slug: string;
  name_es: string;
  name_en: string;
  status?: string;
  area_id?: number;
};

export type Evidence = {
  id: number;
  url: string;
  title: string;
  description: string | null;
};

export type Endorsement = {
  id: number;
  endorser_id: string;
  level: number;
  relationship: string;
  comment: string | null;
  created_at: string;
  profiles?: { username: string | null; full_name: string | null } | null;
};

export type Certification = {
  public_id: string;
  level: number;
  summary: string;
  created_at: string;
  revoked_at: string | null;
  organizations: { name: string; verified: boolean } | null;
  projects: { id: number; title: string } | null;
  profiles: { username: string | null; full_name: string | null } | null;
};

export type UserSkill = {
  id: number;
  user_id: string;
  declared_level: number;
  confidence: number;
  verified_level: number | null;
  skills: Skill;
  evidences?: Evidence[];
  endorsements?: Endorsement[];
  certifications?: Certification[];
};

export function skillName(skill: Pick<Skill, "name_es" | "name_en">, locale: string) {
  return locale === "es" ? skill.name_es : skill.name_en;
}

// Estado de una habilidad según su respaldo.
export function skillState(us: Pick<UserSkill, "confidence" | "evidences" | "endorsements" | "certifications">) {
  const certifications = (us.certifications ?? []).filter((c) => !c.revoked_at);
  if (certifications.some((c) => c.organizations?.verified)) return "demonstrated";
  if (us.confidence >= 40) return "validated";
  if ((us.endorsements?.length ?? 0) > 0 || certifications.length > 0) return "endorsed";
  if ((us.evidences?.length ?? 0) > 0) return "withEvidence";
  return "declared";
}

export const LEVELS = [1, 2, 3, 4, 5] as const;
export const RELATIONSHIPS = [
  "colleague",
  "manager",
  "client",
  "teacher",
  "collaborator",
  "other",
] as const;

export const USER_SKILL_SELECT =
  "id, user_id, declared_level, confidence, verified_level, skills(id, slug, name_es, name_en), evidences(id, url, title, description), endorsements(id, endorser_id, level, relationship, comment, created_at, profiles(username, full_name)), certifications(public_id, level, summary, created_at, revoked_at, organizations(name, verified), projects(id, title), profiles(username, full_name))";
