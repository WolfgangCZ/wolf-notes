"use client";

import clsx from "clsx";
import { Check, Loader2, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { useCampaigns } from "@/lib/campaign";
import { type CharacterRow, armorClass, characterSubtitle, maxHp } from "@/lib/character";
import { tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import { listCharacters } from "./api";

/** Pick character sheets (e.g. to bring them into an encounter). */
export function CharacterPickDialog({
  title,
  okLabel,
  multiple = true,
  already = [],
  campaign: initialCampaign,
  onClose,
  onPick,
}: {
  title: string;
  okLabel: string;
  multiple?: boolean;
  /** Ids shown as "already there" (picking them again refreshes them). */
  already?: string[];
  /** Show (and preselect) this campaign's characters first. */
  campaign?: string | null;
  onClose: () => void;
  onPick: (rows: CharacterRow[]) => void;
}) {
  const campaigns = useCampaigns();
  const [rows, setRows] = useState<CharacterRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [campaign, setCampaign] = useState(initialCampaign ?? "");

  useEffect(() => {
    let alive = true;
    listCharacters()
      .then((r) => {
        if (!alive) return;
        setRows(r);
        const inCampaign = initialCampaign && r.some((x) => x.notebook_id === initialCampaign);
        if (!inCampaign) setCampaign("");
        if (multiple) setSel(new Set(r.filter((x) => !already.includes(x.id) && (!inCampaign || x.notebook_id === initialCampaign)).map((x) => x.id)));
      })
      .catch((e: Error) => {
        if (!alive) return;
        setError(e.message);
        setRows([]);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once
  }, []);

  const shown = (rows ?? []).filter((r) => !campaign || r.notebook_id === campaign);
  const usedCampaigns = campaigns.filter((c) => rows?.some((r) => r.notebook_id === c.id));
  const toggle = (id: string) =>
    setSel((cur) => {
      const n = new Set(multiple ? cur : []);
      if (cur.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const picked = shown.filter((r) => sel.has(r.id));

  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!picked.length}
            onClick={() => {
              onPick(picked);
              onClose();
            }}
          >
            {okLabel}
            {multiple && picked.length > 0 ? ` (${picked.length})` : ""}
          </button>
        </>
      }
    >
      {rows === null ? (
        <div className="flex justify-center py-8 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-6 text-center text-sm text-muted">
          <UserRound size={28} className="text-faint" />
          {error ?? tr("No character sheets yet.", "Zatím žádné deníky postav.")}
          <Link href={href.characters()} className="btn-outline h-10" onClick={onClose}>
            {tr("Character sheets", "Deníky postav")}
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {usedCampaigns.length > 0 && (
            <select className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)} aria-label={tr("Campaign", "Kampaň")}>
              <option value="">{tr("All campaigns", "Všechny kampaně")}</option>
              {usedCampaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          )}
          <ul className="space-y-1.5">
            {shown.map((r) => {
              const on = sel.has(r.id);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    role={multiple ? "checkbox" : "radio"}
                    aria-checked={on}
                    onClick={() => toggle(r.id)}
                    className={clsx("flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left", on ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}
                  >
                    <span className={clsx("flex size-5 shrink-0 items-center justify-center rounded border-2", on ? "border-accent bg-accent text-accent-fg" : "border-faint")}>
                      {on && <Check size={13} strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{r.name || tr("Unnamed", "Bez jména")}</span>
                      <span className="block truncate text-xs text-muted">
                        {characterSubtitle(r.data)}
                        {already.includes(r.id) ? ` · ${tr("already here – updates it", "už tu je – aktualizuje se")}` : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">
                      {tr("HP", "Ž")} {r.data.hp}/{maxHp(r.data)} · {tr("AC", "OČ")} {armorClass(r.data).total}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Dialog>
  );
}
