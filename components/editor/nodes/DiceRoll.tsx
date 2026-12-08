"use client";

import { InputRule, mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { Dices, Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { askRoll, getDiceMode, isValidFormula, rollAndAnnounce } from "@/lib/dice";
import { tr } from "@/lib/i18n";
import { useEditorUI } from "../bridge";
import { useTap } from "../useTap";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    diceRoll: {
      insertDiceRoll: (formula: string) => ReturnType;
    };
  }
}

/** Ask for a dice formula (re-asks while invalid). Resolves null on cancel. */
export async function askDiceFormula(initial = "1d20"): Promise<string | null> {
  let value = initial;
  for (;;) {
    const v = await promptText(tr("Dice formula", "Vzorec hodu"), value, {
      placeholder: tr("e.g. 2d6+3, 1d20 adv, 4d6kh3", "např. 2d6+3, 1d20 adv, 4d6kh3"),
      okLabel: tr("Save", "Uložit"),
    });
    if (v === null) return null;
    if (v && isValidFormula(v)) return v;
    toast(tr(`“${v}” is not a valid dice formula`, `„${v}“ není platný vzorec hodu`), "error");
    value = v;
  }
}

/** Inline dice chip: `{ type: "diceRoll", attrs: { formula } }`. Typing `{2d6+3}` converts to a chip. */
export const DiceRoll = Node.create({
  name: "diceRoll",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      formula: {
        default: "1d20",
        parseHTML: (el) => el.getAttribute("data-formula") || "1d20",
        renderHTML: (a) => ({ "data-formula": a.formula }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-dice]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes({ "data-dice": "", class: "dice-chip" }, HTMLAttributes), `🎲 ${node.attrs.formula}`];
  },

  renderText({ node }) {
    return `{${node.attrs.formula}}`;
  },

  addCommands() {
    return {
      insertDiceRoll:
        (formula) =>
        ({ commands }) =>
          commands.insertContent([
            { type: this.name, attrs: { formula } },
            { type: "text", text: " " },
          ]),
    };
  },

  addInputRules() {
    return [
      new InputRule({
        find: /\{([^{}\n]{1,40})\}$/,
        handler: ({ state, range, match }) => {
          const formula = match[1].trim();
          if (!/d/i.test(formula) || !isValidFormula(formula)) return null;
          const $from = state.doc.resolve(range.from);
          if ($from.parent.type.spec.code) return null;
          state.tr.replaceWith(range.from, range.to, this.type.create({ formula }));
        },
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(DiceView);
  },
});

function DiceView({ node, selected, editor, updateAttributes }: NodeViewProps) {
  const formula = String(node.attrs.formula ?? "1d20");
  const { editable } = useEditorUI();
  const [flash, setFlash] = useState<{ total: number; crit?: string; k: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const doRoll = () => {
    // real dice (default): only show what to roll
    if (getDiceMode() === "real") return askRoll(formula);
    const r = rollAndAnnounce(formula);
    if (!r) return;
    setFlash({ total: r.total, crit: r.crit, k: Date.now() });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(null), 2500);
  };

  const tap = useTap(() => doRoll());

  const edit = async () => {
    const f = await askDiceFormula(formula);
    if (f && f !== formula) updateAttributes({ formula: f });
    editor.commands.focus();
  };

  return (
    <NodeViewWrapper as="span" className="dice-wrap">
      {/* a span (not <button>) so ProseMirror still selects the node on tap -> edit button appears */}
      <span
        role="button"
        contentEditable={false}
        suppressContentEditableWarning
        className={clsx("dice-chip", selected && "is-selected")}
        title={getDiceMode() === "real" ? tr(`What to roll: ${formula}`, `Co hodit: ${formula}`) : `${tr("Roll", "Hodit")} ${formula}`}
        onPointerDown={tap.onPointerDown}
        onClick={tap.onClick}
        onDoubleClick={(e) => {
          if (!editable) return;
          e.preventDefault();
          void edit();
        }}
      >
        <Dices size={14} />
        <span>{formula}</span>
      </span>
      {flash && (
        <span
          key={flash.k}
          contentEditable={false}
          className={clsx("dice-flash", flash.crit === "nat20" && "is-crit", flash.crit === "nat1" && "is-fumble")}
        >
          {flash.total}
        </span>
      )}
      {selected && editable && (
        <button
          type="button"
          contentEditable={false}
          className="dice-edit"
          title={tr("Edit formula", "Upravit vzorec")}
          aria-label={tr("Edit formula", "Upravit vzorec")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            void edit();
          }}
        >
          <Pencil size={13} />
        </button>
      )}
    </NodeViewWrapper>
  );
}
