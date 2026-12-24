import { connection } from "next/server";
import { buildStatusList, signCredential } from "@/lib/credentials";

export async function GET() {
  await connection();
  const headers = { "Access-Control-Allow-Origin": "*" };
  const list = await buildStatusList();
  const jwt = list && (await signCredential(list));
  if (!jwt) return Response.json({ error: "signing_unavailable" }, { status: 503, headers });
  return new Response(jwt, { headers: { ...headers, "Content-Type": "application/vc+jwt" } });
}
