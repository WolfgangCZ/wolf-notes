"use client";

/**
 * Personal agent API – the app side (token management + activity log).
 * The API itself is a set of SECURITY DEFINER RPCs (supabase/migrations/0009_agent_api.sql) that a program on
 * the user's PC calls with a personal token; see tools/wolf-agent/PLAN.md. It is insert-only: the agent can read
 * and add notebooks / sections / pages, never change or delete anything.
 */
import { supabase } from "./supabase";

export type AgentScope = "read" | "write";

export interface AgentToken {
  id: string;
  name: string;
  scopes: AgentScope[];
  created_at: string;
  last_used_at: string | null;
}

export interface AgentActivity {
  id: string;
  token_id: string | null;
  action: "create_notebook" | "create_section" | "create_page";
  notebook_id: string | null;
  section_id: string | null;
  page_id: string | null;
  title: string;
  detail: string;
  created_at: string;
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** Random token "wolf_" + 43 base64url chars (256 bits). */
function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const b64 = btoa(String.fromCharCode(...bytes));
  return "wolf_" + b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function listAgentTokens(): Promise<AgentToken[]> {
  return check(
    await supabase().from("agent_tokens").select("id,name,scopes,created_at,last_used_at").order("created_at"),
  ) as AgentToken[];
}

/** Creates a token and returns it. Only its hash is stored, so this is the only time it can be shown. */
export async function createAgentToken(name: string, scopes: AgentScope[]): Promise<string> {
  const token = newToken();
  check(await supabase().from("agent_tokens").insert({ name: name.slice(0, 100), scopes, token_hash: await sha256Hex(token) }));
  return token;
}

export async function revokeAgentToken(id: string): Promise<void> {
  check(await supabase().from("agent_tokens").delete().eq("id", id));
}

export async function listAgentActivity(limit = 25): Promise<AgentActivity[]> {
  return check(
    await supabase().from("agent_activity").select("*").order("created_at", { ascending: false }).limit(limit),
  ) as AgentActivity[];
}

export async function clearAgentActivity(): Promise<void> {
  check(await supabase().from("agent_activity").delete().not("id", "is", null));
}

/** What the agent program needs besides its token (both values are public – they ship with the web app). */
export const agentConnection = () => ({
  url: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
});
