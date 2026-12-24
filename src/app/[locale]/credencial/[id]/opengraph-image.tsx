import { getTranslations } from "next-intl/server";
import { getCredential } from "@/lib/credentials";
import { ogCard, ogSize } from "@/lib/og";
import { skillName } from "@/lib/skills";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "SkillSpace";

export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const row = await getCredential(id);
  const t = await getTranslations({ locale, namespace: "Metadata" });
  if (!row) return ogCard({ eyebrow: "", title: "SkillSpace", lines: [t("description")] });
  const tc = await getTranslations({ locale, namespace: "Credential" });
  const person = row.user_skills.profiles;
  return ogCard({
    eyebrow: row.revoked_at ? tc("revoked") : tc("valid"),
    title: skillName(row.user_skills.skills, locale),
    lines: [t("credentialDescription", { name: person.full_name ?? `@${person.username}`, level: row.level }), row.organizations?.name ?? ""].filter(Boolean),
  });
}
