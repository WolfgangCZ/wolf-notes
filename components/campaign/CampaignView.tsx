"use client";

import clsx from "clsx";
import { BookOpen, ChevronRight, Crown, FileText, Gem, Heart, History, Link2, Loader2, Plus, ScrollText, Shield, Swords, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import CampaignEntries from "./CampaignEntries";
import CharacterLog from "@/components/characters/CharacterLog";
import { NewCharacterDialog } from "@/components/characters/CharactersView";
import { listCharacters } from "@/components/characters/api";
import { makeCombatant } from "@/components/dnd/encounter-logic";
import { readKey, writeKey } from "@/components/dnd/generators/storage";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { relTime } from "@/components/views/view-utils";
import { createCampaign, useCampaigns } from "@/lib/campaign";
import { type CharacterRow, armorClass, characterSubtitle, combatValues, maxHp } from "@/lib/character";
import { plural, tr } from "@/lib/i18n";
import { type CampaignTab, href } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import type { Encounter } from "@/lib/types";

const LAST_KEY = "wolf.campaign.last";

type EncRow = Pick<Encounter, "id" | "title" | "round" | "started" | "combatants" | "updated_at">;

function Card({ title, icon, action, children, className }: { title: string; icon: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={clsx("card overflow-hidden", className)}>
      <div className="flex min-h-11 items-center gap-2 border-b border-line px-3 py-1">
        <span className="text-muted [&>svg]:size-4">{icon}</span>
        <h2 className="flex-1 text-sm font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/** /campaign: the last opened (or only) campaign, else a list. */
export default function CampaignView({ id, tab = "overview" }: { id: string | null; tab?: CampaignTab }) {
  const campaigns = useCampaigns();
  const router = useRouter();
  const last = id ? null : readKey(LAST_KEY);
  const current = id ?? (campaigns.some((c) => c.id === last) ? last : campaigns.length === 1 ? campaigns[0].id : null);

  useEffect(() => {
    if (id && campaigns.some((c) => c.id === id)) writeKey(LAST_KEY, id);
  }, [id, campaigns]);

  if (current && campaigns.some((c) => c.id === current)) return <CampaignPanel key={current} id={current} tab={tab} />;

  const create = async () => {
    const title = await promptText(tr("New campaign", "Nová kampaň"), "", { placeholder: tr("Campaign name", "Název kampaně"), okLabel: tr("Create", "Vytvořit") });
    if (!title) return;
    try {
      const { notebookId } = await createCampaign(title);
      router.push(href.campaign(notebookId));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6">
      <h1 className="mb-4 hidden text-xl font-bold lg:block">{tr("Campaigns", "Kampaně")}</h1>
      {id && <p className="mb-3 text-sm text-muted">{tr("This campaign doesn't exist anymore.", "Tato kampaň už neexistuje.")}</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        {campaigns.map((c) => (
          <Link key={c.id} href={href.campaign(c.id)} className="card flex items-center gap-3 p-4 hover:border-accent">
            <Crown size={18} className="text-accent" />
            <span className="flex-1 truncate font-semibold">{c.title}</span>
            <ChevronRight size={16} className="text-faint" />
          </Link>
        ))}
        <button onClick={create} className="card flex min-h-[60px] items-center justify-center gap-2 border-dashed text-sm text-muted hover:border-accent hover:text-accent">
          <Crown size={18} /> {tr("New campaign", "Nová kampaň")}
        </button>
      </div>
    </div>
  );
}

function CampaignPanel({ id, tab }: { id: string; tab: CampaignTab }) {
  const router = useRouter();
  const campaigns = useCampaigns();
  const nb = campaigns.find((c) => c.id === id)!;
  const allSections = useTree((s) => s.sections);
  const allPages = useTree((s) => s.pages);
  const sections = useMemo(() => allSections.filter((s) => s.notebook_id === id).sort((a, b) => a.position - b.position), [allSections, id]);
  const pages = useMemo(() => {
    const ids = new Set(sections.map((s) => s.id));
    return allPages.filter((p) => ids.has(p.section_id));
  }, [allPages, sections]);

  const [chars, setChars] = useState<CharacterRow[] | null>(null);
  const [encs, setEncs] = useState<EncRow[] | null>(null);
  const [overview, setOverview] = useState<{ id: string; title: string; text: string } | null>(null);
  const [newChar, setNewChar] = useState(false);
  const [busy, setBusy] = useState(false);

  const reloadChars = useCallback(() => {
    listCharacters()
      .then((r) => setChars(r.filter((c) => c.notebook_id === id)))
      .catch(() => setChars((cur) => cur ?? []));
  }, [id]);

  useEffect(() => {
    let alive = true;
    reloadChars();
    supabase()
      .from("encounters")
      .select("id,title,round,started,combatants,updated_at")
      .eq("notebook_id", id)
      .is("deleted_at", null)
      .order("updated_at", { ascending: false })
      .limit(20)
      .then(({ data }) => alive && setEncs((data ?? []) as EncRow[]));
    return () => {
      alive = false;
    };
  }, [id, reloadChars]);

  // overview = first page of the "Informace" section
  const infoSection = sections.find((s) => s.role === "info");
  const infoPage = useMemo(
    () => (infoSection ? pages.filter((p) => p.section_id === infoSection.id && !p.parent_id).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position)[0] : undefined),
    [infoSection, pages],
  );
  useEffect(() => {
    if (!infoPage) return;
    let alive = true;
    supabase()
      .from("pages")
      .select("id,title,content_text")
      .eq("id", infoPage.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive || !data) return;
        const r = data as { id: string; title: string; content_text: string };
        setOverview({ id: r.id, title: r.title, text: (r.content_text ?? "").trim() });
      });
    return () => {
      alive = false;
    };
  }, [infoPage]);

  const sessionsSection = sections.find((s) => s.role === "sessions");
  const lastSession = sessionsSection ? pages.filter((p) => p.section_id === sessionsSection.id).sort((a, b) => b.created_at.localeCompare(a.created_at))[0] : undefined;
  const recent = [...pages].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 5);

  const newEncounter = async () => {
    if (busy) return;
    setBusy(true);
    const party = (chars ?? []).map((r) =>
      makeCombatant({ name: r.name || tr("Character", "Postava"), isPlayer: true, characterId: r.id, initiative: null, conditions: [], ...combatValues(r.data) }),
    );
    const { data, error } = await supabase()
      .from("encounters")
      .insert({ title: `${tr("Encounter", "Střetnutí")} ${(encs?.length ?? 0) + 1}`, notebook_id: id, combatants: party })
      .select("id")
      .single();
    setBusy(false);
    if (error || !data) {
      toast(`${tr("Couldn't create encounter", "Střetnutí nelze vytvořit")}: ${error?.message ?? ""}`, "error");
      return;
    }
    if (party.length) toast(tr("The campaign's characters are already in it", "Postavy kampaně už jsou v něm"), "success");
    router.push(href.encounter((data as { id: string }).id));
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 px-3 py-4 sm:px-4">
      {/* header */}
      <div className="flex flex-wrap items-center gap-2">
        <Crown size={20} className="shrink-0 text-accent" />
        {campaigns.length > 1 ? (
          <select
            className="input h-10 w-auto min-w-0 max-w-full flex-1 text-lg font-bold sm:flex-none"
            value={id}
            onChange={(e) => router.push(href.campaign(e.target.value))}
            aria-label={tr("Campaign", "Kampaň")}
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        ) : (
          <h1 className="min-w-0 flex-1 truncate text-xl font-bold sm:flex-none">{nb.title}</h1>
        )}
        <span className="hidden text-sm text-muted sm:inline">
          {plural(chars?.length ?? 0, ["character", "characters"], ["postava", "postavy", "postav"])} · {plural(pages.length, ["page", "pages"], ["stránka", "stránky", "stránek"])}
        </span>
        <Link href={href.notebook(id)} className="btn-outline ml-auto h-10">
          <BookOpen size={16} /> {tr("Notebook", "Sešit")}
        </Link>
      </div>

      <div className="flex gap-1 rounded-xl bg-surface-2 p-1" role="tablist" aria-label={tr("Campaign panels", "Panely kampaně")}>
        {(
          [
            ["overview", tr("Overview", "Přehled"), <ScrollText key="i" size={16} />],
            ["npc", "NPC", <UserRound key="i" size={16} />],
            ["items", tr("Items", "Předměty"), <Gem key="i" size={16} />],
          ] as const
        ).map(([t, label, icon]) => (
          <Link
            key={t}
            href={href.campaign(id, t)}
            role="tab"
            aria-selected={tab === t}
            className={clsx("flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg text-sm font-medium", tab === t ? "bg-surface text-fg shadow-sm" : "text-muted hover:text-fg")}
          >
            {icon} {label}
          </Link>
        ))}
      </div>

      {tab !== "overview" && <CampaignEntries key={tab} notebookId={id} kind={tab === "npc" ? "npc" : "item"} chars={chars ?? []} onCharsChanged={reloadChars} />}

      {/* phones: overview, characters, encounters, notebook; desktop: two columns */}
      <div className={clsx("grid gap-3 lg:grid-cols-2 lg:items-start", tab !== "overview" && "hidden")}>
        <div className="contents lg:block lg:space-y-3">
          {/* overview */}
          <Card title={tr("Overview", "Přehled")} icon={<ScrollText />} className="order-1 lg:order-none">
            <div className="p-3">
              {overview ? (
                <>
                  <p className="line-clamp-[8] whitespace-pre-line text-sm">{overview.text || tr("The overview page is empty.", "Stránka s přehledem je prázdná.")}</p>
                  <Link href={href.page(overview.id)} className="btn-ghost -ml-2 mt-1 h-9 text-sm text-accent">
                    {tr("Open", "Otevřít")} „{pageTitle({ title: overview.title })}“ <ChevronRight size={15} />
                  </Link>
                </>
              ) : (
                <p className="text-sm text-muted">
                  {infoSection
                    ? tr("Write the campaign overview as the first page of the Info section.", "Přehled kampaně napište jako první stránku oddílu Informace.")
                    : tr("No Info section in this campaign.", "Kampaň nemá oddíl Informace.")}
                </p>
              )}
              {lastSession && (
                <Link href={href.page(lastSession.id)} className="mt-2 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm hover:text-accent">
                  <FileText size={15} className="shrink-0 text-muted" />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="text-muted">{tr("Last session", "Poslední sezení")}:</span> {pageTitle(lastSession)}
                  </span>
                  <span className="shrink-0 text-xs text-faint">{relTime(lastSession.created_at)}</span>
                </Link>
              )}
            </div>
          </Card>

          {/* notebook sections + pages */}
          <Card
            title={tr("Notebook", "Sešit")}
            icon={<BookOpen />}
            className="order-4 lg:order-none"
            action={
              <Link href={href.notebook(id)} className="btn-ghost h-9 text-sm">
                {tr("All", "Vše")} <ChevronRight size={15} />
              </Link>
            }
          >
            <ul className="divide-y divide-line">
              {sections.map((s) => {
                const ps = pages.filter((p) => p.section_id === s.id && !p.parent_id).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
                return (
                  <li key={s.id} className="px-3 py-2">
                    <Link href={href.section(s.id)} className="flex min-h-9 items-center gap-2 text-sm font-semibold hover:text-accent">
                      <span className="flex-1 truncate">{s.title}</span>
                      <span className="text-xs font-normal text-muted">{ps.length}</span>
                    </Link>
                    {ps.length > 0 && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {ps.slice(0, 6).map((p) => (
                          <Link key={p.id} href={href.page(p.id)} className="chip h-8 max-w-[14rem] px-2.5 hover:text-accent">
                            <span className="truncate">{pageTitle(p)}</span>
                          </Link>
                        ))}
                        {ps.length > 6 && (
                          <Link href={href.section(s.id)} className="chip h-8 px-2.5 text-accent">
                            +{ps.length - 6}
                          </Link>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {recent.length > 0 && (
              <div className="border-t border-line px-3 py-2">
                <div className="mb-1 text-xs font-medium text-muted">{tr("Recently edited", "Naposledy upravené")}</div>
                <ul>
                  {recent.map((p) => (
                    <li key={p.id}>
                      <Link href={href.page(p.id)} className="flex min-h-9 items-center gap-2 text-sm hover:text-accent">
                        <FileText size={14} className="shrink-0 text-faint" />
                        <span className="min-w-0 flex-1 truncate">{pageTitle(p)}</span>
                        <span className="shrink-0 text-xs text-faint">{relTime(p.updated_at)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        </div>

        <div className="contents lg:block lg:space-y-3">
          {/* characters */}
          <Card
            title={tr("Characters", "Postavy")}
            icon={<UserRound />}
            className="order-2 lg:order-none"
            action={
              <button type="button" className="btn-ghost h-9 text-sm" onClick={() => setNewChar(true)}>
                <Plus size={15} /> {tr("New", "Nová")}
              </button>
            }
          >
            {chars === null ? (
              <div className="flex justify-center py-6 text-muted">
                <Loader2 className="animate-spin" />
              </div>
            ) : chars.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">
                {tr("No characters in this campaign yet. Create one, or assign an existing sheet to the campaign.", "V kampani zatím nejsou postavy. Vytvořte novou, nebo přiřaďte existující deník ke kampani.")}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {chars.map((c) => {
                  const max = maxHp(c.data);
                  return (
                    <li key={c.id}>
                      <Link href={href.character(c.id)} className="flex items-center gap-3 px-3 py-2 hover:bg-surface-2">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-bold text-accent">{(c.name || "?").slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">{c.name || tr("Unnamed", "Bez jména")}</span>
                            {c.share_token && <Link2 size={12} className="shrink-0 text-accent" aria-label={tr("Shared", "Sdíleno")} />}
                          </span>
                          <span className="block truncate text-xs text-muted">{[characterSubtitle(c.data), c.data.player].filter(Boolean).join(" · ")}</span>
                          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-surface-3">
                            <span
                              className={clsx("block h-full rounded-full", c.data.hp <= max / 2 ? "bg-warn" : "bg-success")}
                              style={{ width: `${Math.max(0, Math.min(100, (c.data.hp / Math.max(1, max)) * 100))}%` }}
                            />
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-0.5 text-xs tabular-nums text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Heart size={12} /> {c.data.hp}/{max}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Shield size={12} /> {armorClass(c.data).total}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {/* encounters */}
          <Card
            title={tr("Encounters", "Střetnutí")}
            icon={<Swords />}
            className="order-3 lg:order-none"
            action={
              <button type="button" className="btn-ghost h-9 text-sm" onClick={() => void newEncounter()} disabled={busy || chars === null}>
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />} {tr("New", "Nové")}
              </button>
            }
          >
            {encs === null ? (
              <div className="flex justify-center py-6 text-muted">
                <Loader2 className="animate-spin" />
              </div>
            ) : encs.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted">
                {tr(
                  "No encounters in this campaign yet. A new one already has the campaign's characters in it.",
                  "V kampani zatím nejsou střetnutí. Nové už bude obsahovat postavy kampaně.",
                )}
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {encs.map((e) => (
                  <li key={e.id}>
                    <Link href={href.encounter(e.id)} className="flex min-h-12 items-center gap-3 px-3 py-2 hover:bg-surface-2">
                      <Swords size={16} className={e.started ? "shrink-0 text-danger" : "shrink-0 text-faint"} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{e.title}</span>
                        <span className="block truncate text-xs text-muted">
                          {e.started ? tr(`In progress · round ${e.round}`, `Probíhá · kolo ${e.round}`) : tr("Not started", "Nezahájeno")} ·{" "}
                          {plural((e.combatants ?? []).length, ["combatant", "combatants"], ["bojovník", "bojovníci", "bojovníků"])}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-faint">{relTime(e.updated_at)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* what the players changed on their sheets */}
          {!!chars?.length && (
            <Card title={tr("Sheet changes (only you see this)", "Změny v denících (vidíte jen vy)")} icon={<History />} className="order-5 lg:order-none">
              <CharacterLog ids={chars.map((c) => c.id)} names={Object.fromEntries(chars.map((c) => [c.id, c.name]))} />
            </Card>
          )}
        </div>
      </div>

      {newChar && <NewCharacterDialog initialCampaign={id} onClose={() => setNewChar(false)} onCreated={(cid) => router.push(href.character(cid))} />}
    </div>
  );
}
