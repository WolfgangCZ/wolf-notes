"use client";

import { Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { Brush, Check, Grid3x3, Minus, Pencil, Plus } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { promptText } from "@/components/ui/Dialog";
import { BATTLEMAP_MAX, emptyRoom, parseRows, TILE_CHARS, tileName, usedTiles } from "@/lib/battlemap";
import { tr } from "@/lib/i18n";
import { useEditorUI } from "../bridge";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    battlemap: {
      insertBattleMap: (attrs?: { title?: string; rows?: string; note?: string }) => ReturnType;
    };
  }
}

/**
 * Battle sketch on a square grid: `{ type: "battlemap", attrs: { title, rows, note } }` (block atom).
 * `rows` = one character per square, lines separated by "\n" (characters: lib/battlemap.ts).
 */
export const BattleMap = Node.create({
  name: "battlemap",
  group: "block",
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      title: { default: "", parseHTML: (el) => el.getAttribute("data-title") ?? "", renderHTML: (a) => ({ "data-title": a.title }) },
      rows: { default: emptyRoom(), parseHTML: (el) => el.getAttribute("data-rows") ?? emptyRoom(), renderHTML: (a) => ({ "data-rows": a.rows }) },
      note: { default: "", parseHTML: (el) => el.getAttribute("data-note") ?? "", renderHTML: (a) => ({ "data-note": a.note }) },
    };
  },

  parseHTML() {
    return [{ tag: "div[data-wolf-battlemap]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["div", { "data-wolf-battlemap": "", ...HTMLAttributes }, ["pre", {}, `${node.attrs.title}\n${node.attrs.rows}\n${node.attrs.note}`]];
  },

  renderText({ node }) {
    return `▦ ${node.attrs.title}${node.attrs.note ? `\n${node.attrs.note}` : ""}`;
  },

  addCommands() {
    return {
      insertBattleMap:
        (attrs = {}) =>
        ({ commands }) =>
          commands.insertContent({ type: this.name, attrs: { title: attrs.title ?? "", rows: attrs.rows ?? emptyRoom(), note: attrs.note ?? "" } }),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(BattleMapView);
  },
});

/** Ask for the name and insert an empty room. */
export async function insertBattleMap(editor: import("@tiptap/core").Editor) {
  const title = await promptText(tr("What place is it?", "Co je to za místo?"), "", {
    placeholder: tr("e.g. Taproom of the Golden Goose", "např. Šenk U Zlaté husy"),
    okLabel: tr("Insert", "Vložit"),
  });
  if (title === null) return;
  editor.chain().focus().insertBattleMap({ title: title.trim() }).run();
}

const C = 24; // one square in SVG units

/** Shapes of one square. `at(dx, dy)` = the character of a neighbour. */
function tile(ch: string, x: number, y: number, at: (dx: number, dy: number) => string, key: string): ReactNode {
  const px = x * C;
  const py = y * C;
  const cx = px + C / 2;
  const cy = py + C / 2;
  const solid = (c: string) => c === "#" || c === "D" || c === "W" || c === "=";
  /** A block that joins with the same neighbours (long tables, pools…). */
  const block = (inset: number, props: React.SVGProps<SVGRectElement>) => {
    const l = at(-1, 0) === ch ? 0 : inset;
    const r = at(1, 0) === ch ? 0 : inset;
    const t = at(0, -1) === ch ? 0 : inset;
    const b = at(0, 1) === ch ? 0 : inset;
    return <rect x={px + l} y={py + t} width={C - l - r} height={C - t - b} {...props} />;
  };
  /** Along the wall it sits in: horizontal when the wall continues left / right. */
  const horizontal = (same: (c: string) => boolean) => same(at(-1, 0)) || same(at(1, 0)) || !(same(at(0, -1)) || same(at(0, 1)));
  switch (ch) {
    case "#":
      return <rect key={key} x={px} y={py} width={C} height={C} fill="var(--fg)" opacity={0.82} />;
    case "D": {
      const h = horizontal(solid);
      return <rect key={key} x={h ? px + 2 : cx - 3.5} y={h ? cy - 3.5 : py + 2} width={h ? C - 4 : 7} height={h ? 7 : C - 4} rx={1.5} fill="var(--warn)" />;
    }
    case "W": {
      const h = horizontal(solid);
      return (
        <g key={key}>
          <rect x={h ? px : cx - 3} y={h ? cy - 3 : py} width={h ? C : 6} height={h ? 6 : C} fill="var(--surface)" stroke="var(--fg)" strokeWidth={1.5} />
          <line x1={h ? px : cx} y1={h ? cy : py} x2={h ? px + C : cx} y2={h ? cy : py + C} stroke="var(--accent)" strokeWidth={1.5} />
        </g>
      );
    }
    case "T":
      return <g key={key}>{block(3, { fill: "var(--surface-3)", stroke: "var(--muted)", strokeWidth: 1.2, rx: 1 })}</g>;
    case "B":
      return <g key={key}>{block(2, { fill: "var(--muted)", opacity: 0.55 })}</g>;
    case "c":
      return <circle key={key} cx={cx} cy={cy} r={4.5} fill="var(--surface-3)" stroke="var(--muted)" strokeWidth={1.3} />;
    case "b":
      return (
        <g key={key} fill="none" stroke="var(--fg)" strokeWidth={1.4}>
          <circle cx={cx} cy={cy} r={8.5} fill="var(--surface-2)" />
          <circle cx={cx} cy={cy} r={4.5} />
        </g>
      );
    case "F":
      return (
        <g key={key}>
          {block(2, { fill: "var(--danger-soft)", stroke: "var(--danger)", strokeWidth: 1 })}
          <path d={`M${cx} ${cy - 7} L${cx + 5.5} ${cy + 6} L${cx - 5.5} ${cy + 6} Z`} fill="var(--danger)" />
        </g>
      );
    case "S":
      return (
        <g key={key} stroke="var(--muted)" strokeWidth={1.4}>
          {[4, 9.3, 14.6, 20].map((d) => (horizontal((c) => c === "S") ? <line key={d} x1={px + d} y1={py + 2} x2={px + d} y2={py + C - 2} /> : <line key={d} x1={px + 2} y1={py + d} x2={px + C - 2} y2={py + d} />))}
        </g>
      );
    case "~":
      return (
        <g key={key}>
          {block(0, { fill: "var(--accent-soft)" })}
          <path d={`M${px + 3} ${cy} q4.5 -5 9 0 t9 0`} fill="none" stroke="var(--accent)" strokeWidth={1.3} />
        </g>
      );
    case "t":
      return <circle key={key} cx={cx} cy={cy} r={9.5} fill="var(--success-soft)" stroke="var(--success)" strokeWidth={1.4} />;
    case "x":
      return (
        <g key={key} stroke="var(--fg)" strokeWidth={1.3} fill="var(--surface-2)">
          <rect x={px + 4} y={py + 4} width={C - 8} height={C - 8} />
          <path d={`M${px + 4} ${py + 4} L${px + C - 4} ${py + C - 4} M${px + C - 4} ${py + 4} L${px + 4} ${py + C - 4}`} />
        </g>
      );
    case "h":
      return (
        <g key={key} stroke="var(--muted)" strokeWidth={1.2}>
          {block(3, { fill: "var(--warn-soft)" })}
          <line x1={px + 5} y1={py + 8} x2={px + C - 5} y2={py + 8} />
        </g>
      );
    case "=": {
      const h = horizontal((c) => c === "=" || c === "#");
      return <line key={key} x1={h ? px : cx} y1={h ? cy : py} x2={h ? px + C : cx} y2={h ? cy : py + C} stroke="var(--fg)" strokeWidth={2.2} strokeDasharray="5 3" />;
    }
    case "P":
      return <circle key={key} cx={cx} cy={cy} r={7} fill="var(--fg)" opacity={0.82} />;
    case "V":
      return <g key={key}>{block(2, { fill: "var(--warn-soft)", stroke: "var(--warn)", strokeWidth: 1.5 })}</g>;
    default:
      if (/^[1-9]$/.test(ch))
        return (
          <g key={key}>
            <circle cx={cx} cy={cy} r={9} fill="var(--accent)" />
            <text x={cx} y={cy + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill="var(--accent-fg)">
              {ch}
            </text>
          </g>
        );
      return null;
  }
}

export function BattleSketch({ rows, onCell }: { rows: string[]; onCell?: (x: number, y: number) => void }) {
  const w = rows[0].length;
  const h = rows.length;
  const ref = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const hit = (e: React.PointerEvent) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !onCell) return;
    const x = Math.floor(((e.clientX - r.left) / r.width) * w);
    const y = Math.floor(((e.clientY - r.top) / r.height) * h);
    if (x >= 0 && y >= 0 && x < w && y < h) onCell(x, y);
  };
  const at = (x: number, y: number) => rows[y]?.[x] ?? " ";
  const cells: ReactNode[] = [];
  const shapes: ReactNode[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ch = at(x, y);
      if (ch === " " && !onCell) continue;
      cells.push(<rect key={`g${x}.${y}`} x={x * C} y={y * C} width={C} height={C} fill={ch === " " ? "none" : "var(--surface)"} stroke="var(--line)" strokeWidth={0.8} strokeDasharray={ch === " " ? "2 3" : undefined} />);
      if (ch !== "." && ch !== " ") shapes.push(tile(ch, x, y, (dx, dy) => at(x + dx, y + dy), `t${x}.${y}`));
    }
  return (
    <svg
      ref={ref}
      viewBox={`-1 -1 ${w * C + 2} ${h * C + 2}`}
      className={clsx("wolf-bmap-svg", onCell && "is-painting")}
      style={{ width: `min(100%, ${w * 34}px)` }}
      role="img"
      onPointerDown={(e) => {
        if (!onCell) return;
        e.preventDefault();
        down.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        hit(e);
      }}
      onPointerMove={(e) => down.current && hit(e)}
      onPointerUp={() => (down.current = false)}
      onPointerCancel={() => (down.current = false)}
    >
      {cells}
      {shapes}
    </svg>
  );
}

