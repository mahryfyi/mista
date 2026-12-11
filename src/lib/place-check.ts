// The real-place check, on the server. Used by /api/city (v1) and the room moves route (v2),
// so both ask exactly the same question. Same order as v1: GeoNames first, local list as backup.
import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { normalise } from "@/lib/normalise";

// "unavailable" covers every way a check can fail to answer: no username, rate limit, offline.
export type Lookup = "found" | "not-found" | "unavailable";

// secure.* has a valid HTTPS certificate; https://api.geonames.org does not.
const GEONAMES_URL = "https://secure.geonames.org/searchJSON";

type Place = {
  name?: string;
  toponymName?: string;
  asciiName?: string;
  alternateNames?: { name?: string }[]; // included with style=FULL
};

// Asks GeoNames. The username lives in .env.local (GEONAMES_USERNAME) and never reaches the browser.
export async function lookupGeoNames(city: string): Promise<Lookup> {
  const username = process.env.GEONAMES_USERNAME;
  if (!username) return "unavailable";

  // Same rule as scripts/build-cities.ts: names under 3 letters never count.
  const target = normalise(city);
  if (target.length < 3) return "not-found";

  // name_equals (exact name, alternate spellings included), not name: `name` matches any
  // place containing the word, so "Vila" returned 2,519 places and the real one fell outside
  // the first 20.
  const params = new URLSearchParams({
    name_equals: city,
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
    return "unavailable";
  }

  // GeoNames reports errors (bad username, rate limit) as a 200 with a `status` object.
  // Log only the code: the message can contain the username.
  if (data.status) {
    console.error(`GeoNames error code ${data.status.value}`);
    return "unavailable";
  }

  // Don't trust GeoNames' matching: accept only if one of the returned names,
  // normalised the same way as everything else, equals what was typed.
  const found = (data.geonames ?? []).some((p) =>
    [p.name, p.toponymName, p.asciiName, ...(p.alternateNames ?? []).map((a) => a.name)].some(
      (n) => n && normalise(n) === target,
    ),
  );
  return found ? "found" : "not-found";
}

// Backup: the 6.5 MB local list, read from disk the first time it's needed and then kept in
// memory. A failed read isn't cached, so the next request can retry.
let backup: Promise<Set<string> | null> | null = null;
function loadBackup(): Promise<Set<string> | null> {
  backup ??= readFile(path.join(process.cwd(), "public", "cities.json"), "utf8")
    .then((text) => new Set<string>(JSON.parse(text)))
    .catch((err: Error) => {
      console.error("cities.json backup could not be loaded:", err.message);
      backup = null;
      return null;
    });
  return backup;
}

export async function lookupBackup(normalised: string): Promise<Lookup> {
  const set = await loadBackup();
  if (!set) return "unavailable";
  return set.has(normalised) ? "found" : "not-found";
}

// The full v1 check: GeoNames decides if it can; only if it can't answer, the local list does.
export async function checkPlace(city: string, normalised: string): Promise<Lookup> {
  const online = await lookupGeoNames(city);
  return online === "unavailable" ? lookupBackup(normalised) : online;
}
