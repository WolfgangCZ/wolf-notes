"use client";

import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  Copy,
  Dices,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  HeartPulse,
  Pencil,
  Plus,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  User,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { Menu } from "@/components/ui/Menu";
import { tr } from "@/lib/i18n";
import { pageTitle, usePage } from "@/lib/store";
import type { Combatant, Condition } from "@/lib/types";
import { conditionLabel } from "./conditions";
import { type HealthState, healthState, isDefeated, isDying } from "./encounter-logic";

export interface RowActions {
  hp: (id: string) => void;
  setInit: (id: string, v: number | null) => void;
  rollInit: (id: string) => void;
  toggleHidden: (id: string) => void;
  edit: (id: string) => void;
  duplicate: (id: string) => void;
  remove: (id: string) => void;
  move: (id: string, dir: -1 | 1) => void;
  addCondition: (id: string) => void;
  conditionInfo: (id: string, condId: string) => void;
  concentrationInfo: (id: string) => void;
  toggleConcentration: (id: string) => void;
  deathSave: (id: string, kind: "success" | "fail", count: number) => void;
  savePreset: (id: string) => void;
  openPage: (pageId: string) => void;
  openCharacter: (id: string) => void;
}

const healthLabel = (s: HealthState): string =>
  ({
    healthy: tr("Healthy", "Zdravý"),
    bloodied: tr("Bloodied", "Zraněný"),
    defeated: tr("Defeated", "Poražený"),
    unknown: tr("Unknown", "Neznámý"),
  })[s];

function InitBox({ c, editable, onCommit }: { c: Combatant; editable: boolean; onCommit: (v: number | null) => void }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");
  const missing = c.initiative === null;
  if (editing)
    return (
      <input
        autoFocus
        className="h-12 w-12 shrink-0 rounded-xl border-2 border-accent bg-surface text-center text-lg font-bold tabular-nums outline-none"
        inputMode="numeric"
        value={val}
        aria-label={tr("Initiative", "Iniciativa")}
        onChange={(e) => setVal(e.target.value.replace(/[^\d-]/g, "").slice(0, 3))}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          setEditing(false);
          const t = val.trim();
          onCommit(t === "" || t === "-" ? null : parseInt(t, 10));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") {
            setVal(c.initiative === null ? "" : String(c.initiative));
            setEditing(false);
          }
        }}
      />
    );
  return (
    <button
      type="button"
      disabled={!editable}
      onClick={() => {
        setVal(c.initiative === null ? "" : String(c.initiative));
        setEditing(true);
      }}
      className={clsx(
        "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl text-lg font-bold leading-none tabular-nums",
        missing ? "border-2 border-dashed border-warn bg-warn-soft text-warn" : "bg-surface-2 text-fg",
        editable && "active:scale-95",
      )}
      title={editable ? tr("Tap to edit initiative", "Klepnutím upravíte iniciativu") : tr("Initiative", "Iniciativa")}
      aria-label={tr(`Initiative ${c.initiative ?? "not set"}`, `Iniciativa ${c.initiative ?? "nezadána"}`)}
    >
      {c.initiative ?? "?"}
      <span className="mt-0.5 text-[10px] font-medium text-muted">
        {c.initMod >= 0 ? "+" : ""}
        {c.initMod}
      </span>
    </button>
  );
}

