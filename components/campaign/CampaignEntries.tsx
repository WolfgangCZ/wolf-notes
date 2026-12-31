"use client";

import clsx from "clsx";
import { ArrowLeft, Check, EyeOff, FileText, Loader2, Pencil, Plus, Search, Swords, TriangleAlert, UserRound, Wrench } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { getCharacter, giveItems, patchCharacter } from "@/components/characters/api";
import { ItemDialog } from "@/components/characters/sheet-dialogs";
import { DiceText } from "@/components/dnd/generators/DiceText";
import { AddToEncounterDialog } from "@/components/dnd/generators/SaveDialogs";
import Editor from "@/components/editor/Editor";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { ensureCampaignSection } from "@/lib/campaign";
import { type Card, type CardKind, type Entry, type ItemCard, type ItemSheet, type NpcCard, cardRole, createEntry, loadEntries, ownerHasItem, saveCard, sheetItemFor } from "@/lib/campaign-cards";
import { type CharacterRow, type SheetItem, newCharacterData, uid } from "@/lib/character";
import { plural, tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import { useTree } from "@/lib/store";

const signed = (n: number) => (n >= 0 ? `+${n}` : String(n));
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** One labelled value of a card: tap the pencil to edit (empty = cleared). Dice in the text are tappable. */
function CardField({
  label,
  value,
  onCommit,
  tone,
  icon,
  placeholder,
  numeric,
  who,
}: {
  label: string;
  value: string;
  onCommit: (v: string) => void;
  tone?: "danger";
  icon?: ReactNode;
  placeholder?: string;
  numeric?: boolean;
  who?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const v = draft.trim();
    setDraft(null);
    if (v !== value) onCommit(v);
  };
  return (
    <div className={clsx("flex items-start gap-1 border-b border-line px-3 py-2 last:border-b-0", tone === "danger" && "bg-danger-soft/60")}>
      <div className="min-w-0 flex-1 py-0.5">
        <div className={clsx("flex items-center gap-1.5 text-xs font-medium", tone === "danger" ? "text-danger" : "text-muted")}>
          {icon}
          {label}
        </div>
        {draft === null ? (
          <div className="whitespace-pre-wrap leading-snug [overflow-wrap:anywhere]">{value ? <DiceText text={value} label={who} /> : <span className="text-faint">{placeholder ?? "—"}</span>}</div>
        ) : numeric ? (
          <input
            className="input mt-1 w-28"
            value={draft}
            autoFocus
            inputMode="numeric"
            onChange={(e) => setDraft(e.target.value.replace(/[^\d+-]/g, "").slice(0, 4))}
            onFocus={(e) => e.target.select()}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDraft(null);
              if (e.key === "Enter") commit();
            }}
          />
        ) : (
          <textarea
            className="input mt-1 h-auto min-h-20 py-2 leading-snug"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Escape") setDraft(null);
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) commit();
            }}
          />
        )}
      </div>
      <button type="button" className="icon-btn size-10 shrink-0" onClick={() => setDraft(value)} aria-label={tr(`Edit: ${label}`, `Upravit: ${label}`)}>
        <Pencil size={15} />
      </button>
    </div>
  );
}

/**
 * The NPCs or the items of a campaign: pages of its "characters" / "items" section shown as cards
 * (list + detail). The text of a card is the page itself, read-only here – links work as in notes.
 */
