import "server-only";
import { cache } from "react";
import { createPrivateKey, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { gzipSync } from "node:zlib";
import { siteUrl } from "./site";
import { createClient } from "./supabase/server";

// Credenciales Open Badges 3.0 (W3C Verifiable Credentials 2.0), firmadas como VC-JWT con RS256.

export type CredentialRow = {
  id: number;
  public_id: string;
  level: number;
  summary: string;
  created_at: string;
  revoked_at: string | null;
  organizations: { name: string; website: string | null; verified: boolean } | null;
  projects: { id: number; title: string } | null;
  certifier: { username: string | null; full_name: string | null } | null;
  user_skills: {
    skills: { slug: string; name_es: string; name_en: string };
    profiles: { id: string; username: string | null; full_name: string | null };
  };
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const getCredential = cache(async (publicId: string): Promise<CredentialRow | null> => {
  if (!UUID.test(publicId)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("certifications")
    .select(
      "id, public_id, level, summary, created_at, revoked_at, organizations(name, website, verified), projects(id, title), certifier:profiles(username, full_name), user_skills(skills(slug, name_es, name_en), profiles(id, username, full_name))",
    )
    .eq("public_id", publicId)
    .maybeSingle();
  return data as unknown as CredentialRow | null;
});

export const issuerId = `${siteUrl}/api/issuer`;
const keyId = `${siteUrl}/api/issuer/key`;
const statusListId = `${siteUrl}/api/issuer/status`;

export function issuerProfile() {
  return {
    id: issuerId,
    type: "Profile",
    name: "SkillSpace",
    url: siteUrl,
    description: "Red para validar, consolidar, calificar y compartir habilidades reales.",
  };
}

const LEVEL_NAMES = ["Beginner", "Basic", "Competent", "Advanced", "Expert"];

export function buildCredential(row: CredentialRow) {
  const { skills: skill, profiles: person } = row.user_skills;
  const org = row.organizations;
  const by = org?.name ?? row.certifier?.full_name ?? row.certifier?.username ?? "a SkillSpace member";
  const achievementId = `${siteUrl}/api/credentials/${row.public_id}#achievement`;
  return {
    "@context": [
      "https://www.w3.org/ns/credentials/v2",
      "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json",
    ],
    id: `${siteUrl}/api/credentials/${row.public_id}`,
    type: ["VerifiableCredential", "OpenBadgeCredential"],
    issuer: issuerProfile(),
    validFrom: new Date(row.created_at).toISOString(),
    name: `${skill.name_en}, level ${row.level}`,
    credentialSubject: {
      id: `urn:uuid:${person.id}`,
      type: ["AchievementSubject"],
      achievement: {
        id: achievementId,
        type: ["Achievement"],
        achievementType: "Competency",
        name: `${skill.name_en}, level ${row.level} (${LEVEL_NAMES[row.level - 1]})`,
        description: `${skill.name_en} / ${skill.name_es}, applied in the project "${row.projects?.title ?? ""}".`,
        criteria: {
          narrative: `Certified by ${by}${org?.verified ? ", an organization verified by SkillSpace," : ", not verified by SkillSpace,"} for work delivered in a real project.`,
        },
      },
    },
    evidence: [
      {
        id: `${siteUrl}/es/credencial/${row.public_id}`,
        type: ["Evidence"],
        name: row.projects?.title ?? "Project",
        narrative: row.summary,
      },
    ],
    credentialStatus: {
      id: `${statusListId}#${row.id}`,
      type: "BitstringStatusListEntry",
      statusPurpose: "revocation",
      statusListIndex: String(row.id),
      statusListCredential: statusListId,
    },
  };
}

export const signingEnabled = () => Boolean(process.env.SKILLSPACE_GRADER_TOKEN);

let cachedPem: string | null = null;

// La llave nace la primera vez que se usa y vive en private.signing_keys.
async function privateKey() {
  if (!cachedPem) {
    const p_token = process.env.SKILLSPACE_GRADER_TOKEN;
    if (!p_token) return null;
    const supabase = await createClient();
    let { data, error } = await supabase.rpc("badge_signing_key", { p_token });
    if (!error && !data) {
      const p_new_pem = generateKeyPairSync("rsa", { modulusLength: 2048 })
        .privateKey.export({ type: "pkcs8", format: "pem" })
        .toString();
      ({ data, error } = await supabase.rpc("badge_signing_key", { p_token, p_new_pem }));
    }
    if (error || typeof data !== "string") return null;
    cachedPem = data;
  }
  return createPrivateKey(cachedPem);
}

export async function publicJwk() {
  const key = await privateKey();
  if (!key) return null;
  return { ...createPublicKey(key).export({ format: "jwk" }), alg: "RS256", use: "sig", kid: keyId };
}

type Signable = { id: string; validFrom: string; credentialSubject: { id: string } };

export async function signCredential(credential: Signable): Promise<string | null> {
  const key = await privateKey();
  if (!key) return null;
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const data = `${part({ alg: "RS256", typ: "JWT", kid: keyId })}.${part({
    ...credential,
    iss: issuerId,
    jti: credential.id,
    sub: credential.credentialSubject.id,
    nbf: Math.floor(Date.parse(credential.validFrom) / 1000),
  })}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), key).toString("base64url")}`;
}

// W3C Bitstring Status List: un bit por certificación, en 1 si fue revocada.
export async function buildStatusList() {
  const supabase = await createClient();
  const revoked: number[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("certifications")
      .select("id")
      .not("revoked_at", "is", null)
      .order("id")
      .range(from, from + 999);
    if (error) return null;
    revoked.push(...data.map((r) => r.id));
    if (data.length < 1000) break;
  }
  const { data: last, error } = await supabase
    .from("certifications")
    .select("id")
    .order("id", { ascending: false })
    .limit(1);
  if (error) return null;

  const minimumBytes = 16384;
  const bits = Buffer.alloc(Math.max(minimumBytes, Math.floor((last[0]?.id ?? 0) / 8) + 1));
  for (const id of revoked) bits[id >> 3] |= 0x80 >> (id & 7);

  return {
    "@context": ["https://www.w3.org/ns/credentials/v2"],
    id: statusListId,
    type: ["VerifiableCredential", "BitstringStatusListCredential"],
    issuer: issuerId,
    validFrom: new Date().toISOString(),
    credentialSubject: {
      id: `${statusListId}#list`,
      type: "BitstringStatusList",
      statusPurpose: "revocation",
      encodedList: `u${gzipSync(bits).toString("base64url")}`,
    },
  };
}
