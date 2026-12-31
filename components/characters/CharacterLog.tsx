"use client";

import clsx from "clsx";
import { Loader2, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { confirmAction } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { fmtDateTime, relTime } from "@/components/views/view-utils";
import { type LogLine, type LogRow, clearCharacterLog, describeChanges, loadCharacterLog } from "@/lib/character-log";
import { tr } from "@/lib/i18n";

interface Group {
  key: number;
  characterId: string;
  via: LogRow["via"];
  at: string;
  lines: LogLine[];
}

/** Saves come in bursts (every tap is a save): one block per character + author within two minutes. */
function group(rows: LogRow[]): Group[] {
  const out: Group[] = [];
  // rows are newest first; walk oldest → newest so lines read in the order they happened
  for (const r of [...rows].reverse()) {
    const last = out[out.length - 1];
    const lines = describeChanges(r.changes);
    if (last && last.characterId === r.character_id && last.via === r.via && new Date(r.created_at).getTime() - new Date(last.at).getTime() < 120000) {
      for (const l of lines) if (!last.lines.some((x) => x.text === l.text)) last.lines.push(l);
      last.at = r.created_at;
    } else out.push({ key: r.id, characterId: r.character_id, via: r.via, at: r.created_at, lines });
  }
  return out.reverse();
}

/**
 * Game master's log of sheet changes. Only for the signed-in owner – never render it in the shared sheet.
 * `names` (id → name) is given when the log covers more characters (the campaign panel).
 */
export default function CharacterLog({ ids, names, className }: { ids: string[]; names?: Record<string, string>; className?: string }) {
  const key = ids.join(",");
  const [rows, setRows] = useState<LogRow[] | null>(null);
  const [error, setError] = useState("");
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [onlyPlayers, setOnlyPlayers] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await loadCharacterLog(key ? key.split(",") : []));
      setError("");
    } catch (e) {
      setRows([]);
      setError((e as Error).message);
    }
  }, [key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading data from the database
    void load();
  }, [load]);

  const groups = useMemo(() => {
    let g = group(rows ?? []);
    if (onlyPlayers) g = g.filter((x) => x.via === "share");
    if (onlyAlerts) g = g.map((x) => ({ ...x, lines: x.lines.filter((l) => l.alert) })).filter((x) => x.lines.length);
    return g;
  }, [rows, onlyAlerts, onlyPlayers]);

  const clear = async () => {
    if (!(await confirmAction(tr("Clear the log?", "Vymazat záznam?"), { message: tr("All entries shown here will be deleted.", "Všechny zde zobrazené záznamy se smažou."), okLabel: tr("Clear", "Vymazat"), danger: true }))) return;
    try {
      await clearCharacterLog(ids);
      setRows([]);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
        <button type="button" className={clsx("chip h-9", onlyPlayers && "bg-accent text-white")} aria-pressed={onlyPlayers} onClick={() => setOnlyPlayers((v) => !v)}>
          {tr("Players only", "Jen hráči")}
        </button>
        <button type="button" className={clsx("chip h-9", onlyAlerts && "bg-accent text-white")} aria-pressed={onlyAlerts} onClick={() => setOnlyAlerts((v) => !v)}>
          {tr("Important only", "Jen důležité")}
        </button>
        <span className="ml-auto" />
        <button type="button" className="icon-btn" onClick={() => void load()} aria-label={tr("Refresh", "Obnovit")}>
          <RefreshCw size={16} />
        </button>
        <button type="button" className="icon-btn" onClick={() => void clear()} disabled={!rows?.length} aria-label={tr("Clear the log", "Vymazat záznam")}>
          <Trash2 size={16} />
        </button>
      </div>
      {rows === null ? (
        <div className="flex justify-center py-6 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : error ? (
        <p className="px-3 pb-3 text-sm text-muted">
          {tr("The log isn't available yet (the database migration 0010 hasn't been applied).", "Záznam zatím není dostupný (v databázi chybí migrace 0010).")} <span className="text-danger">{error}</span>
        </p>
      ) : groups.length === 0 ? (
        <p className="px-3 pb-3 text-sm text-muted">{tr("Nothing yet. Every change of a sheet shows up here – only you can see it.", "Zatím nic. Objeví se tu každá změna deníku – vidíte to jen vy.")}</p>
      ) : (
        <ul className="max-h-[60vh] divide-y divide-line overflow-y-auto border-t border-line">
          {groups.map((g) => (
            <li key={g.key} className="px-3 py-2 text-sm">
              <div className="flex flex-wrap items-baseline gap-x-2 text-xs text-muted">
                {names && <span className="text-sm font-semibold text-fg">{names[g.characterId] ?? "?"}</span>}
                <span className={clsx("font-medium", g.via === "share" ? "text-accent" : "")}>{g.via === "share" ? tr("Player (shared link)", "Hráč (sdílený odkaz)") : tr("Me", "Já")}</span>
                <span className="ml-auto" title={fmtDateTime(g.at)}>
                  {relTime(g.at)} · {fmtDateTime(g.at)}
                </span>
              </div>
              <ul className="mt-1 space-y-0.5">
                {g.lines.map((l, i) => (
                  <li key={i} className={clsx(l.alert ? "font-medium text-fg" : "text-muted")}>
                    {l.alert && <span className="mr-1 text-danger">●</span>}
                    {l.text}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
