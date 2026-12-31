"use client";

import { Copy, FilePlus2, PawPrint, Shuffle, Skull, Swords } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "@/components/ui/toast";
import { type Enemy, type EnemyKind, buildEnemy, crValue, enemyOptions, randomEnemy } from "@/lib/gen/enemies";
import { DOC_LABELS, uiLang } from "@/lib/gen/i18n";
import { actionsText, enemySubtitle, enemyToDoc, enemyToText } from "@/lib/gen/to-doc";
import type { GenSetting } from "@/lib/gen/types";
import { tr } from "@/lib/i18n";
import { Select, StatBody } from "./NpcCreator";
import { AddToEncounterDialog, SavePageDialog } from "./SaveDialogs";
import { copyText, readKey, writeKey } from "./storage";

const LAST_KEY = "wolf.gen.enemy";
const CRS = ["0", "1/8", "1/4", "1/2", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];

function loadLast(setting: GenSetting): Enemy | null {
  try {
    const raw = readKey(LAST_KEY);
    const e = raw ? (JSON.parse(raw) as Enemy) : null;
    return e && e.setting === setting && e.stats ? e : null;
  } catch {
    return null;
  }
}

/** Enemies with a stat block only – beasts and fighters, no background. */
export default function EnemyCreator({ setting }: { setting: GenSetting }) {
  const L = DOC_LABELS[uiLang()];
  const [enemy, setEnemy] = useState<Enemy | null>(() => loadLast(setting));
  const [kind, setKind] = useState<EnemyKind | "any">("any");
  const [minCr, setMinCr] = useState("1/4");
  const [maxCr, setMaxCr] = useState("10");
  const [dialog, setDialog] = useState<"save" | "encounter" | null>(null);
  const [pageIds, setPageIds] = useState<Record<string, string>>({});
  const options = useMemo(() => enemyOptions(setting, uiLang()), [setting]);

  const show = (e: Enemy) => {
    setEnemy(e);
    writeKey(LAST_KEY, JSON.stringify(e));
  };
  const safely = (fn: () => Enemy) => {
    try {
      show(fn());
    } catch (err) {
      console.error("[gen] enemy failed", err);
      toast(tr(`Generation failed: ${(err as Error).message}`, `Generování selhalo: ${(err as Error).message}`), "error");
    }
  };
  const lo = Math.min(crValue(minCr), crValue(maxCr));
  const hi = Math.max(crValue(minCr), crValue(maxCr));
  const fitting = options.filter((o) => (kind === "any" || o.kind === kind) && crValue(o.cr) >= lo && crValue(o.cr) <= hi);
  const crLabel = tr("CR", "ND");
  const crOptions = CRS.map((c) => ({ id: c, label: c }));

  const copy = async () => {
    if (!enemy) return;
    toast((await copyText(enemyToText(enemy))) ? tr("Copied to clipboard", "Zkopírováno do schránky") : tr("Copy failed", "Kopírování se nepodařilo"), "info");
  };

  const group = (k: EnemyKind) => fitting.filter((o) => o.kind === k);

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <section className="card space-y-3 p-3">
        <div className="grid grid-cols-3 gap-2">
          <Select
            label={tr("Kind", "Druh")}
            value={kind}
            onChange={(v) => setKind(v as EnemyKind | "any")}
            options={[
              { id: "any", label: tr("All", "Všichni") },
              { id: "beast", label: tr("Animals", "Zvířata") },
              { id: "human", label: tr("People", "Lidé") },
            ]}
          />
          <Select label={`${crLabel} ${tr("from", "od")}`} value={minCr} onChange={setMinCr} options={crOptions} />
          <Select label={`${crLabel} ${tr("to", "do")}`} value={maxCr} onChange={setMaxCr} options={crOptions} />
        </div>
        <button
          className="btn-primary h-12 w-full text-base"
          disabled={!fitting.length}
          onClick={() => safely(() => randomEnemy(setting, { kind, minCr, maxCr }))}
        >
          <Shuffle size={18} /> {tr("Random enemy", "Náhodný nepřítel")} ({fitting.length})
        </button>
        <label className="block min-w-0">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("…or pick one", "…nebo vyber konkrétního")}</span>
          <select className="input" value="" onChange={(e) => e.target.value && safely(() => buildEnemy(e.target.value, setting))}>
            <option value="">{tr("Choose an enemy", "Vyber nepřítele")}</option>
            {(["beast", "human"] as const).map((k) =>
              group(k).length ? (
                <optgroup key={k} label={k === "beast" ? tr("Animals", "Zvířata") : tr("People", "Lidé")}>
                  {group(k).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label} — {crLabel} {o.cr}
                    </option>
                  ))}
                </optgroup>
              ) : null,
            )}
          </select>
        </label>
      </section>

      {!enemy ? (
        <div className="card flex flex-col items-center gap-3 p-8 text-center">
          <Skull size={40} className="text-faint" />
          <p className="max-w-sm text-sm text-muted">
            {tr(
              "Stat blocks only – wolves, bears, bandit chiefs, robber knights… Pick a CR range and roll, or choose one from the list.",
              "Jen statistiky – vlci, medvědi, náčelníci lapků, loupeživí rytíři… Zvol rozsah ND a hoď, nebo vyber ze seznamu.",
            )}
          </p>
        </div>
      ) : (
        <>
          <section className="card p-3">
            <div className="flex items-start gap-2">
              {enemy.kind === "beast" ? <PawPrint size={22} className="mt-2 shrink-0 text-muted" /> : <Swords size={22} className="mt-2 shrink-0 text-muted" />}
              <div className="min-w-0 flex-1">
                <input
                  className="w-full min-w-0 rounded-lg bg-transparent px-1 py-1 text-xl font-bold outline-none hover:bg-surface-2 focus:bg-surface-2"
                  value={enemy.name}
                  onChange={(e) => show({ ...enemy, name: e.target.value })}
                  aria-label={L.name}
                />
                <p className="px-1 text-sm text-muted">{enemySubtitle(enemy)}</p>
                <div className="mt-1.5 flex flex-wrap gap-1 px-1">
                  <span className="chip">
                    {L.ac} {enemy.stats.ac}
                  </span>
                  <span className="chip">
                    {L.hp} {enemy.stats.hp}
                  </span>
                  <span className="chip">
                    {crLabel} {enemy.stats.cr}
                  </span>
                </div>
              </div>
            </div>
            {enemy.group && (
              <p className="mt-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                <b>{tr("Usually", "Obvykle")}:</b> {enemy.group}
              </p>
            )}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => setDialog("encounter")}>
                <Swords size={17} /> <span className="truncate">{tr("Add to encounter", "Přidat do střetnutí")}</span>
              </button>
              <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => setDialog("save")}>
                <FilePlus2 size={17} /> <span className="truncate">{tr("Save to campaign", "Uložit do kampaně")}</span>
              </button>
              <button className="btn-outline h-11 flex-col gap-0 px-1 text-xs sm:flex-row sm:gap-1.5 sm:text-sm" onClick={() => void copy()}>
                <Copy size={17} /> <span className="truncate">{tr("Copy", "Kopírovat")}</span>
              </button>
            </div>
          </section>
          <section className="card overflow-hidden">
            <div className="flex min-h-11 items-center gap-1 border-b border-line py-1 pl-3 pr-1">
              <h3 className="flex-1 text-sm font-semibold">{L.stats}</h3>
            </div>
            <div className="space-y-3 p-3 text-sm">
              <StatBody stats={enemy.stats} setting={setting} who={enemy.name} onStats={(p) => show({ ...enemy, stats: { ...enemy.stats, ...p } })} />
            </div>
          </section>
        </>
      )}

      {enemy && dialog === "save" && (
        <SavePageDialog
          role="characters"
          initialTitle={enemy.name}
          build={() => enemyToDoc(enemy)}
          card={() => ({ kind: "npc", sub: enemySubtitle(enemy), combat: { ac: enemy.stats.ac, hp: enemy.stats.hp, init: enemy.stats.initMod, note: actionsText(enemy.stats, setting) } })}
          onClose={() => setDialog(null)}
          onSaved={(id) => setPageIds((m) => ({ ...m, [enemy.id]: id }))}
        />
      )}
      {enemy && dialog === "encounter" && (
        <AddToEncounterDialog
          seed={{
            name: enemy.name,
            initMod: enemy.stats.initMod,
            maxHp: enemy.stats.hp,
            ac: enemy.stats.ac,
            notes: enemySubtitle(enemy),
            pageId: pageIds[enemy.id] ?? null,
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
