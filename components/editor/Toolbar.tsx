"use client";

import { type Editor, useEditorState } from "@tiptap/react";
import clsx from "clsx";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Calendar,
  Camera,
  ChevronDown,
  Code,
  Dices,
  Ellipsis,
  FileText,
  Highlighter,
  ImagePlus,
  Info,
  Italic,
  Link,
  List,
  ListIndentDecrease,
  ListIndentIncrease,
  ListOrdered,
  ListTodo,
  type LucideIcon,
  Minus,
  Plus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Subscript,
  Superscript,
  Table,
  Trash2,
  Underline,
  Undo2,
  X,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { type MenuEntry, MenuPopover } from "@/components/ui/Menu";
import type { EditorBridge } from "./bridge";
import { editLink, insertDice, openPagePicker, todayText } from "./commands";
import { Floating } from "./Floating";
import { HIGHLIGHT_COLORS, TEXT_COLORS } from "./palette";

type MenuId = "block" | "align" | "insert" | "more" | "table";
type PopId = "color" | "highlight";

function Btn({
  icon: Icon,
  label,
  active,
  disabled,
  onClick,
  children,
  className,
}: {
  icon?: LucideIcon;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={clsx("icon-btn wolf-tb-btn", active && "is-active", className)}
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {Icon && <Icon size={18} />}
      {children}
    </button>
  );
}

const Sep = () => <span className="wolf-tb-sep" aria-hidden />;

