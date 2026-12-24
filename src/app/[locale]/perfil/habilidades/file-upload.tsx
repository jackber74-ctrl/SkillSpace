"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { EVIDENCE_BUCKET, FILE_TYPES, MAX_FILE_BYTES } from "@/lib/evidence-files";
import { createClient } from "@/lib/supabase/client";
import { addEvidence } from "../../skill-actions";

// El archivo va directo del navegador a Supabase Storage; las reglas de acceso lo validan allá.
export function FileUpload({ userSkillId }: { userSkillId: number }) {
  const t = useTranslations("Skills");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(file: File) {
    const extension = FILE_TYPES[file.type];
    if (!extension || file.size > MAX_FILE_BYTES) return setError("invalidFile");
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      if (!data.user) return setError("notSignedIn");
      const path = `${data.user.id}/${crypto.randomUUID()}.${extension}`;
      const bucket = supabase.storage.from(EVIDENCE_BUCKET);
      const { error: uploadError } = await bucket.upload(path, file, { contentType: file.type });
      if (uploadError) return setError("uploadFailed");

      const form = new FormData();
      form.set("user_skill_id", String(userSkillId));
      form.set("url", bucket.getPublicUrl(path).data.publicUrl);
      form.set("title", file.name.replace(/\.[^.]+$/, "").slice(0, 120).padEnd(2, "."));
      const result = await addEvidence(null, form);
      if (!result?.ok) {
        await bucket.remove([path]);
        setError(result?.message ?? "error");
      }
    } catch {
      setError("uploadFailed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-sm">
      <label className="flex flex-col gap-1">
        {busy ? t("uploading") : t("uploadFile")}
        <input
          type="file"
          accept={Object.keys(FILE_TYPES).join(",")}
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) upload(file);
          }}
          className="text-xs file:mr-3 file:rounded-lg file:border file:border-solid file:border-zinc-300 file:bg-transparent file:px-3 file:py-2 dark:file:border-zinc-700"
        />
      </label>
      <p className="mt-1 text-xs text-zinc-500">{t("fileHint")}</p>
      {error && <p className="text-xs text-red-600">{t(`msg.${error}`)}</p>}
    </div>
  );
}
