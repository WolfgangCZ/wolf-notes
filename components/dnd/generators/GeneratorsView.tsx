"use client";

import clsx from "clsx";
import { AlertTriangle, Castle, Gem, Landmark, Loader2, RefreshCw, Skull, Sparkles, Table2, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { GenDataError } from "@/lib/gen/data";
import { ensureSetting, hasRuntime, reloadSetting } from "@/lib/gen/runtime";
import type { GenSetting } from "@/lib/gen/types";
import { tr } from "@/lib/i18n";
import EnemyCreator from "./EnemyCreator";
import ItemCreator from "./ItemCreator";
import NpcCreator from "./NpcCreator";
import QuickTables from "./QuickTables";
import TownCreator from "./TownCreator";
import { useGenSetting, useLocalString } from "./storage";

type Tab = "npc" | "enemies" | "items" | "towns" | "tables";
const isTab = (v: string): v is Tab => v === "npc" || v === "enemies" || v === "items" || v === "towns" || v === "tables";

const settings = (): { id: GenSetting; label: string; icon: typeof Castle }[] => [
  { id: "bohemia", label: tr("Bohemia, 14th c.", "Čechy 14. stol."), icon: Castle },
  { id: "fantasy", label: "Fantasy", icon: Sparkles },
];

const tabs = (): { id: Tab; label: string; icon: typeof Castle }[] => [
  { id: "npc", label: tr("Character", "Postava"), icon: UserRound },
  { id: "enemies", label: tr("Enemy", "Nepřítel"), icon: Skull },
  { id: "items", label: tr("Item", "Předmět"), icon: Gem },
  { id: "towns", label: tr("Town", "Sídlo"), icon: Landmark },
  { id: "tables", label: tr("Tables", "Tabulky"), icon: Table2 },
];

type LoadState = { setting: GenSetting; attempt: number; error?: { file?: string; message: string } };

/**
 * Loads the setting's JSON tables (public/gen/<setting>/) once per session.
 * Returns "ready" synchronously when they are already loaded (no flash when switching back).
 */
function useGenData(setting: GenSetting) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LoadState | null>(null);
  useEffect(() => {
    if (hasRuntime(setting)) return;
    let cancelled = false;
    ensureSetting(setting).then(
      () => !cancelled && setState({ setting, attempt }),
      (e: unknown) => {
        if (cancelled) return;
        console.error("[gen] loading tables failed", e);
        const file = e instanceof GenDataError ? `public/gen/${e.file}` : undefined;
        const message = e instanceof GenDataError ? e.message.slice(e.file.length + 2) : String((e as Error)?.message ?? e);
        toast(tr(`Generator tables failed to load: ${file ?? message}`, `Tabulky generátorů se nepodařilo načíst: ${file ?? message}`), "error", 6000);
        setState({ setting, attempt, error: { file, message } });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [setting, attempt]);
  const current = state?.setting === setting && state.attempt === attempt ? state : null;
  const status: "ready" | "error" | "loading" = hasRuntime(setting) ? "ready" : current?.error ? "error" : "loading";
  const retry = () => {
    reloadSetting(setting);
    setAttempt((a) => a + 1);
  };
  return { status, error: current?.error, retry };
}

function LoadingCard() {
  return (
    <div className="card flex items-center justify-center gap-2 p-10 text-sm text-muted" role="status">
      <Loader2 size={18} className="animate-spin" /> {tr("Loading tables…", "Načítám tabulky…")}
    </div>
  );
}

function ErrorCard({ error, onRetry }: { error?: { file?: string; message: string }; onRetry: () => void }) {
  return (
    <div className="card space-y-3 border-danger/40 p-4 text-sm" role="alert">
      <p className="flex items-center gap-2 font-semibold text-danger">
        <AlertTriangle size={18} className="shrink-0" /> {tr("Generator tables failed to load", "Tabulky generátorů se nepodařilo načíst")}
      </p>
      {error?.file && (
        <p>
          {tr("File", "Soubor")}: <code className="rounded bg-surface-2 px-1 [overflow-wrap:anywhere]">{error.file}</code>
        </p>
      )}
      {error?.message && <p className="text-muted [overflow-wrap:anywhere]">{error.message}</p>}
      <button className="btn-outline h-10" onClick={onRetry}>
        <RefreshCw size={16} /> {tr("Try again", "Zkusit znovu")}
      </button>
    </div>
  );
}

function Segmented<T extends string>({
  value,
  onChange,
  items,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { id: T; label: string; icon: typeof Castle }[];
  label: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={clsx("min-w-0 rounded-xl border border-line bg-surface p-0.5", items.length > 4 ? "grid grid-cols-3 sm:flex" : items.length > 3 ? "grid grid-cols-2 sm:flex" : "flex")}>
      {items.map((it) => {
        const Icon = it.icon;
        const active = it.id === value;
        return (
          <button
            key={it.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(it.id)}
            className={clsx(
              "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors",
              active ? "bg-accent-soft text-accent" : "text-muted hover:text-fg",
            )}
          >
            <Icon size={16} className="shrink-0" />
            <span className="truncate">{it.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Route /generators — NPC creator and quick random tables for 14th-century Bohemia or generic fantasy. */
export default function GeneratorsView() {
  const [setting, setSetting] = useGenSetting();
  const [tab, setTab] = useLocalString<Tab>("wolf.gen.tab", "npc", isTab);
  const data = useGenData(setting);

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 pb-28 sm:px-4 sm:py-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <h1 className="flex flex-1 items-center gap-2 text-xl font-bold">
          <Sparkles size={22} className="shrink-0 text-accent" />
          <span className="truncate">{tr("Characters & generators", "Postavy a generátory")}</span>
        </h1>
        <div className="sm:w-72">
          <Segmented value={setting} onChange={setSetting} items={settings()} label={tr("Setting", "Prostředí")} />
        </div>
      </div>
      <div className="mb-4">
        <Segmented value={tab} onChange={setTab} items={tabs()} label={tr("Generator", "Generátor")} />
      </div>
      {data.status === "loading" ? (
        <LoadingCard />
      ) : data.status === "error" ? (
        <ErrorCard error={data.error} onRetry={data.retry} />
      ) : tab === "npc" ? (
        <NpcCreator key={setting} setting={setting} />
      ) : tab === "enemies" ? (
        <EnemyCreator key={setting} setting={setting} />
      ) : tab === "items" ? (
        <ItemCreator key={setting} setting={setting} />
      ) : tab === "towns" ? (
        <TownCreator key={setting} setting={setting} />
      ) : (
        <QuickTables key={setting} setting={setting} />
      )}
    </div>
  );
}
