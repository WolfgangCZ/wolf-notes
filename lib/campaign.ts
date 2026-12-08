/**
 * Campaigns = notebooks with `kind = 'campaign'`. Each has sections with a `role` (info, characters,
 * locations, items, sessions, maps) so generators can file their results into the right one, even
 * after the user renames a section. Everything inside stays ordinary pages (search, links, images).
 */
import { useShallow } from "zustand/react/shallow";
import { analyzeDoc } from "./doc-utils";
import { tr } from "./i18n";
import { useTree } from "./store";
import { supabase } from "./supabase";
import type { JSONContent, Notebook, SectionRole } from "./types";

export interface RoleDef {
  role: SectionRole;
  title: () => string;
  color: string;
}

/** Sections a new campaign gets, in this order. */
export const CAMPAIGN_ROLES: RoleDef[] = [
  { role: "info", title: () => tr("Information", "Informace"), color: "#8b5cf6" },
  { role: "characters", title: () => tr("Characters", "Postavy"), color: "#0090ff" },
  { role: "locations", title: () => tr("Locations", "Lokace"), color: "#30a46c" },
  { role: "items", title: () => tr("Items", "Předměty"), color: "#d6a400" },
  { role: "sessions", title: () => tr("Sessions", "Sezení"), color: "#f76b15" },
  { role: "maps", title: () => tr("Maps", "Mapy"), color: "#12a594" },
];

export const roleTitle = (role: SectionRole) => CAMPAIGN_ROLES.find((r) => r.role === role)?.title() ?? role;

/** Section titles that mean a role when converting an existing notebook ("Postavy" → characters). */
const ROLE_ALIASES: Record<SectionRole, string[]> = {
  info: ["informace", "info", "information", "přehled", "overview", "lore", "svět", "world"],
  characters: ["postavy", "characters", "npc", "npcs", "cp", "nps", "lidé", "people", "družina", "party"],
  locations: ["lokace", "locations", "místa", "places", "města", "towns"],
  items: ["předměty", "items", "věci", "loot", "poklady", "treasure"],
  sessions: ["sezení", "sessions", "deník", "log", "hry", "games"],
  maps: ["mapy", "maps", "mapa", "map"],
};

export const isCampaign = (nb: Pick<Notebook, "kind"> | null | undefined) => nb?.kind === "campaign";

/** Campaign notebooks, in sidebar order. */
export const useCampaigns = () => useTree(useShallow((s) => s.notebooks.filter((n) => n.kind === "campaign")));

export function campaignSection(notebookId: string, role: SectionRole) {
  return useTree.getState().sections.find((s) => s.notebook_id === notebookId && s.role === role);
}

/** Id of the campaign section with `role`, creating it when missing. */
export async function ensureCampaignSection(notebookId: string, role: SectionRole): Promise<string> {
  const found = campaignSection(notebookId, role);
  if (found) return found.id;
  const def = CAMPAIGN_ROLES.find((r) => r.role === role);
  const s = await useTree.getState().createSection(notebookId, def?.title() ?? role, { role, color: def?.color ?? null });
  return s.id;
}

/** Create a page with content and fill the derived columns (search text, tags, links) right away. */
export async function createFilledPage(sectionId: string, title: string, content: JSONContent): Promise<string> {
  const page = await useTree.getState().createPage(sectionId, { title, content });
  const info = analyzeDoc(content);
  await supabase()
    .from("pages")
    .update({ content_text: info.text, link_ids: info.linkIds, tags: info.tags, image_paths: info.imagePaths })
    .eq("id", page.id);
  return page.id;
}

const h = (text: string): JSONContent => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const p = (text?: string): JSONContent => (text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" });
const hint = (text: string): JSONContent => ({ type: "paragraph", content: [{ type: "text", text, marks: [{ type: "italic" }] }] });

function overviewDoc(): JSONContent {
  return {
    type: "doc",
    content: [
      {
        type: "callout",
        attrs: { variant: "info" },
        content: [
          p(
            tr(
              "Campaign overview. Characters, locations and items from the generators are saved into this campaign's sections.",
              "Přehled kampaně. Postavy, lokace a předměty z generátorů se ukládají do oddílů této kampaně.",
            ),
          ),
        ],
      },
      h(tr("Setting", "Prostředí")),
      hint(tr("Where and when the game takes place, tone, table rules…", "Kde a kdy se hra odehrává, tón hry, pravidla u stolu…")),
      h(tr("Main plot", "Hlavní zápletka")),
      p(),
      h(tr("Factions and powers", "Frakce a mocní")),
      p(),
      h(tr("The party", "Družina")),
      p(),
      h(tr("Open threads", "Otevřené zápletky")),
      p(),
    ],
  };
}

/** New campaign notebook with its sections and an overview page. Returns the overview page id. */
export async function createCampaign(title: string): Promise<{ notebookId: string; pageId: string }> {
  const tree = useTree.getState();
  const nb = await tree.createNotebook(title, { kind: "campaign" });
  let infoId = "";
  for (const r of CAMPAIGN_ROLES) {
    const s = await tree.createSection(nb.id, r.title(), { role: r.role, color: r.color });
    if (r.role === "info") infoId = s.id;
  }
  const pageId = await createFilledPage(infoId, title, overviewDoc());
  return { notebookId: nb.id, pageId };
}

/**
 * Turn an existing notebook into a campaign: sections whose names match a role get it, missing
 * roles get new sections. Nothing is deleted or renamed.
 */
export async function convertToCampaign(nb: Notebook): Promise<void> {
  const tree = useTree.getState();
  await tree.updateNotebook(nb.id, { kind: "campaign" });
  const secs = tree.sections.filter((s) => s.notebook_id === nb.id);
  const taken = new Set(secs.map((s) => s.role).filter(Boolean));
  for (const r of CAMPAIGN_ROLES) {
    if (taken.has(r.role)) continue;
    const match = secs.find((s) => !s.role && ROLE_ALIASES[r.role].includes(s.title.trim().toLowerCase()));
    if (match) await tree.updateSection(match.id, { role: r.role });
    else await tree.createSection(nb.id, r.title(), { role: r.role, color: r.color });
    taken.add(r.role);
  }
}

/** Back to a plain notebook (sections and pages stay). */
export async function endCampaign(nb: Notebook): Promise<void> {
  await useTree.getState().updateNotebook(nb.id, { kind: null });
}
