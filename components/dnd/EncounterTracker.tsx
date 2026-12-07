"use client";

import clsx from "clsx";
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Dices,
  Eraser,
  Eye,
  EyeOff,
  Flag,
  Hourglass,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  SkipForward,
  Square,
  Swords,
  Timer,
  Undo2,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { d20, rollAndAnnounce } from "@/lib/dice";
import { href } from "@/lib/nav";
import { supabase } from "@/lib/supabase";
import type { Combatant, CombatantPreset, Encounter } from "@/lib/types";
import CombatantRow, { type RowActions } from "./CombatantRow";
import {
  activeCombatant,
  addCombatants,
  applyHp,
  canMove,
  endCombat,
  formatClock,
  formatGameTime,
  type HpAction,
  isDefeated,
  log,
  makeCombatant,
  moveCombatant,
  nextTurn,
  numberedNames,
  patchCombatant,
  prevTurn,
  removeCombatant,
  resetRounds,
  rollMonsterInitiative,
  setInitiative,
  startCombat,
} from "./encounter-logic";
import { type SyncStatus, useEncounterSync } from "./encounter-sync";
import { useDiceOffset, useLocalBool, useTurnTimer, useWakeLock } from "./hooks";
import {
  type CombatantDraft,
  CombatantEditor,
  ConcentrationDialog,
  ConditionDialog,
  ConditionPicker,
  HpSheet,
} from "./tracker-dialogs";

type DialogState =
  | { kind: "hp"; id: string }
  | { kind: "addCond"; id: string }
  | { kind: "cond"; id: string; condId: string }
  | { kind: "conc"; id: string }
  | { kind: "edit"; id: string }
  | { kind: "add" }
  | null;

interface Notice {
  id: number;
  text: string;
}
let noticeSeq = 0;

// ------------------------------------------------------------------ small pieces

function SyncBadge({ status, live, onRetry }: { status: SyncStatus; live: boolean; onRetry: () => void }) {
  if (status === "saving")
    return (
      <span className="inline-flex items-center gap-1 text-xs text-muted" title="Saving…">
        <Loader2 size={14} className="animate-spin" /> <span className="hidden sm:inline">Saving</span>
      </span>
    );
  if (status === "offline" || status === "error")
    return (
      <button type="button" onClick={onRetry} className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-danger hover:bg-danger-soft">
        <CloudOff size={15} /> {status === "offline" ? "Offline" : "Not saved"} · Retry
      </button>
    );
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-muted"
      title={live ? "Saved · live sync with your other devices" : "Saved · live sync not connected"}
    >
      <Cloud size={15} />
      <span className={clsx("size-1.5 rounded-full", live ? "bg-success" : "bg-faint")} />
    </span>
  );
}

function TitleInput({ initial, onCommit }: { initial: string; onCommit: (t: string) => void }) {
  const [v, setV] = useState(initial);
  const commit = () => {
    const t = v.trim() || "Encounter";
    if (t !== initial) onCommit(t);
    else setV(initial);
  };
  return (
    <input
      className="h-10 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-lg font-semibold outline-none hover:bg-surface-2 focus:bg-surface-2 focus:ring-2 focus:ring-accent/20"
      value={v}
      maxLength={80}
      aria-label="Encounter title"
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
    />
  );
}

