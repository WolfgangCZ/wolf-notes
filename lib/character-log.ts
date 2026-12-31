/**
 * Game master's log of sheet changes (table `character_log`, supabase/migrations/0010_character_log.sql).
 * A database trigger writes one row per save with what changed; here the raw differences are turned into
 * readable lines ("Long rest", "Strength 14 → 16", "Added item: Sword").
 */
import { type AbilityKey, ABILITY_KEYS, abilityName, formatCoins, skillName } from "./character";
import { tr } from "./i18n";
import { supabase } from "./supabase";

type Change = { old: unknown; new: unknown };

export interface LogRow {
  id: number;
  character_id: string;
  /** "share" = the player through the shared link, "owner" = the game master. */
  via: "share" | "owner";
  changes: Record<string, unknown>;
  created_at: string;
}

export interface LogLine {
  text: string;
  /** Something the game master should notice: a rest, a level, edited abilities, more money, restored uses… */
  alert?: boolean;
}

export async function loadCharacterLog(characterIds: string[], limit = 200): Promise<LogRow[]> {
  if (!characterIds.length) return [];
  const { data, error } = await supabase()
    .from("character_log")
    .select("id,character_id,via,changes,created_at")
    .in("character_id", characterIds)
    .order("id", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as LogRow[];
}

export async function clearCharacterLog(characterIds: string[]): Promise<void> {
  if (!characterIds.length) return;
  const { error } = await supabase().from("character_log").delete().in("character_id", characterIds);
  if (error) throw new Error(error.message);
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const asChange = (v: unknown): Change | null => (isObj(v) && ("old" in v || "new" in v) ? { old: v.old ?? null, new: v.new ?? null } : null);
const num = (v: unknown) => (typeof v === "number" ? v : null);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const named = (v: unknown, fallback: string) => (isObj(v) ? str(v.name) || str(v.title) || fallback : fallback);
const arrow = (a: unknown, b: unknown) => `${a ?? "–"} → ${b ?? "–"}`;
const delta = (a: number, b: number) => `${a} → ${b} (${b - a >= 0 ? "+" : ""}${b - a})`;

/** Elements of a list key: [{ old, new }]. */
const elements = (v: unknown): Change[] => (Array.isArray(v) ? v.map(asChange).filter((x): x is Change => !!x) : []);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** True when the two objects differ only in the given keys. */
const onlyKeys = (a: Record<string, unknown>, b: Record<string, unknown>, keys: string[]) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => keys.includes(k) || same(a[k], b[k]));

/** Readable lines for one log row. */
export function describeChanges(changes: Record<string, unknown>): LogLine[] {
  const out: LogLine[] = [];
  const c = (k: string) => asChange(changes[k]);
  const push = (text: string, alert = false) => out.push({ text, ...(alert ? { alert } : {}) });

  if (Array.isArray(changes._big)) {
    push(tr(`The sheet was rewritten (${changes._big.join(", ")}) – e.g. by the character creation guide or a new class.`, `Deník byl přepsán (${changes._big.join(", ")}) – např. průvodcem tvorbou postavy nebo novým povoláním.`), true);
    return out;
  }

  // ---- features first: a rest shows up as "all uses back"
  const feats = elements(changes.features);
  const restored = feats.filter((f) => isObj(f.old) && isObj(f.new) && isObj(f.old.uses) && isObj(f.new.uses) && (num(f.old.uses.used) ?? 0) > 0 && num(f.new.uses.used) === 0);
  const hp = c("hp");
  const dice = c("hitDiceUsed");
  const healed = !!hp && (num(hp.new) ?? 0) > (num(hp.old) ?? 0);
  const diceBack = !!dice && (num(dice.new) ?? 0) < (num(dice.old) ?? 0);
  if ((diceBack && (healed || restored.length > 0)) || (restored.length > 0 && healed)) push(tr("LONG REST", "DLOUHÝ ODPOČINEK"), true);
  else if (restored.length > 1) push(tr("Rest: all feature uses restored", "Odpočinek: obnovena všechna použití schopností"), true);

  const nm = c("_name");
  if (nm) push(`${tr("Name", "Jméno")}: ${arrow(nm.old, nm.new)}`, true);
  const lvl = c("level");
  if (lvl) push(`${tr("Level", "Úroveň")} ${arrow(lvl.old, lvl.new)}`, true);
  const kl = c("klass");
  if (kl) push(`${tr("Class", "Povolání")}: ${arrow(kl.old || "–", kl.new || "–")}`, true);

  const ab = c("abilities");
  if (ab && isObj(ab.old) && isObj(ab.new))
    for (const a of ABILITY_KEYS as AbilityKey[])
      if (ab.old[a] !== ab.new[a]) push(`${abilityName(a)} ${delta(num(ab.old[a]) ?? 0, num(ab.new[a]) ?? 0)}`, true);

  if (hp) {
    const a = num(hp.old) ?? 0;
    const b = num(hp.new) ?? 0;
    push(`${tr("Hit points", "Životy")} ${delta(a, b)}`, b > a);
  }
  const mx = c("maxHp");
  if (mx) push(`${tr("Max HP", "Max. životy")} ${delta(num(mx.old) ?? 0, num(mx.new) ?? 0)}`, true);
  const tmp = c("tempHp");
  if (tmp) push(`${tr("Temporary HP", "Dočasné životy")} ${arrow(tmp.old, tmp.new)}`, (num(tmp.new) ?? 0) > (num(tmp.old) ?? 0));
  if (dice) {
    const a = num(dice.old) ?? 0;
    const b = num(dice.new) ?? 0;
    push(b > a ? tr(`Hit die spent (${b} used)`, `Utracena kostka životů (použito ${b})`) : tr(`Hit dice back: used ${a} → ${b}`, `Kostky životů zpět: použito ${a} → ${b}`), b < a);
  }
  const ds = c("deathSaves");
  if (ds && isObj(ds.new)) push(`${tr("Death saves", "Záchrany před smrtí")}: ✓${ds.new.success ?? 0} ✗${ds.new.fail ?? 0}`);
  const ac = c("acOverride");
  if (ac) push(`${tr("Fixed AC", "Pevné OČ")} ${arrow(ac.old, ac.new)}`, true);
  const pb = c("profBonus");
  if (pb) push(`${tr("Proficiency bonus", "Zdatnostní bonus")} ${arrow(pb.old ?? "auto", pb.new ?? "auto")}`, true);
  const sp = c("speed");
  if (sp) push(`${tr("Speed", "Rychlost")} ${arrow(sp.old, sp.new)}`, true);
  const hd = c("hitDice");
  if (hd) push(`${tr("Hit dice", "Kostky životů")} ${arrow(hd.old, hd.new)}`, true);
  const insp = c("inspiration");
  if (insp) push(insp.new ? tr("Inspiration: taken", "Inspirace: získána") : tr("Inspiration: spent", "Inspirace: utracena"), !!insp.new);

  const coins = c("coins");
  if (coins) {
    const a = num(coins.old) ?? 0;
    const b = num(coins.new) ?? 0;
    push(`${tr("Money", "Peníze")}: ${formatCoins(a)} → ${formatCoins(b)} (${b >= a ? "+" : "−"}${formatCoins(Math.abs(b - a))})`, b > a);
  }
  const money = c("money");
  if (money) push(`${tr("Other valuables", "Jiné cennosti")}: ${arrow(money.old || "–", money.new || "–")}`, true);

  const saves = c("saves");
  if (saves) push(`${tr("Saving throw proficiencies", "Zdatnosti v záchranách")}: ${(Array.isArray(saves.new) ? saves.new : []).map((a) => abilityName(a as AbilityKey)).join(", ") || "–"}`, true);
  const skills = c("skills");
  if (skills) {
    const o = isObj(skills.old) ? skills.old : {};
    const n = isObj(skills.new) ? skills.new : {};
    for (const id of new Set([...Object.keys(o), ...Object.keys(n)]))
      if ((o[id] ?? 0) !== (n[id] ?? 0)) {
        const lv = (v: unknown) => [tr("none", "nic"), tr("proficient", "zdatnost"), tr("expertise", "odbornost")][num(v) ?? 0] ?? "?";
        push(`${skillName(id)}: ${lv(o[id])} → ${lv(n[id])}`, (num(n[id]) ?? 0) > (num(o[id]) ?? 0));
      }
  }

  for (const f of feats) {
    const name = named(f.new ?? f.old, tr("feature", "schopnost"));
    if (!f.old) push(tr(`Added feature: ${name}`, `Přidána schopnost: ${name}`), true);
    else if (!f.new) push(tr(`Removed feature: ${name}`, `Odebrána schopnost: ${name}`));
    else if (isObj(f.old) && isObj(f.new)) {
      const ou = isObj(f.old.uses) ? f.old.uses : null;
      const nu = isObj(f.new.uses) ? f.new.uses : null;
      if (ou && nu && onlyKeys(f.old, f.new, ["uses"]) && ou.max === nu.max) {
        const left = (num(nu.max) ?? 0) - (num(nu.used) ?? 0);
        if ((num(nu.used) ?? 0) > (num(ou.used) ?? 0)) push(tr(`Used: ${name} (${left} left)`, `Použito: ${name} (zbývá ${left})`));
        else push(tr(`Uses restored: ${name} (${left} left)`, `Obnoveno použití: ${name} (zbývá ${left})`), true);
      } else if (onlyKeys(f.old, f.new, ["active"])) push(f.new.active ? tr(`Switched on: ${name}`, `Zapnuto: ${name}`) : tr(`Switched off: ${name}`, `Vypnuto: ${name}`));
      else if (onlyKeys(f.old, f.new, ["asi"])) push(tr(`Ability score improvement chosen: ${name}`, `Zvoleno zvýšení vlastností: ${name}`), true);
      else push(tr(`Edited feature: ${name}`, `Upravena schopnost: ${name}`), true);
    }
  }

  for (const it of elements(changes.items)) {
    const name = named(it.new ?? it.old, tr("item", "předmět"));
    if (!it.old) push(tr(`Added item: ${name}`, `Přidán předmět: ${name}`), true);
    else if (!it.new) push(tr(`Removed item: ${name}`, `Odebrán předmět: ${name}`));
    else if (isObj(it.old) && isObj(it.new)) {
      if (onlyKeys(it.old, it.new, ["equipped"])) push(it.new.equipped ? tr(`Equipped: ${name}`, `Vzato do ruky / oblečeno: ${name}`) : tr(`Put away: ${name}`, `Odloženo: ${name}`));
      else if (onlyKeys(it.old, it.new, ["qty"])) push(`${name}: ×${arrow(it.old.qty, it.new.qty)}`, (num(it.new.qty) ?? 0) > (num(it.old.qty) ?? 0));
      else push(tr(`Edited item: ${name}`, `Upraven předmět: ${name}`), true);
    }
  }

  for (const ct of elements(changes.counters)) {
    const name = named(ct.new ?? ct.old, tr("counter", "počítadlo"));
    if (!ct.old) push(tr(`Added counter: ${name}`, `Přidáno počítadlo: ${name}`));
    else if (!ct.new) push(tr(`Removed counter: ${name}`, `Odebráno počítadlo: ${name}`), true);
    else if (isObj(ct.old) && isObj(ct.new)) {
      if (onlyKeys(ct.old, ct.new, ["value"])) push(`${name} ${arrow(ct.old.value, ct.new.value)}`, (num(ct.new.value) ?? 0) < (num(ct.old.value) ?? 0));
      else push(tr(`Edited counter: ${name}`, `Upraveno počítadlo: ${name}`), true);
    }
  }

  for (const [key, one] of [
    ["attacks", [tr("attack", "útok"), tr("Added attack", "Přidán útok"), tr("Removed attack", "Odebrán útok"), tr("Edited attack", "Upraven útok")]],
    ["customSkills", [tr("skill", "dovednost"), tr("Added own skill", "Přidána vlastní dovednost"), tr("Removed own skill", "Odebrána vlastní dovednost"), tr("Edited own skill", "Upravena vlastní dovednost")]],
  ] as const)
    for (const e of elements(changes[key])) {
      const name = named(e.new ?? e.old, one[0]);
      push(`${!e.old ? one[1] : !e.new ? one[2] : one[3]}: ${name}`, !!e.new);
    }

  // ---- plain texts: only say that they changed
  const texts: [string, string][] = [
    ["notes", tr("notes", "poznámky")],
    ["profs", tr("proficiencies & languages", "zdatnosti a jazyky")],
    ["background", tr("background", "zázemí")],
    ["ancestry", tr("ancestry", "původ")],
    ["player", tr("player", "hráč")],
    ["panels", tr("own panels", "vlastní panely")],
    ["hiddenSkills", tr("hidden skills", "skryté dovednosti")],
  ];
  const edited = texts.filter(([k]) => k in changes).map(([, label]) => label);
  if (edited.length) push(`${tr("Edited", "Upraveno")}: ${edited.join(", ")}`);

  if (!out.length) push(`${tr("Changed", "Změněno")}: ${Object.keys(changes).join(", ")}`);
  return out;
}
