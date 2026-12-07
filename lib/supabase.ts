"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { create } from "zustand";

let client: SupabaseClient | null = null;

/** Browser Supabase client (session persisted in localStorage). */
export function supabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY");
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    });
  }
  return client;
}

/** Current user id from the cached session (no network). */
export async function currentUserId(): Promise<string | null> {
  const { data } = await supabase().auth.getSession();
  return data.session?.user.id ?? null;
}

/** Whether the signed-in user is a guest (anonymous sign-in with its own empty sandbox). Set by AppShell. */
export const useAccount = create<{ guest: boolean }>(() => ({ guest: false }));

/**
 * Leave the app. A guest account can't be reopened after sign-out, so its sandbox (images + all rows) is
 * deleted right away. Always ends with a full reload to /login (drops all in-memory state).
 */
export async function signOutAndLeave() {
  const sb = supabase();
  try {
    const { data } = await sb.auth.getSession();
    const user = data.session?.user;
    if (user?.is_anonymous) {
      const { data: files } = await sb.storage.from("images").list(user.id, { limit: 1000 });
      const paths = (files ?? []).map((f) => `${user.id}/${f.name}`);
      if (paths.length) await sb.storage.from("images").remove(paths);
      await sb.rpc("delete_guest_self");
    }
  } catch {
    /* still leave */
  }
  // music downloaded to this device belongs to the signed-out user
  if (typeof caches !== "undefined") await caches.delete("wolf-audio").catch(() => false);
  try {
    await sb.auth.signOut({ scope: "local" });
  } catch {
    /* still leave */
  }
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  location.href = "/login";
}
