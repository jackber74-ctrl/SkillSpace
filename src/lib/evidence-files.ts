import { supabaseUrl } from "./supabase/env";

export const EVIDENCE_BUCKET = "evidence";
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const FILE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const publicPrefix = `${supabaseUrl}/storage/v1/object/public/${EVIDENCE_BUCKET}/`;

// Si la evidencia es un archivo subido a SkillSpace, dice cuál y de qué tipo.
export function uploadedFile(url: string): { path: string; kind: "image" | "video" | "document" } | null {
  if (!url.startsWith(publicPrefix)) return null;
  const path = url.slice(publicPrefix.length);
  const extension = path.split(".").pop() ?? "";
  if (["jpg", "png", "webp"].includes(extension)) return { path, kind: "image" };
  if (["mp4", "webm", "mov"].includes(extension)) return { path, kind: "video" };
  return { path, kind: "document" };
}
