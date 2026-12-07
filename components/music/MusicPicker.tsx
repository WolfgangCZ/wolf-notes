"use client";

import clsx from "clsx";
import { ListMusic, Loader2, MonitorPlay, Music, Search, Tag } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { create } from "zustand";
import { Dialog } from "@/components/ui/Dialog";
import { plural, tr } from "@/lib/i18n";
import { tagCounts, useMusic } from "@/lib/music/library";
import type { MusicRef } from "@/lib/music/player";
import { href } from "@/lib/nav";

/** Imperative picker used by the editor: `const ref = await pickMusic()` (null = cancelled). */
const usePicker = create<{ resolve: ((r: MusicRef | null) => void) | null; n: number }>(() => ({ resolve: null, n: 0 }));

export function pickMusic(): Promise<MusicRef | null> {
  return new Promise((resolve) => {
    usePicker.getState().resolve?.(null);
    usePicker.setState((s) => ({ resolve, n: s.n + 1 }));
  });
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function MusicPickerHost() {
  const resolve = usePicker((s) => s.resolve);
  const n = usePicker((s) => s.n);
  const { loaded, tracks, playlists } = useMusic();
  const [q, setQ] = useState("");
  const [prevN, setPrevN] = useState(n);
  if (n !== prevN) {
    setPrevN(n);
    setQ("");
  }
  useEffect(() => {
    if (resolve) void useMusic.getState().load();
  }, [resolve]);
  if (!resolve) return null;

  const done = (r: MusicRef | null) => {
    usePicker.setState({ resolve: null });
    resolve(r);
  };
  const nq = norm(q.trim());
  const match = (s: string) => !nq || norm(s).includes(nq);
  const pls = playlists.filter((p) => match(p.title));
  const tags = tagCounts(tracks).filter((t) => match(t.tag));
  const trs = [...tracks].filter((t) => match(t.title)).sort((a, b) => a.title.localeCompare(b.title));

  return (
    <Dialog open onClose={() => done(null)} title={tr("Insert music", "Vložit hudbu")}>
      {!loaded ? (
        <div className="flex justify-center py-10 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : !tracks.length ? (
        <div className="py-6 text-center text-sm text-muted">
          <p>{tr("Your music library is empty.", "Vaše hudební knihovna je prázdná.")}</p>
          <Link href={href.music()} onClick={() => done(null)} className="btn-outline mt-3 inline-flex">
            <Music size={16} /> {tr("Open music", "Otevřít hudbu")}
          </Link>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">
            {tr(
              "Adds a button to the note – tap it during the session to play.",
              "Do poznámky se vloží tlačítko – při hře na něj klepnete a začne hrát.",
            )}
          </p>
          <label className="relative mb-3 block">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <input className="input pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Search", "Hledat")} autoFocus />
          </label>
          {pls.length > 0 && (
            <Group title={tr("Playlists", "Playlisty")}>
              {pls.map((p) => (
                <Row
                  key={p.id}
                  icon={<ListMusic size={16} />}
                  label={p.title || tr("Untitled", "Bez názvu")}
                  meta={plural(p.track_ids.length, ["track", "tracks"], ["skladba", "skladby", "skladeb"])}
                  onPick={() => done({ kind: "playlist", ref: p.id, label: p.title })}
                />
              ))}
            </Group>
          )}
          {tags.length > 0 && (
            <Group title={tr("Tags (shuffled)", "Štítky (náhodně)")}>
              {tags.map(({ tag, count }) => (
                <Row
                  key={tag}
                  icon={<Tag size={16} />}
                  label={`#${tag}`}
                  meta={plural(count, ["track", "tracks"], ["skladba", "skladby", "skladeb"])}
                  onPick={() => done({ kind: "tag", ref: tag, label: `#${tag}` })}
                />
              ))}
            </Group>
          )}
          {trs.length > 0 && (
            <Group title={tr("Tracks", "Skladby")}>
              {trs.map((t) => (
                <Row
                  key={t.id}
                  icon={t.kind === "youtube" ? <MonitorPlay size={16} className="text-danger" /> : <Music size={16} />}
                  label={t.title}
                  onPick={() => done({ kind: "track", ref: t.id, label: t.title })}
                />
              ))}
            </Group>
          )}
          {!pls.length && !tags.length && !trs.length && (
            <p className="py-6 text-center text-sm text-muted">{tr("Nothing found.", "Nic nenalezeno.")}</p>
          )}
        </>
      )}
    </Dialog>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-3">
      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <ul className="flex flex-col">{children}</ul>
    </div>
  );
}

function Row({ icon, label, meta, onPick }: { icon: ReactNode; label: string; meta?: string; onPick: () => void }) {
  return (
    <li>
      <button onClick={onPick} className={clsx("flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-left hover:bg-surface-2")}>
        <span className="shrink-0 text-accent">{icon}</span>
        <span className="min-w-0 flex-1 truncate text-sm">{label}</span>
        {meta && <span className="shrink-0 text-xs text-muted">{meta}</span>}
      </button>
    </li>
  );
}