function HpBar({ c, onClick, playerView }: { c: Combatant; onClick?: () => void; playerView: boolean }) {
  const masked = playerView && !c.isPlayer;
  const state = healthState(c);
  // defeated is already shown under the name
  if (masked && state === "defeated") return <div className="h-2 flex-1" />;
  if (masked)
    return (
      <div className="flex h-10 flex-1 items-center gap-2">
        <span
          className={clsx(
            "chip h-7 px-3 text-sm",
            state === "healthy" && "bg-success-soft text-success",
            state === "bloodied" && "bg-warn-soft text-warn",
            state === "defeated" && "bg-danger-soft text-danger",
          )}
        >
          {healthLabel(state)}
        </span>
      </div>
    );

  const max = c.maxHp ?? 0;
  const hp = c.hp ?? 0;
  const total = Math.max(max, hp + c.tempHp, 1);
  const pct = c.hp === null ? 0 : (hp / total) * 100;
  const tempPct = (c.tempHp / total) * 100;
  const ratio = max ? hp / max : 1;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-lg text-left active:opacity-80"
      aria-label={tr(
        `HP ${c.hp ?? "unknown"} of ${c.maxHp ?? "unknown"}${c.tempHp ? `, ${c.tempHp} temporary` : ""}. Tap to change.`,
        `Životy ${c.hp ?? "neznámé"} z ${c.maxHp ?? "neznámých"}${c.tempHp ? `, dočasné ${c.tempHp}` : ""}. Klepnutím změníte.`,
      )}
    >
      <HeartPulse size={16} className={clsx("shrink-0", ratio <= 0.25 ? "text-danger" : "text-muted")} />
      <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-surface-3">
        <div
          className={clsx(
            "absolute inset-y-0 left-0 rounded-full transition-[width] duration-300",
            ratio > 0.5 ? "bg-success" : ratio > 0.25 ? "bg-warn" : "bg-danger",
          )}
          style={{ width: `${pct}%` }}
        />
        {c.tempHp > 0 && (
          <div
            className="absolute inset-y-0 rounded-full bg-accent opacity-70"
            style={{ left: `${pct}%`, width: `${tempPct}%` }}
          />
        )}
      </div>
      <span className="shrink-0 text-sm tabular-nums">
        {c.hp === null ? (
          <span className="text-faint">{tr("Set HP", "Zadat životy")}</span>
        ) : (
          <>
            <b className="text-base">{c.hp}</b>
            <span className="text-muted">/{c.maxHp ?? "?"}</span>
            {c.tempHp > 0 && <span className="ml-1 font-semibold text-accent">+{c.tempHp}</span>}
          </>
        )}
      </span>
    </button>
  );
}

function DeathSaves({ c, onSet, readOnly }: { c: Combatant; onSet: (k: "success" | "fail", n: number) => void; readOnly: boolean }) {
  const ds = c.deathSaves ?? { success: 0, fail: 0 };
  const dead = ds.fail >= 3;
  const stable = ds.success >= 3;
  const row = (kind: "success" | "fail") => (
    <div className="flex items-center gap-0.5">
      {[0, 1, 2].map((i) => {
        const on = ds[kind] > i;
        return (
          <button
            key={i}
            type="button"
            disabled={readOnly}
            onClick={() => onSet(kind, ds[kind] === i + 1 ? i : i + 1)}
            className="flex size-10 items-center justify-center"
            aria-label={`${kind === "success" ? tr("Success", "Úspěch") : tr("Failure", "Neúspěch")} ${i + 1}`}
          >
            <span
              className={clsx(
                "flex size-6 items-center justify-center rounded-full border-2 text-xs font-bold",
                kind === "success"
                  ? on
                    ? "border-success bg-success text-white"
                    : "border-success/50"
                  : on
                    ? "border-danger bg-danger text-white"
                    : "border-danger/50",
              )}
            >
              {on ? (kind === "success" ? "✓" : "✗") : ""}
            </span>
          </button>
        );
      })}
    </div>
  );
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 rounded-lg bg-surface-2 px-2">
      <span className={clsx("text-xs font-semibold", dead ? "text-danger" : stable ? "text-success" : "text-muted")}>
        {dead
          ? tr("Dead", "Mrtvý")
          : stable
            ? tr("Stable", "Stabilizovaný")
            : tr("Death saves", "Záchranné hody proti smrti")}
      </span>
      {row("success")}
      {row("fail")}
    </div>
  );
}

function CondChip({ cond, onClick }: { cond: Condition; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-warn/40 bg-warn-soft px-3 text-sm font-medium text-warn"
    >
      {conditionLabel(cond.name)}
      {cond.rounds !== null && (
        <span
          className="rounded-full bg-warn px-1.5 text-[11px] font-bold leading-4 text-white tabular-nums"
          title={tr("Rounds left", "Zbývající kola")}
        >
          {cond.rounds}
        </span>
      )}
    </button>
  );
}

