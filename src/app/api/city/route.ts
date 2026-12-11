// v1's online check for a city name. The lookup itself lives in src/lib/place-check.ts,
// shared with the v2 room routes.
import { lookupGeoNames } from "@/lib/place-check";

// Responses: { found: boolean } on success, { error: string } with a non-200 status otherwise.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q) return Response.json({ error: "missing-q" }, { status: 400 });

  const result = await lookupGeoNames(q);
  if (result === "unavailable") return Response.json({ error: "unavailable" }, { status: 503 });
  return Response.json({ found: result === "found" });
}
