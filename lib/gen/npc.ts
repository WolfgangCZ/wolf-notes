/**
 * NPC generator: picks origin, name, occupation, personality and a role-based stat block from the
 * setting's data pack. Fields can be locked (kept) and rerolled one by one.
 */
import { getRuntime } from "./runtime";
import { pick, pickOther, pickWeighted, rollRange, uid, type Rng, type Weighted } from "./random";
import { buildStats, rolesForSetting } from "./statblocks";
import { fitsGender, resolveText } from "./text";
import type {
  AgeCategory,
  Gender,
  GenSetting,
  IdealDef,
  InteractionDef,
  Npc,
  NpcPack,
  NpcRole,
  OccupationDef,
  OriginDef,
} from "./types";

export type { Npc } from "./types";

/** The loaded data pack of a setting (call `ensureSetting(setting)` from ./runtime first). */
export const getPack = (setting: GenSetting): NpcPack => getRuntime(setting).pack;

/** Fields that can be locked / rerolled individually. */
export type NpcField =
  | "name"
  | "origin"
  | "age"
  | "occupation"
  | "appearance"
  | "voice"
  | "mannerism"
  | "interaction"
  | "talent"
  | "ideal"
  | "bond"
  | "flaw"
  | "secret"
  | "goal"
  | "hook"
  | "role"
  | "stats";

export const NPC_FIELDS: NpcField[] = [
  "name",
  "origin",
  "age",
  "occupation",
  "appearance",
  "voice",
  "mannerism",
  "interaction",
  "talent",
  "ideal",
  "bond",
  "flaw",
  "secret",
  "goal",
  "hook",
  "role",
  "stats",
];

/** Text fields whose content is resolved against the NPC's gender (relevant when the gender changes). */
const GENDERED_TEXT: NpcField[] = ["appearance", "voice", "mannerism", "interaction", "talent", "ideal", "bond", "flaw", "secret", "goal", "hook"];

export interface GenerateNpcOptions {
  setting?: GenSetting;
  /** origin id or "any" */
  origin?: string;
  /** role or "auto" (picked from the occupation) */
  role?: NpcRole | "auto";
  /** occupation category id or "any" */
  occupationCategory?: string;
  /** gender or "any" */
  gender?: Gender | "any";
  /** Values to keep (only the keys present are kept). */
  locked?: Partial<Npc>;
  rng?: Rng;
}

const AGE_WEIGHTS: Weighted<AgeCategory>[] = [
  ["young", 16],
  ["adult", 36],
  ["middle", 28],
  ["old", 15],
  ["venerable", 5],
];

const TITLES = /^(bratr|sestra|mistr|kněz|pan|paní|panna|vladyka|rytíř|purkrabí|otec|matka|sir|lady|lord|master|mistress|brother|sister|father|mother|old|young)$/i;

/** First name for {first}: skips leading honorifics ("Bratr Mikuláš" → "Mikuláš"). */
export function firstNameOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const w = words.find((x) => !TITLES.test(x)) ?? words[0] ?? name;
  return w.replace(/[,]/g, "");
}

function findOrigin(pack: NpcPack, id: string | undefined): OriginDef | undefined {
  return id ? pack.origins.find((o) => o.id === id) : undefined;
}

function pickOrigin(pack: NpcPack, avoid?: string, rng?: Rng): OriginDef {
  const list = pack.origins.filter((o) => o.id !== avoid);
  return pickWeighted(
    (list.length ? list : pack.origins).map((o) => [o, o.weight] as const),
    rng,
  );
}

function pickGender(origin: OriginDef, rng?: Rng): Gender {
  const w: Weighted<Gender>[] = origin.genders.map((g) => [g, g === "n" ? 6 : 47] as const);
  return w.length ? pickWeighted(w, rng) : "m";
}

export function occupationLabel(pack: NpcPack, o: OccupationDef, gender: Gender): string {
  if (gender === "f" && o.f) return o.f;
  return o.name;
}

