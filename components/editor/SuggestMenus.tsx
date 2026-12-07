"use client";

import clsx from "clsx";
import { FilePlus, FileText } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTree } from "@/lib/store";
import { tr } from "@/lib/i18n";
import { type EditorBridge, type SuggestKind, type SuggestState, useStore } from "./bridge";
import type { PagePickItem, SlashItem } from "./commands";
import { Floating } from "./Floating";

function SuggestList<I>({
  bridge,
  kind,
  label,
  renderItem,
  empty,
  hideWhenEmpty,
}: {
  bridge: EditorBridge;
  kind: SuggestKind;
  label: string;
  renderItem: (item: I, active: boolean) => ReactNode;
  empty?: ReactNode;
  hideWhenEmpty?: boolean;
}) {
  const st = useStore(bridge.store(kind)) as SuggestState<I> | null;
  const [index, setIndex] = useState(0);
  const [prevItems, setPrevItems] = useState<I[] | undefined>(st?.items);
  if (st?.items !== prevItems) {
    setPrevItems(st?.items);
    setIndex(0);
  }
  const listRef = useRef<HTMLDivElement>(null);
  const live = useRef({ st, index });
  useLayoutEffect(() => {
    live.current = { st, index };
  });

  useEffect(() => {
    bridge.setKeyHandler(kind, (e) => {
      const { st: s, index: i } = live.current;
      if (!s || !s.items.length) return false;
      const n = s.items.length;
      if (e.key === "ArrowDown") {
        setIndex((i + 1) % n);
        return true;
      }
      if (e.key === "ArrowUp") {
        setIndex((i - 1 + n) % n);
        return true;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        const item = s.items[Math.min(i, n - 1)];
        if (item !== undefined) s.command(item);
        return true;
      }
      return false;
    });
    return () => bridge.setKeyHandler(kind, null);
  }, [bridge, kind]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  if (!st) return null;
  if (!st.items.length && hideWhenEmpty) return null;
  return (
    <Floating anchor={() => st.rect?.() ?? null} label={label} className="wolf-suggest">
      <div ref={listRef} role="listbox" aria-label={label} className="wolf-suggest-list">
        {st.items.length === 0 && <div className="wolf-suggest-empty">{empty}</div>}
        {st.items.map((item, i) => (
          <button
            key={i}
            type="button"
            role="option"
            aria-selected={i === index}
            data-idx={i}
            className={clsx("wolf-suggest-item", i === index && "is-active")}
            onMouseMove={() => i !== index && setIndex(i)}
            onClick={() => st.command(item)}
          >
            {renderItem(item, i === index)}
          </button>
        ))}
      </div>
    </Floating>
  );
}

export function SuggestMenus({ bridge }: { bridge: EditorBridge }) {
  const loaded = useTree((s) => s.loaded);
  return (
    <>
      <SuggestList<SlashItem>
        bridge={bridge}
        kind="slash"
        label={tr("Commands", "Příkazy")}
        hideWhenEmpty
        renderItem={(it) => (
          <>
            <span className="wolf-suggest-icon">
              <it.icon size={16} />
            </span>
            <span className="wolf-suggest-text">
              <span className="wolf-suggest-title">{it.title}</span>
              {it.hint && <span className="wolf-suggest-sub">{it.hint}</span>}
            </span>
          </>
        )}
      />
      <SuggestList<PagePickItem>
        bridge={bridge}
        kind="pages"
        label={tr("Link to page", "Odkaz na stránku")}
        empty={
          loaded
            ? tr("No pages found — type a title to create one", "Žádná stránka nenalezena — napište název a vytvořte novou")
            : tr("Loading pages…", "Načítám stránky…")
        }
        renderItem={(it) =>
          it.kind === "page" ? (
            <>
              <span className="wolf-suggest-icon">
                <FileText size={16} />
              </span>
              <span className="wolf-suggest-text">
                <span className="wolf-suggest-title">{it.title}</span>
                {it.path && <span className="wolf-suggest-sub">{it.path}</span>}
              </span>
            </>
          ) : (
            <>
              <span className="wolf-suggest-icon is-accent">
                <FilePlus size={16} />
              </span>
              <span className="wolf-suggest-text">
                <span className="wolf-suggest-title">
                  {tr(`Create page “${it.title}”`, `Vytvořit stránku „${it.title}“`)}
                </span>
                <span className="wolf-suggest-sub">{tr("in this section", "v tomto oddílu")}</span>
              </span>
            </>
          )
        }
      />
    </>
  );
}
