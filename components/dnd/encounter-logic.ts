/**
 * Pure encounter logic (no React, no I/O) used by the tracker.
 *
 * Conventions:
 *  - `encounter.combatants` is stored in turn order (initiative desc). Manual tie re-ordering is kept:
 *    we only fully sort when initiative is (re)rolled for many combatants at once; single additions /
 *    initiative edits are inserted at their spot.
 *  - `encounter.turn` is an index into that array.
 */
import { d20 } from "@/lib/dice";
import { plural, tr } from "@/lib/i18n";
import type { Combatant, Condition, Encounter, EncounterLogEntry } from "@/lib/types";
import { concentrationDc, conditionLabel } from "./conditions";

/** "5 HP" / "5 životů" */
const hpText = (n: number) => plural(n, ["HP", "HP"], ["život", "životy", "životů"]);
/** "Round 3 — Goblin's turn" (log text, written in the current language) */
const turnText = (round: number, name: string) => tr(`Round ${round} — ${name}'s turn`, `Kolo ${round} — na tahu je ${name}`);

export const MAX_LOG = 300;

export const COMBATANT_COLORS = ["#e5484d", "#f76b15", "#d6a400", "#30a46c", "#12a594", "#0090ff", "#8e4ec6", "#d6409f"];

export function makeCombatant(p: Partial<Combatant> = {}): Combatant {
  return normalizeCombatant({ ...p, id: p.id ?? crypto.randomUUID() });
}

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Fill defaults for rows written by older / other clients. */
export function normalizeCombatant(raw: Partial<Combatant>): Combatant {
  return {
    id: raw.id ?? crypto.randomUUID(),
    name: (raw.name ?? "").trim() || tr("Combatant", "Bojovník"),
    initiative: num(raw.initiative),
    initMod: num(raw.initMod) ?? 0,
    hp: num(raw.hp),
    maxHp: num(raw.maxHp),
    tempHp: num(raw.tempHp) ?? 0,
    ac: num(raw.ac),
    isPlayer: !!raw.isPlayer,
    hidden: !!raw.hidden,
    concentration: !!raw.concentration,
    conditions: Array.isArray(raw.conditions)
      ? raw.conditions.map((c) => ({ ...c, id: c.id ?? crypto.randomUUID(), rounds: num(c.rounds) }))
      : [],
    deathSaves: raw.deathSaves,
    notes: raw.notes,
    pageId: raw.pageId ?? null,
    characterId: raw.characterId ?? null,
    color: raw.color ?? null,
  };
}

export function normalizeEncounter(row: Encounter): Encounter {
  const combatants = Array.isArray(row.combatants) ? row.combatants.map(normalizeCombatant) : [];
  return {
    ...row,
    title: row.title ?? tr("Encounter", "Střetnutí"),
    round: Math.max(1, num(row.round) ?? 1),
    turn: Math.min(Math.max(0, num(row.turn) ?? 0), Math.max(0, combatants.length - 1)),
    started: !!row.started,
    combatants,
    log: Array.isArray(row.log) ? row.log : [],
  };
}

// ------------------------------------------------------------------ ordering

/** Initiative desc (unset last), then init modifier desc, then players first. */
export function compareInit(a: Combatant, b: Combatant): number {
  const ai = a.initiative ?? -Infinity;
  const bi = b.initiative ?? -Infinity;
  if (ai !== bi) return bi - ai;
  if (a.initMod !== b.initMod) return b.initMod - a.initMod;
  return Number(b.isPlayer) - Number(a.isPlayer);
}

/** Insert `c` at its initiative spot, keeping the existing (possibly manually tuned) order of others. */
export function insertByInit(list: Combatant[], c: Combatant): Combatant[] {
  const i = list.findIndex((x) => compareInit(c, x) < 0);
  return i < 0 ? [...list, c] : [...list.slice(0, i), c, ...list.slice(i)];
}

export const activeCombatant = (e: Encounter): Combatant | undefined => e.combatants[e.turn];

/** Replace the combatant list while keeping the same combatant active (by id). */
export function withList(e: Encounter, list: Combatant[]): Encounter {
  const activeId = activeCombatant(e)?.id;
  let turn = activeId ? list.findIndex((c) => c.id === activeId) : -1;
  if (turn < 0) turn = Math.min(e.turn, Math.max(0, list.length - 1));
  return { ...e, combatants: list, turn };
}