function occupationFits(pack: NpcPack, o: OccupationDef, gender: Gender): boolean {
  if (o.gender && o.gender !== (gender === "n" ? "m" : gender) && !(gender === "n" && pack.lang === "en")) return false;
  // In Czech an occupation without a feminine form is male-only (unless it is explicitly female).
  if (pack.lang === "cs" && gender === "f" && !o.f && o.gender !== "f") return false;
  return true;
}

function pickOccupation(
  pack: NpcPack,
  origin: OriginDef,
  gender: Gender,
  category: string | undefined,
  avoid?: string,
  rng?: Rng,
): OccupationDef {
  const cat = category && category !== "any" ? category : undefined;
  const bias = origin.occupationBias;
  const score = (o: OccupationDef): number => {
    if (!occupationFits(pack, o, gender)) return 0;
    if (cat && o.cat !== cat) return 0;
    let w = 1;
    if (o.origins) w = o.origins.includes(origin.id) ? 6 : 0;
    if (!cat && bias) w *= bias[o.cat] ?? 0.25;
    return w;
  };
  let pool = pack.occupations.map((o) => [o, score(o)] as const).filter(([o, w]) => w > 0 && occupationLabel(pack, o, gender) !== avoid);
  if (!pool.length && cat) {
    // nothing fits this origin in the category → ignore origin restrictions, keep gender + category
    pool = pack.occupations
      .filter((o) => o.cat === cat && occupationFits(pack, o, gender))
      .map((o) => [o, 1] as const);
  }
  if (!pool.length) pool = pack.occupations.filter((o) => occupationFits(pack, o, gender)).map((o) => [o, 1] as const);
  if (!pool.length) pool = pack.occupations.map((o) => [o, 1] as const);
  return pickWeighted(pool, rng);
}

/** Find the occupation definition for a (possibly edited) label. */
export function findOccupation(pack: NpcPack, label: string): OccupationDef | undefined {
  const l = label.trim().toLowerCase();
  return pack.occupations.find((o) => o.name.toLowerCase() === l || o.f?.toLowerCase() === l);
}

function roleFromOccupation(setting: GenSetting, occ: OccupationDef | undefined, avoid?: NpcRole, rng?: Rng): NpcRole {
  const allowed = new Set(rolesForSetting(setting));
  const roles = (occ?.roles ?? ["commoner"]).filter((r) => allowed.has(r));
  if (!roles.length) return "commoner";
  const w: Weighted<NpcRole>[] = roles.map((r, i) => [r, i === 0 ? 4 : 1.5] as const);
  const pool = avoid && roles.length > 1 ? w.filter(([r]) => r !== avoid) : w;
  return pickWeighted(pool, rng);
}

function pickAge(origin: OriginDef, category?: AgeCategory, rng?: Rng): Npc["age"] {
  const cat = category ?? pickWeighted(AGE_WEIGHTS, rng);
  const [a, b] = origin.ages[cat];
  return { category: cat, years: rollRange(a, b, rng) };
}

interface Ctx {
  pack: NpcPack;
  gender: Gender;
  name: string;
  occupation: string;
  rng?: Rng;
}

const txt = (c: Ctx, list: readonly string[], avoid?: string): string => {
  const ok = list.filter((e) => fitsGender(e, c.gender));
  const src = ok.length ? ok : list;
  // resolve a few candidates so we can avoid repeating the current value on reroll
  for (let i = 0; i < 6; i++) {
    const v = resolve(c, pick(src, c.rng));
    if (v !== avoid) return v;
  }
  return resolve(c, pick(src, c.rng));
};

const resolve = (c: Ctx, s: string) =>
  resolveText(s, {
    gender: c.gender,
    vars: { name: c.name, first: firstNameOf(c.name), occupation: c.occupation },
    fillers: c.pack.fillers,
    rng: c.rng,
  });

const pickInteraction = (c: Ctx, avoid?: string): InteractionDef => {
  const d = pickOther(c.pack.interaction, c.pack.interaction.find((x) => resolve(c, x.trait) === avoid), c.rng);
  return { trait: resolve(c, d.trait), tip: resolve(c, d.tip) };
};

