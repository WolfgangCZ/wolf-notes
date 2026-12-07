"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import clsx from "clsx";
import { ListMusic, Music, Pause, Pencil, Play, Tag } from "lucide-react";
import { useEffect } from "react";
import { pickMusic } from "@/components/music/MusicPicker";
import { toast } from "@/components/ui/toast";
import { tr } from "@/lib/i18n";
import { useMusic } from "@/lib/music/library";
import { type MusicRef, playMusicRef, prepareYouTube, resolveMusicRef, usePlayer } from "@/lib/music/player";
import { useEditorUI } from "../bridge";
import { useTap } from "../useTap";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    musicChip: {
      insertMusicChip: (ref: MusicRef) => ReturnType;
    };
  }
}

/**
 * Inline "play music" button: `{ type: "musicChip", attrs: { kind: "playlist"|"tag"|"track", ref, label } }`.
 * Tapping it plays the playlist / all tracks with the tag (shuffled) / the track; tapping again pauses.
 */
export const MusicChip = Node.create({
  name: "musicChip",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      kind: {
        default: "playlist",
        parseHTML: (el) => el.getAttribute("data-kind") || "playlist",
        renderHTML: (a) => ({ "data-kind": a.kind }),
      },
      ref: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-ref") || "",
        renderHTML: (a) => ({ "data-ref": a.ref }),
      },
      label: {
        default: "",
        parseHTML: (el) => el.getAttribute("data-label") || el.textContent || "",
        renderHTML: (a) => ({ "data-label": a.label }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "span[data-music]" }];
  },

  renderHTML({ node, HTMLAttributes }) {
    return ["span", mergeAttributes({ "data-music": "", class: "music-chip" }, HTMLAttributes), `♪ ${node.attrs.label}`];
  },

  renderText({ node }) {
    return `♪ ${node.attrs.label}`;
  },

  addCommands() {
    return {
      insertMusicChip:
        (ref) =>
        ({ commands }) =>
          commands.insertContent([
            { type: this.name, attrs: { kind: ref.kind, ref: ref.ref, label: ref.label } },
            { type: "text", text: " " },
          ]),
    };
  },

  addNodeView() {
    return ReactNodeViewRenderer(MusicChipView);
  },
});

/** Ask for a playlist / tag / track and insert a chip at the cursor. */
export async function insertMusic(editor: import("@tiptap/core").Editor) {
  const r = await pickMusic();
  if (editor.isDestroyed) return;
  if (r) editor.chain().focus().insertMusicChip(r).run();
  else editor.commands.focus();
}

function MusicChipView({ node, selected, editor, updateAttributes }: NodeViewProps) {
  const kind = String(node.attrs.kind) as MusicRef["kind"];
  const ref = String(node.attrs.ref ?? "");
  const { editable } = useEditorUI();

  // live label (renamed playlist / track) once the library is loaded
  const live = useMusic((s) =>
    kind === "playlist" ? s.playlists.find((p) => p.id === ref)?.title : kind === "track" ? s.tracks.find((t) => t.id === ref)?.title : undefined,
  );
  const label = kind === "tag" ? `#${ref}` : live || String(node.attrs.label || "") || tr("Music", "Hudba");
  const source = kind === "playlist" ? ref : `${kind}:${ref}`;
  const active = usePlayer((s) => s.source === source && s.queue.length > 0);
  const playing = usePlayer((s) => s.source === source && s.playing);

  // load the library early so the first tap starts sound right away (mobile autoplay rules)
  useEffect(() => {
    void useMusic
      .getState()
      .load()
      .then(() => {
        const res = resolveMusicRef({ kind, ref });
        if (res?.ids.some((id) => useMusic.getState().tracks.find((t) => t.id === id)?.kind === "youtube")) prepareYouTube();
      });
  }, [kind, ref]);

  const play = async () => {
    const ok = await playMusicRef({ kind, ref });
    if (!ok)
      toast(
        tr(`“${label}” has no tracks (deleted or empty).`, `„${label}“ nemá žádné skladby (smazáno nebo prázdné).`),
        "error",
      );
  };
  const tap = useTap(() => void play());

  const edit = async () => {
    const r = await pickMusic();
    if (r) updateAttributes({ kind: r.kind, ref: r.ref, label: r.label });
    editor.commands.focus();
  };

  const Icon = kind === "tag" ? Tag : kind === "playlist" ? ListMusic : Music;
  return (
    <NodeViewWrapper as="span" className="dice-wrap">
      <span
        role="button"
        contentEditable={false}
        suppressContentEditableWarning
        className={clsx("music-chip", active && "is-active", selected && "is-selected")}
        title={playing ? tr("Pause", "Pozastavit") : `${tr("Play", "Přehrát")} ${label}`}
        onPointerDown={tap.onPointerDown}
        onClick={tap.onClick}
        onDoubleClick={(e) => {
          if (!editable) return;
          e.preventDefault();
          void edit();
        }}
      >
        {playing ? <Pause size={13} /> : <Play size={13} />}
        <Icon size={13} className="opacity-70" />
        <span>{label}</span>
      </span>
      {selected && editable && (
        <button
          type="button"
          contentEditable={false}
          className="dice-edit"
          title={tr("Change music", "Změnit hudbu")}
          aria-label={tr("Change music", "Změnit hudbu")}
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