/** Can `id` swap with its neighbour in direction `dir` (only within an initiative tie)? */
export function canMove(list: Combatant[], id: string, dir: -1 | 1): boolean {
  const i = list.findIndex((c) => c.id === id);
  const j = i + dir;
  return i >= 0 && j >= 0 && j < list.length && list[i].initiative === list[j].initiative;
}

export function moveCombatant(e: Encounter, id: string, dir: -1 | 1): Encounter {
  if (!canMove(e.combatants, id, dir)) return e;
  const list = [...e.combatants];
  const i = list.findIndex((c) => c.id === id);
  [list[i], list[i + dir]] = [list[i + dir], list[i]];
  return withList(e, list);
}

/**
 * Drag & drop: put `id` at index `to` (index in the list without it). The order must stay sorted by
 * initiative, so the moved combatant takes the initiative of the one now above it (a tie, kept in the
 * dropped order), or of the one below it when dropped at the top. Returns the new initiative.
 */
export function reorderCombatant(e: Encounter, id: string, to: number): { enc: Encounter; initiative: number | null } {
  const c = e.combatants.find((x) => x.id === id);
  if (!c) return { enc: e, initiative: null };
  const rest = e.combatants.filter((x) => x.id !== id);
  const at = Math.max(0, Math.min(to, rest.length));
  const neighbour = at > 0 ? rest[at - 1] : rest[0];
  const initiative = neighbour ? neighbour.initiative : c.initiative;
  const list = [...rest.slice(0, at), { ...c, initiative }, ...rest.slice(at)];
  return { enc: withList(e, list), initiative };
}

export function setInitiative(e: Encounter, id: string, initiative: number | null): Encounter {
  const c = e.combatants.find((x) => x.id === id);
  if (!c || c.initiative === initiative) return e;
  const rest = e.combatants.filter((x) => x.id !== id);
  return withList(e, insertByInit(rest, { ...c, initiative }));
}

/** Roll initiative (d20 + mod) for every non-player, or only those without initiative. */
export function rollMonsterInitiative(e: Encounter, onlyMissing = false): Encounter {
  const list = e.combatants.map((c) =>
    !c.isPlayer && (!onlyMissing || c.initiative === null) ? { ...c, initiative: d20(c.initMod) } : c,
  );
  // stable sort: keeps manual order of untouched ties
  return withList(e, [...list].sort(compareInit));
}

