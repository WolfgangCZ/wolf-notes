"use client";

/**
 * Loads one encounter row, saves local changes (debounced) and keeps it in sync with other devices
 * through Supabase realtime. Last writer wins; local unsaved edits are never overwritten by remote ones.
 *
 * Echo detection: every payload we send is remembered as a canonical JSON string; an incoming row whose
 * canonical payload matches one of those (or the current local state) is ignored.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { Encounter } from "@/lib/types";
import { normalizeEncounter } from "./encounter-logic";

export type SyncStatus = "loading" | "synced" | "saving" | "offline" | "error" | "notfound";

export interface EncounterSnapshot {
  enc: Encounter | null;
  status: SyncStatus;
  error: string | null;
  canUndo: boolean;
  /** realtime channel connected */
  live: boolean;
  /** set when another device changed the encounter (incremented on each remote apply) */
  remoteRev: number;
}

const SAVE_DELAY = 400;
const RETRY_DELAY = 5000;
const MAX_UNDO = 40;
const MAX_SENT = 30;

type Payload = Pick<Encounter, "title" | "round" | "turn" | "started" | "combatants" | "log">;

const pick = (e: Encounter): Payload => ({
  title: e.title,
  round: e.round,
  turn: e.turn,
  started: e.started,
  combatants: e.combatants,
  log: e.log,
});

/** JSON with sorted keys and without undefined values (jsonb reorders keys). */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, val) =>
    val && typeof val === "object" && !Array.isArray(val)
      ? Object.fromEntries(
          Object.keys(val)
            .sort()
            .filter((k) => (val as Record<string, unknown>)[k] !== undefined)
            .map((k) => [k, (val as Record<string, unknown>)[k]]),
        )
      : val,
  );
}

const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

class EncounterSync {
  private enc: Encounter | null = null;
  private status: SyncStatus = "loading";
  private error: string | null = null;
  private live = false;
  private remoteRev = 0;
  private undoStack: Encounter[] = [];
  private ver = 0;
  private savedVer = 0;
  private sent: string[] = [];
  private saving = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private channel: RealtimeChannel | null = null;
  private disposed = false;
  private wasSubscribed = false;
  private token: string | null = null;
  private keepalive: Promise<void> | null = null;

  constructor(
    private id: string,
    private onChange: (s: EncounterSnapshot) => void,
  ) {}

  private emit() {
    if (this.disposed) return;
    this.onChange({
      enc: this.enc,
      status: this.status,
      error: this.error,
      canUndo: this.undoStack.length > 0,
      live: this.live,
      remoteRev: this.remoteRev,
    });
  }

  private get dirty() {
    return this.ver !== this.savedVer;
  }

  start() {
    this.emit();
    this.refreshToken();
    void this.load();
    this.subscribe();
    window.addEventListener("online", this.onOnline);
    document.addEventListener("visibilitychange", this.onVisibility);
    window.addEventListener("pagehide", this.onPageHide);
  }

  dispose() {
    if (this.dirty) void this.flush(); // fire and forget the last edit
    this.disposed = true;
    if (this.timer) clearTimeout(this.timer);
    window.removeEventListener("online", this.onOnline);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("pagehide", this.onPageHide);
    if (this.channel) void supabase().removeChannel(this.channel);
  }

  private onOnline = () => {
    if (this.dirty) this.schedule(0);
    else void this.refetch();
  };

  private onVisibility = () => {
    if (document.visibilityState === "hidden") {
      // the tab may be frozen or killed right after this (phone locked, app switched)
      if (this.dirty) this.flushKeepalive();
    } else {
      const resume = () => {
        if (this.dirty) this.schedule(0);
        else void this.refetch();
      };
      // wait for a keepalive save sent while hidden, or we'd re-send stale state over newer remote edits
      if (this.keepalive) void this.keepalive.then(resume);
      else resume();
    }
  };

  private onPageHide = () => {
    if (this.dirty) this.flushKeepalive();
  };

  /** Cache the access token so an unload-time save can be sent synchronously. */
  private refreshToken() {
    void supabase()
      .auth.getSession()
      .then(({ data }) => {
        this.token = data.session?.access_token ?? null;
      })
      .catch(() => {});
  }

  /**
   * Save that survives page unload: a normal supabase-js request is cancelled when the page goes away,
   * a `keepalive` fetch is not. Falls back to a normal flush when it can't be used.
   */
  private flushKeepalive() {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!this.enc || !this.token || !url || !key) {
      void this.flush();
      return;
    }
    const payload = pick(this.enc);
    const body = JSON.stringify(payload);
    if (body.length > 60000) {
      void this.flush(); // keepalive bodies are limited to 64 KB
      return;
    }
    this.sent.push(canon(payload));
    if (this.sent.length > MAX_SENT) this.sent.shift();
    const ver = this.ver;
    try {
      const req = fetch(`${url}/rest/v1/encounters?id=eq.${encodeURIComponent(this.id)}`, {
        method: "PATCH",
        keepalive: true,
        headers: {
          apikey: key,
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body,
      })
        .then((res) => {
          if (!res.ok) return;
          this.savedVer = Math.max(this.savedVer, ver);
          if (!this.dirty && !this.saving) {
            this.status = "synced";
            this.error = null;
            this.emit();
          }
        })
        .catch(() => {})
        .finally(() => {
          if (this.keepalive === req) this.keepalive = null;
        });
      this.keepalive = req;
    } catch {
      void this.flush();
    }
    // stays dirty until it succeeds: if it fails and the page survives, the normal save retries on resume
  }

