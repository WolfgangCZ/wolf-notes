"use client";

import clsx from "clsx";
import { Copy, FilePlus2, Gem, Pencil, Shuffle, Sparkles, Trash2, UserRound, X } from "lucide-react";
import { CharacterPickDialog } from "@/components/characters/CharacterPickDialog";
import { giveItems } from "@/components/characters/api";
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import {
  craftBonusText,
  formatValue,
  formatWeight,
  generateItem,
  type Item,
  type ItemField,
  type ItemOptions,
  itemCategoriesFor,
  itemMaterialsFor,
  itemQualitiesFor,
  renameItem,
  rerollItemField,
  rerollItemUnlocked,
  setItemMaterial,
  setItemQuality,
} from "@/lib/gen/items";
import { itemLabels, itemSubtitle, itemToDoc, itemToText } from "@/lib/gen/to-doc";
import type { GenSetting } from "@/lib/gen/types";
import { fromGenItem } from "@/lib/character";
import { tr } from "@/lib/i18n";
import { DiceText } from "./DiceText";
import { FieldRow, LockButton, RerollButton, Select } from "./NpcCreator";
import { SavePageDialog } from "./SaveDialogs";
import { copyText, recentStore } from "./storage";

export const recentItems = recentStore<Item>("wolf.gen.items", (x) => typeof x.name === "string" && typeof x.type === "string");

type PropWant = NonNullable<ItemOptions["property"]>;

const TONE_LABEL = (): Record<string, string> => ({
  good: tr("advantage", "výhoda"),
  bad: tr("drawback", "nevýhoda"),
  social: tr("social", "společenská"),
  magic: tr("magic", "magická"),
});

/** Row whose value contains dice chips: tap the pencil to edit the text. */
function RichRow({
  label,
  chip,
  children,
  value,
  onCommit,
  onReroll,
  locked,
  onLock,
  tone,
}: {
  label: string;
  chip?: ReactNode;
  children: ReactNode;
  value: string;
  onCommit: (v: string) => void;
  onReroll?: () => void;
  locked?: boolean;
  onLock?: () => void;
  tone?: "info" | "danger";
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div className={clsx("flex items-start gap-1 border-b border-line px-3 py-2 last:border-b-0", tone === "danger" && "bg-danger-soft/60", tone === "info" && "bg-accent-soft/50")}>
      <div className="min-w-0 flex-1 py-0.5">
        <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
          {label}
          {chip}
        </div>
        {draft !== null ? (
          <textarea
            className="input mt-1 h-auto min-h-20 py-2 leading-snug"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              const v = draft.trim();
              setDraft(null);
              if (v !== value) onCommit(v);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDraft(null);
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.target as HTMLTextAreaElement).blur();
            }}
          />
        ) : (
          <div className="leading-snug [overflow-wrap:anywhere]">{children}</div>
        )}
      </div>
      <button type="button" className="icon-btn size-10 shrink-0" onClick={() => setDraft(value)} aria-label={tr(`Edit: ${label}`, `Upravit: ${label}`)} title={tr("Edit", "Upravit")}>
        <Pencil size={15} />
      </button>
      {onReroll && <RerollButton onClick={onReroll} label={label} disabled={locked} />}
      {onLock && <LockButton locked={!!locked} onToggle={onLock} label={label} />}
    </div>
  );
}

