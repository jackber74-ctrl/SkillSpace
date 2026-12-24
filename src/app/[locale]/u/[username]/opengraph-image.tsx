import { getTranslations } from "next-intl/server";
import { ogCard, ogSize } from "@/lib/og";
import { getPublicProfile } from "@/lib/public-profile";
import { skillName, type Skill } from "@/lib/skills";
import { createClient } from "@/lib/supabase/server";

export const size = ogSize;
export const contentType = "image/png";
export const alt = "SkillSpace";

export default async function Image({ params }: { params: Promise<{ locale: string; username: string }> }) {
  const { locale, username } = await params;
  const profile = await getPublicProfile(username);
  const t = await getTranslations({ locale, namespace: "Metadata" });
  if (!profile) return ogCard({ eyebrow: "", title: "SkillSpace", lines: [t("description")] });

  const supabase = await createClient();
  const { data } = await supabase
    .from("user_skills")
    .select("confidence, skills(name_es, name_en)")
    .eq("user_id", profile.id)
    .order("confidence", { ascending: false })
    .limit(3);
  const top = (data ?? []).map((s) => `${skillName(s.skills as unknown as Skill, locale)} · ${s.confidence}/100`);
  return ogCard({
    eyebrow: profile.headline ?? "",
    title: profile.full_name ?? `@${profile.username}`,
    lines: top,
  });
}
