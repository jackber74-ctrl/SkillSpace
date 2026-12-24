import "server-only";
import { cache } from "react";
import { createClient, type Profile } from "./supabase/server";

export const getPublicProfile = cache(async (username: string) => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, username, full_name, headline, bio, location")
    .eq("username", username.toLowerCase())
    .maybeSingle<Profile>();
  return data;
});