const pickIdeal = (c: Ctx, avoid?: string): IdealDef => {
  const d = pickOther(c.pack.ideals, c.pack.ideals.find((x) => resolve(c, x.text) === avoid), c.rng);
  return { text: resolve(c, d.text), lean: d.lean };
};

/** Generate a new NPC. Keys present in `opts.locked` are kept as they are. */
export function generateNpc(opts: GenerateNpcOptions = {}): Npc {
  const L = opts.locked ?? {};
  const rng = opts.rng;
  const setting: GenSetting = L.setting ?? opts.setting ?? "bohemia";
  const pack = getPack(setting);

  const origin =
    findOrigin(pack, L.origin) ??
    (opts.origin && opts.origin !== "any" ? findOrigin(pack, opts.origin) : undefined) ??
    pickOrigin(pack, undefined, rng);

  let gender: Gender = L.gender ?? (opts.gender && opts.gender !== "any" ? opts.gender : pickGender(origin, rng));
  if (!origin.genders.includes(gender)) gender = origin.genders.includes("m") ? (gender === "n" ? "m" : gender) : origin.genders[0];

  const name = L.name ?? pack.makeName(origin.id, gender);
  const age = L.age ?? pickAge(origin, undefined, rng);

  let occupation = L.occupation;
  let occupationCategory = L.occupationCategory;
  let occDef: OccupationDef | undefined;
  if (occupation === undefined) {
    occDef = pickOccupation(pack, origin, gender, opts.occupationCategory, undefined, rng);
    occupation = occupationLabel(pack, occDef, gender);
    occupationCategory = occDef.cat;
  } else {
    occDef = findOccupation(pack, occupation);
    occupationCategory = occupationCategory ?? occDef?.cat ?? opts.occupationCategory ?? "any";
  }

  const role: NpcRole =
    L.role ?? (opts.role && opts.role !== "auto" && rolesForSetting(setting).includes(opts.role) ? opts.role : roleFromOccupation(setting, occDef, undefined, rng));

  const c: Ctx = { pack, gender, name, occupation, rng };
  const stats = L.stats && L.role === role && L.origin === origin.id ? L.stats : buildStats(role, origin, setting, { rng });

  return {
    id: L.id ?? uid(),
    setting,
    createdAt: L.createdAt ?? new Date().toISOString(),
    name,
    origin: origin.id,
    originLabel: origin.label,
    gender,
    pronouns: pack.pronouns[gender],
    age,
    occupation,
    occupationCategory: occupationCategory ?? "any",
    appearance: L.appearance ?? txt(c, pack.appearance),
    voice: L.voice ?? txt(c, pack.voice),
    mannerism: L.mannerism ?? txt(c, pack.mannerism),
    interaction: L.interaction ?? pickInteraction(c),
    talent: L.talent ?? txt(c, pack.talent),
    ideal: L.ideal ?? pickIdeal(c),
    bond: L.bond ?? txt(c, pack.bonds),
    flaw: L.flaw ?? txt(c, pack.flaws),
    secret: L.secret ?? txt(c, pack.secrets),
    goal: L.goal ?? txt(c, pack.goals),
    hook: L.hook ?? txt(c, pack.hooks),
    role,
    stats,
    notes: L.notes,
  };
}

