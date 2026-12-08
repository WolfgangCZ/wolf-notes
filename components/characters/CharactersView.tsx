"use client";

import { Heart, Link2, Loader2, Plus, Shield, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { useCampaigns } from "@/lib/campaign";
import { type CharacterRow, armorClass, characterSubtitle, maxHp } from "@/lib/character";
import { characterTemplates } from "@/lib/character-templates";
import { tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import { createCharacter, listCharacters } from "./api";

export default function CharactersView() {
  const router = useRouter();
  const campaigns = useCampaigns();
  const [rows, setRows] = useState<CharacterRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listCharacters()
      .then((r) => alive && setRows(r))
      .catch((e: Error) => {
        if (!alive) return;
        setError(e.message);
        setRows([]);
      });
    return () => {
      alive = false;
    };
  }, []);

  const [creating, setCreating] = useState(false);
  const create = () => setCreating(true);

  const groups = new Map<string, CharacterRow[]>();
  for (const r of rows ?? []) {
    const key = r.notebook_id && campaigns.some((c) => c.id === r.notebook_id) ? r.notebook_id : "";
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const order = [...campaigns.map((c) => c.id).filter((id) => groups.has(id)), ...(groups.has("") ? [""] : [])];

  return (
    <div className="mx-auto w-full max-w-4xl px-3 py-4 sm:px-4">
      <div className="mb-4 flex items-center gap-2">
        <h1 className="hidden flex-1 text-xl font-bold lg:block">{tr("Character sheets", "Deníky postav")}</h1>
        <p className="flex-1 text-sm text-muted lg:hidden">{tr("Player characters with shareable sheets.", "Hráčské postavy se sdílitelným deníkem.")}</p>
        <button className="btn-primary h-10" onClick={create}>
          <Plus size={16} /> {tr("New character", "Nová postava")}
        </button>
      </div>
      {error && <p className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
      {rows === null ? (
        <div className="flex justify-center py-16 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : rows.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-8 text-center">
          <UserRound size={36} className="text-faint" />
          <p className="max-w-sm text-sm text-muted">
            {tr(
              "No characters yet. Create a sheet for each player – you can send them a link where they see and edit only their own sheet, without signing in.",
              "Zatím žádné postavy. Založte deník každému hráči – můžete mu poslat odkaz, kde uvidí a upraví jen svůj deník, bez přihlášení.",
            )}
          </p>
          <button className="btn-primary h-10" onClick={create}>
            <Plus size={16} /> {tr("New character", "Nová postava")}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          {order.map((key) => (
            <section key={key || "none"}>
              {(order.length > 1 || key) && (
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                  {key ? campaigns.find((c) => c.id === key)?.title : tr("Without a campaign", "Bez kampaně")}
                </h2>
              )}
              <ul className="grid gap-2 sm:grid-cols-2">
                {groups.get(key)!.map((r) => (
                  <li key={r.id}>
                    <Link href={href.character(r.id)} className="card flex items-center gap-3 p-3 hover:border-accent">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-lg font-bold text-accent">
                        {(r.name || "?").slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate font-semibold">{r.name || tr("Unnamed", "Bez jména")}</span>
                          {r.share_token && <Link2 size={13} className="shrink-0 text-accent" aria-label={tr("Shared", "Sdíleno")} />}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {[characterSubtitle(r.data), r.data.player].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs tabular-nums text-muted">
                        <span className="inline-flex items-center gap-1">
                          <Heart size={12} /> {r.data.hp}/{maxHp(r.data)}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Shield size={12} /> {armorClass(r.data).total}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {creating && (
        <NewCharacterDialog
          onClose={() => setCreating(false)}
          onCreated={(id) => router.push(href.character(id))}
        />
      )}
    </div>
  );
}

export function NewCharacterDialog({ onClose, onCreated, initialCampaign }: { onClose: () => void; onCreated: (id: string) => void; initialCampaign?: string }) {
  const campaigns = useCampaigns();
  const templates = characterTemplates();
  const [name, setName] = useState("");
  const [tpl, setTpl] = useState(templates[0].id);
  const [campaign, setCampaign] = useState(initialCampaign ?? (campaigns.length === 1 ? campaigns[0].id : ""));
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const t = templates.find((x) => x.id === tpl) ?? templates[0];
      const id = await createCharacter(name.trim() || tr("New character", "Nová postava"), campaign || null, t.build());
      onClose();
      onCreated(id);
    } catch (e) {
      toast(`${tr("Couldn't create", "Nelze vytvořit")}: ${(e as Error).message}`, "error");
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={tr("New character", "Nová postava")}
      footer={
        <>
          <button type="button" className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => void submit()}>
            {busy && <Loader2 size={16} className="animate-spin" />} {tr("Create", "Vytvořit")}
          </button>
        </>
      }
    >
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-muted">{tr("Name", "Jméno")}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("Character name", "Jméno postavy")} autoFocus />
        </label>
        <div role="radiogroup" aria-label={tr("Template", "Šablona")} className="space-y-1.5">
          <span className="block text-xs font-medium text-muted">{tr("Template", "Šablona")}</span>
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={tpl === t.id}
              onClick={() => setTpl(t.id)}
              className={clsx("flex w-full flex-col rounded-xl border px-3 py-2 text-left", tpl === t.id ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2")}
            >
              <span className={clsx("text-sm font-semibold", tpl === t.id && "text-accent")}>{t.label()}</span>
              <span className="text-xs text-muted">{t.description()}</span>
            </button>
          ))}
        </div>
        {campaigns.length > 0 && (
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-muted">{tr("Campaign", "Kampaň")}</span>
            <select className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)}>
              <option value="">{tr("No campaign", "Bez kampaně")}</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </form>
    </Dialog>
  );
}
