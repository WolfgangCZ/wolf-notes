"use client";

import clsx from "clsx";
import { ExternalLink, FileText, Layers, List, MapPinPlus, Pencil, Search, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { confirmAction, Dialog, promptText } from "@/components/ui/Dialog";
import { PagePicker } from "@/components/ui/PagePicker";
import { toast } from "@/components/ui/toast";
import { plural, tr } from "@/lib/i18n";
import {
  geoLayer,
  geoLayers,
  newId,
  OSM_ID,
  osmLink,
  PIN_COLORS,
  PIN_HEX,
  searchPlace,
  type MapAttrs,
  type MapPin,
  type MapView,
  type PinColor,
} from "@/lib/maps";
import { href } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import { MapCanvas } from "./MapCanvas";

const COLOR_NAMES: Record<PinColor, [string, string]> = {
  red: ["Red", "Červená"],
  blue: ["Blue", "Modrá"],
  green: ["Green", "Zelená"],
  amber: ["Amber", "Žlutá"],
  violet: ["Violet", "Fialová"],
  black: ["Black", "Černá"],
};

/**
 * Full-screen map: pan / zoom, pins with notes and page links. With `editable`: add pins (tap the map),
 * edit / move (drag the selected pin) / delete them, rename the map, switch the historical layer.
 */
export function MapEditor({
  attrs,
  imageSrc,
  editable,
  onChange,
  onClose,
  navigate,
}: {
  attrs: MapAttrs;
  imageSrc: string | null;
  editable: boolean;
  onChange: (patch: Partial<MapAttrs>) => void;
  /** Called with the last view (saved as the map's preview). */
  onClose: (view: MapView | null) => void;
  navigate: (url: string) => void;
}) {
  const [view, setView] = useState<MapView | null>(attrs.view);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [showList, setShowList] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const [draft, setDraft] = useState<MapPin | null>(null);
  const pins = attrs.pins;
  const selected = pins.find((p) => p.id === selectedId) ?? null;
  const pages = useTree((s) => s.pages);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || draft || document.querySelector("[role=dialog]")) return;
      if (adding) setAdding(false);
      else if (selectedId) setSelectedId(null);
      else onClose(view);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adding, selectedId, draft, view, onClose]);

  const savePin = (p: MapPin) => {
    const exists = pins.some((x) => x.id === p.id);
    onChange({ pins: exists ? pins.map((x) => (x.id === p.id ? p : x)) : [...pins, p] });
    setSelectedId(p.id);
    setDraft(null);
  };
  const deletePin = async (p: MapPin) => {
    if (!(await confirmAction(tr(`Delete pin “${p.label || "?"}”?`, `Smazat špendlík „${p.label || "?"}“?`), { danger: true, okLabel: tr("Delete", "Smazat") })))
      return;
    onChange({ pins: pins.filter((x) => x.id !== p.id) });
    setSelectedId(null);
  };
  const focusPin = (p: MapPin) => {
    setSelectedId(p.id);
    setShowList(false);
    setView((v) => ({ u: p.u, v: p.v, zoom: v?.zoom ?? 14, w: v?.w ?? 800 }));
  };
  const rename = async () => {
    const t = await promptText(tr("Map name", "Název mapy"), attrs.title);
    if (t != null) onChange({ title: t });
  };

  const linked = selected?.pageId ? pages.find((p) => p.id === selected.pageId && !p.deleted_at) : undefined;

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[75] flex flex-col bg-bg" role="region" aria-label={attrs.title || tr("Map", "Mapa")}>
      {/* header */}
      <div className="flex items-center gap-1 border-b border-line bg-surface px-2 py-1.5">
        <button type="button" className="icon-btn" onClick={() => onClose(view)} aria-label={tr("Close map", "Zavřít mapu")}>
          <X size={20} />
        </button>
        <button
          type="button"
          className={clsx("min-w-0 flex-1 truncate rounded-md px-1.5 py-1 text-left font-semibold", editable && "hover:bg-surface-2")}
          onClick={editable ? rename : undefined}
          disabled={!editable}
          title={editable ? tr("Rename", "Přejmenovat") : undefined}
        >
          {attrs.title || tr("Map", "Mapa")}
        </button>
        {attrs.kind === "geo" && (
          <button
            type="button"
            className={clsx("icon-btn", showLayers && "bg-accent-soft text-accent")}
            onClick={() => setShowLayers((x) => !x)}
            aria-label={tr("Map layer and search", "Vrstva mapy a hledání")}
            title={tr("Map layer and search", "Vrstva mapy a hledání")}
          >
            <Layers size={19} />
          </button>
        )}
        <button
          type="button"
          className={clsx("icon-btn w-auto gap-1 px-2", showList && "bg-accent-soft text-accent")}
          onClick={() => setShowList((x) => !x)}
          aria-label={tr("List of pins", "Seznam špendlíků")}
          title={tr("List of pins", "Seznam špendlíků")}
        >
          <List size={19} />
          <span className="text-sm tabular-nums">{pins.length}</span>
        </button>
        {editable && (
          <button
            type="button"
            className={clsx(adding ? "btn-primary" : "btn-outline", "h-9 gap-1.5 px-2.5")}
            onClick={() => {
              setAdding((x) => !x);
              setSelectedId(null);
            }}
            aria-pressed={adding}
          >
            <MapPinPlus size={17} />
            <span className="hidden sm:inline">{tr("Add pin", "Přidat špendlík")}</span>
          </button>
        )}
      </div>

      {attrs.kind === "geo" && showLayers && (
        <LayerBar
          attrs={attrs}
          editable={editable}
          onChange={onChange}
          onJump={(u, v) => setView((old) => ({ u, v, zoom: Math.max(old?.zoom ?? 13, 13), w: old?.w ?? 800 }))}
        />
      )}

      {/* map */}
      <div className="relative min-h-0 flex-1">
        <MapCanvas
          className={clsx("size-full", adding && "!cursor-crosshair")}
          map={attrs}
          pins={pins}
          imageSrc={imageSrc}
          view={view}
          onView={setView}
          interactive
          selectedId={selectedId}
          movablePins={editable}
          onPinTap={(p) => {
            setAdding(false);
            setSelectedId((id) => (id === p.id ? null : p.id));
          }}
          onPinMove={(id, u, v) => onChange({ pins: pins.map((p) => (p.id === id ? { ...p, u, v } : p)) })}
          onMapTap={(u, v) => {
            if (adding && editable) {
              setAdding(false);
              setDraft({ id: newId(), u, v, label: "", color: "red", pageId: null });
            } else setSelectedId(null);
          }}
        />

        {adding && (
          <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-14">
            <span className="rounded-full bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg shadow">
              {tr("Tap the map where the pin goes", "Klepněte do mapy, kam dát špendlík")}
            </span>
          </div>
        )}

        {showList && (
          <div className="card absolute left-2 top-2 z-20 flex max-h-[70%] w-72 max-w-[calc(100%-4rem)] flex-col overflow-hidden p-0 shadow-lg">
            <div className="border-b border-line px-3 py-2 text-sm font-semibold">
              {plural(pins.length, ["pin", "pins"], ["špendlík", "špendlíky", "špendlíků"])}
            </div>
            <ul className="overflow-y-auto">
              {pins.length === 0 && (
                <li className="px-3 py-3 text-sm text-muted">
                  {editable ? tr("No pins yet – use “Add pin”.", "Zatím žádné špendlíky – použijte „Přidat špendlík“.") : tr("No pins.", "Žádné špendlíky.")}
                </li>
              )}
              {pins.map((p) => (
                <li key={p.id}>
                  <button type="button" className="flex min-h-10 w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-2" onClick={() => focusPin(p)}>
                    <span className="size-3 shrink-0 rounded-full" style={{ background: PIN_HEX[p.color ?? "red"] }} />
                    <span className="min-w-0 flex-1 truncate text-sm">{p.label || tr("(unnamed)", "(bez názvu)")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {selected && (
          <div className="card absolute inset-x-2 bottom-2 z-20 max-h-[45%] overflow-y-auto p-3 shadow-lg sm:left-2 sm:right-auto sm:w-96">
            <div className="flex items-start gap-2">
              <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: PIN_HEX[selected.color ?? "red"] }} />
              <h3 className="min-w-0 flex-1 font-semibold">{selected.label || tr("(unnamed)", "(bez názvu)")}</h3>
              <button type="button" className="icon-btn -mr-1 -mt-1" onClick={() => setSelectedId(null)} aria-label={tr("Close", "Zavřít")}>
                <X size={17} />
              </button>
            </div>
            {selected.note && <p className="mt-1 whitespace-pre-wrap text-sm text-muted">{selected.note}</p>}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {linked && (
                <button
                  type="button"
                  className="btn-outline h-9 max-w-full gap-1.5"
                  onClick={() => {
                    onClose(view);
                    navigate(href.page(linked.id));
                  }}
                >
                  <FileText size={15} className="shrink-0" />
                  <span className="truncate">{pageTitle(linked)}</span>
                </button>
              )}
              {attrs.kind === "geo" && (
                <a className="btn-ghost h-9 gap-1.5" href={osmLink(selected.u, selected.v)} target="_blank" rel="noreferrer">
                  <ExternalLink size={15} />
                  OpenStreetMap
                </a>
              )}
              {editable && (
                <>
                  <button type="button" className="btn-ghost h-9 gap-1.5" onClick={() => setDraft(selected)}>
                    <Pencil size={15} />
                    {tr("Edit", "Upravit")}
                  </button>
                  <button type="button" className="btn-ghost h-9 gap-1.5 text-danger" onClick={() => deletePin(selected)}>
                    <Trash2 size={15} />
                    {tr("Delete", "Smazat")}
                  </button>
                </>
              )}
            </div>
            {editable && <p className="mt-1.5 text-xs text-faint">{tr("Drag the pin to move it.", "Špendlík přesunete přetažením.")}</p>}
          </div>
        )}
      </div>

      {draft && <PinDialog pin={draft} onCancel={() => setDraft(null)} onSave={savePin} />}
    </div>,
    document.body,
  );
}

function LayerBar({
  attrs,
  editable,
  onChange,
  onJump,
}: {
  attrs: MapAttrs;
  editable: boolean;
  onChange: (patch: Partial<MapAttrs>) => void;
  onJump: (u: number, v: number) => void;
}) {
  const layers = geoLayers();
  const layer = geoLayer(attrs.layer);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [hits, setHits] = useState<{ label: string; u: number; v: number }[] | null>(null);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    try {
      const r = await searchPlace(q.trim());
      setHits(r);
      if (r.length === 1) {
        onJump(r[0].u, r[0].v);
        setHits(null);
      }
    } catch (err) {
      toast(`${tr("Search failed", "Hledání selhalo")}: ${(err as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative z-30 flex flex-col gap-2 border-b border-line bg-surface px-3 py-2 sm:flex-row sm:flex-wrap sm:items-end">
      <label className="block min-w-0 sm:w-64">
        <span className="mb-1 block text-xs font-medium text-muted">{tr("Map layer", "Vrstva mapy")}</span>
        <select className="input" value={layer.id} disabled={!editable} onChange={(e) => onChange({ layer: e.target.value })}>
          {layers.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      {layer.id !== OSM_ID && (
        <label className="block min-w-0 sm:w-48">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Today's map underneath", "Dnešní mapa pod ní")}</span>
          <input
            type="range"
            className="h-10 w-full accent-[var(--accent)]"
            min={0}
            max={80}
            step={5}
            disabled={!editable}
            value={Math.round((1 - attrs.opacity) * 100)}
            onChange={(e) => onChange({ opacity: 1 - Number(e.target.value) / 100 })}
            aria-label={tr("Today's map underneath", "Dnešní mapa pod ní")}
          />
        </label>
      )}
      <form className="relative min-w-0 flex-1 sm:min-w-56" onSubmit={search}>
        <span className="mb-1 block text-xs font-medium text-muted">{tr("Find a place", "Najít místo")}</span>
        <div className="flex gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("e.g. Rožmberk", "např. Rožmberk")} />
          </div>
          <button type="submit" className="btn-outline h-10" disabled={busy}>
            {tr("Find", "Najít")}
          </button>
        </div>
        {hits && (
          <ul className="card absolute inset-x-0 top-full z-40 mt-1 max-h-64 overflow-y-auto p-0 shadow-lg">
            {hits.length === 0 && <li className="px-3 py-2 text-sm text-muted">{tr("Nothing found.", "Nic nenalezeno.")}</li>}
            {hits.map((h, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-surface-2"
                  onClick={() => {
                    onJump(h.u, h.v);
                    setHits(null);
                  }}
                >
                  {h.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>
      <p className="text-xs text-muted sm:basis-full">{layer.note}</p>
    </div>
  );
}

function PinDialog({ pin, onCancel, onSave }: { pin: MapPin; onCancel: () => void; onSave: (p: MapPin) => void }) {
  const [label, setLabel] = useState(pin.label);
  const [note, setNote] = useState(pin.note ?? "");
  const [color, setColor] = useState<PinColor>(pin.color ?? "red");
  const [pageId, setPageId] = useState<string | null>(pin.pageId ?? null);
  const pages = useTree((s) => s.pages);
  const save = () => {
    const linkedTitle = pageId ? pages.find((p) => p.id === pageId) : undefined;
    onSave({ ...pin, label: label.trim() || (linkedTitle ? pageTitle(linkedTitle) : ""), note: note.trim() || undefined, color, pageId });
  };
  return (
    <Dialog
      open
      onClose={onCancel}
      title={pin.label ? tr("Edit pin", "Upravit špendlík") : tr("New pin", "Nový špendlík")}
      footer={
        <>
          <button className="btn-ghost" onClick={onCancel}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary" onClick={save}>
            {tr("Save", "Uložit")}
          </button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Name", "Název")}</span>
          <input
            className="input"
            autoFocus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && save()}
            placeholder={tr("e.g. Monastery", "např. Klášter")}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Note", "Poznámka")}</span>
          <textarea className="input min-h-20 py-2" value={note} onChange={(e) => setNote(e.target.value)} rows={3} />
        </label>
        <div>
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Color", "Barva")}</span>
          <div className="flex flex-wrap gap-1.5">
            {PIN_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                className={clsx("grid size-9 place-items-center rounded-full border-2", c === color ? "border-fg" : "border-transparent")}
                onClick={() => setColor(c)}
                aria-label={tr(...COLOR_NAMES[c])}
                aria-pressed={c === color}
              >
                <span className="size-6 rounded-full" style={{ background: PIN_HEX[c] }} />
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Linked page (optional)", "Propojená stránka (nepovinné)")}</span>
          <PagePicker value={pageId} onChange={setPageId} />
        </div>
      </div>
    </Dialog>
  );
}