/** Replace the old name (and first name) in all text fields after a rename. */
export function renameNpc(npc: Npc, newName: string): Npc {
  const oldName = npc.name;
  const name = newName.trim() || oldName;
  if (name === oldName) return npc;
  const oldFirst = firstNameOf(oldName);
  const newFirst = firstNameOf(name);
  const fix = (s: string) => {
    let out = s.split(oldName).join(name);
    if (oldFirst.length > 2 && oldFirst !== newFirst) out = out.replace(new RegExp(`\\b${oldFirst.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g"), newFirst);
    return out;
  };
  return {
    ...npc,
    name,
    appearance: fix(npc.appearance),
    voice: fix(npc.voice),
    mannerism: fix(npc.mannerism),
    talent: fix(npc.talent),
    bond: fix(npc.bond),
    flaw: fix(npc.flaw),
    secret: fix(npc.secret),
    goal: fix(npc.goal),
    hook: fix(npc.hook),
    interaction: { trait: fix(npc.interaction.trait), tip: fix(npc.interaction.tip) },
    ideal: { ...npc.ideal, text: fix(npc.ideal.text) },
  };
}

export interface RerollOptions {
  /** occupation category filter ("any" = all) */
  occupationCategory?: string;
  /** "auto" → rerolling the occupation also picks a fitting role and new stats */
  role?: NpcRole | "auto";
  /** don't change role/stats when the occupation changes */
  keepRole?: boolean;
  rng?: Rng;
}

/** Reroll a single field (keeping everything else). */
export function rerollField(npc: Npc, field: NpcField, opts: RerollOptions = {}): Npc {
  const pack = getPack(npc.setting);
  const rng = opts.rng;
  const origin = findOrigin(pack, npc.origin) ?? pack.origins[0];
  const c: Ctx = { pack, gender: npc.gender, name: npc.name, occupation: npc.occupation, rng };

  switch (field) {
    case "name": {
      let name = npc.name;
      for (let i = 0; i < 6 && name === npc.name; i++) name = pack.makeName(origin.id, npc.gender);
      return renameNpc(npc, name);
    }
    case "origin": {
      const o = pickOrigin(pack, npc.origin, rng);
      const gender = o.genders.includes(npc.gender) ? npc.gender : o.genders[0];
      const renamed = renameNpc({ ...npc, gender }, pack.makeName(o.id, gender));
      const [a, b] = o.ages[npc.age.category];
      return {
        ...renamed,
        origin: o.id,
        originLabel: o.label,
        gender,
        pronouns: pack.pronouns[gender],
        age: { category: npc.age.category, years: rollRange(a, b, rng) },
        stats: buildStats(npc.role, o, npc.setting, { rng }),
      };
    }
    case "age":
      return { ...npc, age: pickAge(origin, pickWeighted(AGE_WEIGHTS.filter(([cat]) => cat !== npc.age.category), rng), rng) };
    case "occupation": {
      const occ = pickOccupation(pack, origin, npc.gender, opts.occupationCategory, npc.occupation, rng);
      const next = { ...npc, occupation: occupationLabel(pack, occ, npc.gender), occupationCategory: occ.cat };
      if (opts.keepRole || (opts.role && opts.role !== "auto")) return next;
      const role = roleFromOccupation(npc.setting, occ, undefined, rng);
      return { ...next, role, stats: role === npc.role ? npc.stats : buildStats(role, origin, npc.setting, { rng }) };
    }
    case "role": {
      const occ = findOccupation(pack, npc.occupation);
      let role = roleFromOccupation(npc.setting, occ, npc.role, rng);
      if (role === npc.role) role = pickOther(rolesForSetting(npc.setting), npc.role, rng);
      return { ...npc, role, stats: buildStats(role, origin, npc.setting, { rng }) };
    }
    case "stats":
      return { ...npc, stats: buildStats(npc.role, origin, npc.setting, { rng }) };
    case "appearance":
      return { ...npc, appearance: txt(c, pack.appearance, npc.appearance) };
    case "voice":
      return { ...npc, voice: txt(c, pack.voice, npc.voice) };
    case "mannerism":
      return { ...npc, mannerism: txt(c, pack.mannerism, npc.mannerism) };
    case "interaction":
      return { ...npc, interaction: pickInteraction(c, npc.interaction.trait) };
    case "talent":
      return { ...npc, talent: txt(c, pack.talent, npc.talent) };
    case "ideal":
      return { ...npc, ideal: pickIdeal(c, npc.ideal.text) };
    case "bond":
      return { ...npc, bond: txt(c, pack.bonds, npc.bond) };
    case "flaw":
      return { ...npc, flaw: txt(c, pack.flaws, npc.flaw) };
    case "secret":
      return { ...npc, secret: txt(c, pack.secrets, npc.secret) };
    case "goal":
      return { ...npc, goal: txt(c, pack.goals, npc.goal) };
    case "hook":
      return { ...npc, hook: txt(c, pack.hooks, npc.hook) };
  }
}

/**
 * Reroll everything except the locked fields. The gender is kept whenever a gendered text field or the
 * name is locked (Czech grammar of the kept texts depends on it).
 */
export function rerollUnlocked(npc: Npc, locked: ReadonlySet<NpcField>, opts: GenerateNpcOptions = {}): Npc {
  const keep: Partial<Npc> = { id: npc.id, createdAt: npc.createdAt, setting: npc.setting, notes: npc.notes };
  const keepGender = locked.has("name") || GENDERED_TEXT.some((f) => locked.has(f)) || locked.has("occupation");
  if (keepGender) keep.gender = npc.gender;
  for (const f of locked) {
    switch (f) {
      case "origin":
        keep.origin = npc.origin;
        break;
      case "occupation":
        keep.occupation = npc.occupation;
        keep.occupationCategory = npc.occupationCategory;
        break;
      case "stats":
        keep.stats = npc.stats;
        keep.role = npc.role;
        keep.origin = npc.origin;
        break;
      default:
        (keep as Record<string, unknown>)[f] = npc[f];
    }
  }
  return generateNpc({ ...opts, setting: npc.setting, locked: keep });
}

/** Origins of a setting for selects. */
export const originsFor = (setting: GenSetting) => getPack(setting).origins.map((o) => ({ id: o.id, label: o.label }));
export const occupationCategoriesFor = (setting: GenSetting) => getPack(setting).occupationCategories;

// ------------------------------------------------------------------ manual edits

const AGE_ORDER: AgeCategory[] = ["young", "adult", "middle", "old", "venerable"];

/** Age category of `years` for an origin (closest range when it falls between / outside them). */
export function ageCategoryFor(origin: OriginDef, years: number): AgeCategory {
  let best: AgeCategory = "adult";
  let dist = Infinity;
  for (const cat of AGE_ORDER) {
    const [a, b] = origin.ages[cat];
    const d = years < a ? a - years : years > b ? years - b : 0;
    if (d < dist) {
      dist = d;
      best = cat;
    }
  }
  return best;
}

/** Set the age in years by hand (the category follows). */
export function setNpcAge(npc: Npc, years: number): Npc {
  const pack = getPack(npc.setting);
  const origin = findOrigin(pack, npc.origin) ?? pack.origins[0];
  const y = Math.max(1, Math.min(999, Math.round(years)));
  return { ...npc, age: { category: ageCategoryFor(origin, y), years: y } };
}

/**
 * Change the origin / estate by hand. Keeps the name, age and stats the user may have tuned;
 * only the stat-block lines that come from the origin (type, senses, languages, traits) follow.
 */
export function setNpcOrigin(npc: Npc, originId: string): Npc {
  const pack = getPack(npc.setting);
  const o = findOrigin(pack, originId);
  if (!o || o.id === npc.origin) return npc;
  const prev = findOrigin(pack, npc.origin);
  const gender = o.genders.includes(npc.gender) ? npc.gender : o.genders[0];
  const oldFeatures = new Set(prev?.features ?? []);
  const features = [...(o.features ?? []), ...npc.stats.features.filter((f) => !oldFeatures.has(f))];
  const fresh = buildStats(npc.role, o, npc.setting);
  return {
    ...npc,
    origin: o.id,
    originLabel: o.label,
    gender,
    pronouns: pack.pronouns[gender],
    age: { category: ageCategoryFor(o, npc.age.years), years: npc.age.years },
    stats: { ...npc.stats, features, senses: fresh.senses, languages: fresh.languages },
  };
}
