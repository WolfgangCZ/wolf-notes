"use client";

import clsx from "clsx";
import { Loader2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { type Lang, tr, useLang, useLangStore } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";

const noopSubscribe = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const lang = useLang();
  // The language comes from localStorage / the browser, so render the form only on the client (no hydration mismatch).
  const hydrated = useSyncExternalStore(noopSubscribe, () => true, () => false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "guest" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase()
      .auth.getSession()
      .then(({ data }) => data.session && router.replace("/"));
  }, [router]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setError(null);
    const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
    setBusy(null);
    if (error)
      setError(
        error.message === "Invalid login credentials" ? tr("Wrong email or password.", "Nesprávný e-mail nebo heslo.") : error.message,
      );
    else router.replace("/");
  }

  async function continueAsGuest() {
    setBusy("guest");
    setError(null);
    const { error } = await supabase().auth.signInAnonymously();
    setBusy(null);
    if (error)
      setError(
        error.status === 429
          ? tr("Too many guest sign-ins right now. Try again later.", "Příliš mnoho přihlášení hostů. Zkuste to později.")
          : error.message,
      );
    else router.replace("/");
  }

  if (!hydrated)
    return (
      <main className="flex min-h-full items-center justify-center p-4 text-muted">
        <Loader2 className="animate-spin" />
      </main>
    );

  return (
    <main className="relative flex min-h-full items-center justify-center p-4 safe-top safe-bottom">
      <div
        role="radiogroup"
        aria-label={tr("Language", "Jazyk")}
        className="absolute right-3 top-[calc(0.75rem+env(safe-area-inset-top))] flex items-center text-sm"
      >
        {(["cs", "en"] as Lang[]).map((l, i) => (
          <span key={l} className="flex items-center">
            {i > 0 && <span className="text-faint">|</span>}
            <button
              type="button"
              role="radio"
              aria-checked={lang === l}
              lang={l}
              title={l === "cs" ? "Čeština" : "English"}
              onClick={() => useLangStore.getState().setLang(l)}
              className={clsx(
                "flex h-9 min-w-9 items-center justify-center rounded-lg px-2 font-medium",
                lang === l ? "text-accent" : "text-muted hover:text-fg",
              )}
            >
              {l.toUpperCase()}
            </button>
          </span>
        ))}
      </div>
      <form onSubmit={submit} className="card w-full max-w-sm p-6 shadow-pop">
        <div className="mb-6 flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-10 rounded-xl" />
          <div>
            <h1 className="text-lg font-semibold">Wolf Notes</h1>
            <p className="text-sm text-muted">{tr("Sign in to your notebooks", "Přihlaste se ke svým sešitům")}</p>
          </div>
        </div>
        <label className="mb-1 block text-sm font-medium" htmlFor="email">
          {tr("Email", "E-mail")}
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          className="input mb-4"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <label className="mb-1 block text-sm font-medium" htmlFor="password">
          {tr("Password", "Heslo")}
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          className="input mb-4"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <button className="btn-primary h-11 w-full" disabled={!!busy}>
          {busy === "password" && <Loader2 size={16} className="animate-spin" />} {tr("Sign in", "Přihlásit se")}
        </button>
        <div className="my-5 flex items-center gap-3 text-xs text-faint">
          <span className="h-px flex-1 bg-line" />
          {tr("or", "nebo")}
          <span className="h-px flex-1 bg-line" />
        </div>
        <button type="button" className="btn-outline h-11 w-full" disabled={!!busy} onClick={continueAsGuest}>
          {busy === "guest" ? <Loader2 size={16} className="animate-spin" /> : <UserRound size={16} />}{" "}
          {tr("Continue as guest", "Pokračovat jako host")}
        </button>
        <p className="mt-2 text-center text-xs text-muted">
          {tr(
            "Try it out in your own empty sandbox. Guest notes aren’t backed up.",
            "Vyzkoušejte si to ve vlastním prázdném sandboxu. Poznámky hostů se nezálohují.",
          )}
        </p>
      </form>
    </main>
  );
}