function LogPanel({ enc, onClear }: { enc: Encounter; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  const entries = useMemo(() => [...enc.log].reverse().slice(0, open ? 300 : 0), [enc.log, open]);
  return (
    <section className="card overflow-hidden">
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex h-12 w-full items-center gap-2 px-4 text-left hover:bg-surface-2">
        <ScrollText size={16} className="text-muted" />
        <span className="flex-1 text-sm font-semibold">Combat log</span>
        <span className="chip">{enc.log.length}</span>
        <ChevronDown size={16} className={clsx("text-muted transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="border-t border-line">
          {entries.length === 0 ? (
            <p className="p-4 text-sm text-faint">Nothing happened yet.</p>
          ) : (
            <ol className="max-h-80 overflow-y-auto px-4 py-2 text-sm lg:max-h-[50vh]">
              {entries.map((e, i) => (
                <li key={`${e.at}-${i}`} className="flex gap-2 py-1">
                  <span className="mt-0.5 shrink-0 rounded bg-surface-2 px-1.5 text-[11px] font-semibold leading-5 text-muted tabular-nums">R{e.round}</span>
                  <span className="min-w-0 flex-1">{e.text}</span>
                  <span className="shrink-0 text-[11px] leading-5 text-faint tabular-nums">
                    {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {enc.log.length > 0 && (
            <div className="flex justify-end border-t border-line px-2 py-1">
              <button type="button" className="btn-ghost h-9 text-muted" onClick={onClear}>
                <Eraser size={14} /> Clear log
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ main

export default function EncounterTracker({ id }: { id: string }) {
  const router = useRouter();
  const { enc, status, error, canUndo, live, update, undo, retry } = useEncounterSync(id);
  const [skipDefeated, setSkipDefeated] = useLocalBool("wolf.encounter.skipDefeated", true);
  const [playerView, setPlayerView] = useLocalBool("wolf.encounter.playerView", false);
  const [showTimer, setShowTimer] = useLocalBool("wolf.encounter.turnTimer", true);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [presets, setPresets] = useState<CombatantPreset[]>([]);

  const started = !!enc?.started;
  useWakeLock(started);
  // the dice button sits in the right end of the bottom turn bar (which reserves pr-16 for it)
  useDiceOffset("-0.5rem");
  const turnKey = enc ? `${enc.round}:${enc.turn}:${activeCombatant(enc)?.id ?? ""}` : "";
  const turnSecs = useTurnTimer(turnKey, started && showTimer);

  // party & saved monsters for quick add
  useEffect(() => {
    let cancelled = false;
    supabase()
      .from("combatant_presets")
      .select("*")
      .order("name")
      .then(({ data }) => {
        if (!cancelled && data) setPresets(data as CombatantPreset[]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const active = enc ? activeCombatant(enc) : undefined;
  const activeId = started ? active?.id : undefined;

  // keep the active combatant on screen
  useEffect(() => {
    if (!activeId) return;
    const el = document.querySelector(`[data-combatant="${activeId}"]`);
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  const pushNotices = (list: string[], replace = false) => {
    if (!list.length && !replace) return;
    setNotices((cur) => [...list.map((text) => ({ id: ++noticeSeq, text })).reverse(), ...(replace ? [] : cur)].slice(0, 5));
  };

  // ---------------------------------------------------------------- actions

  const doNext = () => {
    let out: string[] = [];
    update((e) => {
      const r = nextTurn(e, skipDefeated);
      out = r.notices;
      return r.enc;
    });
    pushNotices(out, true);
  };
  const doPrev = () => update((e) => prevTurn(e, skipDefeated));
  const doStart = () => {
    let out: string[] = [];
    update((e) => {
      const r = startCombat(e, skipDefeated);
      out = r.notices;
      return r.enc;
    });
    pushNotices(out, true);
  };
  const doEnd = async () => {
    if (await confirmAction("End combat?", { message: "The round counter stops; combatants stay.", okLabel: "End combat" }))
      update(endCombat);
  };
  const doReset = async () => {
    if (await confirmAction("Reset rounds?", { message: "Round goes back to 1 and the turn to the top of the order.", okLabel: "Reset" }))
      update(resetRounds);
  };
  const rollNpcInit = () => {
    update((e) => log(rollMonsterInitiative(e), "Rolled initiative for monsters"));
    toast("Initiative rolled for all monsters", "success");
  };

  const savePreset = async (c: Combatant) => {
    const { data, error: err } = await supabase()
      .from("combatant_presets")
      .insert({
        name: c.isPlayer ? c.name : c.name.replace(/\s+\d+$/, ""),
        is_player: c.isPlayer,
        data: { initMod: c.initMod, maxHp: c.maxHp, ac: c.ac, color: c.color, notes: c.notes, pageId: c.pageId },
      })
      .select("*")
      .single();
    if (err || !data) {
      toast(`Couldn't save preset: ${err?.message ?? "unknown error"}`, "error");
      return;
    }
    setPresets((p) => [...p, data as CombatantPreset].sort((a, b) => a.name.localeCompare(b.name)));
    toast(`Saved “${c.name}” to ${c.isPlayer ? "party" : "monsters"}`, "success");
  };

  const addFromDraft = (d: CombatantDraft) => {
    if (!enc) return;
    const names = numberedNames(enc.combatants, d.base.name ?? "", d.quantity);
    const items = names.map((name) =>
      makeCombatant({
        ...d.base,
        name,
        initiative: d.rollInit ? d20(d.base.initMod ?? 0) : (d.base.initiative ?? null),
        conditions: [],
      }),
    );
    update((e) => log(addCombatants(e, items), `Added ${names.join(", ")}`));
    if (d.saveAsPreset) void savePreset(items[0]);
  };

  const addParty = (players: CombatantPreset[]) => {
    if (!enc) return;
    const have = new Set(enc.combatants.map((c) => c.name.toLowerCase()));
    const items = players
      .filter((p) => !have.has(p.name.toLowerCase()))
      .map((p) =>
        makeCombatant({
          ...p.data,
          id: undefined,
          name: p.name,
          isPlayer: true,
          initiative: null,
          hp: p.data?.hp ?? p.data?.maxHp ?? null,
          conditions: [],
          concentration: false,
          hidden: false,
        }),
      );
    if (!items.length) {
      toast("The whole party is already here");
      return;
    }
    update((e) => log(addCombatants(e, items), `Party joined: ${items.map((c) => c.name).join(", ")}`));
    pushNotices([`Tap the “?” boxes to enter initiative for ${items.map((c) => c.name).join(", ")}`]);
  };

  const find = (cid: string) => enc?.combatants.find((c) => c.id === cid);

  const act: RowActions = {
    hp: (cid) => setDialog({ kind: "hp", id: cid }),
    setInit: (cid, v) => update((e) => setInitiative(e, cid, v)),
    rollInit: (cid) => {
      const c = find(cid);
      if (!c) return;
      const r = rollAndAnnounce(`1d20${c.initMod >= 0 ? "+" : ""}${c.initMod}`, `${c.name} initiative`);
      if (r) update((e) => setInitiative(e, cid, r.total));
    },
    toggleHidden: (cid) => {
      const c = find(cid);
      if (c) update((e) => log(patchCombatant(e, cid, { hidden: !c.hidden }), `${c.name} ${c.hidden ? "revealed" : "hidden"}`));
    },
    edit: (cid) => setDialog({ kind: "edit", id: cid }),
    duplicate: (cid) => {
      const c = find(cid);
      if (!c || !enc) return;
      const [name] = numberedNames(enc.combatants, c.name.replace(/\s+\d+$/, ""), 2).slice(0, 1);
      const copy = makeCombatant({ ...c, id: undefined, name, conditions: [], concentration: false, hp: c.maxHp ?? c.hp, tempHp: 0, deathSaves: undefined });
      update((e) => log(addCombatants(e, [copy]), `Added ${name}`));
    },
    remove: async (cid) => {
      const c = find(cid);
      if (!c) return;
      if (!isDefeated(c) && !(await confirmAction(`Remove ${c.name}?`, { okLabel: "Remove", danger: true }))) return;
      update((e) => log(removeCombatant(e, cid), `${c.name} removed`));
    },
    move: (cid, dir) => update((e) => moveCombatant(e, cid, dir)),
    addCondition: (cid) => setDialog({ kind: "addCond", id: cid }),
    conditionInfo: (cid, condId) => setDialog({ kind: "cond", id: cid, condId }),
    concentrationInfo: (cid) => setDialog({ kind: "conc", id: cid }),
    toggleConcentration: (cid) => {
      const c = find(cid);
      if (c)
        update((e) =>
          log(patchCombatant(e, cid, { concentration: !c.concentration }), `${c.name} ${c.concentration ? "stops concentrating" : "is concentrating"}`),
        );
    },
    deathSave: (cid, kind, count) => {
      const c = find(cid);
      if (!c) return;
      const ds = { ...(c.deathSaves ?? { success: 0, fail: 0 }), [kind]: count };
      let msg: string | null = null;
      if (kind === "fail" && count >= 3) msg = `${c.name} has died`;
      else if (kind === "success" && count >= 3) msg = `${c.name} is stable`;
      update((e) => {
        const next = patchCombatant(e, cid, { deathSaves: ds });
        return msg ? log(next, msg) : next;
      });
      if (msg) pushNotices([msg]);
    },
    savePreset: (cid) => {
      const c = find(cid);
      if (c) void savePreset(c);
    },
    openPage: (pageId) => router.push(href.page(pageId)),
  };

  const applyHpAction = (cid: string, a: HpAction, n: number) => {
    let out: string[] = [];
    update((e) => {
      const r = applyHp(e, cid, a, n);
      out = r.notices;
      return r.enc;
    });
    pushNotices(out);
  };

  // keyboard: N / Space = next, P = previous, Ctrl+Z = undo (tablets with keyboards, laptops)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.closest("input, textarea, select, [contenteditable=true]") || t.closest('[role="dialog"]'))) return;
      if (document.querySelector('[role="dialog"], [role="menu"]')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === "n" || e.key === "N" || (e.key === " " && t?.tagName !== "BUTTON")) {
          e.preventDefault();
          document.getElementById("wolf-next-turn")?.click();
        } else if (e.key === "p" || e.key === "P") {
          e.preventDefault();
          document.getElementById("wolf-prev-turn")?.click();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo]);

  // ---------------------------------------------------------------- states without data

  if (!enc) {
    if (status === "notfound")
      return (
        <div className="mx-auto max-w-md p-6 text-center">
          <Swords size={40} className="mx-auto mb-3 text-faint" />
          <h1 className="mb-1 text-lg font-semibold">Encounter not found</h1>
          <p className="mb-4 text-sm text-muted">It may have been deleted on another device.</p>
          <Link href={href.encounters()} className="btn-primary h-10">
            All encounters
          </Link>
        </div>
      );
    if (status === "error" || status === "offline")
      return (
        <div className="mx-auto max-w-md p-6 text-center">
          <CloudOff size={40} className="mx-auto mb-3 text-faint" />
          <h1 className="mb-1 text-lg font-semibold">Couldn&apos;t load the encounter</h1>
          <p className="mb-4 text-sm text-muted">{error}</p>
          <button className="btn-primary h-10" onClick={retry}>
            <RotateCcw size={16} /> Try again
          </button>
        </div>
      );
    return (
      <div className="mx-auto max-w-5xl space-y-3 p-4" aria-busy>
        <div className="h-10 w-1/2 animate-pulse rounded-lg bg-surface-2" />
        <div className="h-28 animate-pulse rounded-xl bg-surface-2" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-surface-2" />
        ))}
      </div>
    );
  }

  // ---------------------------------------------------------------- derived

  const list = enc.combatants;
  const visible = playerView ? list.filter((c) => !c.hidden) : list;
  const activeHiddenForPlayers = playerView && active?.hidden;
  const activeName = !started ? "—" : activeHiddenForPlayers ? "???" : (active?.name ?? "—");
  let upNext: Combatant | undefined;
  if (started && list.length > 1) {
    for (let s = 1; s < list.length; s++) {
      const c = list[(enc.turn + s) % list.length];
      if (skipDefeated && isDefeated(c)) continue;
      if (playerView && c.hidden) continue;
      upNext = c;
      break;
    }
  }
  const hasPlayersPreset = presets.some((p) => p.is_player);
  const hasMonsters = list.some((c) => !c.isPlayer);
  const dlgC = dialog && "id" in dialog ? find(dialog.id) : undefined;

  const roundCard = (
    <section className={clsx("card p-4", started && "border-accent/40")}>
      <div className="flex items-center gap-4">
        <div className="flex w-20 shrink-0 flex-col items-center rounded-xl bg-accent-soft py-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">Round</span>
          <span className="text-5xl font-black leading-none text-accent tabular-nums">{started ? enc.round : "–"}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-muted">{started ? "Current turn" : "Combat not started"}</div>
          <div className="truncate text-2xl font-bold">{started ? activeName : `${list.length} combatant${list.length === 1 ? "" : "s"}`}</div>
          {started && upNext && (
            <div className="truncate text-sm text-muted">
              Next: <span className="font-medium text-fg">{upNext.name}</span>
            </div>
          )}
        </div>
      </div>
      {started && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="inline-flex items-center gap-1.5" title="Each round is 6 seconds of game time">
            <Hourglass size={14} /> {formatGameTime(enc.round * 6)} in-game
          </span>
          {showTimer && (
            <span className="inline-flex items-center gap-1.5 tabular-nums" title="Real time spent on this turn">
              <Timer size={14} /> {formatClock(turnSecs)}
              {turnSecs >= 60 && <span className="text-warn">·</span>}
            </span>
          )}
        </div>
      )}
      {!playerView && (
        <div className="mt-3 flex flex-wrap gap-2">
          {started ? (
            <button className="btn-outline h-10" onClick={doEnd}>
              <Square size={14} /> End combat
            </button>
          ) : (
            <button className="btn-primary h-10" onClick={doStart} disabled={!list.length}>
              <Play size={15} /> Start combat
            </button>
          )}
          {started && (
            <button className="btn-ghost h-10" onClick={doReset}>
              <RotateCcw size={15} /> Reset rounds
            </button>
          )}
          {hasMonsters && (
            <button className="btn-ghost h-10" onClick={rollNpcInit}>
              <Dices size={15} /> Roll monster init
            </button>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="mx-auto flex min-h-full max-w-6xl flex-col px-3 pt-2 sm:px-4">
      {/* header */}
      <header className="flex items-center gap-1 py-1">
        <Link href={href.encounters()} className="icon-btn hidden size-10 shrink-0 md:inline-flex" aria-label="All encounters" title="All encounters">
          <ArrowLeft size={18} />
        </Link>
        <TitleInput key={enc.title} initial={enc.title} onCommit={(title) => update((e) => ({ ...e, title }))} />
        <SyncBadge status={status} live={live} onRetry={retry} />
        <button
          className={clsx("icon-btn size-10 shrink-0", playerView && "bg-accent-soft text-accent")}
          onClick={() => setPlayerView(!playerView)}
          aria-pressed={playerView}
          aria-label="Player view"
          title={playerView ? "Player view on: hidden monsters and exact HP are concealed" : "Player view (show the screen to players)"}
        >
          {playerView ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
        <Menu
          className="icon-btn size-10 shrink-0"
          items={[
            { label: playerView ? "Leave player view" : "Player view", icon: playerView ? <Eye /> : <EyeOff />, onSelect: () => setPlayerView(!playerView) },
            { label: `${skipDefeated ? "✓ " : ""}Skip defeated monsters`, icon: <SkipForward />, onSelect: () => setSkipDefeated(!skipDefeated) },
            { label: `${showTimer ? "✓ " : ""}Real-time turn timer`, icon: <Timer />, onSelect: () => setShowTimer(!showTimer) },
            "separator",
            { label: "Add combatant…", icon: <Plus />, onSelect: () => setDialog({ kind: "add" }) },
            { label: "Add party", icon: <Users />, onSelect: () => addParty(presets.filter((p) => p.is_player)), hidden: !hasPlayersPreset },
            { label: "Roll initiative for monsters", icon: <Dices />, onSelect: rollNpcInit, hidden: !hasMonsters },
            { label: "Reset rounds", icon: <RotateCcw />, onSelect: doReset, hidden: !started },
            { label: started ? "End combat" : "Start combat", icon: started ? <Square /> : <Play />, onSelect: started ? doEnd : doStart, disabled: !list.length },
            "separator",
            {
              label: "Clear log",
              icon: <Eraser />,
              onSelect: () => update((e) => ({ ...e, log: [] })),
              hidden: !enc.log.length,
            },
          ]}
        />
      </header>

      {(status === "error" || status === "offline") && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertTriangle size={16} className="shrink-0" />
          <span className="min-w-0 flex-1">
            {status === "offline" ? "You're offline." : "Changes aren't saved yet."} Everything is kept on this device and retried automatically.
          </span>
          <button className="btn-ghost h-9 shrink-0 text-danger" onClick={retry}>
            Retry
          </button>
        </div>
      )}

      {status === "notfound" && (
        <div className="mb-2 flex items-center gap-2 rounded-xl border border-warn/40 bg-warn-soft px-3 py-2 text-sm text-warn">
          <AlertTriangle size={16} className="shrink-0" />
          <span className="min-w-0 flex-1">This encounter was deleted on another device. Changes here are no longer saved.</span>
          <Link href={href.encounters()} className="btn-ghost h-9 shrink-0 text-warn">
            Encounters
          </Link>
        </div>
      )}

      {playerView && (
        <div className="mb-2 flex items-center gap-2 rounded-xl bg-accent-soft px-3 py-2 text-sm text-accent">
          <EyeOff size={16} className="shrink-0" />
          <span className="flex-1">Player view — hidden creatures and monster HP are concealed.</span>
          <button className="btn-ghost h-9 text-accent" onClick={() => setPlayerView(false)}>
            Exit
          </button>
        </div>
      )}

      <div className="grid flex-1 content-start gap-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
        {/* right column on tablets / desktop, top on phones */}
        <aside className="min-w-0 space-y-3 lg:sticky lg:top-2 lg:order-2">
          {roundCard}
          <div className="hidden lg:block">
            <LogPanel enc={enc} onClear={() => update((e) => ({ ...e, log: [] }))} />
          </div>
        </aside>

        <main className="min-w-0 space-y-2 lg:order-1">
          {notices.length > 0 && (
            <ul className="space-y-1.5" aria-live="polite">
              {notices.map((n) => (
                <li key={n.id} className="flex items-center gap-2 rounded-xl border border-warn/40 bg-warn-soft py-1 pl-3 pr-1 text-sm text-warn">
                  <Flag size={15} className="shrink-0" />
                  <span className="min-w-0 flex-1 font-medium">{n.text}</span>
                  <button
                    className="icon-btn size-9 text-warn hover:text-warn"
                    onClick={() => setNotices((cur) => cur.filter((x) => x.id !== n.id))}
                    aria-label="Dismiss"
                  >
                    <X size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!playerView && (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn-primary h-10" onClick={() => setDialog({ kind: "add" })}>
                <Plus size={16} /> Add
              </button>
              {hasPlayersPreset && (
                <button className="btn-outline h-10" onClick={() => addParty(presets.filter((p) => p.is_player))}>
                  <Users size={16} /> Party
                </button>
              )}
              <span className="ml-auto text-xs text-faint">Sorted by initiative</span>
            </div>
          )}

          {visible.length === 0 ? (
            <div className="card flex flex-col items-center gap-3 p-8 text-center">
              <Swords size={36} className="text-faint" />
              <p className="text-sm text-muted">{playerView ? "Nobody here yet…" : "No combatants yet. Add monsters or bring in the party."}</p>
              {!playerView && (
                <div className="flex flex-wrap justify-center gap-2">
                  <button className="btn-primary h-10" onClick={() => setDialog({ kind: "add" })}>
                    <Plus size={16} /> Add combatant
                  </button>
                  {hasPlayersPreset && (
                    <button className="btn-outline h-10" onClick={() => addParty(presets.filter((p) => p.is_player))}>
                      <Users size={16} /> Add party
                    </button>
                  )}
                </div>
              )}
            </div>
          ) : (
            <ul className="space-y-2">
              {visible.map((c) => (
                <CombatantRow
                  key={c.id}
                  c={c}
                  active={c.id === activeId}
                  playerView={playerView}
                  canUp={canMove(list, c.id, -1)}
                  canDown={canMove(list, c.id, 1)}
                  act={act}
                />
              ))}
            </ul>
          )}

          <div className="lg:hidden">
            <LogPanel enc={enc} onClear={() => update((e) => ({ ...e, log: [] }))} />
          </div>
        </main>
      </div>

      {/* thumb-reachable turn controls */}
      <div className="sticky bottom-0 z-20 -mx-3 mt-3 border-t border-line bg-bg/95 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur sm:-mx-4 sm:px-4">
        {/* round / turn stays visible on phones & portrait tablets while the list scrolls */}
        {started && (
          <div className="mx-auto mb-2 flex max-w-3xl items-center gap-2 text-sm lg:hidden" aria-live="polite">
            <span className="shrink-0 rounded-md bg-accent px-2 py-0.5 text-xs font-bold text-accent-fg tabular-nums">
              Round {enc.round}
            </span>
            <span className="min-w-0 truncate font-semibold">{activeName}</span>
            {upNext && <span className="min-w-0 truncate text-muted">→ {upNext.name}</span>}
            {showTimer && (
              <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs text-muted tabular-nums">
                <Timer size={12} /> {formatClock(turnSecs)}
              </span>
            )}
          </div>
        )}
        <div className="mx-auto flex max-w-3xl items-center gap-2 pr-16">
          <button
            className="icon-btn size-14 shrink-0 rounded-xl border border-line bg-surface"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={20} />
          </button>
          <button
            id="wolf-prev-turn"
            className="icon-btn size-14 shrink-0 rounded-xl border border-line bg-surface"
            onClick={doPrev}
            disabled={!started || (enc.round <= 1 && enc.turn === 0)}
            aria-label="Previous turn"
            title="Previous turn (P)"
          >
            <ChevronLeft size={24} />
          </button>
          <button
            id="wolf-next-turn"
            className="btn-primary h-14 min-w-0 flex-1 rounded-xl text-lg font-bold shadow-pop"
            onClick={started ? doNext : doStart}
            disabled={!list.length}
            title={started ? "Next turn (N / Space)" : "Start combat"}
          >
            {started ? (
              <>
                <span className="truncate">Next turn</span>
                <ChevronRight size={24} className="shrink-0" />
              </>
            ) : (
              <>
                <Play size={20} className="shrink-0" />
                <span className="truncate">Start combat</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* dialogs */}
      {dialog?.kind === "hp" && dlgC && (
        <HpSheet c={dlgC} onClose={() => setDialog(null)} onApply={(a, n) => applyHpAction(dlgC.id, a, n)} />
      )}
      {dialog?.kind === "addCond" && dlgC && (
        <ConditionPicker
          c={dlgC}
          onClose={() => setDialog(null)}
          onAdd={(cond) =>
            update((e) =>
              log(
                patchCombatant(e, dlgC.id, { conditions: [...dlgC.conditions, cond] }),
                `${dlgC.name} is ${cond.name}${cond.rounds ? ` (${cond.rounds} rnd)` : ""}`,
              ),
            )
          }
          onConcentration={() => act.toggleConcentration(dlgC.id)}
        />
      )}
      {dialog?.kind === "cond" &&
        dlgC &&
        (() => {
          const cond = dlgC.conditions.find((x) => x.id === dialog.condId);
          if (!cond) return null;
          return (
            <ConditionDialog
              combatant={dlgC}
              cond={cond}
              onClose={() => setDialog(null)}
              onChange={
                playerView
                  ? undefined
                  : (rounds) =>
                      update((e) =>
                        patchCombatant(e, dlgC.id, {
                          conditions: dlgC.conditions.map((x) => (x.id === cond.id ? { ...x, rounds } : x)),
                        }),
                      )
              }
              onRemove={
                playerView
                  ? undefined
                  : () =>
                      update((e) =>
                        log(
                          patchCombatant(e, dlgC.id, { conditions: dlgC.conditions.filter((x) => x.id !== cond.id) }),
                          `${dlgC.name}: ${cond.name} removed`,
                        ),
                      )
              }
            />
          );
        })()}
      {dialog?.kind === "conc" && dlgC && (
        <ConcentrationDialog c={dlgC} onClose={() => setDialog(null)} onEnd={playerView ? undefined : () => act.toggleConcentration(dlgC.id)} />
      )}
      {dialog?.kind === "edit" && dlgC && (
        <CombatantEditor
          initial={dlgC}
          onClose={() => setDialog(null)}
          onSubmit={({ base }) =>
            update((e) => {
              const { initiative, ...rest } = base;
              let next = patchCombatant(e, dlgC.id, rest);
              next = setInitiative(next, dlgC.id, initiative ?? null);
              return next;
            })
          }
        />
      )}
      {dialog?.kind === "add" && (
        <CombatantEditor presets={presets} onClose={() => setDialog(null)} onSubmit={addFromDraft} onAddParty={addParty} />
      )}
    </div>
  );
}
