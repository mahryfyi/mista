// Fallback check for names missing from cities.json: asks GeoNames.
// The username lives in .env.local (GEONAMES_USERNAME) and never reaches the browser.
import { normalise } from "@/lib/normalise";

// secure.* has a valid HTTPS certificate; https://api.geonames.org does not.
const GEONAMES_URL = "https://secure.geonames.org/searchJSON";

type Place = {
  name?: string;
  toponymName?: string;
  asciiName?: string;
  alternateNames?: { name?: string }[]; // included with style=FULL
};

// Responses: { found: boolean } on success, { error: string } with a non-200 status otherwise.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q) return Response.json({ error: "missing-q" }, { status: 400 });

  const username = process.env.GEONAMES_USERNAME;
  if (!username) return Response.json({ error: "not-configured" }, { status: 503 });

  // Same rule as scripts/build-cities.ts: names under 3 letters never count.
  const target = normalise(q);
  if (target.length < 3) return Response.json({ found: false });

  // name_equals (exact name, alternate spellings included), not name: `name` matches any
  // place containing the word, so "Vila" returned 2,519 places and the real one fell outside
  // the first 20.
  const params = new URLSearchParams({
    name_equals: q,
    featureClass: "P", // populated places
    style: "FULL", // include alternate names
    maxRows: "20",
    username,
  });

  let data: { status?: { value?: number }; geonames?: Place[] };
  try {
    const res = await fetch(`${GEONAMES_URL}?${params}`, { signal: AbortSignal.timeout(5000) });
    data = await res.json();
  } catch {
    return Response.json({ error: "unreachable" }, { status: 502 });
  }

  // GeoNames reports errors (bad username, rate limit) as a 200 with a `status` object.
  // Log only the code: the message can contain the username.
  if (data.status) {
    console.error(`GeoNames error code ${data.status.value}`);
    return Response.json({ error: "upstream" }, { status: 502 });
  }

  // Don't trust GeoNames' matching: accept only if one of the returned names,
  // normalised the same way as everything else, equals what was typed.
  const found = (data.geonames ?? []).some((p) =>
    [p.name, p.toponymName, p.asciiName, ...(p.alternateNames ?? []).map((a) => a.name)].some(
      (n) => n && normalise(n) === target,
    ),
  );
  return Response.json({ found });
}
