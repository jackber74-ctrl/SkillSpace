import { connection } from "next/server";
import { publicJwk } from "@/lib/credentials";

export async function GET() {
  await connection();
  const jwk = await publicJwk();
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (!jwk) return Response.json({ error: "signing_unavailable" }, { status: 503, headers });
  return Response.json(jwk, { headers });
}