/** "Goblin" ×3 when "Goblin 1", "Goblin 2" exist → next numbers 3, 4, 5. */
export function numberedNames(existing: Combatant[], base: string, qty: number): string[] {
  const name = base.trim() || tr("Monster", "Nestvůra");
  const re = new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?: (\\d+))?$`);
  if (qty <= 1 && !existing.some((c) => re.test(c.name))) return [name];
  let max = 0;
  for (const c of existing) {
    const m = c.name.match(re);
    if (m) max = Math.max(max, m[1] ? parseInt(m[1], 10) : 1);
  }
  return Array.from({ length: qty }, (_, i) => `${name} ${max + i + 1}`);
}

export function addCombatants(e: Encounter, items: Combatant[]): Encounter {
  let list = e.combatants;
  for (const c of items) list = insertByInit(list, c);
  // nobody had the turn yet → keep turn at the top before combat starts
  const next = withList(e, list);
  return e.combatants.length === 0 ? { ...next, turn: 0 } : next;
}

export function removeCombatant(e: Encounter, id: string): Encounter {
  const idx = e.combatants.findIndex((c) => c.id === id);
  if (idx < 0) return e;
  const list = e.combatants.filter((c) => c.id !== id);
  // removing someone before the active one shifts the index; removing the active one passes the turn on
  let turn = e.turn;
  if (idx < e.turn) turn--;
  if (turn >= list.length) turn = 0;
  return { ...e, combatants: list, turn: Math.max(0, turn) };
}

export function patchCombatant(e: Encounter, id: string, patch: Partial<Combatant>): Encounter {
  return { ...e, combatants: e.combatants.map((c) => (c.id === id ? { ...c, ...patch } : c)) };
}

// ------------------------------------------------------------------ status

export const isDefeated = (c: Combatant) => !c.isPlayer && c.hp !== null && c.hp <= 0;
export const isDying = (c: Combatant) => c.isPlayer && c.hp !== null && c.hp <= 0;

export type HealthState = "healthy" | "bloodied" | "defeated" | "unknown";
export function healthState(c: Combatant): HealthState {
  if (c.hp === null) return "unknown";
  if (c.hp <= 0) return "defeated";
  if (c.maxHp && c.hp <= c.maxHp / 2) return "bloodied";
  return "healthy";
}

// ------------------------------------------------------------------ log

export function log(e: Encounter, text: string, round = e.round): Encounter {
  const entry: EncounterLogEntry = { at: new Date().toISOString(), round, text };
  const next = [...e.log, entry];
  return { ...e, log: next.length > MAX_LOG ? next.slice(next.length - MAX_LOG) : next };
}

// ------------------------------------------------------------------ turns

export interface TurnResult {
  enc: Encounter;
  notices: string[];
}

/** Tick condition durations at the START of combatant idx's turn. */
function startOfTurn(e: Encounter, idx: number): TurnResult {
  const c = e.combatants[idx];
  if (!c || !c.conditions.some((x) => x.rounds !== null)) return { enc: e, notices: [] };
  const notices: string[] = [];
  const kept: Condition[] = [];
  for (const cond of c.conditions) {
    if (cond.rounds === null) kept.push(cond);
    else if (cond.rounds - 1 <= 0)
      notices.push(tr(`${c.name}: ${cond.name} ended`, `${c.name}: stav ${conditionLabel(cond.name)} skončil`));
    else kept.push({ ...cond, rounds: cond.rounds - 1 });
  }
  let enc = patchCombatant(e, c.id, { conditions: kept });
  for (const n of notices) enc = log(enc, n);
  return { enc, notices };
}

export function startCombat(e: Encounter, skipDefeated: boolean): TurnResult {
  let enc = rollMonsterInitiative(e, true);
  const notices: string[] = [];
  const missing = enc.combatants.filter((c) => c.initiative === null).map((c) => c.name);
  if (missing.length) notices.push(tr(`No initiative yet: ${missing.join(", ")}`, `Zatím bez iniciativy: ${missing.join(", ")}`));
  let turn = 0;
  if (skipDefeated) {
    const i = enc.combatants.findIndex((c) => !isDefeated(c));
    turn = i < 0 ? 0 : i;
  }
  enc = { ...enc, started: true, round: 1, turn };
  enc = log(enc, tr("Combat started", "Boj začal"));
  const first = enc.combatants[turn];
  if (first) enc = log(enc, turnText(1, first.name));
  return { enc, notices };
}

export function endCombat(e: Encounter): Encounter {
  return log(
    { ...e, started: false },
    tr(
      `Combat ended after ${e.round} round${e.round === 1 ? "" : "s"}`,
      `Boj skončil po ${plural(e.round, ["", ""], ["kole", "kolech", "kolech"])}`,
    ),
  );
}

export function nextTurn(e: Encounter, skipDefeated: boolean): TurnResult {
  const n = e.combatants.length;
  if (!n) return { enc: e, notices: [] };
  if (!e.started) return startCombat(e, skipDefeated);
  let i = e.turn;
  let round = e.round;
  for (let step = 0; step < n; step++) {
    i++;
    if (i >= n) {
      i = 0;
      round++;
    }
    if (!skipDefeated || !isDefeated(e.combatants[i])) break;
  }
  let enc: Encounter = { ...e, turn: i, round };
  enc = log(enc, turnText(round, enc.combatants[i].name));
  const r = startOfTurn(enc, i);
  return r;
}

export function prevTurn(e: Encounter, skipDefeated: boolean): Encounter {
  const n = e.combatants.length;
  if (!n || !e.started) return e;
  let i = e.turn;
  let round = e.round;
  for (let step = 0; step < n; step++) {
    if (i === 0 && round <= 1) return { ...e, turn: i, round };
    i--;
    if (i < 0) {
      i = n - 1;
      round = Math.max(1, round - 1);
    }
    if (!skipDefeated || !isDefeated(e.combatants[i])) break;
  }
  const name = e.combatants[i].name;
  return log(
    { ...e, turn: i, round },
    tr(`Back to round ${round} — ${name}'s turn`, `Zpět do kola ${round} — na tahu je ${name}`),
    round,
  );
}

