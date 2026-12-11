// Probe for plan v2.1, step 1: runs lookupVerdict() over a list of names against the live
// GeoNames API and prints a table to read. Not a test: nothing here passes or fails.
//
//   npm run probe:places
//
// ~40 GeoNames requests (+ one per alias, to check its suggested spelling is itself accepted).
import { lookupVerdict, SIZEABLE } from "@/lib/place-check";

// [typed name, what I expect]. "ok" = accepted as is; "alias" = refused with a spelling; "no" = not a place.
const NAMES: [string, "ok" | "alias" | "no"][] = [
  // The pairs from the plan: correct spelling first, then the alias
  ["Hamburg", "ok"], ["Gamburg", "alias"],
  ["Kyiv", "ok"], ["Kiev", "alias"],
  ["Munich", "ok"], ["München", "alias"],
  ["Vienna", "ok"], ["Wien", "alias"],
  ["Rome", "ok"], ["Roma", "alias"],
  ["Prague", "ok"], ["Praha", "alias"],
  ["Cologne", "ok"], ["Köln", "alias"],
  ["Lviv", "ok"], ["Lvov", "alias"],
  ["Odesa", "ok"], ["Odessa", "alias"],
  // A few more pairs, to widen the sample
  ["Warsaw", "ok"], ["Warszawa", "alias"],
  ["Lisbon", "ok"], ["Lisboa", "alias"],
  ["Moscow", "ok"], ["Moskva", "alias"],
  ["Florence", "ok"], ["Firenze", "alias"],
  // The awkward ones the plan names
  ["Frankfurt", "ok"],
  ["Frankfurt am Main", "ok"],
  ["Frankfurt Oder", "ok"],
  ["Saint Petersburg", "ok"],
  ["St Petersburg", "ok"],
  ["New York City", "ok"],
  ["New York", "ok"],
  // Plain places
  ["Paris", "ok"], ["London", "ok"], ["Springfield", "ok"],
  // Not places, and too short
  ["Zzyzxville", "no"], ["Qwertyuiop", "no"], ["Ab", "no"],
];

const pad = (s: string, n: number) => (s.length >= n ? s : s + " ".repeat(n - s.length));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`SIZEABLE threshold: ${SIZEABLE.toLocaleString("en-GB")}\n`);
  console.log(`${pad("TYPED", 20)}${pad("EXPECT", 8)}${pad("VERDICT", 13)}${pad("SPELLING", 20)}${pad("RETRY", 7)}WHY`);
  console.log("-".repeat(130));

  let surprises = 0;
  for (const [typed, expect] of NAMES) {
    const v = await lookupVerdict(typed);
    await sleep(150); // be polite to the free tier

    // An alias must suggest a spelling that is itself accepted, or players would be trapped.
    let retry = "";
    if (v.result === "alias") {
      const again = await lookupVerdict(v.spelling);
      await sleep(150);
      retry = again.result === "found" ? "ok" : `FAIL (${again.result})`;
    }

    const got = v.result === "found" ? "ok" : v.result === "alias" ? "alias" : "no";
    const surprise = got !== expect || retry.startsWith("FAIL") || v.result === "unavailable";
    if (surprise) surprises++;
    console.log(
      `${pad(typed, 20)}${pad(expect, 8)}${pad(v.result, 13)}${pad(v.result === "alias" ? v.spelling : "", 20)}${pad(retry, 7)}${v.why}${surprise ? "   <-- check" : ""}`,
    );
  }
  console.log(`\n${NAMES.length} names, ${surprises} marked "<-- check" (verdict differs from what I expected, or unavailable).`);
}

main();
