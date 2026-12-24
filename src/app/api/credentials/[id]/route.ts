import type { NextRequest } from "next/server";
import { buildCredential, getCredential, signCredential } from "@/lib/credentials";

const cors = { "Access-Control-Allow-Origin": "*" };

// JSON legible por defecto; con ?format=jwt, la credencial firmada.
export async function GET(request: NextRequest, { params }: RouteContext<"/api/credentials/[id]">) {
  const { id } = await params;
  const row = await getCredential(id);
  if (!row) return Response.json({ error: "not_found" }, { status: 404, headers: cors });

  const credential = buildCredential(row);
  if (request.nextUrl.searchParams.get("format") !== "jwt") {
    return Response.json(credential, { headers: cors });
  }
  if (row.revoked_at) return Response.json({ error: "revoked" }, { status: 410, headers: cors });

  const jwt = await signCredential(credential);
  if (!jwt) return Response.json({ error: "signing_unavailable" }, { status: 503, headers: cors });
  return new Response(jwt, {
    headers: {
      ...cors,
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="skillspace-${row.public_id}.jwt"`,
    },
  });
}
