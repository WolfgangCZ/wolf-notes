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
  Map as MapIcon,
  MapPinned,
  Minus,
  Music,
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
import { tr } from "@/lib/i18n";
import type { EditorBridge } from "./bridge";
import { editLink, insertDice, openPagePicker, todayText } from "./commands";
import { insertGeoMap, insertImageMap } from "./nodes/MapBlock";
import { insertMusic } from "./nodes/MusicChip";
import { Floating } from "./Floating";
import { highlightColors, textColors } from "./palette";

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
      { label: tr("Text", "Text"), icon: <span className="wolf-menu-glyph">¶</span>, onSelect: () => c().setParagraph().run() },
      { label: tr("Heading 1", "Nadpis 1"), icon: <span className="wolf-menu-glyph">H1</span>, onSelect: () => c().setHeading({ level: 1 }).run() },
      { label: tr("Heading 2", "Nadpis 2"), icon: <span className="wolf-menu-glyph">H2</span>, onSelect: () => c().setHeading({ level: 2 }).run() },
      { label: tr("Heading 3", "Nadpis 3"), icon: <span className="wolf-menu-glyph">H3</span>, onSelect: () => c().setHeading({ level: 3 }).run() },
      "separator",
      { label: s.quote ? tr("Remove quote", "Zrušit citaci") : tr("Quote", "Citace"), icon: <Quote />, onSelect: () => c().toggleBlockquote().run() },
      { label: s.block === "Code" ? tr("Remove code block", "Zrušit blok kódu") : tr("Code block", "Blok kódu"), icon: <Code />, onSelect: () => c().toggleCodeBlock().run() },
      { label: tr("Callout", "Poznámkový box"), icon: <Info />, onSelect: () => c().setCallout("info").run() },
    ],
    align: [
      { label: tr("Align left", "Zarovnat doleva"), icon: <AlignLeft />, onSelect: () => c().setTextAlign("left").run() },
      { label: tr("Align center", "Zarovnat na střed"), icon: <AlignCenter />, onSelect: () => c().setTextAlign("center").run() },
      { label: tr("Align right", "Zarovnat doprava"), icon: <AlignRight />, onSelect: () => c().setTextAlign("right").run() },
      { label: tr("Justify", "Zarovnat do bloku"), icon: <AlignJustify />, onSelect: () => c().setTextAlign("justify").run() },
    ],
    insert: [
      { label: tr("Image", "Obrázek"), icon: <ImagePlus />, onSelect: () => bridge.pickImage(false) },
      { label: tr("Camera", "Fotoaparát"), icon: <Camera />, hidden: !coarse, onSelect: () => bridge.pickImage(true) },
      { label: tr("Table (3×3)", "Tabulka (3×3)"), icon: <Table />, onSelect: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
      { label: tr("Link to page", "Odkaz na stránku"), icon: <FileText />, onSelect: () => openPagePicker(editor) },
      { label: tr("Checklist", "Zaškrtávací seznam"), icon: <ListTodo />, onSelect: () => c().toggleTaskList().run() },
      { label: tr("Callout", "Poznámkový box"), icon: <Info />, onSelect: () => c().setCallout("info").run() },
      { label: tr("Dice roll", "Hod kostkou"), icon: <Dices />, onSelect: () => void insertDice(editor) },
      { label: tr("Music", "Hudba"), icon: <Music />, onSelect: () => void insertMusic(editor) },
      { label: tr("Map from a picture", "Mapa z obrázku"), icon: <MapIcon />, onSelect: () => insertImageMap(editor) },
      { label: tr("Historical map", "Historická mapa"), icon: <MapPinned />, onSelect: () => insertGeoMap(editor) },
      { label: tr("Divider", "Oddělovač"), icon: <Minus />, onSelect: () => c().setHorizontalRule().run() },
      { label: tr("Today's date", "Dnešní datum"), icon: <Calendar />, onSelect: () => c().insertContent(todayText() + " ").run() },
    ],
    more: [
      { label: tr("Inline code", "Kód v řádku"), icon: <Code />, onSelect: () => c().toggleCode().run() },
      { label: tr("Subscript", "Dolní index"), icon: <Subscript />, onSelect: () => c().toggleSubscript().run() },
      { label: tr("Superscript", "Horní index"), icon: <Superscript />, onSelect: () => c().toggleSuperscript().run() },
      "separator",
      { label: tr("Clear formatting", "Vymazat formátování"), icon: <RemoveFormatting />, onSelect: () => c().unsetAllMarks().clearNodes().run() },
    ],
    table: [
      { label: tr("Add row above", "Vložit řádek nad"), icon: <Plus />, onSelect: () => c().addRowBefore().run() },
      { label: tr("Add row below", "Vložit řádek pod"), icon: <Plus />, onSelect: () => c().addRowAfter().run() },
      { label: tr("Add column left", "Vložit sloupec vlevo"), icon: <Plus />, onSelect: () => c().addColumnBefore().run() },
      { label: tr("Add column right", "Vložit sloupec vpravo"), icon: <Plus />, onSelect: () => c().addColumnAfter().run() },
      "separator",
      { label: tr("Delete row", "Odstranit řádek"), icon: <Minus />, onSelect: () => c().deleteRow().run() },
      { label: tr("Delete column", "Odstranit sloupec"), icon: <Minus />, onSelect: () => c().deleteColumn().run() },
      "separator",
      { label: tr("Toggle header row", "Zapnout/vypnout řádek záhlaví"), icon: <Table />, onSelect: () => c().toggleHeaderRow().run() },
      { label: tr("Toggle header column", "Zapnout/vypnout sloupec záhlaví"), icon: <Table />, onSelect: () => c().toggleHeaderColumn().run() },
      { label: tr("Merge / split cells", "Sloučit / rozdělit buňky"), icon: <Table />, disabled: !editor.can().mergeOrSplit(), onSelect: () => c().mergeOrSplit().run() },
      "separator",
      { label: tr("Delete table", "Odstranit tabulku"), icon: <Trash2 />, danger: true, onSelect: () => c().deleteTable().run() },
    ],
  };

  const colorList = pop?.id === "color" ? textColors() : highlightColors();
  const activeColor = pop?.id === "color" ? s.color : s.highlight;

  return (
    <div
      className={clsx("wolf-toolbar", isPhone ? "is-phone" : "is-desktop")}
      role="toolbar"
      aria-label={tr("Formatting", "Formátování")}
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).tagName !== "INPUT") e.preventDefault();
      }}
    >
      <div className="wolf-toolbar-scroll">
        {s.table && (
          <>
            <Btn label={tr("Table options", "Možnosti tabulky")} active onClick={(e) => openMenu("table", e.currentTarget)} className="wolf-tb-wide">
              <Table size={18} />
              <span className="wolf-tb-label">{tr("Table", "Tabulka")}</span>
              <ChevronDown size={14} />
            </Btn>
            <Sep />
          </>
        )}
        <Btn icon={Undo2} label={tr("Undo (Ctrl+Z)", "Zpět (Ctrl+Z)")} disabled={!s.canUndo} onClick={() => c().undo().run()} />
        <Btn icon={Redo2} label={tr("Redo (Ctrl+Shift+Z)", "Znovu (Ctrl+Shift+Z)")} disabled={!s.canRedo} onClick={() => c().redo().run()} />
        <Sep />
        <Btn label={tr("Text style", "Styl textu")} onClick={(e) => openMenu("block", e.currentTarget)} className="wolf-tb-wide">
          <span className="wolf-tb-label">
            {s.block === "Code" ? tr("Code", "Kód") : s.block === "Text" ? tr("Text", "Text") : s.block}
          </span>
          <ChevronDown size={14} />
        </Btn>
        <Sep />
        <Btn icon={Bold} label={tr("Bold (Ctrl+B)", "Tučné (Ctrl+B)")} active={s.bold} onClick={() => c().toggleBold().run()} />
        <Btn icon={Italic} label={tr("Italic (Ctrl+I)", "Kurzíva (Ctrl+I)")} active={s.italic} onClick={() => c().toggleItalic().run()} />
        <Btn icon={Underline} label={tr("Underline (Ctrl+U)", "Podtržené (Ctrl+U)")} active={s.underline} onClick={() => c().toggleUnderline().run()} />
        <Btn icon={Strikethrough} label={tr("Strikethrough", "Přeškrtnuté")} active={s.strike} onClick={() => c().toggleStrike().run()} />
        <Btn label={tr("Text color", "Barva textu")} active={pop?.id === "color"} onClick={(e) => togglePop("color", e.currentTarget)}>
          <span className="wolf-tb-color">
            <Baseline size={18} />
            <span className="wolf-tb-color-bar" style={{ background: s.color ?? "currentColor" }} />
          </span>
        </Btn>
        <Btn label={tr("Highlight", "Zvýraznění")} active={pop?.id === "highlight"} onClick={(e) => togglePop("highlight", e.currentTarget)}>
          <span className="wolf-tb-color">
            <Highlighter size={18} />
            <span
              className="wolf-tb-color-bar"
              style={{ background: s.highlight && s.highlight !== "yes" ? s.highlight : "transparent" }}
            />
          </span>
        </Btn>
        <Sep />
        <Btn icon={List} label={tr("Bullet list", "Odrážky")} active={s.bullet} onClick={() => c().toggleBulletList().run()} />
        <Btn icon={ListOrdered} label={tr("Numbered list", "Číslovaný seznam")} active={s.ordered} onClick={() => c().toggleOrderedList().run()} />
        <Btn icon={ListTodo} label={tr("Checklist", "Zaškrtávací seznam")} active={s.task} onClick={() => c().toggleTaskList().run()} />
        <Btn icon={ListIndentDecrease} label={tr("Outdent (Shift+Tab)", "Zmenšit odsazení (Shift+Tab)")} disabled={!s.canLift} onClick={outdent} />
        <Btn icon={ListIndentIncrease} label={tr("Indent (Tab)", "Zvětšit odsazení (Tab)")} disabled={!s.canSink} onClick={indent} />
        <Sep />
        <Btn
          label={tr("Alignment", "Zarovnání")}
          onClick={(e) => openMenu("align", e.currentTarget)}
          icon={s.align === "center" ? AlignCenter : s.align === "right" ? AlignRight : s.align === "justify" ? AlignJustify : AlignLeft}
        />
        <Btn icon={Link} label={tr("Link (Ctrl+K)", "Odkaz (Ctrl+K)")} active={s.link} onClick={() => void editLink(editor)} />
        <Btn icon={FileText} label={tr("Link to page ([[)", "Odkaz na stránku ([[)")} onClick={() => openPagePicker(editor)} />
        <Btn icon={ImagePlus} label={tr("Insert image", "Vložit obrázek")} onClick={() => bridge.pickImage(false)} />
        {coarse && <Btn icon={Camera} label={tr("Take photo", "Vyfotit")} onClick={() => bridge.pickImage(true)} />}
        {!s.table && (
          <Btn icon={Table} label={tr("Insert table", "Vložit tabulku")} onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
        )}
        <Btn icon={Plus} label={tr("Insert…", "Vložit…")} onClick={(e) => openMenu("insert", e.currentTarget)} />
        <Btn icon={Ellipsis} label={tr("More formatting", "Další formátování")} onClick={(e) => openMenu("more", e.currentTarget)} />
      </div>

      {menu && <MenuPopover anchor={menu.anchor} items={menus[menu.id]} align="start" onClose={closeMenu} />}

      {pop && (
        <Floating
          anchor={() => pop.anchor.getBoundingClientRect()}
          onClose={closePop}
          ignore={[pop.anchor]}
          label={pop.id === "color" ? tr("Text color", "Barva textu") : tr("Highlight color", "Barva zvýraznění")}
          className="wolf-colors"
        >
          <div className="wolf-colors-head">
            <span>{pop.id === "color" ? tr("Text color", "Barva textu") : tr("Highlight", "Zvýraznění")}</span>
            {isPhone && (
              <button type="button" className="icon-btn" aria-label={tr("Close", "Zavřít")} onClick={closePop}>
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
            <RemoveFormatting size={16} /> {tr("Remove color", "Odebrat barvu")}
          </button>
        </Floating>
      )}
    </div>
  );
}
