// Browser Supabase client, using the PUBLISHABLE key. Safe to expose: the database only
// lets it read, and only the tables the policies in supabase/schema.sql allow.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

// One shared client, so there is one live-updates connection per tab.
export function supabaseBrowser(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Supabase env vars missing (see plan-v2.md, Environment)");
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}
