"use client";

import clsx from "clsx";
import {
  Archive,
  Database,
  Download,
  ExternalLink,
  History,
  KeyRound,
  LoaderCircle,
  LogOut,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  User,
} from "lucide-react";
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { INSTALL_PROMPT_EVENT } from "@/components/PwaRegister";
import { toast } from "@/components/ui/toast";
import { useTree } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { type ThemePref, getThemePref, setThemePref, subscribeThemePref } from "@/lib/theme";
import { ViewContainer, ViewHeader, tagCounts, useLivePages } from "./view-utils";

// ------------------------------------------------------------------ external stores

function subscribeInstall(cb: () => void) {
  window.addEventListener(INSTALL_PROMPT_EVENT, cb);
  return () => window.removeEventListener(INSTALL_PROMPT_EVENT, cb);
}

function subscribeStandalone(cb: () => void) {
  const mq = window.matchMedia?.("(display-mode: standalone)");
  mq?.addEventListener?.("change", cb);
  return () => mq?.removeEventListener?.("change", cb);
}

function isStandalone() {
  return (
    !!window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

// ------------------------------------------------------------------ view

export default function SettingsView() {
  return (
    <ViewContainer>
      <ViewHeader title="Settings" icon={<Settings size={22} />} />
      <AppearanceCard />
      <ExportCard />
      <BackupsCard />
      <AccountCard />
      <InstallCard />
      <StorageCard />
    </ViewContainer>
  );
}

function Card({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="card mt-4 p-4 md:p-5">
      <h2 className="mb-3 flex items-center gap-2 font-semibold text-fg">
        <span className="text-accent">{icon}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

// ------------------------------------------------------------------ appearance

const THEMES: { value: ThemePref; label: string; icon: ReactNode }[] = [
  { value: "system", label: "System", icon: <Monitor size={16} /> },
  { value: "light", label: "Light", icon: <Sun size={16} /> },
  { value: "dark", label: "Dark", icon: <Moon size={16} /> },
];

function AppearanceCard() {
  const pref = useSyncExternalStore(subscribeThemePref, getThemePref, () => "system" as ThemePref);
  return (
    <Card icon={<Sun size={18} />} title="Appearance">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
        {THEMES.map((t) => (
          <button
            key={t.value}
            role="radio"
            aria-checked={pref === t.value}
            onClick={() => setThemePref(t.value)}
            className={clsx(
              "flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium transition-colors",
              pref === t.value ? "bg-surface text-fg shadow-pop ring-1 ring-line" : "text-muted hover:text-fg",
            )}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">“System” follows your device’s light/dark setting. Stored on this device only.</p>
    </Card>
  );
}

// ------------------------------------------------------------------ export

function ExportCard() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const doExport = async () => {
    setRunning(true);
    setProgress("Preparing export…");
    try {
      const { exportAllAsZip } = await import("@/lib/export/export-zip");
      await exportAllAsZip((msg) => setProgress(msg));
      setProgress("Export finished – check your downloads.");
      toast("Export finished", "success");
    } catch (e) {
      const msg = (e as Error).message || "Export failed";
      setProgress(`Export failed: ${msg}`);
      toast(`Export failed: ${msg}`, "error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card icon={<Download size={18} />} title="Export">
      <p className="text-sm text-muted">
        Download all notebooks, sections, pages, images and encounters as one ZIP file – a complete copy you can keep
        offline.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={doExport} disabled={running}>
          {running ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
          Export everything (ZIP)
        </button>
        {progress && (
          <span className="min-w-0 flex-1 text-sm text-muted" aria-live="polite">
            {progress}
          </span>
        )}
      </div>
    </Card>
  );
}

// ------------------------------------------------------------------ backups

const BACKUP_REPO = "https://github.com/WolfgangCZ/wolf-notes-backup";

function BackupsCard() {
  const items: { icon: ReactNode; title: string; text: ReactNode }[] = [
    {
      icon: <History size={16} />,
      title: "Page history",
      text: "A version of each page is saved about every 10 minutes while you edit. You can restore older versions from the page’s History panel.",
    },
    {
      icon: <Trash2 size={16} />,
      title: "Trash",
      text: "Deleted notebooks, sections, pages and encounters stay in the trash for 30 days before they are purged.",
    },
    {
      icon: <Archive size={16} />,
      title: "Nightly backup",
      text: (
        <>
          Every night at about 03:17 all data and images are backed up to the private GitHub repository{" "}
          <a
            href={BACKUP_REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-accent underline-offset-2 hover:underline"
          >
            wolf-notes-backup
            <ExternalLink size={12} />
          </a>
          . Days without changes are skipped.
        </>
      ),
    },
  ];
  return (
    <Card icon={<ShieldCheck size={18} />} title="Backups">
      <ul className="flex flex-col gap-3">
        {items.map((it) => (
          <li key={it.title} className="flex gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
              {it.icon}
            </span>
            <div className="min-w-0 text-sm">
              <p className="font-medium text-fg">{it.title}</p>
              <p className="text-muted">{it.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ account

function AccountCard() {
  const [email, setEmail] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!cancelled) setEmail(data.session?.user.email ?? "");
      })
      .catch(() => !cancelled && setEmail(""));
    return () => {
      cancelled = true;
    };
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (pw.length < 8) return setFormError("The password must have at least 8 characters.");
    if (pw !== pw2) return setFormError("The passwords don’t match.");
    setSaving(true);
    try {
      const { error } = await supabase().auth.updateUser({ password: pw });
      if (error) throw error;
      setPw("");
      setPw2("");
      toast("Password changed", "success");
    } catch (err) {
      setFormError((err as Error).message || "Could not change the password.");
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    setSigningOut(true);
    try {
      await supabase().auth.signOut();
    } catch {
      /* still leave */
    }
    // Full reload on purpose: drops all in-memory state of the signed-out user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    location.href = "/login";
  };

  return (
    <Card icon={<User size={18} />} title="Account">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">Signed in as</p>
          <p className="truncate font-medium text-fg">{email === null ? "…" : email || "Unknown"}</p>
        </div>
        <button className="btn-outline" onClick={signOut} disabled={signingOut}>
          {signingOut ? <LoaderCircle size={16} className="animate-spin" /> : <LogOut size={16} />}
          Sign out
        </button>
      </div>

      <form onSubmit={changePassword} noValidate className="mt-5 border-t border-line pt-4">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-fg">
          <KeyRound size={15} className="text-muted" /> Change password
        </p>
        {/* Hidden username field helps password managers associate the new password. */}
        <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            className="input"
            placeholder="New password"
            autoComplete="new-password"
            minLength={8}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            aria-label="New password"
          />
          <input
            type="password"
            className="input"
            placeholder="Confirm new password"
            autoComplete="new-password"
            minLength={8}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            aria-label="Confirm new password"
          />
        </div>
        {formError && <p className="mt-2 text-sm text-danger">{formError}</p>}
        <div className="mt-3 flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving || !pw || !pw2}>
            {saving && <LoaderCircle size={16} className="animate-spin" />}
            Update password
          </button>
          <span className="text-xs text-faint">At least 8 characters.</span>
        </div>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------------ install

function InstallCard() {
  const prompt = useSyncExternalStore(
    subscribeInstall,
    () => window.__wolfInstallPrompt ?? null,
    () => null,
  );
  const standalone = useSyncExternalStore(subscribeStandalone, isStandalone, () => false);

  const install = async () => {
    const ev = window.__wolfInstallPrompt;
    if (!ev) return;
    try {
      await ev.prompt();
      const choice = await ev.userChoice;
      if (choice.outcome === "accepted") toast("Wolf Notes installed", "success");
    } catch {
      /* prompt can only be used once */
    }
    window.__wolfInstallPrompt = null;
    window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
  };

  return (
    <Card icon={<Smartphone size={18} />} title="Install on phone">
      {standalone ? (
        <p className="text-sm text-muted">Wolf Notes is installed – you are using the app.</p>
      ) : (
        <>
          <p className="text-sm text-muted">Install Wolf Notes as an app for a full-screen experience and a home-screen icon.</p>
          {prompt && (
            <button className="btn-primary mt-3" onClick={install}>
              <Download size={16} /> Install app
            </button>
          )}
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">iPhone / iPad (Safari):</span>{" "}
              <span className="text-muted">tap Share → “Add to Home Screen”.</span>
            </li>
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">Android (Chrome):</span>{" "}
              <span className="text-muted">tap the ⋮ menu → “Install app” (or “Add to Home screen”).</span>
            </li>
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">Desktop (Chrome / Edge):</span>{" "}
              <span className="text-muted">click the install icon in the address bar.</span>
            </li>
          </ul>
        </>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ storage stats

function StorageCard() {
  const notebookIds = useTree((s) => s.notebooks);
  const notebooks = notebookIds.length;
  const sections = useTree((s) => s.sections.filter((x) => notebookIds.some((n) => n.id === x.notebook_id)).length);
  const pages = useLivePages();
  const tags = useMemo(() => tagCounts(pages).length, [pages]);
  const stats = [
    { label: "Notebooks", value: notebooks },
    { label: "Sections", value: sections },
    { label: "Pages", value: pages.length },
    { label: "Tags", value: tags },
  ];
  return (
    <Card icon={<Database size={18} />} title="Storage">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-surface-2 px-3 py-2.5">
            <p className="text-xl font-semibold tabular-nums text-fg">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">Items in the trash and page history are not counted.</p>
    </Card>
  );
}
