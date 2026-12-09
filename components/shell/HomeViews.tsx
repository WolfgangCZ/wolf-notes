"use client";

import { BookPlus, Clock, Crown, Dices, FolderPlus, Music, NotebookText, Pin, Plus, Sparkles, Swords } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { promptText } from "@/components/ui/Dialog";
import { toast } from "@/components/ui/toast";
import { href } from "@/lib/nav";
import { pageTitle, pagePath, useTree } from "@/lib/store";
import { colorFor, relTime } from "./colors";
import PageList from "./PageList";
import { useLivePages } from "@/components/views/view-utils";
import { plural, tr } from "@/lib/i18n";
import { createCampaign, isCampaign } from "@/lib/campaign";

export function HomeView() {
  const router = useRouter();
  const notebooks = useTree((s) => s.notebooks);
  const sections = useTree((s) => s.sections);
  const pages = useLivePages();
  const recent = useMemo(() => [...pages].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 12), [pages]);
  const pinned = useMemo(() => pages.filter((p) => p.pinned).slice(0, 12), [pages]);

  async function newCampaign() {
    const title = await promptText(tr("New campaign", "Nová kampaň"), "", { placeholder: tr("e.g. The Rosenberg Inheritance", "např. Dědictví pánů z Rožmberka"), okLabel: tr("Create", "Vytvořit") });
    if (!title) return;
    try {
      const { pageId } = await createCampaign(title);
      router.push(href.page(pageId));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function newNotebook() {
    const title = await promptText(tr("New notebook", "Nový sešit"), "", { placeholder: tr("e.g. Curse of Strahd", "např. Prokletí Strahdovo"), okLabel: tr("Create", "Vytvořit") });
    if (!title) return;
    try {
      const nb = await useTree.getState().createNotebook(title);
      const sec = await useTree.getState().createSection(nb.id, tr("General", "Obecné"));
      router.push(href.section(sec.id));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <h1 className="mb-6 text-2xl font-bold">{tr("Welcome back", "Vítejte zpět")}</h1>

      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-faint">
        <NotebookText size={14} /> {tr("Notes", "Poznámky")}
      </h2>
      <div className="mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {notebooks.filter((nb) => !isCampaign(nb)).map((nb) => {
          const secs = sections.filter((s) => s.notebook_id === nb.id);
          const count = pages.filter((p) => secs.some((s) => s.id === p.section_id)).length;
          return (
            <Link key={nb.id} href={href.notebook(nb.id)} className="card group overflow-hidden hover:border-accent">
              <div className="h-2" style={{ background: colorFor(nb.color, "#8b5cf6") }} />
              <div className="p-3">
                <div className="flex items-center gap-1.5 font-semibold">
                  {isCampaign(nb) && <Crown size={14} className="shrink-0 text-accent" aria-label={tr("Campaign", "Kampaň")} />}
                  <span className="truncate">{nb.title}</span>
                </div>
                <div className="text-xs text-muted">
                  {plural(secs.length, ["section", "sections"], ["oddíl", "oddíly", "oddílů"])} · {plural(count, ["page", "pages"], ["stránka", "stránky", "stránek"])}
                </div>
              </div>
            </Link>
          );
        })}
        <button onClick={newNotebook} className="card flex min-h-[76px] items-center justify-center gap-2 border-dashed text-sm text-muted hover:border-accent hover:text-accent">
          <BookPlus size={18} /> {tr("New notebook", "Nový sešit")}
        </button>
      </div>

      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-faint">
        <Dices size={14} /> D&amp;D
      </h2>
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {notebooks.filter((nb) => isCampaign(nb)).map((nb) => {
          const secs = sections.filter((s) => s.notebook_id === nb.id);
          const count = pages.filter((p) => secs.some((s) => s.id === p.section_id)).length;
          return (
            <Link key={nb.id} href={href.notebook(nb.id)} className="card group overflow-hidden hover:border-accent">
              <div className="h-2" style={{ background: colorFor(nb.color, "#8b5cf6") }} />
              <div className="p-3">
                <div className="flex items-center gap-1.5 font-semibold">
                  {isCampaign(nb) && <Crown size={14} className="shrink-0 text-accent" aria-label={tr("Campaign", "Kampaň")} />}
                  <span className="truncate">{nb.title}</span>
                </div>
                <div className="text-xs text-muted">
                  {plural(secs.length, ["section", "sections"], ["oddíl", "oddíly", "oddílů"])} · {plural(count, ["page", "pages"], ["stránka", "stránky", "stránek"])}
                </div>
              </div>
            </Link>
          );
        })}
        <button onClick={newCampaign} className="card flex min-h-[76px] items-center justify-center gap-2 border-dashed text-sm text-muted hover:border-accent hover:text-accent">
          <Crown size={18} /> {tr("New campaign", "Nová kampaň")}
        </button>
      </div>

      <div className="mb-8 grid gap-3 sm:grid-cols-2">
        <Link href={href.encounters()} className="card flex items-center gap-3 p-4 hover:border-accent">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Swords size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{tr("Combat tracker", "Boj (iniciativa)")}</span>
            <span className="block text-sm text-muted">{tr("Initiative, rounds, HP and conditions", "Iniciativa, kola, životy a stavy")}</span>
          </span>
        </Link>
        <Link href={href.generators()} className="card flex items-center gap-3 p-4 hover:border-accent">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Sparkles size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{tr("NPCs & generators", "Postavy a generátory")}</span>
            <span className="block text-sm text-muted">{tr("NPCs, taverns, loot, encounters – 14th-century Bohemia", "NPC, krčmy, kořist, střetnutí – Čechy 14. stol.")}</span>
          </span>
        </Link>
        <Link href={href.music()} className="card flex items-center gap-3 p-4 hover:border-accent">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <Music size={20} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{tr("Music", "Hudba")}</span>
            <span className="block text-sm text-muted">{tr("Your own music and ambience for the table", "Vlastní hudba a atmosféra ke stolu")}</span>
          </span>
        </Link>
      </div>

      {pinned.length > 0 && <PageGrid title={tr("Pinned", "Připnuté")} icon={<Pin size={14} />} pages={pinned} />}
      {recent.length > 0 && <PageGrid title={tr("Recently edited", "Nedávno upravené")} icon={<Clock size={14} />} pages={recent} />}
    </div>
  );
}

