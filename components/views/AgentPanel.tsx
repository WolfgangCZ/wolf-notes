"use client";

import clsx from "clsx";
import { BookPlus, Check, Copy, FilePlus, FolderPlus, KeyRound, LoaderCircle, Plus, RefreshCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { confirmAction, Dialog } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import {
  type AgentActivity,
  type AgentScope,
  type AgentToken,
  agentConnection,
  clearAgentActivity,
  createAgentToken,
  listAgentActivity,
  listAgentTokens,
  revokeAgentToken,
} from "@/lib/agent";
import { tr } from "@/lib/i18n";
import { href } from "@/lib/nav";
import { useTree } from "@/lib/store";
import { relTime } from "./view-utils";

const scopeLabel = (s: AgentScope) => (s === "read" ? tr("Read notes", "Číst poznámky") : tr("Add notes", "Přidávat poznámky"));

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(tr("Copied", "Zkopírováno"), "success", 1500);
  } catch {
    toast(tr("Couldn't copy – select the text and copy it by hand.", "Nepodařilo se zkopírovat – označte text a zkopírujte ho ručně."), "error");
  }
}

/** Settings → Personal agent: tokens for a program on the user's PC + what that program added. */
export default function AgentPanel() {
  const [tokens, setTokens] = useState<AgentToken[] | null>(null);
  const [activity, setActivity] = useState<AgentActivity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [shownToken, setShownToken] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [t, a] = await Promise.all([listAgentTokens(), listAgentActivity()]);
      setTokens(t);
      setActivity(a);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
      setTokens((prev) => prev ?? []);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    void load();
  }, [load]);

  const revoke = async (t: AgentToken) => {
    const ok = await confirmAction(tr(`Revoke “${t.name}”?`, `Zrušit „${t.name}“?`), {
      message: tr(
        "The program using this token loses access immediately. Notes it added stay.",
        "Program s tímto tokenem okamžitě ztratí přístup. Poznámky, které přidal, zůstanou.",
      ),
      okLabel: tr("Revoke", "Zrušit token"),
      danger: true,
    });
    if (!ok) return;
    try {
      await revokeAgentToken(t.id);
      setTokens((prev) => prev?.filter((x) => x.id !== t.id) ?? null);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  const refresh = async () => {
    await Promise.all([load(), useTree.getState().loadTree()]);
  };

  const clear = async () => {
    if (!(await confirmAction(tr("Clear the activity log?", "Vymazat záznam činnosti?"), { okLabel: tr("Clear", "Vymazat"), danger: true }))) return;
    try {
      await clearAgentActivity();
      setActivity([]);
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div>
      <p className="text-sm text-muted">
        {tr(
          "A token lets a program on your own computer (e.g. a voice assistant) read your notes and add new notebooks, sections and pages. It can never change or delete anything, and every addition is listed below.",
          "Token umožní programu na vašem počítači (např. hlasovému asistentovi) číst poznámky a přidávat nové sešity, oddíly a stránky. Nikdy nemůže nic změnit ani smazat a každé přidání se zapíše níže.",
        )}
      </p>

      {/* tokens */}
      <div className="mt-3 flex flex-col gap-2">
        {tokens === null ? (
          <LoaderCircle size={18} className="animate-spin text-muted" />
        ) : tokens.length === 0 ? (
          <p className="text-sm text-faint">{tr("No tokens yet.", "Zatím žádné tokeny.")}</p>
        ) : (
          tokens.map((t) => (
            <div key={t.id} className="flex items-center gap-3 rounded-lg bg-surface-2 py-2 pl-3 pr-1">
              <KeyRound size={16} className="shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-fg">{t.name || tr("Unnamed", "Bez názvu")}</p>
                <p className="text-xs text-muted">
                  {t.scopes.map(scopeLabel).join(" · ")} ·{" "}
                  {t.last_used_at ? tr(`used ${relTime(t.last_used_at)}`, `použit ${relTime(t.last_used_at)}`) : tr("never used", "zatím nepoužit")}
                </p>
              </div>
              <button className="icon-btn size-9 shrink-0" onClick={() => revoke(t)} aria-label={tr("Revoke token", "Zrušit token")}>
                <Trash2 size={16} />
              </button>
            </div>
          ))
        )}
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      <button className="btn-outline mt-3" onClick={() => setCreating(true)}>
        <Plus size={16} /> {tr("New token", "Nový token")}
      </button>

      {/* activity */}
      <div className="mt-5 border-t border-line pt-4">
        <div className="mb-2 flex items-center gap-1">
          <p className="flex-1 text-sm font-medium text-fg">{tr("Added by the agent", "Přidal agent")}</p>
          <button className="icon-btn size-9" onClick={refresh} aria-label={tr("Refresh", "Obnovit")}>
            <RefreshCw size={16} />
          </button>
          {activity.length > 0 && (
            <button className="icon-btn size-9" onClick={clear} aria-label={tr("Clear the activity log", "Vymazat záznam činnosti")}>
              <Trash2 size={16} />
            </button>
          )}
        </div>
        {activity.length === 0 ? (
          <p className="text-sm text-faint">{tr("Nothing yet.", "Zatím nic.")}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {activity.map((a) => (
              <ActivityRow key={a.id} a={a} />
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted">{tr("Kept for 90 days.", "Uchovává se 90 dní.")}</p>
      </div>

      <NewTokenDialog
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(tok) => {
          setCreating(false);
          setShownToken(tok);
          void load();
        }}
      />
      <TokenCreatedDialog token={shownToken} onClose={() => setShownToken(null)} />
    </div>
  );
}

function ActivityRow({ a }: { a: AgentActivity }) {
  const icon =
    a.action === "create_notebook" ? <BookPlus size={15} /> : a.action === "create_section" ? <FolderPlus size={15} /> : <FilePlus size={15} />;
  const target =
    a.action === "create_page" && a.page_id
      ? href.page(a.page_id)
      : a.action === "create_section" && a.section_id
        ? href.section(a.section_id)
        : a.action === "create_notebook" && a.notebook_id
          ? href.notebook(a.notebook_id)
          : null;
  const title = a.title || tr("Untitled", "Bez názvu");
  return (
    <li className="flex gap-2.5 rounded-lg px-2 py-1.5">
      <span className="mt-0.5 shrink-0 text-accent">{icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex items-baseline gap-2">
          {target ? (
            <Link href={target} className="min-w-0 truncate font-medium text-fg hover:underline">
              {title}
            </Link>
          ) : (
            <span className="min-w-0 truncate font-medium text-muted line-through">{title}</span>
          )}
          <span className="ml-auto shrink-0 text-xs text-faint">{relTime(a.created_at)}</span>
        </div>
        {a.detail && <p className="line-clamp-2 whitespace-pre-line text-xs text-muted">{a.detail}</p>}
      </div>
    </li>
  );
}

function NewTokenDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (token: string) => void }) {
  const [name, setName] = useState(() => tr("PC agent", "Agent na PC"));
  const [scopes, setScopes] = useState<AgentScope[]>(["read", "write"]);
  const [busy, setBusy] = useState(false);

  const toggle = (s: AgentScope) => setScopes((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const create = async () => {
    setBusy(true);
    try {
      onCreated(await createAgentToken(name.trim() || tr("PC agent", "Agent na PC"), scopes));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tr("New agent token", "Nový token pro agenta")}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>
            {tr("Cancel", "Zrušit")}
          </button>
          <button className="btn-primary" onClick={create} disabled={busy || scopes.length === 0}>
            {busy && <LoaderCircle size={16} className="animate-spin" />}
            {tr("Create", "Vytvořit")}
          </button>
        </>
      }
    >
      <label className="mb-1 block text-sm font-medium text-fg" htmlFor="agent-token-name">
        {tr("Name", "Název")}
      </label>
      <input id="agent-token-name" className="input" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
      <p className="mb-1 mt-4 text-sm font-medium text-fg">{tr("Allowed", "Povoleno")}</p>
      <div className="flex flex-col gap-2">
        {(["read", "write"] as AgentScope[]).map((s) => (
          <button
            key={s}
            type="button"
            role="checkbox"
            aria-checked={scopes.includes(s)}
            onClick={() => toggle(s)}
            className={clsx(
              "flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors",
              scopes.includes(s) ? "border-accent bg-accent-soft" : "border-line hover:bg-surface-2",
            )}
          >
            <span
              className={clsx(
                "flex size-5 shrink-0 items-center justify-center rounded border",
                scopes.includes(s) ? "border-accent bg-accent text-accent-fg" : "border-line",
              )}
            >
              {scopes.includes(s) && <Check size={14} />}
            </span>
            <span className="min-w-0">
              <span className="block font-medium text-fg">{scopeLabel(s)}</span>
              <span className="block text-xs text-muted">
                {s === "read"
                  ? tr("Notebook tree, search, page text.", "Strom sešitů, hledání, text stránek.")
                  : tr("New notebooks, sections and pages. Never edits or deletes.", "Nové sešity, oddíly a stránky. Nikdy nic neupraví ani nesmaže.")}
              </span>
            </span>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

function TokenCreatedDialog({ token, onClose }: { token: string | null; onClose: () => void }) {
  const conn = agentConnection();
  const example = token
    ? `curl -X POST "${conn.url}/rest/v1/rpc/agent_whoami" \\\n  -H "apikey: ${conn.anonKey}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"p_token":"${token}"}'`
    : "";
  return (
    <Dialog
      open={!!token}
      onClose={onClose}
      wide
      title={tr("Token created", "Token vytvořen")}
      footer={
        <button className="btn-primary" onClick={onClose}>
          {tr("Done", "Hotovo")}
        </button>
      }
    >
      <p className="rounded-lg bg-accent-soft px-3 py-2 text-sm text-fg">
        {tr(
          "Copy the token now – it is shown only once. Put it into the agent's config on your computer; never into a shared file or repository.",
          "Zkopírujte si token hned – zobrazí se jen jednou. Vložte ho do konfigurace agenta na svém počítači, nikdy do sdíleného souboru nebo repozitáře.",
        )}
      </p>
      <CopyField label={tr("Token", "Token")} value={token ?? ""} />
      <CopyField label={tr("Server URL", "Adresa serveru")} value={conn.url} />
      <CopyField label={tr("Public API key (anon)", "Veřejný API klíč (anon)")} value={conn.anonKey} />
      <p className="mb-1 mt-4 text-sm font-medium text-fg">{tr("Test it", "Vyzkoušení")}</p>
      <div className="relative">
        <pre className="overflow-x-auto rounded-lg bg-surface-2 p-3 pr-12 text-xs text-fg">{example}</pre>
        <button className="icon-btn absolute right-1 top-1 size-9" onClick={() => copy(example)} aria-label={tr("Copy", "Kopírovat")}>
          <Copy size={15} />
        </button>
      </div>
    </Dialog>
  );
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="mt-3">
      <p className="mb-1 text-xs text-muted">{label}</p>
      <div className="flex gap-1">
        <input className="input min-w-0 flex-1 font-mono text-xs" readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button className="icon-btn size-10 shrink-0" onClick={() => copy(value)} aria-label={tr(`Copy ${label}`, `Kopírovat: ${label}`)}>
          <Copy size={16} />
        </button>
      </div>
    </div>
  );
}