export default function CampaignEntries({ notebookId, kind, chars, onCharsChanged }: { notebookId: string; kind: CardKind; chars: CharacterRow[]; onCharsChanged: () => void }) {
  const role = cardRole(kind);
  const section = useTree((s) => s.sections.find((x) => x.notebook_id === notebookId && x.role === role));
  const sectionId = section?.id ?? null;
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [toEncounter, setToEncounter] = useState<Entry | null>(null);
  const [rules, setRules] = useState<Entry | null>(null);

  const load = useCallback(async () => {
    if (!sectionId) {
      setEntries([]);
      return;
    }
    try {
      setEntries(await loadEntries(sectionId, kind));
      setError("");
    } catch (e) {
      setEntries([]);
      setError((e as Error).message);
    }
  }, [sectionId, kind]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data from the database
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const q = fold(query.trim());
    return (entries ?? []).filter((e) => {
      if (ownerFilter && e.card.kind === "item" && (ownerFilter === "none" ? !!e.card.owner : e.card.owner !== ownerFilter)) return false;
      if (!q) return true;
      return fold(`${e.title} ${e.card.sub ?? ""} ${e.text}`).includes(q);
    });
  }, [entries, query, ownerFilter]);
  const current = entries?.find((e) => e.id === sel) ?? null;

  const patchCard = async (entry: Entry, patch: Partial<NpcCard> | Partial<ItemCard>) => {
    const card = { ...entry.card, ...patch } as Card;
    setEntries((list) => (list ?? []).map((e) => (e.id === entry.id ? { ...e, card } : e)));
    try {
      await saveCard(entry.id, card);
    } catch (e) {
      toast(`${tr("Saving failed", "Uložení selhalo")}: ${(e as Error).message}`, "error");
      void load();
    }
  };

  const add = async () => {
    const title = await promptText(kind === "npc" ? tr("New NPC", "Nové NPC") : tr("New item", "Nový předmět"), "", { placeholder: tr("Name", "Název"), okLabel: tr("Create", "Vytvořit") });
    if (!title?.trim()) return;
    try {
      const secId = await ensureCampaignSection(notebookId, role);
      const page = await createEntry(secId, title.trim(), kind === "npc" ? { kind: "npc", combat: { ac: 10, hp: 4, init: 0 } } : { kind: "item" });
      await load();
      setSel(page.id);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  /** Hand the item over: take the copy out of the old owner's inventory, put it into the new one's. */
  const give = async (entry: Entry, target: string | null) => {
    const card = entry.card as ItemCard;
    if (busy || (card.owner ?? null) === target) return;
    setBusy(true);
    try {
      let copy: SheetItem | null = null;
      if (card.owner) {
        const from = await getCharacter(card.owner);
        const old = from?.data.items.find((i) => i.id === card.sheetItemId);
        if (from && old) {
          copy = { ...old, id: uid() }; // keeps what the player changed on it
          await patchCharacter(from.id, { items: from.data.items.filter((i) => i.id !== old.id) });
        }
      }
      let sheetItemId: string | null = null;
      if (target) {
        const item = copy ?? sheetItemFor(entry.title, card);
        await giveItems(target, [item]);
        sheetItemId = item.id;
      }
      await patchCard(entry, { owner: target, sheetItemId });
      onCharsChanged();
      const name = chars.find((c) => c.id === target)?.name;
      toast(target ? tr(`“${entry.title}” is now in ${name}'s inventory`, `„${entry.title}“ je teď ve výbavě: ${name}`) : tr(`“${entry.title}” belongs to nobody`, `„${entry.title}“ teď nikdo nemá`), "success");
    } catch (e) {
      toast(`${tr("Failed", "Nepodařilo se")}: ${(e as Error).message}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const ownerName = (card: ItemCard) => chars.find((c) => c.id === card.owner)?.name ?? null;

  const list = (
    <div className={clsx("card min-w-0 overflow-hidden lg:sticky lg:top-3", current && "hidden lg:block")}>
      <div className="flex items-center gap-1 border-b border-line p-2">
        <label className="relative min-w-0 flex-1">
          <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint" />
          <input className="input h-10 pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("Search…", "Hledat…")} aria-label={tr("Search", "Hledat")} />
        </label>
        <button type="button" className="btn-primary h-10 shrink-0" onClick={() => void add()}>
          <Plus size={16} /> {tr("New", "Nový")}
        </button>
      </div>
      {kind === "item" && chars.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto border-b border-line px-2 py-2">
          {[{ id: "", name: tr("All", "Vše") }, { id: "none", name: tr("Nobody's", "Bez majitele") }, ...chars.map((c) => ({ id: c.id, name: c.name }))].map((o) => (
            <button key={o.id} type="button" className={clsx("chip h-9 shrink-0", ownerFilter === o.id && "bg-accent text-white")} aria-pressed={ownerFilter === o.id} onClick={() => setOwnerFilter(o.id)}>
              {o.name}
            </button>
          ))}
        </div>
      )}
      {entries === null ? (
        <div className="flex justify-center py-8 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : error ? (
        <p className="p-3 text-sm text-danger">{error}</p>
      ) : shown.length === 0 ? (
        <p className="p-3 text-sm text-muted">
          {entries.length
            ? tr("Nothing matches.", "Nic neodpovídá.")
            : kind === "npc"
              ? tr("No NPCs yet. Create one here, or save one from the NPC generator into this campaign.", "Zatím žádná NPC. Vytvořte je tady, nebo je uložte z generátoru postav do této kampaně.")
              : tr("No items yet. Create one here, or save one from the item generator into this campaign.", "Zatím žádné předměty. Vytvořte je tady, nebo je uložte z generátoru předmětů do této kampaně.")}
        </p>
      ) : (
        <ul className="max-h-[calc(100dvh-13rem)] divide-y divide-line overflow-y-auto">
          {shown.map((e) => (
            <li key={e.id}>
              <button type="button" className={clsx("flex min-h-14 w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-surface-2", sel === e.id && "bg-accent-soft")} onClick={() => setSel(e.id)}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{e.title || tr("Untitled", "Bez názvu")}</span>
                  {e.card.sub && <span className="block truncate text-xs text-muted">{e.card.sub}</span>}
                </span>
                {e.card.kind === "npc" && e.card.combat && (
                  <span className="shrink-0 text-xs tabular-nums text-muted">
                    {tr("AC", "OČ")} {e.card.combat.ac} · {e.card.combat.hp} {tr("HP", "živ.")}
                  </span>
                )}
                {e.card.kind === "item" && ownerName(e.card) && (
                  <span className="chip max-w-[40%] shrink-0 bg-accent-soft text-accent">
                    <UserRound size={12} className="shrink-0" />
                    <span className="truncate">{ownerName(e.card)}</span>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {entries && entries.length > 0 && (
        <p className="border-t border-line px-3 py-1.5 text-xs text-faint">
          {kind === "npc" ? plural(shown.length, ["NPC", "NPCs"], ["NPC", "NPC", "NPC"]) : plural(shown.length, ["item", "items"], ["předmět", "předměty", "předmětů"])}
        </p>
      )}
    </div>
  );

  const detail = current && (
    <div className="min-w-0 space-y-3">
      <section className="card p-3">
        <div className="flex items-start gap-2">
          <button type="button" className="icon-btn -ml-1 shrink-0 lg:hidden" onClick={() => setSel(null)} aria-label={tr("Back to the list", "Zpět na seznam")}>
            <ArrowLeft size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold leading-tight [overflow-wrap:anywhere]">{current.title || tr("Untitled", "Bez názvu")}</h2>
            {current.card.sub && <p className="mt-0.5 text-sm text-muted">{current.card.sub}</p>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {current.card.kind === "npc" && (
            <button
              type="button"
              className="btn-primary h-11 flex-1 text-sm sm:flex-none"
              onClick={() => {
                if (current.card.kind === "npc" && !current.card.combat) void patchCard(current, { combat: { ac: 10, hp: 4, init: 0 } });
                setToEncounter(current);
              }}
            >
              <Swords size={17} /> {tr("Add to encounter", "Do střetnutí")}
            </button>
          )}
          {current.card.kind === "item" && (
            <button type="button" className="btn-outline h-11 flex-1 text-sm sm:flex-none" onClick={() => setRules(current)}>
              <Wrench size={17} /> {tr("What the player gets", "Co dostane hráč")}
            </button>
          )}
          <Link href={href.page(current.id)} className="btn-outline h-11 flex-1 text-sm sm:flex-none">
            <FileText size={17} /> {tr("Edit the text", "Upravit text")}
          </Link>
        </div>
      </section>

      {current.card.kind === "item" && (
        <section className="card p-3">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted">
            <UserRound size={14} /> {tr("Who has it (tap to hand over)", "Kdo ho má (klepnutím předáte)")}
            {busy && <Loader2 size={14} className="animate-spin" />}
          </div>
          <div className="flex flex-wrap gap-2">
            {[{ id: null as string | null, name: tr("Nobody", "Nikdo") }, ...chars.map((c) => ({ id: c.id as string | null, name: c.name }))].map((o) => {
              const on = (current.card as ItemCard).owner === o.id || (!o.id && !(current.card as ItemCard).owner);
              return (
                <button
                  key={o.id ?? "none"}
                  type="button"
                  disabled={busy}
                  aria-pressed={on}
                  className={clsx("flex h-11 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium", on ? "border-accent bg-accent text-white" : "border-line hover:bg-surface-2")}
                  onClick={() => void give(current, o.id)}
                >
                  {on && <Check size={15} />}
                  {o.name}
                </button>
              );
            })}
          </div>
          {chars.length === 0 && <p className="mt-2 text-sm text-muted">{tr("The campaign has no character sheets yet.", "Kampaň zatím nemá žádné deníky postav.")}</p>}
          {ownerHasItem(current.card, chars) === false && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-warn">
              <TriangleAlert size={15} className="mt-0.5 shrink-0" />
              {tr("The owner's inventory doesn't contain it anymore (the player removed it).", "Ve výbavě majitele už není (hráč si ho odebral).")}
            </p>
          )}
        </section>
      )}

      <section className="card overflow-hidden">
        <CardField label={kind === "npc" ? tr("Who it is", "Kdo to je") : tr("What it is", "Co to je")} value={current.card.sub ?? ""} onCommit={(v) => void patchCard(current, { sub: v })} />
        {current.card.kind === "npc" &&
          (() => {
            const c = current.card.combat ?? { ac: 10, hp: 4, init: 0, note: "" };
            const set = (p: Partial<typeof c>) => void patchCard(current, { combat: { ...c, ...p } });
            const n = (v: string, d: number) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : d);
            return (
              <>
                <div className="grid grid-cols-3 divide-x divide-line border-b border-line [&>div]:border-b-0">
                  <CardField label={tr("AC", "OČ")} value={String(c.ac)} numeric onCommit={(v) => set({ ac: n(v, c.ac) })} />
                  <CardField label={tr("Hit points", "Životy")} value={String(c.hp)} numeric onCommit={(v) => set({ hp: Math.max(1, n(v, c.hp)) })} />
                  <CardField label={tr("Initiative", "Iniciativa")} value={signed(c.init)} numeric onCommit={(v) => set({ init: n(v, c.init) })} />
                </div>
                <CardField label={tr("Attacks and tricks", "Útoky a triky")} value={c.note ?? ""} who={current.title} onCommit={(v) => set({ note: v })} />
              </>
            );
          })()}
        {current.card.kind === "item" && (
          <>
            <CardField label={tr("Rules", "Herní hodnoty")} value={current.card.stats ?? ""} who={current.title} onCommit={(v) => void patchCard(current, { stats: v })} />
            <CardField label={tr("Value", "Cena")} value={current.card.value ?? ""} onCommit={(v) => void patchCard(current, { value: v })} />
            <CardField
              label={tr("Only the game master sees this", "Vidí jen vypravěč")}
              icon={<EyeOff size={13} />}
              tone="danger"
              value={current.card.dm ?? ""}
              placeholder={tr("Secrets, hooks, what it really is… never shown on a character sheet.", "Tajemství, háčky, co to doopravdy je… na deníku postavy se nikdy neukáže.")}
              onCommit={(v) => void patchCard(current, { dm: v })}
            />
          </>
        )}
      </section>

      <section className="card px-3 pt-3">
        <Editor key={`${current.id}:${current.updated_at}`} pageId={current.id} content={current.content} onChange={() => {}} editable={false} />
      </section>
    </div>
  );

  return (
    <div className="grid gap-3 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
      {list}
      {detail || (
        <div className="card hidden items-center justify-center p-10 text-sm text-muted lg:flex">
          {kind === "npc" ? tr("Pick an NPC from the list.", "Vyberte NPC ze seznamu.") : tr("Pick an item from the list.", "Vyberte předmět ze seznamu.")}
        </div>
      )}

      {toEncounter && toEncounter.card.kind === "npc" && (
        <AddToEncounterDialog
          seed={{
            name: toEncounter.title,
            initMod: toEncounter.card.combat?.init ?? 0,
            maxHp: toEncounter.card.combat?.hp ?? 4,
            ac: toEncounter.card.combat?.ac ?? 10,
            notes: [toEncounter.card.sub, toEncounter.card.combat?.note].filter(Boolean).join(" · "),
            pageId: toEncounter.id,
          }}
          onClose={() => setToEncounter(null)}
        />
      )}
      {rules && rules.card.kind === "item" && (
        <ItemDialog
          item={sheetItemFor(rules.title, rules.card)}
          sheet={newCharacterData()}
          onClose={() => setRules(null)}
          onSave={(it) => {
            const sheet = Object.fromEntries(Object.entries(it).filter(([k]) => k !== "id" && k !== "name")) as ItemSheet;
            void patchCard(rules, { sheet });
            setRules(null);
          }}
        />
      )}
    </div>
  );
}
