"use client";

import clsx from "clsx";
import { ArrowLeft, Loader2, Menu as MenuIcon, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import DiceRoller from "@/components/dnd/DiceRoller";
import RollHint from "@/components/dnd/RollHint";
import EncountersView from "@/components/dnd/EncountersView";
import EncounterTracker from "@/components/dnd/EncounterTracker";
import GeneratorsView from "@/components/dnd/generators/GeneratorsView";
import CampaignView from "@/components/campaign/CampaignView";
import CharacterPage from "@/components/characters/CharacterPage";
import CharactersView from "@/components/characters/CharactersView";
import MiniPlayer from "@/components/music/MiniPlayer";
import { MusicPickerHost } from "@/components/music/MusicPicker";
import MusicView from "@/components/music/MusicView";
import PwaRegister from "@/components/PwaRegister";
import QuickSwitcher from "@/components/QuickSwitcher";
import { DialogHost } from "@/components/ui/Dialog";
import { ToastHost } from "@/components/ui/toast";
import SearchView from "@/components/views/SearchView";
import SettingsView from "@/components/views/SettingsView";
import TagView from "@/components/views/TagView";
import TrashView from "@/components/views/TrashView";
import { href, useRoute, type Route } from "@/lib/nav";
import { pageTitle, useTree } from "@/lib/store";
import { supabase, useAccount } from "@/lib/supabase";
import { applyTheme } from "@/lib/theme";
import { HomeView, NotebookView, SectionView } from "./shell/HomeViews";
import PageList, { useCreatePage } from "./shell/PageList";
import PageView from "./shell/PageView";
import Sidebar from "./shell/Sidebar";
import { tr } from "@/lib/i18n";

type Auth = "checking" | "in" | "out";

export default function AppShell() {
  const router = useRouter();
  const route = useRoute();
  const [auth, setAuth] = useState<Auth>("checking");
  const [drawer, setDrawer] = useState(false);
  const [switcher, setSwitcher] = useState(false);
  const loaded = useTree((s) => s.loaded);
  const loadError = useTree((s) => s.loadError);
  const lastLoad = useRef(0);

  // ---------------------------------------------------------------- auth + initial load
  useEffect(() => {
    applyTheme();
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      if (!data.session) {
        setAuth("out");
        router.replace("/login");
      } else {
        useAccount.setState({ guest: !!data.session.user.is_anonymous });
        setAuth("in");
        lastLoad.current = Date.now();
        useTree.getState().loadTree();
      }
    });
    const { data: sub } = sb.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setAuth("out");
        router.replace("/login");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router]);

  // Refresh the tree when coming back to the app (other device may have changed things)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && auth === "in" && Date.now() - lastLoad.current > 30_000) {
        lastLoad.current = Date.now();
        useTree.getState().loadTree();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [auth]);

  // ---------------------------------------------------------------- context (active notebook / section / page)
  const pages = useTree((s) => s.pages);
  const sections = useTree((s) => s.sections);
  const notebooks = useTree((s) => s.notebooks);
  const activePage = route.kind === "page" ? pages.find((p) => p.id === route.id) : undefined;
  const routeSectionId = route.kind === "section" ? route.id : activePage?.section_id ?? null;
  const activeSectionId = routeSectionId;
  const activeSection = sections.find((s) => s.id === activeSectionId);
  const activeNotebookId = route.kind === "notebook" ? route.id : activeSection?.notebook_id ?? null;

  // close drawer on navigation
  const [prevRoute, setPrevRoute] = useState(route);
  if (prevRoute !== route) {
    setPrevRoute(route);
    if (drawer) setDrawer(false);
  }

  // ---------------------------------------------------------------- keyboard shortcuts
  const createPage = useCreatePage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSwitcher((o) => !o);
      } else if (e.altKey && e.key.toLowerCase() === "n" && activeSectionId) {
        e.preventDefault();
        createPage(activeSectionId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeSectionId, createPage]);

  if (auth !== "in")
    return (
      <div className="flex h-dvh items-center justify-center text-muted">
        <Loader2 className="animate-spin" />
      </div>
    );

  // ---------------------------------------------------------------- mobile top bar info
  const { title: barTitle, back } = topBar(route, { activePage, activeSection, notebooks, sections, pages });
  const showPageList = !!activeSectionId && (route.kind === "page" || route.kind === "section");

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      {/* Sidebar (desktop) */}
      <aside className="hidden w-64 shrink-0 border-r border-line bg-surface lg:block">
        <Sidebar route={route} activeNotebookId={activeNotebookId} activeSectionId={activeSectionId} onOpenSwitcher={() => setSwitcher(true)} />
      </aside>

      {/* Sidebar drawer (phones / tablets) */}
      <div className={clsx("fixed inset-0 z-50 lg:hidden", drawer ? "pointer-events-auto" : "pointer-events-none")}>
        <div className={clsx("absolute inset-0 bg-black/40 transition-opacity", drawer ? "opacity-100" : "opacity-0")} onClick={() => setDrawer(false)} />
        <aside
          className={clsx(
            "absolute inset-y-0 left-0 w-[85vw] max-w-[320px] border-r border-line bg-surface shadow-pop transition-transform safe-top",
            drawer ? "translate-x-0" : "-translate-x-full",
          )}
        >
          <Sidebar
            route={route}
            activeNotebookId={activeNotebookId}
            activeSectionId={activeSectionId}
            onNavigate={() => setDrawer(false)}
            onOpenSwitcher={() => setSwitcher(true)}
          />
        </aside>
      </div>

      {/* Page list column (tablet + desktop) */}
      {showPageList && (
        <aside className="hidden w-64 shrink-0 border-r border-line bg-surface/60 md:block">
          <PageList sectionId={activeSectionId!} activePageId={route.kind === "page" ? route.id : null} />
        </aside>
      )}

      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top bar (phones / tablets) */}
        <header className="safe-top shrink-0 border-b border-line bg-surface lg:hidden">
          <div className="flex h-14 items-center gap-1 px-2">
            {back ? (
              <button className="icon-btn size-10 md:hidden" onClick={() => router.push(back)} aria-label={tr("Back", "Zpět")}>
                <ArrowLeft size={20} />
              </button>
            ) : null}
            <button className={clsx("icon-btn size-10", back && "hidden md:inline-flex")} onClick={() => setDrawer(true)} aria-label={tr("Open menu", "Otevřít menu")}>
              <MenuIcon size={20} />
            </button>
            <div className="min-w-0 flex-1 truncate px-1 font-semibold">{barTitle}</div>
            <button className="icon-btn size-10" onClick={() => setSwitcher(true)} aria-label={tr("Search", "Hledat")}>
              <Search size={20} />
            </button>
            {back && (
              <button className="icon-btn size-10 md:hidden" onClick={() => setDrawer(true)} aria-label={tr("Open menu", "Otevřít menu")}>
                <MenuIcon size={20} />
              </button>
            )}
          </div>
        </header>

        <div id="main-scroll" className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {!loaded ? (
            <div className="flex h-full items-center justify-center text-muted">
              <Loader2 className="animate-spin" />
            </div>
          ) : loadError ? (
            <div className="mx-auto max-w-md px-4 py-16 text-center">
              <p className="font-medium text-danger">{tr("Couldn't load your notebooks.", "Sešity se nepodařilo načíst.")}</p>
              <p className="mt-1 text-sm text-muted">{loadError}</p>
              <button className="btn-outline mt-4" onClick={() => useTree.getState().loadTree()}>
                {tr("Try again", "Zkusit znovu")}
              </button>
            </div>
          ) : (
            <View route={route} />
          )}
        </div>
        <MiniPlayer hidden={route.kind === "music"} />
      </main>

      <QuickSwitcher open={switcher} onClose={() => setSwitcher(false)} />
      <DiceRoller />
      <RollHint />
      <DialogHost />
      <MusicPickerHost />
      <ToastHost />
      <PwaRegister />
    </div>
  );
}

