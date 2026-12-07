"use client";

import clsx from "clsx";
import { Castle, Sparkles, Table2, UserRound } from "lucide-react";
import type { GenSetting } from "@/lib/gen/types";
import NpcCreator from "./NpcCreator";
import QuickTables from "./QuickTables";
import { useGenSetting, useLocalString } from "./storage";

type Tab = "npc" | "tables";
const isTab = (v: string): v is Tab => v === "npc" || v === "tables";

const SETTINGS: { id: GenSetting; label: string; short: string; icon: typeof Castle }[] = [
  { id: "bohemia", label: "Čechy 14. stol.", short: "Čechy", icon: Castle },
  { id: "fantasy", label: "Fantasy", short: "Fantasy", icon: Sparkles },
];

const TABS: { id: Tab; label: string; icon: typeof Castle }[] = [
  { id: "npc", label: "Postava", icon: UserRound },
  { id: "tables", label: "Rychlé tabulky", icon: Table2 },
];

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
    <div role="tablist" aria-label={label} className="flex min-w-0 rounded-xl border border-line bg-surface p-0.5">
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

  return (
    <div className="mx-auto max-w-5xl px-3 py-4 pb-28 sm:px-4 sm:py-6">
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <h1 className="flex flex-1 items-center gap-2 text-xl font-bold">
          <Sparkles size={22} className="shrink-0 text-accent" />
          <span className="truncate">Postavy a generátory</span>
        </h1>
        <div className="sm:w-72">
          <Segmented value={setting} onChange={setSetting} items={SETTINGS} label="Prostředí" />
        </div>
      </div>
      <div className="mb-4">
        <Segmented value={tab} onChange={setTab} items={TABS} label="Generátor" />
      </div>
      {tab === "npc" ? <NpcCreator key={setting} setting={setting} /> : <QuickTables key={setting} setting={setting} />}
    </div>
  );
}
