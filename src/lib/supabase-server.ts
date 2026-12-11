// Server-only Supabase client, using the SECRET key: it bypasses row-level security, so it
// can write. `server-only` makes the build fail if a browser component ever imports this file.
import "server-only";
import { createClient } from "@supabase/supabase-js";

// A function, not a top-level constant, so a missing env var fails when a route runs
// rather than while Next.js is loading the file during the build.
export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Supabase env vars missing (see plan-v2.md, Environment)");
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