function View({ route }: { route: Route }) {
  switch (route.kind) {
    case "home":
      return <HomeView />;
    case "notebook":
      return <NotebookView id={route.id} />;
    case "section":
      return <SectionView id={route.id} />;
    case "page":
      return <PageView key={route.id} id={route.id} />;
    case "search":
      return <SearchView />;
    case "tag":
      return <TagView tag={route.tag} />;
    case "trash":
      return <TrashView />;
    case "settings":
      return <SettingsView />;
    case "encounters":
      return <EncountersView />;
    case "encounter":
      return <EncounterTracker key={route.id} id={route.id} />;
    case "generators":
      return <GeneratorsView />;
    case "music":
      return <MusicView />;
    case "campaign":
      return <CampaignView key={route.id ?? ""} id={route.id} tab={route.tab} />;
    case "characters":
      return <CharactersView />;
    case "character":
      return <CharacterPage key={route.id} id={route.id} />;
  }
}

function topBar(
  route: Route,
  ctx: {
    activePage?: { title: string; section_id: string; parent_id: string | null };
    activeSection?: { id: string; title: string; notebook_id: string };
    notebooks: { id: string; title: string }[];
    sections: { id: string; title: string }[];
    pages: { id: string }[];
  },
): { title: string; back: string | null } {
  switch (route.kind) {
    case "page":
      return {
        title: ctx.activeSection?.title ?? pageTitle(ctx.activePage),
        back: ctx.activePage?.parent_id ? href.page(ctx.activePage.parent_id) : ctx.activePage ? href.section(ctx.activePage.section_id) : href.home(),
      };
    case "section":
      return { title: ctx.activeSection?.title ?? tr("Section", "Oddíl"), back: ctx.activeSection ? href.notebook(ctx.activeSection.notebook_id) : href.home() };
    case "notebook":
      return { title: ctx.notebooks.find((n) => n.id === route.id)?.title ?? tr("Notebook", "Sešit"), back: href.home() };
    case "search":
      return { title: tr("Search", "Hledat"), back: null };
    case "tag":
      return { title: `#${route.tag}`, back: href.search() };
    case "trash":
      return { title: tr("Trash", "Koš"), back: null };
    case "settings":
      return { title: tr("Settings", "Nastavení"), back: null };
    case "encounters":
      return { title: tr("Combat tracker", "Boj (iniciativa)"), back: null };
    case "encounter":
      return { title: tr("Encounter", "Střetnutí"), back: href.encounters() };
    case "generators":
      return { title: tr("NPCs & generators", "Postavy a generátory"), back: null };
    case "music":
      return { title: tr("Music", "Hudba"), back: null };
    case "campaign":
      return { title: tr("Campaign", "Kampaň"), back: null };
    case "characters":
      return { title: tr("Character sheets", "Deníky postav"), back: null };
    case "character":
      return { title: tr("Character sheet", "Deník postavy"), back: href.characters() };
    default:
      return { title: "Wolf Notes", back: null };
  }
}