export function Toolbar({
  editor,
  bridge,
  isPhone,
  coarse,
  onPopupChange,
}: {
  editor: Editor;
  bridge: EditorBridge;
  isPhone: boolean;
  coarse: boolean;
  onPopupChange: (open: boolean) => void;
}) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      sub: e.isActive("subscript"),
      sup: e.isActive("superscript"),
      block: e.isActive("heading", { level: 1 })
        ? "H1"
        : e.isActive("heading", { level: 2 })
          ? "H2"
          : e.isActive("heading", { level: 3 })
            ? "H3"
            : e.isActive("codeBlock")
              ? "Code"
              : "Text",
      quote: e.isActive("blockquote"),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      task: e.isActive("taskList"),
      table: e.isActive("table"),
      link: e.isActive("link"),
      align: e.isActive({ textAlign: "center" })
        ? "center"
        : e.isActive({ textAlign: "right" })
          ? "right"
          : e.isActive({ textAlign: "justify" })
            ? "justify"
            : "left",
      color: (e.getAttributes("textStyle").color as string | undefined) ?? null,
      highlight: (e.getAttributes("highlight").color as string | undefined) ?? (e.isActive("highlight") ? "yes" : null),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
      canSink: e.can().sinkListItem("listItem") || e.can().sinkListItem("taskItem"),
      canLift: e.can().liftListItem("listItem") || e.can().liftListItem("taskItem"),
    }),
  });

  const [menu, setMenuState] = useState<{ id: MenuId; anchor: HTMLElement } | null>(null);
  const [pop, setPopState] = useState<{ id: PopId; anchor: HTMLElement } | null>(null);
  const openMenu = (id: MenuId, anchor: HTMLElement) => {
    // phones: the menu is a bottom sheet -> close the keyboard so it isn't hidden behind it
    if (window.innerWidth < 640) editor.commands.blur();
    setPopState(null);
    setMenuState({ id, anchor });
    onPopupChange(true);
  };
  const closeMenu = () => {
    setMenuState(null);
    onPopupChange(false);
  };
  const togglePop = (id: PopId, anchor: HTMLElement) => {
    if (pop?.id === id) {
      setPopState(null);
      onPopupChange(false);
      return;
    }
    setMenuState(null);
    setPopState({ id, anchor });
    onPopupChange(true);
  };
  const closePop = () => {
    setPopState(null);
    onPopupChange(false);
  };

  const c = () => editor.chain().focus();
  const indent = () =>
    editor.can().sinkListItem("taskItem") ? c().sinkListItem("taskItem").run() : c().sinkListItem("listItem").run();
  const outdent = () =>
    editor.can().liftListItem("taskItem") ? c().liftListItem("taskItem").run() : c().liftListItem("listItem").run();

  const menus: Record<MenuId, MenuEntry[]> = {
    block: [
      { label: "Text", icon: <span className="wolf-menu-glyph">¶</span>, onSelect: () => c().setParagraph().run() },
      { label: "Heading 1", icon: <span className="wolf-menu-glyph">H1</span>, onSelect: () => c().setHeading({ level: 1 }).run() },
      { label: "Heading 2", icon: <span className="wolf-menu-glyph">H2</span>, onSelect: () => c().setHeading({ level: 2 }).run() },
      { label: "Heading 3", icon: <span className="wolf-menu-glyph">H3</span>, onSelect: () => c().setHeading({ level: 3 }).run() },
      "separator",
      { label: s.quote ? "Remove quote" : "Quote", icon: <Quote />, onSelect: () => c().toggleBlockquote().run() },
      { label: s.block === "Code" ? "Remove code block" : "Code block", icon: <Code />, onSelect: () => c().toggleCodeBlock().run() },
      { label: "Callout", icon: <Info />, onSelect: () => c().setCallout("info").run() },
    ],
    align: [
      { label: "Align left", icon: <AlignLeft />, onSelect: () => c().setTextAlign("left").run() },
      { label: "Align center", icon: <AlignCenter />, onSelect: () => c().setTextAlign("center").run() },
      { label: "Align right", icon: <AlignRight />, onSelect: () => c().setTextAlign("right").run() },
      { label: "Justify", icon: <AlignJustify />, onSelect: () => c().setTextAlign("justify").run() },
    ],
    insert: [
      { label: "Image", icon: <ImagePlus />, onSelect: () => bridge.pickImage(false) },
      { label: "Camera", icon: <Camera />, hidden: !coarse, onSelect: () => bridge.pickImage(true) },
      { label: "Table (3×3)", icon: <Table />, onSelect: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { label: "Link to page", icon: <FileText />, onSelect: () => openPagePicker(editor) },
      { label: "Checklist", icon: <ListTodo />, onSelect: () => c().toggleTaskList().run() },
      { label: "Callout", icon: <Info />, onSelect: () => c().setCallout("info").run() },
      { label: "Dice roll", icon: <Dices />, onSelect: () => void insertDice(editor) },
      { label: "Divider", icon: <Minus />, onSelect: () => c().setHorizontalRule().run() },
      { label: "Today's date", icon: <Calendar />, onSelect: () => c().insertContent(todayText() + " ").run() },
    ],
    more: [
      { label: "Inline code", icon: <Code />, onSelect: () => c().toggleCode().run() },
      { label: "Subscript", icon: <Subscript />, onSelect: () => c().toggleSubscript().run() },
      { label: "Superscript", icon: <Superscript />, onSelect: () => c().toggleSuperscript().run() },
      "separator",
      { label: "Clear formatting", icon: <RemoveFormatting />, onSelect: () => c().unsetAllMarks().clearNodes().run() },
    ],
    table: [
      { label: "Add row above", icon: <Plus />, onSelect: () => c().addRowBefore().run() },
      { label: "Add row below", icon: <Plus />, onSelect: () => c().addRowAfter().run() },
      { label: "Add column left", icon: <Plus />, onSelect: () => c().addColumnBefore().run() },
      { label: "Add column right", icon: <Plus />, onSelect: () => c().addColumnAfter().run() },
      "separator",
      { label: "Delete row", icon: <Minus />, onSelect: () => c().deleteRow().run() },
      { label: "Delete column", icon: <Minus />, onSelect: () => c().deleteColumn().run() },
      "separator",
      { label: "Toggle header row", icon: <Table />, onSelect: () => c().toggleHeaderRow().run() },
      { label: "Toggle header column", icon: <Table />, onSelect: () => c().toggleHeaderColumn().run() },
      { label: "Merge / split cells", icon: <Table />, disabled: !editor.can().mergeOrSplit(), onSelect: () => c().mergeOrSplit().run() },
      "separator",
      { label: "Delete table", icon: <Trash2 />, danger: true, onSelect: () => c().deleteTable().run() },
    ],
  };

  const colorList = pop?.id === "color" ? TEXT_COLORS : HIGHLIGHT_COLORS;
  const activeColor = pop?.id === "color" ? s.color : s.highlight;

  return (
    <div
      className={clsx("wolf-toolbar", isPhone ? "is-phone" : "is-desktop")}
      role="toolbar"
      aria-label="Formatting"
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
      }}
    >
      <div className="wolf-toolbar-scroll">
        {s.table && (
          <>
            <Btn label="Table options" active onClick={(e) => openMenu("table", e.currentTarget)} className="wolf-tb-wide">
              <Table size={18} />
              <span className="wolf-tb-label">Table</span>
              <ChevronDown size={14} />
            </Btn>
            <Sep />
          </>
        )}
        <Btn icon={Undo2} label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={() => c().undo().run()} />
        <Btn icon={Redo2} label="Redo (Ctrl+Shift+Z)" disabled={!s.canRedo} onClick={() => c().redo().run()} />
        <Sep />
        <Btn label="Text style" onClick={(e) => openMenu("block", e.currentTarget)} className="wolf-tb-wide">
          <span className="wolf-tb-label">{s.block}</span>
          <ChevronDown size={14} />
        </Btn>
        <Sep />
        <Btn icon={Bold} label="Bold (Ctrl+B)" active={s.bold} onClick={() => c().toggleBold().run()} />
        <Btn icon={Italic} label="Italic (Ctrl+I)" active={s.italic} onClick={() => c().toggleItalic().run()} />
        <Btn icon={Underline} label="Underline (Ctrl+U)" active={s.underline} onClick={() => c().toggleUnderline().run()} />
        <Btn icon={Strikethrough} label="Strikethrough" active={s.strike} onClick={() => c().toggleStrike().run()} />
        <Btn label="Text color" active={pop?.id === "color"} onClick={(e) => togglePop("color", e.currentTarget)}>
          <span className="wolf-tb-color">
            <Baseline size={18} />
            <span className="wolf-tb-color-bar" style={{ background: s.color ?? "currentColor" }} />
          </span>
        </Btn>
        <Btn label="Highlight" active={pop?.id === "highlight"} onClick={(e) => togglePop("highlight", e.currentTarget)}>
          <span className="wolf-tb-color">
            <Highlighter size={18} />
            <span
              className="wolf-tb-color-bar"
              style={{ background: s.highlight && s.highlight !== "yes" ? s.highlight : "transparent" }}
            />
          </span>
        </Btn>
        <Sep />
        <Btn icon={List} label="Bullet list" active={s.bullet} onClick={() => c().toggleBulletList().run()} />
        <Btn icon={ListOrdered} label="Numbered list" active={s.ordered} onClick={() => c().toggleOrderedList().run()} />
        <Btn icon={ListTodo} label="Checklist" active={s.task} onClick={() => c().toggleTaskList().run()} />
        <Btn icon={ListIndentDecrease} label="Outdent (Shift+Tab)" disabled={!s.canLift} onClick={outdent} />
        <Btn icon={ListIndentIncrease} label="Indent (Tab)" disabled={!s.canSink} onClick={indent} />
        <Sep />
        <Btn
          label="Alignment"
         
          onClick={(e) => openMenu("align", e.currentTarget)}
          icon={s.align === "center" ? AlignCenter : s.align === "right" ? AlignRight : s.align === "justify" ? AlignJustify : AlignLeft}
        />
        <Btn icon={Link} label="Link (Ctrl+K)" active={s.link} onClick={() => void editLink(editor)} />
        <Btn icon={FileText} label="Link to page ([[)" onClick={() => openPagePicker(editor)} />
        <Btn icon={ImagePlus} label="Insert image" onClick={() => bridge.pickImage(false)} />
        {coarse && <Btn icon={Camera} label="Take photo" onClick={() => bridge.pickImage(true)} />}
        {!s.table && (
          <Btn icon={Table} label="Insert table" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
        )}
        <Btn icon={Plus} label="Insert…" onClick={(e) => openMenu("insert", e.currentTarget)} />
        <Btn icon={Ellipsis} label="More formatting" onClick={(e) => openMenu("more", e.currentTarget)} />
      </div>

      {menu && <MenuPopover anchor={menu.anchor} items={menus[menu.id]} align="start" onClose={closeMenu} />}

      {pop && (
        <Floating
          anchor={() => pop.anchor.getBoundingClientRect()}
          onClose={closePop}
          ignore={[pop.anchor]}
          label={pop.id === "color" ? "Text color" : "Highlight color"}
          className="wolf-colors"
        >
          <div className="wolf-colors-head">
            <span>{pop.id === "color" ? "Text color" : "Highlight"}</span>
            {isPhone && (
              <button type="button" className="icon-btn" aria-label="Close" onClick={closePop}>
                <X size={18} />
              </button>
            )}
          </div>
          <div className="wolf-colors-grid">
            {colorList.map((col) => (
              <button
                key={col.value}
                type="button"
                title={col.name}
                aria-label={col.name}
                className={clsx("wolf-swatch", activeColor === col.value && "is-active")}
                onClick={() => {
                  if (pop.id === "color") c().setColor(col.value).run();
                  else c().setHighlight({ color: col.value }).run();
                  closePop();
                }}
              >
                {pop.id === "color" ? (
                  <span className="wolf-swatch-text" style={{ color: col.value }}>
                    A
                  </span>
                ) : (
                  <span className="wolf-swatch-fill" style={{ background: col.value }} />
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="wolf-colors-remove"
            onClick={() => {
              if (pop.id === "color") c().unsetColor().run();
              else c().unsetHighlight().run();
              closePop();
            }}
          >
            <RemoveFormatting size={16} /> Remove color
          </button>
        </Floating>
      )}
    </div>
  );
}
