// Turns the raw GeoNames file into public/cities.json (sorted array of normalised names).
// Run: npm run build:cities
import { readFileSync, writeFileSync, statSync } from "node:fs";
import { normalise } from "../src/lib/normalise";

const INPUT = "data/cities1000.txt";
const OUTPUT = "public/cities.json";
const MUST_HAVE = ["london", "kyiv", "kiev", "munich", "saopaulo", "newyorkcity"];

// Latin-script only: reject a name if it contains any letter that isn't Latin.
// Spaces, digits, hyphens, apostrophes and combining marks are allowed.
const NON_LATIN = /[^\p{Script=Latin}\p{M}\p{N}\p{P}\p{Z}]/u;

const names = new Set<string>();

for (const line of readFileSync(INPUT, "utf8").split("\n")) {
  if (!line) continue;
  const cols = line.split("\t");
  // [1] name, [2] asciiname, [3] alternatenames (comma-separated)
  const candidates = [cols[1], cols[2], ...(cols[3] ?? "").split(",")];

  for (const raw of candidates) {
    if (!raw || NON_LATIN.test(raw)) continue;
    const n = normalise(raw);
    if (n.length < 3) continue; // kills airport codes like "MUC"
    names.add(n);
  }
}

const sorted = [...names].sort();
writeFileSync(OUTPUT, JSON.stringify(sorted));

// How many names start with each letter. The app imports this tiny file (instead of
// loading all of cities.json) for the start-letter pool and the next-letter skip rule.
const counts: Record<string, number> = {};
for (const n of sorted) counts[n[0]] = (counts[n[0]] ?? 0) + 1;
writeFileSync("src/lib/letter-counts.json", JSON.stringify(counts) + "\n");

const kb = (statSync(OUTPUT).size / 1024).toFixed(0);
console.log(`Names: ${sorted.length}`);
console.log(`File size: ${kb} KB`);

let missing = 0;
for (const name of MUST_HAVE) {
  const ok = names.has(name);
  if (!ok) missing++;
  console.log(`${ok ? "OK     " : "MISSING"} ${name}`);
}
if (missing > 0) process.exit(1);
