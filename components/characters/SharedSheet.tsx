"use client";

import clsx from "clsx";
import { Dices, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import DiceRoller from "@/components/dnd/DiceRoller";
import RollHint from "@/components/dnd/RollHint";
import LangRoot from "@/components/LangRoot";
import { DialogHost } from "@/components/ui/Dialog";
import { ToastHost } from "@/components/ui/toast";
import { type DiceMode, getDiceMode, setDiceMode } from "@/lib/dice";
import { type Lang, tr, useLang, useLangStore } from "@/lib/i18n";
import { applyTheme } from "@/lib/theme";
import CharacterSheet from "./CharacterSheet";
import { SaveBadge } from "./SaveBadge";
import { getShared, patchShared } from "./api";
import { useCharacterSync } from "./useCharacterSync";

/** Player's view of one shared sheet (/share#<token>): no sign-in, nothing else of the app. */
export default function SharedSheet() {
  return (
    <LangRoot>
      <Shared />
    </LangRoot>
  );
}

function Shared() {
  const [token] = useState(() => decodeURIComponent(location.hash.replace(/^#/, "")).trim());
  const lang = useLang();
  const [dice, setDice] = useState<DiceMode>(() => getDiceMode());

  useEffect(() => {
    applyTheme();
  }, []);

  const backend = useMemo(
    () => ({
      load: () => (token ? getShared(token) : Promise.resolve(null)),
      save: (patch: Parameters<typeof patchShared>[1], name?: string) => patchShared(token, patch, name),
    }),
    [token],
  );
  const sheet = useCharacterSync(backend);

  useEffect(() => {
    document.title = sheet.name ? `${sheet.name} – ${tr("character sheet", "deník postavy")}` : "Wolf Notes";
  }, [sheet.name]);

  return (
    <div className="min-h-dvh bg-bg pb-24">
      <header className="safe-top sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-5xl items-center gap-2 px-3 sm:px-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" className="size-7 rounded-lg" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{tr("Character sheet", "Deník postavy")}</span>
          {sheet.data && <SaveBadge status={sheet.status} error={sheet.error} onRetry={() => void sheet.retry()} />}
          <button
            type="button"
            className={clsx("inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium", dice === "digital" ? "text-accent" : "text-muted")}
            onClick={() => {
              const next = dice === "real" ? "digital" : "real";
              setDiceMode(next);
              setDice(next);
            }}
            title={tr("Real dice: tapping a roll shows what to roll. Digital: the app rolls.", "Skutečné kostky: klepnutí ukáže, co hodit. Digitální: hodí aplikace.")}
          >
            <Dices size={15} /> {dice === "real" ? tr("Real dice", "Skutečné kostky") : tr("Digital dice", "Digitální kostky")}
          </button>
          <div role="radiogroup" aria-label={tr("Language", "Jazyk")} className="flex">
            {(["cs", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={lang === l}
                onClick={() => useLangStore.getState().setLang(l)}
                className={clsx("flex h-9 min-w-9 items-center justify-center rounded-lg px-1.5 text-xs font-medium", lang === l ? "text-accent" : "text-muted")}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      {sheet.status === "loading" ? (
        <div className="flex justify-center py-20 text-muted">
          <Loader2 className="animate-spin" />
        </div>
      ) : !sheet.data ? (
        <div className="mx-auto max-w-sm px-4 py-20 text-center">
          <p className="font-medium">
            {sheet.status === "loaderror" ? tr("Couldn't load the sheet.", "Deník se nepodařilo načíst.") : tr("This link doesn't work.", "Tento odkaz nefunguje.")}
          </p>
          <p className="mt-1 text-sm text-muted">
            {sheet.status === "loaderror" ? sheet.error : tr("Sharing may have been stopped – ask your game master for a new link.", "Sdílení možná bylo zrušeno – požádejte vypravěče o nový odkaz.")}
          </p>
        </div>
      ) : (
        <CharacterSheet data={sheet.data} name={sheet.name} onName={sheet.setName} update={sheet.update} />
      )}

      <DiceRoller />
      <RollHint />
      <DialogHost />
      <ToastHost />
    </div>
  );
}
