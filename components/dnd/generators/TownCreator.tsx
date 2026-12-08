"use client";

import clsx from "clsx";
import { Castle, Copy, Download, FilePlus2, Map as MapIcon, Shuffle, Sparkles, Trash2, X } from "lucide-react";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { uploadImage } from "@/lib/images";
import { MAP_H, MAP_W } from "@/lib/gen/town-map";
import { generateTown, placeTitle, rerollTownField, rerollTownUnlocked, type Town, type TownField, townMap, townSizesFor } from "@/lib/gen/towns";
import { townLabels, townSubtitle, townToDoc, townToText } from "@/lib/gen/to-doc";
import type { GenSetting } from "@/lib/gen/types";
import { tr } from "@/lib/i18n";
import { FieldRow, LockButton, RerollButton, Select } from "./NpcCreator";
import { SavePageDialog } from "./SaveDialogs";
import { copyText, recentStore } from "./storage";

export const recentTowns = recentStore<Town>("wolf.gen.towns", (x) => typeof x.name === "string" && Array.isArray(x.places) && typeof x.seed === "number");

/** Render the SVG map to a PNG file (2× for sharp text). */
export async function svgToPng(svg: string, name: string, scale = 2): Promise<File> {
  const img = new Image();
  img.decoding = "async";
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = MAP_W * scale;
    canvas.height = MAP_H * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas not available");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
    if (!blob) throw new Error("PNG export failed");
    return new File([blob], `${name}.png`, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Section({ title, children, onReroll, locked, onLock }: { title: string; children: React.ReactNode; onReroll?: () => void; locked?: boolean; onLock?: () => void }) {
  return (
    <section className="card overflow-hidden">
      <div className="flex items-center gap-1 border-b border-line py-1 pl-3 pr-1">
        <h3 className="flex-1 text-sm font-semibold">{title}</h3>
        {onReroll && <RerollButton onClick={onReroll} label={title} disabled={locked} />}
        {onLock && <LockButton locked={!!locked} onToggle={onLock} label={title} />}
      </div>
      {children}
    </section>
  );
}

export default function TownCreator({ setting }: { setting: GenSetting }) {
  const recent = recentTowns.use();
  const recentHere = recent.filter((x) => x.setting === setting);
  const [town, setTown] = useState<Town | null>(() => recentTowns.read().find((x) => x.setting === setting) ?? null);
  const [locked, setLocked] = useState<Set<TownField>>(() => new Set());
  const [size, setSize] = useState("any");
  const [river, setRiver] = useState<"any" | "yes" | "no">("any");
  const [saving, setSaving] = useState(false);
  const L = townLabels();

  const update = (x: Town) => {
    setTown(x);
    recentTowns.remember(x);
  };
  const safely = (fn: () => Town) => {
    try {
      update(fn());
    } catch (e) {
      console.error("[gen] town generation failed", e);
      toast(tr(`Generation failed: ${(e as Error).message}`, `Generování selhalo: ${(e as Error).message}`), "error");
    }
  };
  const generate = () => {
    setLocked(new Set());
    safely(() => generateTown({ setting, size, river }));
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

  const svg = useMemo(() => (town ? townMap(town) : ""), [town]);
  const toggle = (f: TownField) =>
    setLocked((cur) => {
      const n = new Set(cur);
      if (n.has(f)) n.delete(f);
      else n.add(f);
      return n;
    });
  const reroll = (f: TownField) => town && safely(() => rerollTownField(town, f));
  const patch = (p: Partial<Town>) => town && update({ ...town, ...p });

  const row = (f: TownField, label: string, value: string, key: keyof Town) => (
    <FieldRow key={f} label={label} value={value} locked={locked.has(f)} onLock={() => toggle(f)} onReroll={() => reroll(f)} onCommit={(v) => patch({ [key]: v } as Partial<Town>)} />
  );

  const download = async () => {
    if (!town) return;
    try {
      const file = await svgToPng(svg, town.name);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <div className="min-w-0 space-y-3">
        <section className="card space-y-3 p-3">
          <div className="grid grid-cols-2 gap-2">
            <Select label={L.size} value={size} onChange={setSize} options={[{ id: "any", label: tr("Any", "Libovolná") }, ...townSizesFor(setting)]} />
            <Select
              label={tr("River", "Řeka")}
              value={river}
              onChange={(v) => setRiver(v as "any" | "yes" | "no")}
              options={[
                { id: "any", label: tr("Random", "Náhodně") },
                { id: "yes", label: tr("With a river", "S řekou") },
                { id: "no", label: tr("No river", "Bez řeky") },
              ]}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary h-12 flex-1 basis-full text-base sm:basis-auto" onClick={generate}>
              <Sparkles size={18} /> {tr("Generate settlement", "Generovat sídlo")}
              <kbd className="ml-1 hidden rounded border border-white/40 px-1.5 text-xs font-normal opacity-80 sm:inline">G</kbd>
            </button>
            {town && (
              <button className="btn-outline h-12 flex-1 sm:flex-none" onClick={() => safely(() => rerollTownUnlocked(town, locked))}>
                <Shuffle size={17} /> {tr("Reroll unlocked", "Přehodit nezamčené")}
                {locked.size ? ` (${locked.size} 🔒)` : ""}
              </button>
            )}
          </div>
        </section>

        {!town ? (
          <div className="card flex flex-col items-center gap-3 p-8 text-center">
            <Castle size={40} className="text-faint" />
            <p className="max-w-sm text-sm text-muted">
              {tr(
                "A village or town for the DM: who rules it, what it lives on, numbered places on a sketch map, people and trouble.",
                "Ves nebo město pro PJ: kdo vládne, z čeho žije, očíslovaná místa na mapce, lidé a potíže.",
              )}
            </p>
          </div>
        ) : (
          <>
            <section className="card p-3">
              <div className="flex items-start gap-1">
                <div className="min-w-0 flex-1">
                  <TownName town={town} onCommit={(v) => patch({ name: v })} />
                  <p className="mt-0.5 text-sm text-muted">{townSubtitle(town)}</p>
                </div>
                <RerollButton onClick={() => reroll("name")} label={tr("Name", "Jméno")} disabled={locked.has("name")} />
                <LockButton locked={locked.has("name")} onToggle={() => toggle("name")} label={tr("Name", "Jméno")} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button className="btn-outline h-11 text-sm" onClick={() => setSaving(true)}>
                  <FilePlus2 size={17} /> <span className="truncate">{tr("Save to campaign", "Uložit do kampaně")}</span>
                </button>
                <button
                  className="btn-outline h-11 text-sm"
                  onClick={async () => toast((await copyText(townToText(town))) ? tr("Copied to clipboard", "Zkopírováno do schránky") : tr("Copy failed", "Kopírování se nepodařilo"), "info")}
                >
                  <Copy size={17} /> {tr("Copy", "Kopírovat")}
                </button>
              </div>
            </section>

            <Section title={L.map} onReroll={() => reroll("map")} locked={locked.has("map")} onLock={() => toggle("map")}>
              {/* the SVG is generated by our code (numbers only, no user text) */}
              <div className="town-map w-full bg-surface-2 [&>svg]:block [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
              <div className="flex flex-wrap items-center gap-2 px-3 py-2 text-xs text-muted">
                <MapIcon size={14} className="shrink-0" />
                <span className="min-w-0 flex-1">{tr("A rough sketch for the DM, not to scale. 🎲 redraws it.", "Hrubý náčrt pro PJ, ne v měřítku. 🎲 ho překreslí.")}</span>
                <button className="btn-ghost h-9 text-xs" onClick={() => void download()}>
                  <Download size={14} /> PNG
                </button>
              </div>
            </Section>

            <Section title={L.places} onReroll={() => reroll("places")} locked={locked.has("places")} onLock={() => toggle("places")}>
              {town.places.map((pl, i) => (
                <FieldRow
                  key={`${pl.n}-${pl.kind}`}
                  label={`${pl.n}. ${placeTitle(pl, setting)}`}
                  value={pl.text}
                  onCommit={(v) => patch({ places: town.places.map((x, j) => (j === i ? { ...x, text: v } : x)) })}
                />
              ))}
            </Section>

            <section className="card overflow-hidden">
              {row("lord", L.lord, town.lord, "lord")}
              {row("character", L.character, town.character, "character")}
              {row("economy", L.economy, town.economy, "economy")}
            </section>

            <Section title={L.people} onReroll={() => reroll("people")} locked={locked.has("people")} onLock={() => toggle("people")}>
              {town.people.map((x, i) => (
                <FieldRow
                  key={i}
                  label={x.role}
                  value={x.name}
                  multiline={false}
                  onCommit={(v) => patch({ people: town.people.map((y, j) => (j === i ? { ...y, name: v } : y)) })}
                />
              ))}
            </Section>

            <Section title={L.problems} onReroll={() => reroll("problems")} locked={locked.has("problems")} onLock={() => toggle("problems")}>
              {town.problems.map((x, i) => (
                <FieldRow key={i} label={`${i + 1}.`} value={x} tone="info" onCommit={(v) => patch({ problems: town.problems.map((y, j) => (j === i ? v : y)) })} />
              ))}
            </Section>

            <section className="card overflow-hidden">
              <FieldRow label={L.notes} value={town.notes ?? ""} onCommit={(v) => patch({ notes: v })} />
            </section>
          </>
        )}
      </div>

      <aside className="card min-w-0 overflow-hidden lg:sticky lg:top-4">
        <div className="flex items-center gap-2 border-b border-line py-1 pl-3 pr-1">
          <h3 className="flex-1 text-sm font-semibold">{tr("Recent settlements", "Nedávná sídla")}</h3>
          {recentHere.length > 0 && (
            <button
              className="btn-ghost h-10 text-xs text-muted"
              onClick={async () => {
                if (await confirmAction(tr("Clear recent settlements?", "Vymazat nedávná sídla?"), { okLabel: tr("Clear", "Vymazat"), danger: true }))
                  for (const x of recentHere) recentTowns.forget(x.id);
              }}
            >
              <Trash2 size={14} /> {tr("Clear", "Vymazat")}
            </button>
          )}
        </div>
        {recentHere.length === 0 ? (
          <p className="px-3 py-3 text-sm text-faint">{tr("Generated settlements are kept here (last 20, on this device only).", "Vygenerovaná sídla se tu uloží (posledních 20, jen v tomto zařízení).")}</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto">
            {recentHere.map((x) => (
              <li key={x.id} className={clsx("flex items-center gap-1 pr-1", town?.id === x.id && "bg-accent-soft")}>
                <button
                  type="button"
                  className="flex min-h-12 min-w-0 flex-1 flex-col justify-center px-3 py-1 text-left"
                  onClick={() => {
                    setLocked(new Set());
                    setTown(x);
                  }}
                >
                  <span className="truncate text-sm font-medium">{x.name}</span>
                  <span className="truncate text-xs text-muted">{x.sizeLabel}</span>
                </button>
                <button type="button" className="icon-btn size-10 shrink-0" aria-label={tr(`Remove ${x.name}`, `Odebrat ${x.name}`)} onClick={() => recentTowns.forget(x.id)}>
                  <X size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      {town && saving && (
        <SavePageDialog
          role="locations"
          initialTitle={town.name}
          build={async () => {
            let path: string | undefined;
            try {
              path = await uploadImage(await svgToPng(svg, town.name));
            } catch (e) {
              toast(tr(`The map image couldn't be saved: ${(e as Error).message}`, `Obrázek mapky se nepodařilo uložit: ${(e as Error).message}`), "error");
            }
            return townToDoc(town, path);
          }}
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  );
}

function TownName({ town, onCommit }: { town: Town; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  if (draft !== null)
    return (
      <input
        className="input text-lg font-bold"
        value={draft}
        autoFocus
        aria-label={tr("Name", "Jméno")}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const v = draft.trim();
          setDraft(null);
          if (v && v !== town.name) onCommit(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setDraft(null);
        }}
      />
    );
  return (
    <button type="button" onClick={() => setDraft(town.name)} className="-mx-1 block max-w-full rounded-md px-1 text-left text-xl font-bold leading-tight [overflow-wrap:anywhere] hover:bg-surface-2" title={tr("Tap to edit the name", "Klepni pro úpravu jména")}>
      {town.name}
    </button>
  );
}