  async load() {
    try {
      const { data, error } = await supabase().from("encounters").select("*").eq("id", this.id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data || (data as Encounter).deleted_at) {
        this.status = "notfound";
        this.emit();
        return;
      }
      if (!this.dirty) this.enc = normalizeEncounter(data as Encounter);
      this.status = this.dirty ? this.status : "synced";
      this.error = null;
    } catch (e) {
      this.error = (e as Error).message;
      this.status = isOffline() ? "offline" : "error";
    }
    this.emit();
  }

  private async refetch() {
    if (this.disposed || !this.enc || this.dirty || this.saving) return;
    try {
      const { data, error } = await supabase().from("encounters").select("*").eq("id", this.id).maybeSingle();
      if (error || !data) return;
      this.applyRemote(data as Encounter, false);
    } catch {
      /* ignore: will retry on next visibility / online event */
    }
  }

  private subscribe() {
    try {
      this.channel = supabase()
        .channel(`encounter:${this.id}:${crypto.randomUUID().slice(0, 8)}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "encounters", filter: `id=eq.${this.id}` },
          (payload) => {
            const row = payload.new as Partial<Encounter>;
            // large unchanged jsonb (TOAST) columns can be missing from the payload → refetch
            if (!Array.isArray(row.combatants) || !Array.isArray(row.log)) void this.refetch();
            else this.applyRemote(row as Encounter, true);
          },
        )
        .subscribe((state) => {
          const live = state === "SUBSCRIBED";
          if (live && this.wasSubscribed) void this.refetch(); // reconnected: catch up on missed events
          if (live) this.wasSubscribed = true;
          if (live !== this.live) {
            this.live = live;
            this.emit();
          }
        });
    } catch {
      this.live = false;
    }
  }

  private applyRemote(row: Encounter, fromRealtime: boolean) {
    if (this.disposed || row.id !== this.id) return;
    if (row.deleted_at) {
      this.status = "notfound";
      this.emit();
      return;
    }
    // local edits pending or in flight: ours will be written after and win
    if (this.dirty || this.saving) return;
    const key = canon(pick(row));
    if (this.sent.includes(key)) return; // echo of our own write
    if (this.enc && canon(pick(this.enc)) === key) return;
    this.enc = normalizeEncounter(row);
    this.undoStack = []; // undoing across another device's change would revert it
    // realtime events arrive in commit order: no older echo of ours can follow this one
    if (fromRealtime) this.sent = [];
    this.remoteRev++;
    this.emit();
  }

  update(fn: (e: Encounter) => Encounter, undoable = true) {
    const cur = this.enc;
    if (!cur) return;
    const next = fn(cur);
    if (next === cur) return;
    if (undoable) {
      this.undoStack.push(cur);
      if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    }
    this.enc = next;
    this.ver++;
    this.schedule();
    this.refreshToken(); // keep the unload-time save's token fresh (cheap: session is cached)
    this.emit();
  }

  undo() {
    const prev = this.undoStack.pop();
    if (!prev || !this.enc) return;
    this.enc = { ...prev, updated_at: this.enc.updated_at };
    this.ver++;
    this.schedule();
    this.emit();
  }

  private schedule(ms = SAVE_DELAY) {
    if (this.disposed) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, ms);
  }

  async flush() {
    if (this.saving || !this.enc || !this.dirty) return;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const ver = this.ver;
    const payload = pick(this.enc);
    this.sent.push(canon(payload));
    if (this.sent.length > MAX_SENT) this.sent.shift();
    this.saving = true;
    if (this.status !== "saving") {
      this.status = "saving";
      this.emit();
    }
    let failed = false;
    try {
      const { data, error } = await supabase()
        .from("encounters")
        .update(payload)
        .eq("id", this.id)
        .select("updated_at")
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) throw new Error("Encounter not found (deleted?)");
      this.savedVer = Math.max(this.savedVer, ver);
      this.refreshToken();
      if (this.enc) this.enc = { ...this.enc, updated_at: (data as { updated_at: string }).updated_at };
      this.error = null;
      this.status = this.dirty ? "saving" : "synced";
    } catch (e) {
      failed = true;
      this.error = (e as Error).message;
      this.status = isOffline() ? "offline" : "error";
    } finally {
      this.saving = false;
    }
    if (this.disposed) return;
    this.emit();
    if (this.dirty) this.schedule(failed ? RETRY_DELAY : 0);
  }

  retry() {
    if (this.enc) this.schedule(0);
    else {
      this.status = "loading";
      this.emit();
      void this.load();
    }
  }
}

const INITIAL: EncounterSnapshot = {
  enc: null,
  status: "loading",
  error: null,
  canUndo: false,
  live: false,
  remoteRev: 0,
};

export function useEncounterSync(id: string) {
  const [snap, setSnap] = useState<EncounterSnapshot>(INITIAL);
  const syncRef = useRef<EncounterSync | null>(null);

  useEffect(() => {
    const s = new EncounterSync(id, setSnap);
    syncRef.current = s;
    s.start();
    return () => {
      s.dispose();
      if (syncRef.current === s) syncRef.current = null;
    };
  }, [id]);

  const update = useCallback(
    (fn: (e: Encounter) => Encounter, undoable = true) => syncRef.current?.update(fn, undoable),
    [],
  );
  const undo = useCallback(() => syncRef.current?.undo(), []);
  const retry = useCallback(() => syncRef.current?.retry(), []);

  // snapshot belongs to another encounter while switching ids
  const current = snap.enc && snap.enc.id !== id ? INITIAL : snap;
  return { ...current, update, undo, retry };
}
