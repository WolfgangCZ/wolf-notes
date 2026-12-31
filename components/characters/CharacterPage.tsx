"use client";

import { Copy, History, Link2, Loader2, RefreshCw, Trash2, Unlink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { copyText } from "@/components/dnd/generators/storage";
import { Dialog, confirmAction } from "@/components/ui/Dialog";
import { Menu } from "@/components/ui/Menu";
import { toast } from "@/components/ui/toast";
import { useCampaigns } from "@/lib/campaign";
import { tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import CharacterLog from "./CharacterLog";
import CharacterSheet from "./CharacterSheet";
import { SaveBadge } from "./SaveBadge";
import { getCharacter, newShareToken, patchCharacter, shareUrl, updateCharacterRow } from "./api";
import { useCharacterSync } from "./useCharacterSync";

function ShareDialog({ id, initial, onClose, onChange }: { id: string; initial: string | null; onClose: () => void; onChange: (t: string | null) => void }) {
  const [token, setToken] = useState(initial);
  const [busy, setBusy] = useState(false);
  const setTo = async (t: string | null) => {
    setBusy(true);
    try {
      await updateCharacterRow(id, { share_token: t });
      setToken(t);
      onChange(t);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const url = token ? shareUrl(token) : "";
  return (
    <Dialog open onClose={onClose} title={tr("Share with the player", "Sdílet s hráčem")}>
      <p className="text-sm text-muted">
        {tr(
          "Anyone with the link can see and edit this one sheet – nothing else, and without signing in. Send it only to the player.",
          "Kdo má odkaz, uvidí a může upravit jen tento deník – nic jiného, a bez přihlášení. Pošlete ho jen hráči.",
        )}
      </p>
      {token ? (
        <div className="mt-3 space-y-2">
          <input className="input font-mono text-xs" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label={tr("Link", "Odkaz")} />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn-primary h-11"
              onClick={async () => toast((await copyText(url)) ? tr("Link copied", "Odkaz zkopírován") : tr("Copy failed", "Kopírování se nepodařilo"), "success")}
            >
              <Copy size={16} /> {tr("Copy link", "Kopírovat odkaz")}
            </button>
            <a className="btn-outline h-11" href={url} target="_blank" rel="noreferrer">
              <Link2 size={16} /> {tr("Open", "Otevřít")}
            </a>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2">
            <button
              type="button"
              className="btn-ghost h-10 text-sm"
              disabled={busy}
              onClick={async () => {
                if (await confirmAction(tr("Create a new link?", "Vytvořit nový odkaz?"), { message: tr("The old link stops working.", "Starý odkaz přestane fungovat.") }))
                  void setTo(newShareToken());
              }}
            >
              <RefreshCw size={15} /> {tr("New link", "Nový odkaz")}
            </button>
            <button
              type="button"
              className="btn-ghost h-10 text-sm text-danger"
              disabled={busy}
              onClick={async () => {
                if (await confirmAction(tr("Stop sharing?", "Zrušit sdílení?"), { message: tr("The link stops working.", "Odkaz přestane fungovat."), danger: true }))
                  void setTo(null);
              }}
            >
              <Unlink size={15} /> {tr("Stop sharing", "Zrušit sdílení")}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn-primary mt-4 h-11 w-full" disabled={busy} onClick={() => void setTo(newShareToken())}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Link2 size={16} />} {tr("Create link", "Vytvořit odkaz")}
        </button>
      )}
    </Dialog>
  );
}

export default function CharacterPage({ id }: { id: string }) {
  const router = useRouter();
  const campaigns = useCampaigns();
  const [meta, setMeta] = useState<{ token: string | null; notebook: string | null } | null>(null);
  const [sharing, setSharing] = useState(false);
  const [logOpen, setLogOpen] = useState(false);

  const backend = useMemo(
    () => ({
      load: async () => {
        const r = await getCharacter(id);
        if (r) setMeta({ token: r.share_token, notebook: r.notebook_id });
        return r;
      },
      save: (patch: Parameters<typeof patchCharacter>[1], name?: string) => patchCharacter(id, patch, name),
    }),
    [id],
  );
  const sheet = useCharacterSync(backend);

  if (sheet.status === "loading")
    return (
      <div className="flex justify-center py-16 text-muted">
        <Loader2 className="animate-spin" />
      </div>
    );
  if (sheet.status === "notfound" || sheet.status === "loaderror" || !sheet.data)
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="font-medium">{sheet.status === "notfound" ? tr("Character not found.", "Postava nenalezena.") : tr("Couldn't load the character.", "Postavu se nepodařilo načíst.")}</p>
        {sheet.error && <p className="mt-1 text-sm text-muted">{sheet.error}</p>}
        <Link href={href.characters()} className="btn-outline mt-4">
          {tr("All characters", "Všechny postavy")}
        </Link>
      </div>
    );

  const remove = async () => {
    if (!(await confirmAction(tr(`Delete “${sheet.name}”?`, `Smazat „${sheet.name}“?`), { okLabel: tr("Delete", "Smazat"), danger: true }))) return;
    try {
      await updateCharacterRow(id, { deleted_at: new Date().toISOString(), share_token: null });
      router.push(href.characters());
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const setCampaign = async (nb: string | null) => {
    try {
      await updateCharacterRow(id, { notebook_id: nb });
      setMeta((m) => (m ? { ...m, notebook: nb } : m));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <>
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-2 px-3 pt-3 sm:px-4">
        <Link href={href.characters()} className="hidden text-sm text-muted hover:text-fg lg:inline">
          ← {tr("Characters", "Postavy")}
        </Link>
        {campaigns.length > 0 && (
          <select
            className="input h-9 w-auto max-w-[50%] py-0 text-sm"
            value={meta?.notebook ?? ""}
            onChange={(e) => void setCampaign(e.target.value || null)}
            aria-label={tr("Campaign", "Kampaň")}
          >
            <option value="">{tr("No campaign", "Bez kampaně")}</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        )}
        <span className="ml-auto" />
        <SaveBadge status={sheet.status} error={sheet.error} onRetry={() => void sheet.retry()} />
      </div>
      <CharacterSheet
        data={sheet.data}
        name={sheet.name}
        onName={sheet.setName}
        update={sheet.update}
        toolbar={
          <>
            <button type="button" className="btn-outline h-10 shrink-0" onClick={() => setSharing(true)} aria-label={tr("Share with the player", "Sdílet s hráčem")}>
              <Link2 size={16} className={meta?.token ? "text-accent" : ""} />
              <span className="hidden sm:inline">{tr("Share", "Sdílet")}</span>
            </button>
            <button type="button" className="btn-outline h-10 shrink-0" onClick={() => setLogOpen(true)} aria-label={tr("Change log", "Záznam změn")}>
              <History size={16} />
              <span className="hidden sm:inline">{tr("Log", "Záznam")}</span>
            </button>
            <Menu items={[{ label: tr("Delete character", "Smazat postavu"), icon: <Trash2 />, danger: true, onSelect: () => void remove() }]} />
          </>
        }
      />
      {logOpen && (
        <Dialog open onClose={() => setLogOpen(false)} title={tr("Change log (only you see it)", "Záznam změn (vidíte jen vy)")} wide>
          <CharacterLog ids={[id]} />
        </Dialog>
      )}
      {sharing && <ShareDialog id={id} initial={meta?.token ?? null} onClose={() => setSharing(false)} onChange={(t) => setMeta((m) => (m ? { ...m, token: t } : m))} />}
    </>
  );
}
