"use client";

import clsx from "clsx";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  CircleAlert,
  HardDrive,
  HardDriveDownload,
  ListMusic,
  ListPlus,
  Loader2,
  MonitorPlay,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Tag,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Dialog, confirmAction, promptText } from "@/components/ui/Dialog";
import { Menu, type MenuEntry } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { ViewContainer, ViewHeader } from "@/components/views/view-utils";
import { locale, plural, tr } from "@/lib/i18n";
import {
  AUDIO_ACCEPT,
  FORMAT_LIST,
  canPlay,
  fmtBytes,
  fmtDuration,
  suggestedTags,
  tagCounts,
  useMusic,
} from "@/lib/music/library";
import { prepareYouTube, useCurrentTrack, usePlayer, usePlayerTime } from "@/lib/music/player";
import { useAccount } from "@/lib/supabase";
import type { Playlist, Track } from "@/lib/types";

const ALL = "all";
const err = (e: unknown) => toast((e as Error).message || String(e), "error");

export default function MusicView() {
  const { loaded, error, tracks, playlists, uploads, cached } = useMusic();
  const guest = useAccount((s) => s.guest);
  const [tab, setTab] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [adding, setAdding] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [selTags, setSelTags] = useState<string[]>([]);
  const [ytOpen, setYtOpen] = useState(false);
  const [tagEdit, setTagEdit] = useState<Track | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void useMusic.getState().load(true);
  }, []);
  const hasYouTube = tracks.some((t) => t.kind === "youtube");
  useEffect(() => {
    if (hasYouTube) prepareYouTube();
  }, [hasYouTube]);

  const playlist = playlists.find((p) => p.id === tab);
  const activeTab = playlist ? tab : ALL;
  const byId = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks]);
  const list: Track[] = useMemo(() => {
    if (playlist) return playlist.track_ids.map((id) => byId.get(id)).filter((t): t is Track => !!t);
    return [...tracks].sort((a, b) => a.title.localeCompare(b.title, locale(), { numeric: true, sensitivity: "base" }));
  }, [playlist, tracks, byId]);
  const q = query.trim().toLowerCase();
  const listTags = useMemo(() => tagCounts(list), [list]);
  const activeTags = selTags.filter((g) => listTags.some((x) => x.tag === g));
  const shown = list.filter(
    (t) => (!q || t.title.toLowerCase().includes(q)) && activeTags.every((g) => t.tags.includes(g)),
  );
  const filtered = shown.length !== list.length;
  const totalBytes = tracks.reduce((s, t) => s + (t.size ?? 0), 0);

  const pick = () => fileRef.current?.click();
  const upload = (files: File[]) => {
    if (!files.length) return;
    if (guest) return toast(tr("Guests can’t upload music.", "Hosté nemohou nahrávat hudbu."), "error");
    useMusic
      .getState()
      .upload(files, { playlistId: playlist?.id, tags: activeTags })
      .then(() => {
        const failed = useMusic.getState().uploads.filter((u) => u.error).length;
        if (!failed) toast(tr("Upload finished", "Nahrávání dokončeno"), "success");
      })
      .catch(err);
    // warn early about formats this device can't play (other devices may still play them)
    const unplayable = files.filter((f) => !canPlay(f.type));
    if (unplayable.length)
      toast(
        tr(
          `This device may not be able to play: ${unplayable.map((f) => f.name).join(", ")}`,
          `Toto zařízení možná neumí přehrát: ${unplayable.map((f) => f.name).join(", ")}`,
        ),
        "info",
        6000,
      );
  };

  const newPlaylist = async (thenAdd?: string) => {
    const title = await promptText(tr("New playlist", "Nový playlist"), "", {
      placeholder: tr("e.g. Tavern, Combat, Forest", "např. Krčma, Boj, Les"),
      okLabel: tr("Create", "Vytvořit"),
    });
    if (!title) return;
    try {
      const pl = await useMusic.getState().createPlaylist(title);
      if (thenAdd) await useMusic.getState().setPlaylistTracks(pl.id, [thenAdd]);
      setTab(pl.id);
    } catch (e) {
      err(e);
    }
  };

  const saveOffline = async (ids: string[]) => {
    setOffline(tr("Preparing…", "Připravuji…"));
    const failed = await useMusic
      .getState()
      .saveOffline(ids, (d, n) => setOffline(tr(`Saving ${d}/${n}…`, `Ukládám ${d}/${n}…`)));
    setOffline(null);
    toast(
      failed
        ? tr(`${failed} track(s) couldn’t be saved.`, `Nepodařilo se uložit: ${failed}.`)
        : tr("Saved on this device – plays without internet.", "Uloženo v zařízení – hraje i bez internetu."),
      failed ? "error" : "success",
    );
  };

  const headerMenu: MenuEntry[] = [
    {
      label: tr("Save all on this device", "Uložit vše do zařízení"),
      icon: <HardDriveDownload size={16} />,
      onSelect: () => saveOffline(tracks.map((t) => t.id)),
      disabled: !tracks.length || !!offline,
    },
    {
      label: tr("Remove downloads from this device", "Odstranit stažené ze zařízení"),
      icon: <Trash2 size={16} />,
      onSelect: async () => {
        if (await confirmAction(tr("Remove downloaded music from this device?", "Odstranit staženou hudbu z tohoto zařízení?"), {
          message: tr(
            "Your music stays in the cloud; it will be downloaded again when played.",
            "Hudba zůstane v cloudu; při přehrání se znovu stáhne.",
          ),
          okLabel: tr("Remove", "Odstranit"),
        }))
          await useMusic.getState().clearOffline();
      },
      disabled: !cached.size,
    },
  ];

  return (
    <div
      className="relative min-h-full"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        upload([...e.dataTransfer.files]);
      }}
    >
      <ViewContainer>
        <ViewHeader
          title={tr("Music", "Hudba")}
          icon={<Music size={22} />}
          subtitle={
            loaded && tracks.length
              ? `${plural(tracks.length, ["track", "tracks"], ["skladba", "skladby", "skladeb"])} · ${fmtBytes(totalBytes)}${
                  offline ? ` · ${offline}` : ""
                }`
              : tr("Upload your own music and ambience and play it while you play.", "Nahrajte vlastní hudbu a zvuky a pouštějte si je při hře.")
          }
          actions={
            <>
              {!guest && (
                <button className="btn-primary" onClick={pick}>
                  <Upload size={16} /> {tr("Upload", "Nahrát")}
                </button>
              )}
              <button className={guest ? "btn-primary" : "btn-outline"} onClick={() => setYtOpen(true)}>
                <MonitorPlay size={16} /> YouTube
              </button>
              <Menu items={headerMenu} />
            </>
          }
        />
        <input
          ref={fileRef}
          type="file"
          accept={AUDIO_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            upload([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />

        {guest && (
          <p className="mb-4 rounded-lg bg-accent-soft px-3 py-2 text-sm text-fg">
            {tr(
              "Uploading files is available to the owner’s account only – you can add YouTube links.",
              "Nahrávání souborů je dostupné jen pro účet vlastníka – můžete ale přidávat odkazy z YouTube.",
            )}
          </p>
        )}

        <NowPlaying />

        {uploads.length > 0 && (
          <ul className="mb-4 flex flex-col gap-1.5">
            {uploads.map((u) => (
              <li key={u.id} className="card flex items-center gap-3 px-3 py-2 text-sm">
                {u.error ? <CircleAlert size={16} className="shrink-0 text-danger" /> : <Loader2 size={16} className="shrink-0 animate-spin text-accent" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{u.name}</p>
                  {u.error ? (
                    <p className="text-xs text-danger">{u.error}</p>
                  ) : (
                    <div className="mt-1 h-1 overflow-hidden rounded bg-surface-2">
                      <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(u.progress * 100)}%` }} />
                    </div>
                  )}
                </div>
                {u.error && (
                  <button className="icon-btn size-9" onClick={() => useMusic.getState().dismissUpload(u.id)} aria-label={tr("Dismiss", "Zavřít")}>
                    <X size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {!loaded ? (
          <div className="flex justify-center py-16 text-muted">
            {error ? (
              <div className="text-center">
                <p className="text-danger">{error}</p>
                <button className="btn-outline mt-3" onClick={() => useMusic.getState().load(true)}>
                  {tr("Try again", "Zkusit znovu")}
                </button>
              </div>
            ) : (
              <Loader2 className="animate-spin" />
            )}
          </div>
        ) : (
          <>
            {/* tabs: all tracks + playlists */}
            <div className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
              <TabChip active={activeTab === ALL} onClick={() => setTab(ALL)} icon={<Music size={14} />}>
                {tr("All tracks", "Všechny skladby")}
              </TabChip>
              {playlists.map((p) => (
                <TabChip key={p.id} active={activeTab === p.id} onClick={() => setTab(p.id)} icon={<ListMusic size={14} />}>
                  {p.title || tr("Untitled", "Bez názvu")}
                </TabChip>
              ))}
              <TabChip onClick={() => newPlaylist()} icon={<Plus size={14} />} dashed>
                {tr("Playlist", "Playlist")}
              </TabChip>
            </div>

            {/* tag filter */}
            {listTags.length > 0 && (
              <div className="-mx-4 mb-3 flex gap-1.5 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0" aria-label={tr("Filter by tag", "Filtrovat podle štítku")}>
                {listTags.map(({ tag, count }) => {
                  const on = activeTags.includes(tag);
                  return (
                    <button
                      key={tag}
                      aria-pressed={on}
                      onClick={() => setSelTags((s) => (on ? s.filter((x) => x !== tag) : [...s, tag]))}
                      className={clsx(
                        "flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-sm",
                        on ? "bg-accent text-white" : "bg-surface-2 text-fg hover:bg-accent-soft",
                      )}
                    >
                      #{tag}
                      <span className={clsx("text-xs", on ? "text-white/80" : "text-faint")}>{count}</span>
                    </button>
                  );
                })}
                {activeTags.length > 0 && (
                  <button className="flex h-9 shrink-0 items-center gap-1 rounded-lg px-2.5 text-sm text-muted hover:text-fg" onClick={() => setSelTags([])}>
                    <X size={14} /> {tr("Clear", "Zrušit")}
                  </button>
                )}
              </div>
            )}

            {/* list toolbar */}
            {(list.length > 0 || playlist) && (
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <button className="btn-outline" disabled={!shown.length} onClick={() => playList(shown, 0, activeTab, false)}>
                  <Play size={16} /> {filtered ? tr(`Play ${shown.length}`, `Přehrát ${shown.length}`) : tr("Play", "Přehrát")}
                </button>
                <button className="btn-ghost" disabled={shown.length < 2} onClick={() => playList(shown, 0, activeTab, true)}>
                  <Shuffle size={16} /> {tr("Shuffle", "Náhodně")}
                </button>
                {playlist && (
                  <button className="btn-ghost" disabled={!tracks.length} onClick={() => setAdding(true)}>
                    <ListPlus size={16} /> {tr("Add tracks", "Přidat skladby")}
                  </button>
                )}
                <div className="flex-1" />
                {playlist && <PlaylistMenu playlist={playlist} onDeleted={() => setTab(ALL)} onSaveOffline={() => saveOffline(playlist.track_ids)} />}
              </div>
            )}

            {list.length > 8 && (
              <label className="relative mb-3 block">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  className="input pl-9"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tr("Filter tracks", "Filtrovat skladby")}
                />
              </label>
            )}

            {!tracks.length ? (
              <EmptyLibrary guest={guest} onPick={pick} onYouTube={() => setYtOpen(true)} />
            ) : !list.length ? (
              <div className="card flex flex-col items-center gap-3 p-8 text-center text-sm text-muted">
                <ListMusic size={28} className="text-faint" />
                {tr("This playlist is empty.", "Tento playlist je prázdný.")}
                <button className="btn-outline" onClick={() => setAdding(true)}>
                  <ListPlus size={16} /> {tr("Add tracks", "Přidat skladby")}
                </button>
              </div>
            ) : (
              <ul className="card divide-y divide-line overflow-hidden">
                {shown.map((t, i) => (
                  <TrackRow
                    key={t.id}
                    track={t}
                    index={i}
                    number={list.indexOf(t) + 1}
                    list={shown}
                    tab={activeTab}
                    playlist={playlist}
                    playlists={playlists}
                    cached={!!t.path && cached.has(t.path)}
                    onNewPlaylist={() => newPlaylist(t.id)}
                    onEditTags={() => setTagEdit(t)}
                    onTag={(g) => setSelTags((s) => (s.includes(g) ? s : [...s, g]))}
                  />
                ))}
                {!shown.length && (
                  <li className="p-6 text-center text-sm text-muted">{tr("No tracks match the filter.", "Filtru neodpovídá žádná skladba.")}</li>
                )}
              </ul>
            )}

            {tracks.length > 0 && (
              <p className="mt-4 text-xs text-faint">
                {tr(
                  `Formats: ${FORMAT_LIST} · max 50 MB per file. Played tracks are kept on this device, so they download only once.`,
                  `Formáty: ${FORMAT_LIST} · max. 50 MB na soubor. Přehrané skladby zůstávají v zařízení, takže se stahují jen jednou.`,
                )}
              </p>
            )}
          </>
        )}
      </ViewContainer>

      {dragOver && !guest && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-accent/15">
          <div className="card flex items-center gap-2 px-5 py-4 font-medium text-accent shadow-pop">
            <Upload size={18} /> {tr("Drop audio files to upload", "Pusťte zvukové soubory pro nahrání")}
          </div>
        </div>
      )}

      {playlist && <AddTracksDialog open={adding} onClose={() => setAdding(false)} playlist={playlist} tracks={tracks} />}
      <YouTubeDialog open={ytOpen} onClose={() => setYtOpen(false)} playlist={playlist} tags={activeTags} />
      <TagsDialog track={tagEdit} onClose={() => setTagEdit(null)} allTags={tagCounts(tracks).map((x) => x.tag)} />
    </div>
  );
}

function playList(list: Track[], index: number, source: string, shuffle: boolean) {
  const p = usePlayer.getState();
  if (shuffle !== p.shuffle) p.toggleShuffle();
  const start = shuffle ? Math.floor(Math.random() * list.length) : index;
  p.play(
    list.map((t) => t.id),
    start,
    source,
  );
}

function TabChip({
  active,
  dashed,
  icon,
  onClick,
  children,
}: {
  active?: boolean;
  dashed?: boolean;
  icon: ReactNode;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm",
        active ? "border-accent bg-accent-soft font-medium text-accent" : "border-line bg-surface text-fg hover:bg-surface-2",
        dashed && "border-dashed text-muted",
      )}
    >
      {icon}
      <span className="max-w-[12rem] truncate">{children}</span>
    </button>
  );
}

function EmptyLibrary({ guest, onPick, onYouTube }: { guest: boolean; onPick: () => void; onYouTube: () => void }) {
  return (
    <div className="card flex flex-col items-center gap-3 border-dashed p-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-2xl bg-accent-soft text-accent">
        <AudioLines size={28} />
      </span>
      <p className="font-semibold">{tr("No music yet", "Zatím žádná hudba")}</p>
      <p className="max-w-sm text-sm text-muted">
        {tr(
          `Upload tavern songs, battle music or forest ambience (${FORMAT_LIST}, up to 50 MB each), or add YouTube links – they take no storage. Tag them (combat, tavern, forest…) to find the right mood in one tap.`,
          `Nahrajte hudbu do krčmy, k boji nebo zvuky lesa (${FORMAT_LIST}, každý soubor do 50 MB), nebo přidejte odkazy z YouTube – nezabírají žádné místo. Označte je štítky (boj, krčma, les…) a správnou náladu najdete jedním klepnutím.`,
        )}
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        {!guest && (
          <button className="btn-primary" onClick={onPick}>
            <Upload size={16} /> {tr("Upload music", "Nahrát hudbu")}
          </button>
        )}
        <button className="btn-outline" onClick={onYouTube}>
          <MonitorPlay size={16} /> {tr("Add YouTube links", "Přidat odkazy z YouTube")}
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ now playing

function NowPlaying() {
  const track = useCurrentTrack();
  const { playing, loading, error, loop, shuffle, volume, queue } = usePlayer();
  if (!track) return null;
  const p = usePlayer.getState();
  const LoopIcon = loop === "one" ? Repeat1 : Repeat;
  const loopLabel =
    loop === "all"
      ? tr("Repeat: all", "Opakovat: vše")
      : loop === "one"
        ? tr("Repeat: this track", "Opakovat: tuto skladbu")
        : tr("Repeat: off", "Opakovat: vypnuto");
  return (
    <section className="card mb-5 p-4" aria-label={tr("Now playing", "Právě hraje")}>
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
          {loading !== null ? <Loader2 size={20} className="animate-spin" /> : <AudioLines size={20} className={clsx(playing && "animate-pulse")} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{tr("Now playing", "Právě hraje")}</p>
          <p className="truncate font-semibold">{track.title || tr("Untitled", "Bez názvu")}</p>
          {track.kind === "youtube" && (
            <p className="text-xs text-muted">{tr("Playing from YouTube – see the video window", "Hraje z YouTube – viz okno s videem")}</p>
          )}
        </div>
        <button className="icon-btn size-10 text-muted" onClick={() => p.stop()} aria-label={tr("Stop and close", "Zastavit a zavřít")}>
          <X size={18} />
        </button>
      </div>

      {error ? (
        <p className="mt-3 text-sm text-danger">{error}</p>
      ) : loading !== null ? (
        <p className="mt-3 text-sm text-muted">
          {tr("Downloading to this device", "Stahuji do zařízení")} {Math.round(loading * 100)} %
        </p>
      ) : (
        <SeekBar />
      )}

      <div className="mt-2 flex items-center justify-center gap-1 sm:gap-2">
        <button
          className={clsx("icon-btn size-10", shuffle ? "text-accent" : "text-muted")}
          onClick={() => p.toggleShuffle()}
          aria-pressed={shuffle}
          aria-label={tr("Shuffle", "Náhodně")}
          title={tr("Shuffle", "Náhodně")}
        >
          <Shuffle size={18} />
        </button>
        <button className="icon-btn size-11" onClick={() => p.prev()} aria-label={tr("Previous", "Předchozí")}>
          <SkipBack size={20} />
        </button>
        <button
          className="flex size-14 items-center justify-center rounded-full bg-accent text-white shadow-pop active:scale-95"
          onClick={() => p.toggle()}
          aria-label={playing ? tr("Pause", "Pozastavit") : tr("Play", "Přehrát")}
        >
          {playing ? <Pause size={26} /> : <Play size={26} className="translate-x-px" />}
        </button>
        <button className="icon-btn size-11" onClick={() => p.next()} aria-label={tr("Next", "Další")} disabled={queue.length < 2 && loop !== "all"}>
          <SkipForward size={20} />
        </button>
        <button
          className={clsx("icon-btn size-10", loop === "off" ? "text-muted" : "text-accent")}
          onClick={() => p.cycleLoop()}
          aria-label={loopLabel}
          title={loopLabel}
        >
          <LoopIcon size={18} />
        </button>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <button
          className="icon-btn size-9 text-muted"
          onClick={() => p.setVolume(volume > 0 ? 0 : 0.8)}
          aria-label={volume > 0 ? tr("Mute", "Ztlumit") : tr("Unmute", "Zapnout zvuk")}
        >
          {volume > 0 ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => p.setVolume(Number(e.target.value))}
          className="h-9 flex-1 accent-(--color-accent)"
          aria-label={tr("Volume", "Hlasitost")}
        />
        {queue.length > 1 && <span className="shrink-0 text-xs text-muted">{plural(queue.length, ["track", "tracks"], ["skladba", "skladby", "skladeb"])}</span>}
      </div>
    </section>
  );
}

function SeekBar() {
  const [t, d] = usePlayerTime();
  return (
    <div className="mt-3">
      <input
        type="range"
        min={0}
        max={d || 1}
        step={0.25}
        value={Math.min(t, d || 1)}
        onChange={(e) => usePlayer.getState().seek(Number(e.target.value))}
        className="h-9 w-full accent-(--color-accent)"
        aria-label={tr("Position", "Pozice")}
        disabled={!d}
      />
      <div className="-mt-1 flex justify-between text-xs tabular-nums text-muted">
        <span>{fmtDuration(t)}</span>
        <span>{fmtDuration(d || null)}</span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ rows & menus

function TrackRow({
  track,
  index,
  number,
  list,
  tab,
  playlist,
  playlists,
  cached,
  onNewPlaylist,
  onEditTags,
  onTag,
}: {
  track: Track;
  /** index in `list` (what gets queued) */
  index: number;
  /** position shown to the user */
  number: number;
  list: Track[];
  tab: string;
  playlist?: Playlist;
  playlists: Playlist[];
  cached: boolean;
  onNewPlaylist: () => void;
  onEditTags: () => void;
  onTag: (tag: string) => void;
}) {
  const currentId = usePlayer((s) => s.queue[s.index]);
  const playing = usePlayer((s) => s.playing);
  const isCurrent = currentId === track.id;
  const ms = useMusic.getState();

  const move = (dir: -1 | 1) => {
    if (!playlist) return;
    const ids = [...playlist.track_ids];
    const i = ids.indexOf(track.id);
    // move past neighbours hidden by the filter
    const visible = new Set(list.map((t) => t.id));
    let j = i + dir;
    while (j >= 0 && j < ids.length && !visible.has(ids[j])) j += dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    ms.setPlaylistTracks(playlist.id, ids).catch(err);
  };

  const items: MenuEntry[] = [
    ...playlists
      .filter((p) => p.id !== playlist?.id && !p.track_ids.includes(track.id))
      .map((p) => ({
        label: tr(`Add to “${p.title}”`, `Přidat do „${p.title}“`),
        icon: <ListPlus size={16} />,
        onSelect: () =>
          ms
            .setPlaylistTracks(p.id, [...p.track_ids, track.id])
            .then(() => toast(tr(`Added to “${p.title}”`, `Přidáno do „${p.title}“`), "success"))
            .catch(err),
      })),
    { label: tr("Add to new playlist…", "Přidat do nového playlistu…"), icon: <Plus size={16} />, onSelect: onNewPlaylist },
    "separator",
    ...(playlist
      ? ([
          { label: tr("Move up", "Posunout nahoru"), icon: <ArrowUp size={16} />, onSelect: () => move(-1), disabled: index === 0 },
          { label: tr("Move down", "Posunout dolů"), icon: <ArrowDown size={16} />, onSelect: () => move(1), disabled: index === list.length - 1 },
          {
            label: tr("Remove from playlist", "Odebrat z playlistu"),
            icon: <X size={16} />,
            onSelect: () => ms.setPlaylistTracks(playlist.id, playlist.track_ids.filter((id) => id !== track.id)).catch(err),
          },
          "separator",
        ] as MenuEntry[])
      : []),
    { label: tr("Edit tags", "Upravit štítky"), icon: <Tag size={16} />, onSelect: onEditTags },
    {
      label: tr("Rename", "Přejmenovat"),
      icon: <Pencil size={16} />,
      onSelect: async () => {
        const title = await promptText(tr("Rename track", "Přejmenovat skladbu"), track.title);
        if (title && title !== track.title) ms.renameTrack(track.id, title).catch(err);
      },
    },
    {
      label: tr("Delete", "Smazat"),
      icon: <Trash2 size={16} />,
      danger: true,
      onSelect: async () => {
        if (
          await confirmAction(tr(`Delete “${track.title}”?`, `Smazat „${track.title}“?`), {
            message:
              track.kind === "youtube"
                ? tr("The link is removed from your library and all playlists.", "Odkaz se odebere z knihovny a ze všech playlistů.")
                : tr(
                    "The file is deleted from the cloud and removed from all playlists. This can’t be undone.",
                    "Soubor se smaže z cloudu a odebere ze všech playlistů. Nelze vrátit zpět.",
                  ),
            okLabel: tr("Delete", "Smazat"),
            danger: true,
          })
        ) {
          usePlayer.getState().forget(track.id);
          ms.deleteTrack(track.id).catch(err);
        }
      },
    },
  ];

  return (
    <li className={clsx("flex items-center gap-1 pr-1", isCurrent && "bg-accent-soft/60")}>
      <button
        className="flex min-h-12 min-w-0 flex-1 items-center gap-3 py-2 pl-3 text-left"
        onClick={() => {
          if (isCurrent) usePlayer.getState().toggle();
          else playList(list, index, tab, false);
        }}
      >
        <span className={clsx("flex w-6 shrink-0 justify-center text-xs tabular-nums", isCurrent ? "text-accent" : "text-faint")}>
          {isCurrent ? playing ? <AudioLines size={16} className="animate-pulse" /> : <Pause size={14} /> : number}
        </span>
        <span className="min-w-0 flex-1">
          <span className={clsx("flex items-center gap-1.5 text-sm", isCurrent ? "font-semibold text-accent" : "text-fg")}>
            {track.kind === "youtube" && (
              <MonitorPlay size={14} className="shrink-0 text-danger" aria-label="YouTube" />
            )}
            <span className="truncate">{track.title || tr("Untitled", "Bez názvu")}</span>
          </span>
          {track.tags.length > 0 && (
            <span className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
              {track.tags.map((g) => (
                <span
                  key={g}
                  role="button"
                  tabIndex={-1}
                  className="hover:text-accent"
                  onClick={(e) => {
                    e.stopPropagation();
                    onTag(g);
                  }}
                >
                  #{g}
                </span>
              ))}
            </span>
          )}
        </span>
        {cached && (
          <span title={tr("Saved on this device", "Uloženo v zařízení")} className="shrink-0 text-faint">
            <HardDrive size={13} />
          </span>
        )}
        <span className="w-12 shrink-0 text-right text-xs tabular-nums text-muted">{fmtDuration(track.duration)}</span>
      </button>
      <Menu items={items} />
    </li>
  );
}

function PlaylistMenu({ playlist, onDeleted, onSaveOffline }: { playlist: Playlist; onDeleted: () => void; onSaveOffline: () => void }) {
  const ms = useMusic.getState();
  const items: MenuEntry[] = [
    {
      label: tr("Rename playlist", "Přejmenovat playlist"),
      icon: <Pencil size={16} />,
      onSelect: async () => {
        const title = await promptText(tr("Rename playlist", "Přejmenovat playlist"), playlist.title);
        if (title && title !== playlist.title) ms.renamePlaylist(playlist.id, title).catch(err);
      },
    },
    {
      label: tr("Save on this device (offline)", "Uložit do zařízení (offline)"),
      icon: <HardDriveDownload size={16} />,
      onSelect: onSaveOffline,
      disabled: !playlist.track_ids.length,
    },
    "separator",
    {
      label: tr("Delete playlist", "Smazat playlist"),
      icon: <Trash2 size={16} />,
      danger: true,
      onSelect: async () => {
        if (
          await confirmAction(tr(`Delete playlist “${playlist.title}”?`, `Smazat playlist „${playlist.title}“?`), {
            message: tr("The tracks stay in your library.", "Skladby zůstanou ve vaší knihovně."),
            okLabel: tr("Delete", "Smazat"),
            danger: true,
          })
        ) {
          ms.deletePlaylist(playlist.id).then(onDeleted).catch(err);
        }
      },
    },
  ];
  return <Menu items={items} label={tr("Playlist actions", "Akce playlistu")} />;
}

function AddTracksDialog({ open, onClose, playlist, tracks }: { open: boolean; onClose: () => void; playlist: Playlist; tracks: Track[] }) {
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setSel(new Set());
      setQ("");
    }
  }
  const available = tracks
    .filter((t) => !playlist.track_ids.includes(t.id))
    .filter((t) => !q.trim() || t.title.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => a.title.localeCompare(b.title, locale(), { numeric: true, sensitivity: "base" }));
  const add = () => {
    const ids = tracks.filter((t) => sel.has(t.id)).map((t) => t.id);
    useMusic
      .getState()
      .setPlaylistTracks(playlist.id, [...playlist.track_ids, ...ids])
      .then(onClose)
      .catch(err);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr(`Add to “${playlist.title}”`, `Přidat do „${playlist.title}“`)}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary" disabled={!sel.size} onClick={add}>
            {sel.size ? tr(`Add ${sel.size}`, `Přidat ${sel.size}`) : tr("Add", "Přidat")}
          </button>
        </>
      }
    >
      {tracks.length > 8 && (
        <input className="input mb-3" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Filter tracks", "Filtrovat skladby")} />
      )}
      {!available.length ? (
        <p className="py-6 text-center text-sm text-muted">
          {tr("All your tracks are already in this playlist.", "Všechny vaše skladby už v tomto playlistu jsou.")}
        </p>
      ) : (
        <ul className="-mx-1 flex flex-col">
          {available.map((t) => (
            <li key={t.id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 hover:bg-surface-2">
                <input
                  type="checkbox"
                  className="size-5 accent-(--color-accent)"
                  checked={sel.has(t.id)}
                  onChange={(e) =>
                    setSel((s) => {
                      const n = new Set(s);
                      if (e.target.checked) n.add(t.id);
                      else n.delete(t.id);
                      return n;
                    })
                  }
                />
                <span className="min-w-0 flex-1 truncate text-sm">{t.title}</span>
                <span className="text-xs tabular-nums text-muted">{fmtDuration(t.duration)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

function YouTubeDialog({ open, onClose, playlist, tags }: { open: boolean; onClose: () => void; playlist?: Playlist; tags: string[] }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) setText("");
  }
  const add = async () => {
    setBusy(true);
    try {
      const { added, invalid } = await useMusic.getState().addYouTube(text, { playlistId: playlist?.id, tags });
      if (added) {
        toast(plural(added, ["video added", "videos added"], ["video přidáno", "videa přidána", "videí přidáno"]), "success");
        prepareYouTube();
      }
      if (invalid.length)
        toast(tr(`Not a YouTube link: ${invalid.join(", ")}`, `Není odkaz na YouTube: ${invalid.join(", ")}`), "error", 6000);
      if (added && !invalid.length) onClose();
    } catch (e) {
      err(e);
    } finally {
      setBusy(false);
    }
  };
  const where = [
    playlist ? tr(`playlist “${playlist.title}”`, `playlist „${playlist.title}“`) : null,
    tags.length ? tags.map((t) => "#" + t).join(" ") : null,
  ].filter(Boolean);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("Add YouTube links", "Přidat odkazy z YouTube")}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary" disabled={busy || !text.trim()} onClick={add}>
            {busy && <Loader2 size={16} className="animate-spin" />} {tr("Add", "Přidat")}
          </button>
        </>
      }
    >
      <textarea
        className="input min-h-32 py-2"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"https://www.youtube.com/watch?v=…\nhttps://youtu.be/…"}
        autoFocus
        aria-label={tr("YouTube links", "Odkazy z YouTube")}
      />
      <p className="mt-2 text-xs text-muted">
        {tr(
          "Paste one or more video links (one per line). They take no storage. The video plays in a small window – YouTube requires it to be visible – and stops when the tablet or phone screen locks.",
          "Vložte jeden nebo více odkazů na videa (každý na řádek). Nezabírají žádné místo. Video hraje v malém okně – YouTube vyžaduje, aby bylo vidět – a zastaví se, když se zamkne obrazovka tabletu nebo telefonu.",
        )}
      </p>
      {where.length > 0 && (
        <p className="mt-2 text-xs text-muted">
          {tr("Will be added to", "Přidá se do")}: <span className="font-medium text-fg">{where.join(" · ")}</span>
        </p>
      )}
    </Dialog>
  );
}

function TagsDialog({ track, onClose, allTags }: { track: Track | null; onClose: () => void; allTags: string[] }) {
  const [tags, setTags] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [prev, setPrev] = useState<Track | null>(null);
  if (track !== prev) {
    setPrev(track);
    if (track) {
      setTags(track.tags);
      setInput("");
    }
  }
  if (!track) return null;
  const options = [...new Set([...allTags, ...suggestedTags(), ...tags])];
  const toggle = (g: string) => setTags((s) => (s.includes(g) ? s.filter((x) => x !== g) : [...s, g]));
  const addInput = () => {
    const g = input.trim().replace(/^#/, "").toLowerCase();
    if (g && !tags.includes(g)) setTags((s) => [...s, g]);
    setInput("");
  };
  const save = () => {
    const pending = input.trim().replace(/^#/, "").toLowerCase();
    useMusic
      .getState()
      .setTags(track.id, pending ? [...tags, pending] : tags)
      .then(onClose)
      .catch(err);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("Tags", "Štítky")}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary" onClick={save}>
            {tr("Save", "Uložit")}
          </button>
        </>
      }
    >
      <p className="mb-3 truncate text-sm font-medium">{track.title}</p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {options.map((g) => {
          const on = tags.includes(g);
          return (
            <button
              key={g}
              aria-pressed={on}
              onClick={() => toggle(g)}
              className={clsx(
                "flex h-9 items-center rounded-lg px-2.5 text-sm",
                on ? "bg-accent text-white" : "bg-surface-2 text-fg hover:bg-accent-soft",
              )}
            >
              #{g}
            </button>
          );
        })}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          addInput();
        }}
      >
        <input
          className="input flex-1"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={tr("New tag, e.g. sea", "Nový štítek, např. moře")}
        />
        <button className="btn-outline" disabled={!input.trim()}>
          <Plus size={16} /> {tr("Add", "Přidat")}
        </button>
      </form>
    </Dialog>
  );
}
