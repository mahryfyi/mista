// Shared by scripts/build-cities.ts and the app. Never duplicate this logic.
// "São Paulo" -> "saopaulo", "St. Petersburg" -> "stpetersburg"
export function normalise(name: string): string {
  return name
    .normalize("NFD") // split "ã" into "a" + a combining tilde
    .replace(/[̀-ͯ]/g, "") // drop the combining marks
    .toLowerCase()
    .replace(/[^a-z]/g, ""); // drop spaces, hyphens, apostrophes, dots, digits
}
