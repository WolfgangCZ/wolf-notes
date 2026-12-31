"use client";

import clsx from "clsx";
import {
  Archive,
  Bot,
  Database,
  Dices,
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
import { signOutAndLeave, supabase, useAccount } from "@/lib/supabase";
import { confirmAction } from "@/components/ui/Dialog";
import { type ThemePref, getThemePref, setThemePref, subscribeThemePref } from "@/lib/theme";
import { type DiceMode, getDiceMode, setDiceMode } from "@/lib/dice";
import { ViewContainer, ViewHeader, tagCounts, useLivePages } from "./view-utils";
import AgentPanel from "./AgentPanel";
import { type Lang, tr, useLang, useLangStore } from "@/lib/i18n";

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
      <ViewHeader title={tr("Settings", "Nastavení")} icon={<Settings size={22} />} />
      <AppearanceCard />
      <DiceCard />
      <ExportCard />
      <BackupsCard />
      <AgentCard />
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

const themes = (): { value: ThemePref; label: string; icon: ReactNode }[] => [
  { value: "system", label: tr("System", "Systém"), icon: <Monitor size={16} /> },
  { value: "light", label: tr("Light", "Světlý"), icon: <Sun size={16} /> },
  { value: "dark", label: tr("Dark", "Tmavý"), icon: <Moon size={16} /> },
];

/** Language names are always shown in their own language. */
const LANGS: { value: Lang; label: string }[] = [
  { value: "cs", label: "Čeština" },
  { value: "en", label: "English" },
];

function AppearanceCard() {
  const pref = useSyncExternalStore(subscribeThemePref, getThemePref, () => "system" as ThemePref);
  const lang = useLang();
  return (
    <Card icon={<Sun size={18} />} title={tr("Appearance", "Vzhled")}>
      <div role="radiogroup" aria-label={tr("Theme", "Motiv")} className="grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1">
        {themes().map((t) => (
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
      <p className="mt-2 text-xs text-muted">
        {tr(
          "“System” follows your device’s light/dark setting. Stored on this device only.",
          "„Systém“ se řídí světlým/tmavým režimem zařízení. Ukládá se jen v tomto zařízení.",
        )}
      </p>

      <p className="mb-2 mt-4 text-sm font-medium text-fg">{tr("Language", "Jazyk")}</p>
      <div role="radiogroup" aria-label={tr("Language", "Jazyk")} className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {LANGS.map((l) => (
          <button
            key={l.value}
            role="radio"
            lang={l.value}
            aria-checked={lang === l.value}
            onClick={() => useLangStore.getState().setLang(l.value)}
            className={clsx(
              "flex h-10 items-center justify-center rounded-lg text-sm font-medium transition-colors",
              lang === l.value ? "bg-surface text-fg shadow-pop ring-1 ring-line" : "text-muted hover:text-fg",
            )}
          >
            {l.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {tr("Your notes are never translated. Stored on this device only.", "Vaše poznámky se nikdy nepřekládají. Volba se ukládá jen v tomto zařízení.")}
      </p>
    </Card>
  );
}

// ------------------------------------------------------------------ dice

function DiceCard() {
  const [mode, setMode] = useState<DiceMode>(getDiceMode);
  const opts: { value: DiceMode; label: string }[] = [
    { value: "real", label: tr("Real dice", "Skutečné kostky") },
    { value: "digital", label: tr("Digital rolls", "Digitální hody") },
  ];
  return (
    <Card icon={<Dices size={18} />} title={tr("Dice", "Kostky")}>
      <div role="radiogroup" aria-label={tr("Dice", "Kostky")} className="grid grid-cols-2 gap-1 rounded-xl bg-surface-2 p-1">
        {opts.map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={mode === o.value}
            onClick={() => {
              setDiceMode(o.value);
              setMode(o.value);
            }}
            className={clsx(
              "flex h-10 items-center justify-center rounded-lg text-sm font-medium transition-colors",
              mode === o.value ? "bg-surface text-fg shadow-pop ring-1 ring-line" : "text-muted hover:text-fg",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {mode === "real"
          ? tr(
              "Tapping a roll (stats, attacks, dice in notes, initiative) shows what to roll and what to add. The dice button still rolls digitally.",
              "Klepnutí na hod (vlastnosti, útoky, kostky v poznámkách, iniciativa) jen ukáže, čím hodit a co přičíst. Tlačítko s kostkou dál hází digitálně.",
            )
          : tr("Tapping a roll rolls it in the app.", "Klepnutí na hod hodí přímo v aplikaci.")}{" "}
        {tr("Stored on this device only.", "Ukládá se jen v tomto zařízení.")}
      </p>
    </Card>
  );
}

// ------------------------------------------------------------------ export

function ExportCard() {
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);

  const doExport = async () => {
    setRunning(true);
    setProgress(tr("Preparing export…", "Připravuji export…"));
    try {
      const { exportAllAsZip } = await import("@/lib/export/export-zip");
      await exportAllAsZip((msg) => setProgress(msg));
      setProgress(tr("Export finished – check your downloads.", "Export dokončen – najdete ho ve stažených souborech."));
      toast(tr("Export finished", "Export dokončen"), "success");
    } catch (e) {
      const msg = (e as Error).message || tr("Export failed", "Export selhal");
      setProgress(tr(`Export failed: ${msg}`, `Export selhal: ${msg}`));
      toast(tr(`Export failed: ${msg}`, `Export selhal: ${msg}`), "error");
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card icon={<Download size={18} />} title={tr("Export", "Export")}>
      <p className="text-sm text-muted">
        {tr(
          "Download all notebooks, sections, pages, images and encounters as one ZIP file – a complete copy you can keep offline.",
          "Stáhněte všechny sešity, oddíly, stránky, obrázky a střetnutí jako jeden ZIP soubor – úplnou kopii, kterou si můžete uschovat offline.",
        )}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn-primary" onClick={doExport} disabled={running}>
          {running ? <LoaderCircle size={16} className="animate-spin" /> : <Download size={16} />}
          {tr("Export everything (ZIP)", "Exportovat vše (ZIP)")}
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
  const guest = useAccount((s) => s.guest);
  const items: { icon: ReactNode; title: string; text: ReactNode }[] = [
    {
      icon: <History size={16} />,
      title: tr("Page history", "Historie stránky"),
      text: tr(
        "A version of each page is saved about every 10 minutes while you edit. You can restore older versions from the page’s History panel.",
        "Během úprav se verze každé stránky ukládá přibližně každých 10 minut. Starší verze obnovíte v panelu Historie stránky.",
      ),
    },
    {
      icon: <Trash2 size={16} />,
      title: tr("Trash", "Koš"),
      text: tr(
        "Deleted notebooks, sections, pages and encounters stay in the trash for 30 days before they are purged.",
        "Smazané sešity, oddíly, stránky a střetnutí zůstávají v koši 30 dní, než se trvale odstraní.",
      ),
    },
    {
      icon: <Archive size={16} />,
      title: tr("Nightly backup", "Noční záloha"),
      text: (
        <>
          {tr(
            "Every night at about 03:17 all data and images are backed up to the private GitHub repository",
            "Každou noc kolem 03:17 se všechna data a obrázky zálohují do soukromého GitHub repozitáře",
          )}{" "}
          <a
            href={BACKUP_REPO}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-accent underline-offset-2 hover:underline"
          >
            wolf-notes-backup
            <ExternalLink size={12} />
          </a>
          {tr(". Days without changes are skipped.", ". Dny beze změn se přeskakují.")}
        </>
      ),
    },
  ];
  return (
    <Card icon={<ShieldCheck size={18} />} title={tr("Backups", "Zálohy")}>
      <ul className="flex flex-col gap-3">
        {(guest ? items.slice(0, 2) : items).map((it) => (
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

// ------------------------------------------------------------------ personal agent

function AgentCard() {
  const guest = useAccount((s) => s.guest);
  if (guest) return null;
  return (
    <Card icon={<Bot size={18} />} title={tr("Personal agent", "Osobní agent")}>
      <AgentPanel />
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
  const guest = useAccount((s) => s.guest);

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
    if (pw.length < 8) return setFormError(tr("The password must have at least 8 characters.", "Heslo musí mít alespoň 8 znaků."));
    if (pw !== pw2) return setFormError(tr("The passwords don’t match.", "Hesla se neshodují."));
    setSaving(true);
    try {
      const { error } = await supabase().auth.updateUser({ password: pw });
      if (error) throw error;
      setPw("");
      setPw2("");
      toast(tr("Password changed", "Heslo změněno"), "success");
    } catch (err) {
      setFormError((err as Error).message || tr("Could not change the password.", "Heslo se nepodařilo změnit."));
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    if (
      guest &&
      !(await confirmAction(tr("Leave guest mode?", "Ukončit režim hosta?"), {
        message: tr(
          "Signing out deletes this guest sandbox with all its notes and images for good.",
          "Odhlášení trvale smaže tento sandbox hosta se všemi poznámkami a obrázky.",
        ),
        okLabel: tr("Delete and sign out", "Smazat a odhlásit"),
        danger: true,
      }))
    )
      return;
    setSigningOut(true);
    await signOutAndLeave();
  };

  return (
    <Card icon={<User size={18} />} title={tr("Account", "Účet")}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{tr("Signed in as", "Přihlášeno jako")}</p>
          <p className="truncate font-medium text-fg">
            {guest ? tr("Guest", "Host") : email === null ? "…" : email || tr("Unknown", "Neznámý")}
          </p>
        </div>
        <button className="btn-outline" onClick={signOut} disabled={signingOut}>
          {signingOut ? <LoaderCircle size={16} className="animate-spin" /> : <LogOut size={16} />}
          {tr("Sign out", "Odhlásit se")}
        </button>
      </div>

      {guest && <GuestNotice className="mt-4" />}
      {!guest && (
      <form onSubmit={changePassword} noValidate className="mt-5 border-t border-line pt-4">
        <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-fg">
          <KeyRound size={15} className="text-muted" /> {tr("Change password", "Změnit heslo")}
        </p>
        {/* Hidden username field helps password managers associate the new password. */}
        <input type="email" name="username" autoComplete="username" value={email ?? ""} readOnly hidden />
        <div className="grid gap-2 sm:grid-cols-2">
          <input
            type="password"
            className="input"
            placeholder={tr("New password", "Nové heslo")}
            autoComplete="new-password"
            minLength={8}
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            aria-label={tr("New password", "Nové heslo")}
          />
          <input
            type="password"
            className="input"
            placeholder={tr("Confirm new password", "Nové heslo znovu")}
            autoComplete="new-password"
            minLength={8}
            value={pw2}
            onChange={(e) => setPw2(e.target.value)}
            aria-label={tr("Confirm new password", "Nové heslo znovu")}
          />
        </div>
        {formError && <p className="mt-2 text-sm text-danger">{formError}</p>}
        <div className="mt-3 flex items-center gap-3">
          <button type="submit" className="btn-primary" disabled={saving || !pw || !pw2}>
            {saving && <LoaderCircle size={16} className="animate-spin" />}
            {tr("Update password", "Změnit heslo")}
          </button>
          <span className="text-xs text-faint">{tr("At least 8 characters.", "Alespoň 8 znaků.")}</span>
        </div>
      </form>
      )}
    </Card>
  );
}

export function GuestNotice({ className }: { className?: string }) {
  return (
    <div className={clsx("rounded-lg bg-accent-soft px-3 py-2 text-sm text-fg", className)}>
      <p className="font-medium">{tr("You’re using a guest sandbox", "Používáte sandbox hosta")}</p>
      <p className="mt-0.5 text-muted">
        {tr(
          "Your notes are private and belong only to this browser. They are not backed up and are deleted when you sign out or after 30 days without use.",
          "Vaše poznámky jsou soukromé a patří jen tomuto prohlížeči. Nezálohují se a smažou se při odhlášení nebo po 30 dnech nepoužívání.",
        )}
      </p>
    </div>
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
      if (choice.outcome === "accepted") toast(tr("Wolf Notes installed", "Wolf Notes nainstalováno"), "success");
    } catch {
      /* prompt can only be used once */
    }
    window.__wolfInstallPrompt = null;
    window.dispatchEvent(new Event(INSTALL_PROMPT_EVENT));
  };

  return (
    <Card icon={<Smartphone size={18} />} title={tr("Install on phone", "Instalace do telefonu")}>
      {standalone ? (
        <p className="text-sm text-muted">{tr("Wolf Notes is installed – you are using the app.", "Wolf Notes je nainstalováno – právě používáte aplikaci.")}</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {tr(
              "Install Wolf Notes as an app for a full-screen experience and a home-screen icon.",
              "Nainstalujte si Wolf Notes jako aplikaci – poběží na celou obrazovku a bude mít ikonu na ploše.",
            )}
          </p>
          {prompt && (
            <button className="btn-primary mt-3" onClick={install}>
              <Download size={16} /> {tr("Install app", "Nainstalovat aplikaci")}
            </button>
          )}
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">iPhone / iPad (Safari):</span>{" "}
              <span className="text-muted">{tr("tap Share → “Add to Home Screen”.", "klepněte na Sdílet → „Přidat na plochu“.")}</span>
            </li>
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">Android (Chrome):</span>{" "}
              <span className="text-muted">
                {tr("tap the ⋮ menu → “Install app” (or “Add to Home screen”).", "klepněte na menu ⋮ → „Nainstalovat aplikaci“ (nebo „Přidat na plochu“).")}
              </span>
            </li>
            <li className="rounded-lg bg-surface-2 px-3 py-2">
              <span className="font-medium text-fg">{tr("Desktop (Chrome / Edge):", "Počítač (Chrome / Edge):")}</span>{" "}
              <span className="text-muted">{tr("click the install icon in the address bar.", "klikněte na ikonu instalace v adresním řádku.")}</span>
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
    { label: tr("Notebooks", "Sešity"), value: notebooks },
    { label: tr("Sections", "Oddíly"), value: sections },
    { label: tr("Pages", "Stránky"), value: pages.length },
    { label: tr("Tags", "Štítky"), value: tags },
  ];
  return (
    <Card icon={<Database size={18} />} title={tr("Storage", "Úložiště")}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-surface-2 px-3 py-2.5">
            <p className="text-xl font-semibold tabular-nums text-fg">{s.value}</p>
            <p className="text-xs text-muted">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted">
        {tr("Items in the trash and page history are not counted.", "Položky v koši a historie stránek se nezapočítávají.")}
      </p>
    </Card>
  );
}