export default function CombatantRow({
  c,
  active,
  playerView,
  canUp,
  canDown,
  act,
  grip,
  style,
  dragging,
}: {
  c: Combatant;
  active: boolean;
  playerView: boolean;
  canUp: boolean;
  canDown: boolean;
  act: RowActions;
  /** Props for the drag handle (DM view); omitted → no handle. */
  grip?: React.HTMLAttributes<HTMLElement>;
  style?: React.CSSProperties;
  dragging?: boolean;
}) {
  const page = usePage(c.pageId ?? null);
  const defeated = isDefeated(c);
  const dying = isDying(c);
  const dm = !playerView;
  const showAc = c.ac !== null && (dm || c.isPlayer);
  const hasConds = c.concentration || c.conditions.length > 0;

  return (
    <li
      data-combatant={c.id}
      data-drag-id={c.id}
      style={style}
      className={clsx(
        "card relative scroll-my-24 p-2.5 transition-[box-shadow,opacity] sm:p-3",
        dragging && "select-none shadow-pop ring-2 ring-accent/60",
        active && "border-accent shadow-pop ring-2 ring-accent",
        defeated && !active && "opacity-50",
        c.hidden && dm && "border-dashed",
      )}
      aria-current={active ? "step" : undefined}
    >
      {active && <span className="absolute -left-px bottom-3 top-3 w-1.5 rounded-r-full bg-accent" aria-hidden />}
      <div className="flex items-center gap-2">
        {grip && (
          <span
            {...grip}
            role="button"
            tabIndex={-1}
            className="-my-1 -ml-1.5 -mr-1 flex h-12 w-7 shrink-0 cursor-grab select-none items-center justify-center rounded-lg text-faint active:cursor-grabbing active:bg-surface-2 active:text-fg"
            aria-label={tr("Drag to change the order", "Přetažením změníte pořadí")}
            title={tr("Drag to change the order", "Přetažením změníte pořadí")}
          >
            <GripVertical size={18} />
          </span>
        )}
        <InitBox c={c} editable={dm} onCommit={(v) => act.setInit(c.id, v)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {c.color && <span className="size-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />}
            <span className={clsx("truncate font-semibold", defeated && "line-through decoration-2")}>{c.name}</span>
            {c.isPlayer && <User size={13} className="shrink-0 text-accent" aria-label={tr("Player", "Hráč")} />}
            {c.hidden && dm && <EyeOff size={13} className="shrink-0 text-muted" aria-label={tr("Hidden", "Skrytý")} />}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted">
            {active ? (
              <span className="font-semibold text-accent">▶ {tr("Current turn", "Na tahu")}</span>
            ) : defeated ? (
              <span className="inline-flex items-center gap-1 font-semibold text-danger">
                <Skull size={12} /> {tr("Defeated", "Poražený")}
              </span>
            ) : null}
            {page && (
              <button
                type="button"
                onClick={() => act.openPage(page.id)}
                className="inline-flex min-w-0 items-center gap-1 py-1 text-accent hover:underline"
              >
                <FileText size={12} className="shrink-0" />
                <span className="truncate">{pageTitle(page)}</span>
              </button>
            )}
          </div>
        </div>
        {showAc && (
          <div
            className="relative flex size-10 shrink-0 items-center justify-center text-muted"
            title={tr("Armor class", "Obranné číslo")}
          >
            <Shield size={38} strokeWidth={1.25} className="absolute" />
            <span className="relative text-sm font-bold text-fg tabular-nums">{c.ac}</span>
          </div>
        )}
        {dm && !c.isPlayer && (
          <button
            type="button"
            className={clsx("icon-btn size-10", c.hidden && "text-warn")}
            onClick={() => act.toggleHidden(c.id)}
            aria-label={c.hidden ? tr("Reveal to players", "Odhalit hráčům") : tr("Hide from players", "Skrýt před hráči")}
            title={
              c.hidden
                ? tr("Hidden from players — tap to reveal", "Skrytý před hráči — klepnutím odhalíte")
                : tr("Visible to players — tap to hide", "Viditelný pro hráče — klepnutím skryjete")
            }
          >
            {c.hidden ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
        {defeated && dm && (
          <button
            type="button"
            className="icon-btn size-10 text-danger"
            onClick={() => act.remove(c.id)}
            aria-label={tr("Remove", "Odebrat")}
          >
            <Trash2 size={18} />
          </button>
        )}
        {dm && (
          <Menu
            className="icon-btn size-10"
            items={[
              { label: tr("Edit…", "Upravit…"), icon: <Pencil />, onSelect: () => act.edit(c.id) },
              { label: tr("Damage / heal…", "Zranění / léčení…"), icon: <HeartPulse />, onSelect: () => act.hp(c.id) },
              { label: tr("Add condition…", "Přidat stav…"), icon: <Sparkles />, onSelect: () => act.addCondition(c.id) },
              {
                label: c.concentration ? tr("End concentration", "Ukončit soustředění") : tr("Concentrating", "Soustředí se"),
                icon: <span className="text-sm leading-none">◎</span>,
                onSelect: () => act.toggleConcentration(c.id),
              },
              {
                label: `${tr("Roll initiative", "Hodit iniciativu")} (d20${c.initMod >= 0 ? "+" : ""}${c.initMod})`,
                icon: <Dices />,
                onSelect: () => act.rollInit(c.id),
              },
              {
                label: c.hidden ? tr("Reveal to players", "Odhalit hráčům") : tr("Hide from players", "Skrýt před hráči"),
                icon: c.hidden ? <Eye /> : <EyeOff />,
                onSelect: () => act.toggleHidden(c.id),
              },
              { label: tr("Move up (tie)", "Posunout výš (shoda)"), icon: <ArrowUp />, onSelect: () => act.move(c.id, -1), hidden: !canUp },
              { label: tr("Move down (tie)", "Posunout níž (shoda)"), icon: <ArrowDown />, onSelect: () => act.move(c.id, 1), hidden: !canDown },
              "separator",
              { label: tr("Duplicate", "Duplikovat"), icon: <Copy />, onSelect: () => act.duplicate(c.id) },
              {
                label: c.isPlayer ? tr("Save to party", "Uložit do družiny") : tr("Save to monsters", "Uložit mezi nestvůry"),
                icon: <BookmarkPlus />,
                onSelect: () => act.savePreset(c.id),
              },
              {
                label: tr("Open character sheet", "Otevřít deník postavy"),
                icon: <UserRound />,
                onSelect: () => c.characterId && act.openCharacter(c.characterId),
                hidden: !c.characterId,
              },
              {
                label: tr("Open linked page", "Otevřít propojenou stránku"),
                icon: <FileText />,
                onSelect: () => c.pageId && act.openPage(c.pageId),
                hidden: !page,
              },
              "separator",
              { label: tr("Remove", "Odebrat"), icon: <Trash2 />, danger: true, onSelect: () => act.remove(c.id) },
            ]}
          />
        )}
      </div>

      <div className="mt-1.5 flex items-center gap-1">
        <HpBar c={c} playerView={playerView} onClick={dm || c.isPlayer ? () => act.hp(c.id) : undefined} />
        {dm && !hasConds && (
          <button
            type="button"
            className="icon-btn size-10 shrink-0"
            onClick={() => act.addCondition(c.id)}
            aria-label={tr("Add condition", "Přidat stav")}
            title={tr("Add condition / concentration", "Přidat stav / soustředění")}
          >
            <Sparkles size={17} />
          </button>
        )}
      </div>

      {dying && <DeathSaves c={c} readOnly={false} onSet={(k, n) => act.deathSave(c.id, k, n)} />}

      {hasConds && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {c.concentration && (
            <button
              type="button"
              onClick={() => act.concentrationInfo(c.id)}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-accent/40 bg-accent-soft px-3 text-sm font-medium text-accent"
            >
              ◎ {tr("Concentrating", "Soustředí se")}
            </button>
          )}
          {c.conditions.map((cond) => (
            <CondChip key={cond.id} cond={cond} onClick={() => act.conditionInfo(c.id, cond.id)} />
          ))}
          {dm && (
            <button
              type="button"
              onClick={() => act.addCondition(c.id)}
              className="inline-flex h-9 w-10 items-center justify-center rounded-full border border-dashed border-line text-muted hover:bg-surface-2"
              aria-label={tr("Add condition", "Přidat stav")}
            >
              <Plus size={14} />
            </button>
          )}
        </div>
      )}

      {dm && c.notes && <p className="mt-1.5 line-clamp-2 whitespace-pre-line text-xs text-muted">{c.notes}</p>}
    </li>
  );
}