export default function ItemCreator({ setting }: { setting: GenSetting }) {
  const recent = recentItems.use();
  const recentHere = recent.filter((x) => x.setting === setting);
  const [item, setItem] = useState<Item | null>(() => recentItems.read().find((x) => x.setting === setting) ?? null);
  const [locked, setLocked] = useState<Set<ItemField>>(() => new Set());
  const [category, setCategory] = useState("any");
  const [quality, setQuality] = useState("any");
  const [prop, setProp] = useState<PropWant>("any");
  const [saving, setSaving] = useState(false);
  const [giving, setGiving] = useState(false);
  const L = itemLabels();
  const opts: ItemOptions = { setting, category, quality, property: prop };

  const update = (x: Item) => {
    setItem(x);
    recentItems.remember(x);
  };
  const safely = (fn: () => Item) => {
    try {
      update(fn());
    } catch (e) {
      console.error("[gen] item generation failed", e);
      toast(tr(`Generation failed: ${(e as Error).message}`, `Generování selhalo: ${(e as Error).message}`), "error");
    }
  };
  const generate = () => {
    setLocked(new Set());
    safely(() => generateItem(opts));
  };
  const onKeyGenerate = useEffectEvent(() => generate());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "g" && e.key !== "G") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector('[role="dialog"],[role="menu"]')) return;
      e.preventDefault();
      onKeyGenerate();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toggle = (f: ItemField) =>
    setLocked((cur) => {
      const n = new Set(cur);
      if (n.has(f)) n.delete(f);
      else n.add(f);
      return n;
    });
  const reroll = (f: ItemField) => item && safely(() => rerollItemField(item, f, { property: prop }));
  const patch = (p: Partial<Item>) => item && update({ ...item, ...p });

  const propOptions: { id: PropWant; label: string }[] = [
    { id: "any", label: tr("Random", "Náhodná") },
    { id: "none", label: tr("None", "Žádná") },
    { id: "good", label: tr("Advantage", "Výhoda") },
    { id: "social", label: tr("Social (looks)", "Společenská (vzhled)") },
    { id: "bad", label: tr("Drawback", "Nevýhoda") },
    ...(setting === "fantasy" ? [{ id: "magic" as const, label: tr("Magic", "Magická") }] : []),
  ];

  const row = (f: ItemField, label: string, value: string, extra: Partial<Parameters<typeof FieldRow>[0]> = {}) => (
    <FieldRow key={f} label={label} value={value} locked={locked.has(f)} onLock={() => toggle(f)} onReroll={() => reroll(f)} {...extra} />
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="min-w-0 space-y-3">
        <section className="card space-y-3 p-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            <Select label={L.category} value={category} onChange={setCategory} options={[{ id: "any", label: tr("Any", "Libovolná") }, ...itemCategoriesFor(setting)]} />
            <Select label={L.quality} value={quality} onChange={setQuality} options={[{ id: "any", label: tr("Any", "Libovolné") }, ...itemQualitiesFor(setting)]} />
            <div className="col-span-2 md:col-span-1">
              <Select label={L.property} value={prop} onChange={(v) => setProp(v as PropWant)} options={propOptions} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary h-12 flex-1 basis-full text-base sm:basis-auto" onClick={generate}>
              <Sparkles size={18} /> {tr("Generate item", "Generovat předmět")}
              <kbd className="ml-1 hidden rounded border border-white/40 px-1.5 text-xs font-normal opacity-80 sm:inline">G</kbd>
            </button>
            {item && (
              <button className="btn-outline h-12 flex-1 sm:flex-none" onClick={() => safely(() => rerollItemUnlocked(item, locked, { property: prop }))}>
                <Shuffle size={17} /> {tr("Reroll unlocked", "Přehodit nezamčené")}
                {locked.size ? ` (${locked.size} 🔒)` : ""}
              </button>
            )}
          </div>
        </section>

        {!item ? (
          <div className="card flex flex-col items-center gap-3 p-8 text-center">
            <Gem size={40} className="text-faint" />
            <p className="max-w-sm text-sm text-muted">
              {setting === "bohemia"
                ? tr(
                    "No magic: special properties are craftsmanship and looks – a serrated blade that makes wounds bleed, finery that helps Persuasion, a grisly axe that helps Intimidation…",
                    "Bez magie: zvláštní vlastnosti dává řemeslo a vzhled – zubaté ostří, po kterém rána krvácí, nádhera, která pomůže přesvědčit, hrůzná sekera, která zastraší…",
                  )
                : tr("Weapons, armor, jewelry and curios – mundane or magical.", "Zbraně, zbroje, šperky a drobnosti – obyčejné i magické.")}
            </p>
          </div>
        ) : (
          <>
            <section className="card p-3">
              <ItemName item={item} onCommit={(v) => update(renameItem(item, v))} />
              <p className="mt-0.5 text-sm text-muted">{itemSubtitle(item)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                <span className="chip">{item.qualityLabel}</span>
                {item.property && (
                  <span className={clsx("chip", item.property.tone === "bad" ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent")}>{item.property.name}</span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn-outline h-11 text-sm" onClick={() => setSaving(true)}>
                  <FilePlus2 size={17} /> <span className="truncate">{tr("Save to campaign", "Uložit do kampaně")}</span>
                </button>
                <button
                  className="btn-outline h-11 text-sm"
                  onClick={async () => toast((await copyText(itemToText(item))) ? tr("Copied to clipboard", "Zkopírováno do schránky") : tr("Copy failed", "Kopírování se nepodařilo"), "info")}
                >
                  <Copy size={17} /> {tr("Copy", "Kopírovat")}
                </button>
                <button className="btn-outline col-span-2 h-11 text-sm" onClick={() => setGiving(true)}>
                  <UserRound size={17} /> {tr("Give to a character", "Dát postavě")}
                </button>
              </div>
            </section>

            <section className="card overflow-hidden">
              {item.property ? (
                <RichRow
                  label={L.property}
                  chip={<span className="chip h-5">{TONE_LABEL()[item.property.tone]}</span>}
                  value={item.property.text}
                  onCommit={(v) => patch({ property: v ? { ...item.property!, text: v } : null })}
                  onReroll={() => reroll("property")}
                  locked={locked.has("property")}
                  onLock={() => toggle("property")}
                  tone={item.property.tone === "bad" ? "danger" : "info"}
                >
                  <b className="italic">{item.property.name}.</b> <DiceText text={item.property.text} label={item.name} />
                </RichRow>
              ) : (
                <div className="flex items-center gap-1 border-b border-line px-3 py-2">
                  <div className="min-w-0 flex-1 py-0.5">
                    <div className="text-xs font-medium text-muted">{L.property}</div>
                    <div className="text-faint">{tr("None – an ordinary item", "Žádná – obyčejný předmět")}</div>
                  </div>
                  <RerollButton onClick={() => reroll("property")} label={L.property} disabled={locked.has("property")} />
                  <LockButton locked={locked.has("property")} onToggle={() => toggle("property")} label={L.property} />
                </div>
              )}
              {(item.stats || item.category === "weapon" || item.category === "armor") && (
                <RichRow label={L.stats} value={item.stats} onCommit={(v) => patch({ stats: v })}>
                  {item.stats ? <DiceText text={item.stats} label={item.name} /> : <span className="text-faint">—</span>}
                  {craftBonusText(item) && (
                    <span className={clsx("chip ml-1.5 align-middle", (item.bonus ?? 0) < 0 ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent")}>{craftBonusText(item)}</span>
                  )}
                </RichRow>
              )}
              {row("type", L.type, item.type, { multiline: false, onCommit: (v) => patch({ type: v }) })}
              {row("material", L.material, item.materialLabel, {
                editValue: item.material,
                choices: itemMaterialsFor(setting, item),
                onCommit: (v) => update(setItemMaterial(item, v)),
              })}
              {row("quality", L.quality, item.qualityLabel, { editValue: item.quality, choices: itemQualitiesFor(setting), onCommit: (v) => update(setItemQuality(item, v)) })}
              <FieldRow
                label={L.value}
                value={formatValue(setting, item.value)}
                editValue={String(item.value)}
                numeric
                onCommit={(v) => {
                  const n = parseInt(v, 10);
                  if (n >= 0) patch({ value: n });
                }}
              />
              {item.weight !== null && <FieldRow label={L.weight} value={formatWeight(setting, item.weight)} editable={false} />}
              {row("look", L.look, item.look, { onCommit: (v) => patch({ look: v }) })}
              {row("history", L.history, item.history, { tone: "info", onCommit: (v) => patch({ history: v }) })}
              <FieldRow label={L.notes} value={item.notes ?? ""} onCommit={(v) => patch({ notes: v })} />
            </section>
          </>
        )}
      </div>

      <aside className="card min-w-0 overflow-hidden lg:sticky lg:top-4">
        <div className="flex items-center gap-2 border-b border-line py-1 pl-3 pr-1">
          <h3 className="flex-1 text-sm font-semibold">{tr("Recent items", "Nedávné předměty")}</h3>
          {recentHere.length > 0 && (
            <button
              className="btn-ghost h-10 text-xs text-muted"
              onClick={async () => {
                if (await confirmAction(tr("Clear recent items?", "Vymazat nedávné předměty?"), { okLabel: tr("Clear", "Vymazat"), danger: true }))
                  for (const x of recentHere) recentItems.forget(x.id);
              }}
            >
              <Trash2 size={14} /> {tr("Clear", "Vymazat")}
            </button>
          )}
        </div>
        {recentHere.length === 0 ? (
          <p className="px-3 py-3 text-sm text-faint">{tr("Generated items are kept here (last 20, on this device only).", "Vygenerované předměty se tu uloží (posledních 20, jen v tomto zařízení).")}</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {recentHere.map((x) => (
              <li key={x.id} className={clsx("flex items-center gap-1 pr-1", item?.id === x.id && "bg-accent-soft")}>
                <button
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-1 text-left"
                  onClick={() => {
                    setLocked(new Set());
                    setItem(x);
                  }}
                >
                  <span className="truncate text-sm font-medium">{x.name}</span>
                  <span className="truncate text-xs text-muted">
                    {x.categoryLabel} · {formatValue(x.setting, x.value)}
                  </span>
                </button>
                <button type="button" className="icon-btn size-10 shrink-0" aria-label={tr(`Remove ${x.name}`, `Odebrat ${x.name}`)} onClick={() => recentItems.forget(x.id)}>
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {item && giving && (
        <CharacterPickDialog
          title={tr("Give to a character", "Dát postavě")}
          okLabel={tr("Give", "Dát")}
          multiple={false}
          onClose={() => setGiving(false)}
          onPick={async ([row]) => {
            try {
              await giveItems(row.id, [fromGenItem(item)]);
              toast(tr(`“${item.name}” added to ${row.name}'s inventory`, `„${item.name}“ přidáno do výbavy: ${row.name}`), "success");
            } catch (e) {
              toast(`${tr("Failed", "Nepodařilo se")}: ${(e as Error).message}`, "error");
            }
          }}
        />
      )}
      {item && saving && <SavePageDialog role="items" initialTitle={item.name} build={() => itemToDoc(item)}
          card={() => {
            const sheet = Object.fromEntries(Object.entries(fromGenItem(item)).filter(([k]) => k !== "id" && k !== "name"));
            return { kind: "item", sub: `${item.categoryLabel} · ${item.qualityLabel}`, stats: [item.stats, craftBonusText(item)].filter(Boolean).join("; "), value: formatValue(item.setting, item.value), dm: item.history, sheet };
          }}
          onClose={() => setSaving(false)} />}
    </div>
  );
}

function ItemName({ item, onCommit }: { item: Item; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null)
    return (
      <input
        className="input text-lg font-bold"
        value={draft}
        autoFocus
        aria-label={tr("Name", "Název")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = draft.trim();
          setDraft(null);
          if (v && v !== item.name) onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  return (
    <button type="button" onClick={() => setDraft(item.name)} className="-mx-1 block max-w-full rounded-md px-1 text-left text-xl font-bold leading-tight [overflow-wrap:anywhere] hover:bg-surface-2" title={tr("Tap to edit the name", "Klepni pro úpravu názvu")}>
      {item.name}
    </button>
  );
}
