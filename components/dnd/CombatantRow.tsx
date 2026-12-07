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
  HeartPulse,
  Pencil,
  Plus,
  Shield,
  Skull,
  Sparkles,
  Trash2,
  User,
} from "lucide-react";
import { useState } from "react";
import { Menu } from "@/components/ui/Menu";
import { pageTitle, usePage } from "@/lib/store";
import type { Combatant, Condition } from "@/lib/types";
import { healthState, isDefeated, isDying } from "./encounter-logic";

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
}

const HEALTH_LABEL = { healthy: "Healthy", bloodied: "Bloodied", defeated: "Defeated", unknown: "Unknown" } as const;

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
        aria-label="Initiative"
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
      title={editable ? "Tap to edit initiative" : "Initiative"}
      aria-label={`Initiative ${c.initiative ?? "not set"}`}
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
          {HEALTH_LABEL[state]}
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
      aria-label={`HP ${c.hp ?? "unknown"} of ${c.maxHp ?? "unknown"}${c.tempHp ? `, ${c.tempHp} temporary` : ""}. Tap to change.`}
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
          <span className="text-faint">Set HP</span>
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
            aria-label={`${kind === "success" ? "Success" : "Failure"} ${i + 1}`}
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
        {dead ? "Dead" : stable ? "Stable" : "Death saves"}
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
      {cond.name}
      {cond.rounds !== null && (
        <span className="rounded-full bg-warn px-1.5 text-[11px] font-bold leading-4 text-white tabular-nums" title="Rounds left">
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
}: {
  c: Combatant;
  active: boolean;
  playerView: boolean;
  canUp: boolean;
  canDown: boolean;
  act: RowActions;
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
      className={clsx(
        "card relative scroll-my-24 p-2.5 transition-[box-shadow,opacity] sm:p-3",
        active && "border-accent shadow-pop ring-2 ring-accent",
        defeated && !active && "opacity-50",
        c.hidden && dm && "border-dashed",
      )}
      aria-current={active ? "step" : undefined}
    >
      {active && <span className="absolute -left-px bottom-3 top-3 w-1.5 rounded-r-full bg-accent" aria-hidden />}
      <div className="flex items-center gap-2">
        <InitBox c={c} editable={dm} onCommit={(v) => act.setInit(c.id, v)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {c.color && <span className="size-3 shrink-0 rounded-full" style={{ background: c.color }} aria-hidden />}
            <span className={clsx("truncate font-semibold", defeated && "line-through decoration-2")}>{c.name}</span>
            {c.isPlayer && <User size={13} className="shrink-0 text-accent" aria-label="Player" />}
            {c.hidden && dm && <EyeOff size={13} className="shrink-0 text-muted" aria-label="Hidden" />}
          </div>
          <div className="flex min-w-0 items-center gap-2 text-xs text-muted">
            {active ? (
              <span className="font-semibold text-accent">▶ Current turn</span>
            ) : defeated ? (
              <span className="inline-flex items-center gap-1 font-semibold text-danger">
                <Skull size={12} /> Defeated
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
          <div className="relative flex size-10 shrink-0 items-center justify-center text-muted" title="Armor class">
            <Shield size={38} strokeWidth={1.25} className="absolute" />
            <span className="relative text-sm font-bold text-fg tabular-nums">{c.ac}</span>
          </div>
        )}
        {dm && !c.isPlayer && (
          <button
            type="button"
            className={clsx("icon-btn size-10", c.hidden && "text-warn")}
            onClick={() => act.toggleHidden(c.id)}
            aria-label={c.hidden ? "Reveal to players" : "Hide from players"}
            title={c.hidden ? "Hidden from players — tap to reveal" : "Visible to players — tap to hide"}
          >
            {c.hidden ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        )}
        {defeated && dm && (
          <button type="button" className="icon-btn size-10 text-danger" onClick={() => act.remove(c.id)} aria-label="Remove">
            <Trash2 size={18} />
          </button>
        )}
        {dm && (
          <Menu
            className="icon-btn size-10"
            items={[
              { label: "Edit…", icon: <Pencil />, onSelect: () => act.edit(c.id) },
              { label: "Damage / heal…", icon: <HeartPulse />, onSelect: () => act.hp(c.id) },
              { label: "Add condition…", icon: <Sparkles />, onSelect: () => act.addCondition(c.id) },
              {
                label: c.concentration ? "End concentration" : "Concentrating",
                icon: <span className="text-sm leading-none">◎</span>,
                onSelect: () => act.toggleConcentration(c.id),
              },
              { label: `Roll initiative (d20${c.initMod >= 0 ? "+" : ""}${c.initMod})`, icon: <Dices />, onSelect: () => act.rollInit(c.id) },
              { label: c.hidden ? "Reveal to players" : "Hide from players", icon: c.hidden ? <Eye /> : <EyeOff />, onSelect: () => act.toggleHidden(c.id) },
              { label: "Move up (tie)", icon: <ArrowUp />, onSelect: () => act.move(c.id, -1), hidden: !canUp },
              { label: "Move down (tie)", icon: <ArrowDown />, onSelect: () => act.move(c.id, 1), hidden: !canDown },
              "separator",
              { label: "Duplicate", icon: <Copy />, onSelect: () => act.duplicate(c.id) },
              { label: c.isPlayer ? "Save to party" : "Save to monsters", icon: <BookmarkPlus />, onSelect: () => act.savePreset(c.id) },
              { label: "Open linked page", icon: <FileText />, onSelect: () => c.pageId && act.openPage(c.pageId), hidden: !page },
              "separator",
              { label: "Remove", icon: <Trash2 />, danger: true, onSelect: () => act.remove(c.id) },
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
            aria-label="Add condition"
            title="Add condition / concentration"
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
              ◎ Concentrating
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
              aria-label="Add condition"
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