/** A single square as a small icon (legend, palette). */
function TileIcon({ ch }: { ch: string }) {
  return (
    <svg viewBox={`0 0 ${C} ${C}`} width={22} height={22} className="shrink-0" aria-hidden>
      <rect x={0.5} y={0.5} width={C - 1} height={C - 1} fill={ch === " " ? "none" : "var(--surface)"} stroke="var(--line)" strokeDasharray={ch === " " ? "2 3" : undefined} />
      {ch !== "." && ch !== " " && tile(ch, 0, 0, () => ".", "i")}
    </svg>
  );
}

function BattleMapView({ node, selected, updateAttributes }: NodeViewProps) {
  const { editable } = useEditorUI();
  const rows = parseRows(node.attrs.rows);
  const title = String(node.attrs.title ?? "");
  const note = String(node.attrs.note ?? "");
  const [painting, setPainting] = useState(false);
  const [brush, setBrush] = useState("#");
  const stop = (e: React.MouseEvent) => e.preventDefault();
  const w = rows[0].length;
  const h = rows.length;

  const setRows = (next: string[]) => updateAttributes({ rows: next.join("\n") });
  const paint = (x: number, y: number) => {
    if (rows[y][x] === brush) return;
    setRows(rows.map((l, i) => (i === y ? l.slice(0, x) + brush + l.slice(x + 1) : l)));
  };
  const resize = (dw: number, dh: number) => {
    const nw = Math.max(3, Math.min(BATTLEMAP_MAX, w + dw));
    const nh = Math.max(3, Math.min(BATTLEMAP_MAX, h + dh));
    const out = rows.slice(0, nh).map((l) => l.slice(0, nw).padEnd(nw, "."));
    while (out.length < nh) out.push(".".repeat(nw));
    setRows(out);
  };
  const rename = async () => {
    const t = await promptText(tr("Name of the place", "Název místa"), title, { okLabel: tr("Save", "Uložit") });
    if (t !== null) updateAttributes({ title: t.trim() });
  };
  const editNote = async () => {
    const t = await promptText(tr("Note under the sketch", "Poznámka pod plánkem"), note, { placeholder: tr("1 = the tub, 2 = back door…", "1 = káď, 2 = zadní dveře…"), okLabel: tr("Save", "Uložit") });
    if (t !== null) updateAttributes({ note: t.trim() });
  };
  const legend = usedTiles(rows);

  return (
    <NodeViewWrapper className={clsx("wolf-bmap", selected && editable && "is-selected")} contentEditable={false}>
      <div className="wolf-bmap-head">
        <Grid3x3 size={16} className="wolf-bmap-icon" />
        <span className="wolf-bmap-title">{title || tr("Battle sketch", "Bojový plánek")}</span>
        <span className="wolf-bmap-size">
          {w}×{h}
        </span>
        {editable && (
          <>
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => void rename()} aria-label={tr("Rename", "Přejmenovat")}>
              <Pencil size={15} />
            </button>
            <button type="button" className={clsx("icon-btn", painting && "is-on")} onMouseDown={stop} onClick={() => setPainting((v) => !v)} aria-pressed={painting} aria-label={tr("Draw", "Kreslit")}>
              {painting ? <Check size={16} /> : <Brush size={15} />}
            </button>
          </>
        )}
      </div>
      {editable && painting && (
        <div className="wolf-bmap-tools">
          <div className="wolf-bmap-palette" role="radiogroup" aria-label={tr("What to draw", "Co kreslit")}>
            {TILE_CHARS.map((ch) => (
              <button key={ch} type="button" role="radio" aria-checked={brush === ch} title={/[1-9]/.test(ch) ? `${tileName(ch)} ${ch}` : tileName(ch)} aria-label={/[1-9]/.test(ch) ? `${tileName(ch)} ${ch}` : tileName(ch)} className={clsx("wolf-bmap-brush", brush === ch && "is-on")} onMouseDown={stop} onClick={() => setBrush(ch)}>
                <TileIcon ch={ch} />
              </button>
            ))}
          </div>
          <div className="wolf-bmap-resize">
            <span>{tr("Width", "Šířka")}</span>
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => resize(-1, 0)} disabled={w <= 3} aria-label={tr("Narrower", "Užší")}>
              <Minus size={15} />
            </button>
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => resize(1, 0)} disabled={w >= BATTLEMAP_MAX} aria-label={tr("Wider", "Širší")}>
              <Plus size={15} />
            </button>
            <span>{tr("Height", "Výška")}</span>
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => resize(0, -1)} disabled={h <= 3} aria-label={tr("Lower", "Nižší")}>
              <Minus size={15} />
            </button>
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => resize(0, 1)} disabled={h >= BATTLEMAP_MAX} aria-label={tr("Higher", "Vyšší")}>
              <Plus size={15} />
            </button>
            <span className="wolf-bmap-brushname">{tileName(brush)}</span>
          </div>
        </div>
      )}
      <div className="wolf-bmap-canvas">
        <BattleSketch rows={rows} onCell={editable && painting ? paint : undefined} />
      </div>
      <div className="wolf-bmap-legend">
        {legend.map((ch) => (
          <span key={ch}>
            <TileIcon ch={ch} /> {tileName(ch)}
          </span>
        ))}
        <span className="wolf-bmap-scale">{tr("1 square = 5 ft.", "1 čtverec = 1,5 m")}</span>
      </div>
      {(note || (editable && painting)) && (
        <div className="wolf-bmap-note">
          <span>{note || tr("Add a note (what the numbers mean)…", "Přidat poznámku (co znamenají čísla)…")}</span>
          {editable && (
            <button type="button" className="icon-btn" onMouseDown={stop} onClick={() => void editNote()} aria-label={tr("Edit the note", "Upravit poznámku")}>
              <Pencil size={15} />
            </button>
          )}
        </div>
      )}
    </NodeViewWrapper>
  );
}