export function resetRounds(e: Encounter): Encounter {
  return log({ ...e, round: 1, turn: 0 }, tr("Rounds reset", "Kola vynulována"), 1);
}

// ------------------------------------------------------------------ HP

export type HpAction = "damage" | "heal" | "temp" | "set";

export function applyHp(e: Encounter, id: string, action: HpAction, amount: number): TurnResult {
  const c = e.combatants.find((x) => x.id === id);
  if (!c || !Number.isFinite(amount) || amount < 0) return { enc: e, notices: [] };
  const notices: string[] = [];
  let patch: Partial<Combatant> = {};
  let text = "";
  const hp = c.hp;

  if (action === "damage") {
    if (amount === 0) return { enc: e, notices };
    const fromTemp = Math.min(c.tempHp, amount);
    const rest = amount - fromTemp;
    patch.tempHp = c.tempHp - fromTemp;
    if (hp !== null) patch.hp = Math.max(0, hp - rest);
    text =
      tr(`${c.name} takes ${amount} damage`, `${c.name} utrpí ${amount} zranění`) +
      (fromTemp ? tr(` (${fromTemp} absorbed by temp HP)`, ` (${fromTemp} pohltily dočasné životy)`) : "");
    if (hp !== null) text += ` → ${hpText(patch.hp ?? 0)}`;
    if (c.concentration)
      notices.push(
        tr(
          `${c.name}: CON save DC ${concentrationDc(amount)} to keep concentration`,
          `${c.name}: záchranný hod na ODL, SO ${concentrationDc(amount)}, jinak ztratí soustředění`,
        ),
      );
    if (c.isPlayer && hp !== null && hp <= 0 && rest > 0) {
      const ds = c.deathSaves ?? { success: 0, fail: 0 };
      const fail = Math.min(3, ds.fail + 1);
      patch.deathSaves = { ...ds, fail };
      notices.push(
        tr(
          `${c.name} takes damage at 0 HP: death save failure (${fail}/3)`,
          `${c.name} utrpí zranění při 0 životech: neúspěšný záchranný hod proti smrti (${fail}/3)`,
        ),
      );
    } else if (hp !== null && hp > 0 && patch.hp === 0) {
      if (c.isPlayer) {
        patch.deathSaves = { success: 0, fail: 0 };
        notices.push(tr(`${c.name} drops to 0 HP — death saves!`, `${c.name} klesá na 0 životů — záchranné hody proti smrti!`));
      } else notices.push(tr(`${c.name} is defeated`, `${c.name} vypadává z boje`));
      if (c.concentration) patch.concentration = false;
    }
  } else if (action === "heal") {
    if (amount === 0) return { enc: e, notices };
    const max = c.maxHp ?? Infinity;
    const base = hp === null ? 0 : Math.max(0, hp);
    patch.hp = Math.min(max, base + amount);
    if (hp !== null && hp <= 0 && patch.hp > 0) patch.deathSaves = { success: 0, fail: 0 };
    text = tr(`${c.name} heals ${amount} → ${patch.hp} HP`, `${c.name} se léčí o ${amount} → ${hpText(patch.hp)}`);
  } else if (action === "temp") {
    // temp HP don't stack: keep the higher value
    patch.tempHp = Math.max(c.tempHp, amount);
    text = tr(
      `${c.name} gains ${amount} temp HP`,
      `${c.name} získává ${plural(amount, ["", ""], ["dočasný život", "dočasné životy", "dočasných životů"])}`,
    );
  } else {
    patch = { hp: amount, maxHp: c.maxHp === null || amount > c.maxHp ? amount : c.maxHp };
    text = tr(`${c.name} HP set to ${amount}`, `${c.name}: životy nastaveny na ${amount}`);
  }

  let enc = patchCombatant(e, id, patch);
  enc = log(enc, text);
  return { enc, notices };
}

export function formatGameTime(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h) return `${h} h ${m} min`;
  return s ? `${m} min ${s} s` : `${m} min`;
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}
