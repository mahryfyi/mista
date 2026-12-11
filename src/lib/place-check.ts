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
  name?: string; // GeoNames' English display name, e.g. "Cologne"
  toponymName?: string; // the name in the main table, e.g. "Köln"
  asciiName?: string;
  population?: number;
  countryCode?: string;
  alternateNames?: { name?: string }[]; // included with style=FULL
};

// Every name a place goes by, main and alternate.
const allNames = (p: Place) =>
  [p.name, p.toponymName, p.asciiName, ...(p.alternateNames ?? []).map((a) => a.name)];

// The one GeoNames request. The username lives in .env.local (GEONAMES_USERNAME) and never
// reaches the browser. Returns the places, or the answer to give straight away (no username /
// can't reach GeoNames -> "unavailable"; name too short -> "not-found").
async function fetchPlaces(
  city: string,
  byPopulation: boolean,
): Promise<Place[] | "unavailable" | "not-found"> {
  const username = process.env.GEONAMES_USERNAME;
  if (!username) return "unavailable";

  // Same rule as scripts/build-cities.ts: names under 3 letters never count.
  if (normalise(city).length < 3) return "not-found";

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
  // The alias check needs the biggest place first ("Hamburg" alone has 48 matches).
  // v1 leaves this off so /api/city keeps returning exactly what it did.
  if (byPopulation) params.set("orderby", "population");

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
  return data.geonames ?? [];
}

// v1's check: does any place go by this name?
export async function lookupGeoNames(city: string): Promise<Lookup> {
  const places = await fetchPlaces(city, false);
  if (typeof places === "string") return places;

  // Don't trust GeoNames' matching: accept only if one of the returned names,
  // normalised the same way as everything else, equals what was typed.
  const target = normalise(city);
  const found = places.some((p) => allNames(p).some((n) => n && normalise(n) === target));
  return found ? "found" : "not-found";
}

// v2.1's check: also says when the typed name is only an alias, e.g. "Gamburg" -> "Hamburg".
// `why` is a short sentence for the probe table; the app only needs `result` and `spelling`.
export type Verdict =
  | { result: Lookup; why: string }
  | { result: "alias"; spelling: string; why: string };

// A name also passes if a place this big has it as its main or ASCII name. This is a GUESS
// from a small sample; scripts/probe-places.ts tests it. 100,000 was too low: Odessa, Texas
// (pop 114,428) let "Odessa" through as correct instead of "Odesa". It does not rescue
// "Frankfurt" either (the biggest place called that is Frankfurt (Oder), pop 57,107).
export const SIZEABLE = 150_000;

// "Main name" = the English display name or the ASCII name. Not toponymName: for Cologne that
// is "Köln", which would make the local spelling count as correct.
const mainNames = (p: Place) => [p.name, p.asciiName];
const describe = (p: Place) => `${p.name} (${p.countryCode}, pop ${p.population ?? 0})`;

// The decision itself, apart from the network call. The biggest matching place decides what
// the typed name means.
function judge(city: string, places: Place[]): Verdict {
  const target = normalise(city);
  const isMain = (p: Place) => mainNames(p).some((n) => n && normalise(n) === target);

  const matches = places
    .filter((p) => allNames(p).some((n) => n && normalise(n) === target))
    .sort((a, b) => (b.population ?? 0) - (a.population ?? 0)); // GeoNames sorts too; don't rely on it
  if (matches.length === 0) return { result: "not-found", why: "no place goes by this name" };

  const top = matches[0];
  if (isMain(top)) return { result: "found", why: `main name of the biggest match, ${describe(top)}` };

  const big = matches.find((p) => (p.population ?? 0) >= SIZEABLE && isMain(p));
  if (big) return { result: "found", why: `alias of ${describe(top)}, but main name of ${describe(big)}` };

  const spelling = top.name ?? top.toponymName ?? city;
  return { result: "alias", spelling, why: `alias of ${describe(top)}` };
}

export async function lookupVerdict(city: string): Promise<Verdict> {
  const places = await fetchPlaces(city, true);
  if (places === "unavailable") return { result: "unavailable", why: "GeoNames did not answer" };
  if (places === "not-found") return { result: "not-found", why: "under 3 letters" };
  return judge(city, places);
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

// The room check (v2.1): GeoNames decides if it can, and can say "alias". Only if it can't
// answer does the local list take over. That list holds names only, so it can't spot aliases.
export async function checkSpelling(city: string, normalised: string): Promise<Verdict> {
  const online = await lookupVerdict(city);
  if (online.result !== "unavailable") return online;
  return { result: await lookupBackup(normalised), why: "from the local backup list" };
}
