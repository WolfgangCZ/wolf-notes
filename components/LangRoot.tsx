"use client";

import { Fragment, useEffect } from "react";
import { useLang } from "@/lib/i18n";

/** Re-mounts the app tree when the UI language changes, so every tr() call re-renders. */
export default function LangRoot({ children }: { children: React.ReactNode }) {
  const lang = useLang();
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return <Fragment key={lang}>{children}</Fragment>;
}