function PageGrid({ title, icon, pages }: { title: string; icon: React.ReactNode; pages: ReturnType<typeof useTree.getState>["pages"] }) {
  return (
    <section className="mb-8">
      <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-faint">
        {icon} {title}
      </h2>
      <div className="grid gap-2 sm:grid-cols-2">
        {pages.map((p) => (
          <Link key={p.id} href={href.page(p.id)} className="rounded-xl border border-line bg-surface px-3 py-2.5 hover:border-accent">
            <div className="truncate text-sm font-medium">{pageTitle(p)}</div>
            <div className="flex gap-2 text-xs text-muted">
              <span className="truncate">{pagePath(p.id)}</span>
              <span className="ml-auto shrink-0 text-faint">{relTime(p.updated_at)}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

export function NotebookView({ id }: { id: string }) {
  const router = useRouter();
  const nb = useTree((s) => s.notebooks.find((n) => n.id === id));
  const allSections = useTree((s) => s.sections);
  const sections = useMemo(() => allSections.filter((s) => s.notebook_id === id), [allSections, id]);
  const pages = useTree((s) => s.pages);
  if (!nb) return <NotFound what="notebook" />;

  async function newSection() {
    const title = await promptText(tr(`New section in ${nb!.title}`, `Nový oddíl v sešitu ${nb!.title}`), "", { placeholder: tr("e.g. NPCs", "např. Postavy"), okLabel: tr("Create", "Vytvořit") });
    if (!title) return;
    try {
      const sec = await useTree.getState().createSection(id, title);
      router.push(href.section(sec.id));
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 md:px-8 md:py-10">
      <div className="mb-6 flex items-center gap-3">
        <span className="hidden h-8 w-2 rounded-full lg:block" style={{ background: colorFor(nb.color, "#8b5cf6") }} />
        {/* Phones/tablets show the notebook title in the top bar already. */}
        <h1 className="hidden flex-1 truncate text-2xl font-bold lg:block">{nb.title}</h1>
        <span className="flex-1 text-sm text-muted lg:hidden">
          {plural(sections.length, ["section", "sections"], ["oddíl", "oddíly", "oddílů"])}
        </span>
        {isCampaign(nb) && (
          <Link href={href.campaign(nb.id)} className="btn-outline">
            <Crown size={16} /> {tr("Overview", "Přehled")}
          </Link>
        )}
        <button className="btn-primary" onClick={newSection}>
          <FolderPlus size={16} /> {tr("Section", "Oddíl")}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {sections.map((s) => {
          const ps = pages.filter((p) => p.section_id === s.id);
          const last = ps.reduce<string | null>((m, p) => (!m || p.updated_at > m ? p.updated_at : m), null);
          return (
            <Link key={s.id} href={href.section(s.id)} className="card flex items-center gap-3 p-3 hover:border-accent">
              <span className="h-10 w-1.5 rounded-full" style={{ background: colorFor(s.color, colorFor(nb.color, "#8b5cf6")) }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{s.title}</span>
                <span className="block text-xs text-muted">
                  {plural(ps.length, ["page", "pages"], ["stránka", "stránky", "stránek"])}{last ? ` · ${relTime(last)}` : ""}
                </span>
              </span>
            </Link>
          );
        })}
        {sections.length === 0 && <p className="text-sm text-muted">{tr("No sections yet.", "Zatím žádné oddíly.")}</p>}
      </div>
    </div>
  );
}

/** Section route: phones show the page list; larger screens jump to the first page. */
export function SectionView({ id }: { id: string }) {
  const router = useRouter();
  const section = useTree((s) => s.sections.find((x) => x.id === id));
  const firstPage = useTree((s) =>
    s.pages
      .filter((p) => p.section_id === id && !p.parent_id)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position)[0],
  );
  useEffect(() => {
    if (firstPage && window.matchMedia("(min-width: 768px)").matches) router.replace(href.page(firstPage.id));
  }, [firstPage, router]);

  if (!section) return <NotFound what="section" />;
  return (
    <>
      <div className="md:hidden">
        <PageList sectionId={id} activePageId={null} />
      </div>
      <div className="hidden h-full flex-col items-center justify-center gap-3 p-8 text-center text-muted md:flex">
        <p>{tr("This section is empty.", "Tento oddíl je prázdný.")}</p>
        <p className="text-sm">
          {tr("Use", "Novou stránku vytvoříte pomocí")} <Plus size={14} className="inline" />{" "}
          {tr("in the page list to create a page.", "v seznamu stránek.")}
        </p>
      </div>
    </>
  );
}

export function NotFound({ what }: { what: "notebook" | "section" }) {
  const cs = what === "notebook" ? "Tento sešit (už) neexistuje." : "Tento oddíl (už) neexistuje.";
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="font-medium">{tr(`This ${what} doesn't exist (anymore).`, cs)}</p>
      <Link href={href.home()} className="btn-outline mt-4">
        {tr("Go home", "Domů")}
      </Link>
    </div>
  );
}
