import { issuerProfile } from "@/lib/credentials";

export async function GET() {
  return Response.json(
    { "@context": "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.3.json", ...issuerProfile() },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
