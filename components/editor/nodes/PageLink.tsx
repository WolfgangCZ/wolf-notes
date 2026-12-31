"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { FileText, Loader } from "lucide-react";
import { href } from "@/lib/nav";
import { tr } from "@/lib/i18n";
import { pageTitle, useTree } from "@/lib/store";
import { useBridge } from "../bridge";
import { useTap } from "../useTap";

/** Temporary pageId used while a page is being created from the picker. Never saved. */
export const PENDING_PREFIX = "pending:";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    pageLink: {
      /** Insert a cross reference to a page. */
      insertPageLink: (attrs: { pageId: string; label: string }) => ReturnType;
    };
  }
}

/**
 * Cross reference to another page: inline atom `{ type: "pageLink", attrs: { pageId, label } }`.
 * `label` is the title at insert time (fallback); the view shows the current title – unless `text` is set:
 * then the link reads as that word inside the sentence ("zařve osel" → page "Osel Barnabáš"), without the icon.
 */
export const PageLink = Node.create({
  name: "pageLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  draggable: false,

  addAttributes() {
    return {
      pageId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-page-id"),
        renderHTML: (a) => ({ "data-page-id": a.pageId }),
      },
      label: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-label") ?? el.textContent ?? "",
        renderHTML: (a) => ({ "data-label": a.label }),
      },
      text: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-text") || null,
        renderHTML: (a) => (a.text ? { "data-text": a.text } : {}),
      },
    };
  },

  parseHTML() {
    return [{ tag: "a[data-page-link]" }, { tag: "span[data-page-link]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return [
      "a",
      mergeAttributes({ "data-page-link": "", href: href.page(String(node.attrs.pageId ?? "")), class: "page-link" }, HTMLAttributes),
      String(node.attrs.text || node.attrs.label || tr("Untitled", "Bez názvu")),
    ];
  },

  renderText({ node }) {
    return String(node.attrs.text || node.attrs.label || tr("Untitled", "Bez názvu"));
  },

  addCommands() {
    return {
      insertPageLink:
        (attrs) =>
        ({ commands }) =>
          commands.insertContent([
            { type: this.name, attrs },
            { type: "text", text: " " },
          ]),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(PageLinkView);
  },
});

function PageLinkView({ node, selected }: NodeViewProps) {
  const pageId = String(node.attrs.pageId ?? "");
  const label = String(node.attrs.label ?? "");
  const page = useTree((s) => (pageId ? s.pages.find((p) => p.id === pageId) : undefined));
  const loaded = useTree((s) => s.loaded);
  const bridge = useBridge();
  const pending = pageId.startsWith(PENDING_PREFIX);
  const missing = !pending && (!pageId || (loaded && !page));
  const title = page ? pageTitle(page) : label || tr("Untitled", "Bez názvu");
  const text = node.attrs.text ? String(node.attrs.text) : "";
  const url = href.page(pageId);
  const tap = useTap((m) => {
    if (m.ctrlKey || m.metaKey || m.shiftKey) {
      window.open(url, "_blank", "noopener");
      return;
    }
    if (bridge) bridge.navigate(url);
    else window.location.href = url;
  }, !missing && !pending);

  return (
    <NodeViewWrapper as="span" className="page-link-wrap">
      <a
        href={missing || pending ? undefined : url}
        draggable={false}
        contentEditable={false}
        suppressContentEditableWarning
        className={clsx("page-link", missing && "is-missing", pending && "is-pending", selected && "is-selected")}
        title={missing ? tr("This page no longer exists", "Tato stránka už neexistuje") : title}
        onPointerDown={tap.onPointerDown}
        onClick={tap.onClick}
        onAuxClick={(e) => {
          if (e.button === 1 && !missing && !pending) {
            e.preventDefault();
            window.open(url, "_blank", "noopener");
          }
        }}
      >
        {pending ? <Loader size={13} className="animate-spin" /> : !text && <FileText size={13} />}
        <span className="page-link-text">{text || title}</span>
        {missing && <span className="page-link-missing">{tr("missing page", "chybějící stránka")}</span>}
      </a>
    </NodeViewWrapper>
  );
}
