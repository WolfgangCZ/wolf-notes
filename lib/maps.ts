/**
 * Maps with pins inside pages (TipTap node "map", see components/editor/nodes/MapBlock.tsx).
 *
 * Two kinds:
 *  - "image": the user's own map picture (storage path in bucket "images"), pins in picture coordinates.
 *  - "geo":   a real-world map built from tiles (OpenStreetMap + historical layers), pins in Web Mercator.
 *
 * All positions use one "unit" coordinate system so the viewer code is shared:
 *  - geo:   u = 0..1 west→east, v = 0..1 north→south (Web Mercator, like tile coordinates at zoom 0)
 *  - image: u = 0..1 across the picture width, v = 0..aspect (aspect = height / width)
 * On screen: x = (u - view.u) * S + W / 2, with S = 256 · 2^zoom.
 */
import { tr } from "./i18n";

export type MapKind = "image" | "geo";

export const PIN_COLORS = ["red", "blue", "green", "amber", "violet", "black"] as const;
export type PinColor = (typeof PIN_COLORS)[number];
/** Pin fill colours (user content on top of the map, the same in light and dark mode). */
export const PIN_HEX: Record<PinColor, string> = {
  red: "#dc2626",
  blue: "#2563eb",
  green: "#16a34a",
  amber: "#d97706",
  violet: "#7c3aed",
  black: "#1f2937",
};

export interface MapPin {
  id: string;
  u: number;
  v: number;
  label: string;
  note?: string;
  color?: PinColor;
  /** Linked page (e.g. a location in the campaign). */
  pageId?: string | null;
}

/** Saved view: centre, zoom and the viewport width it was saved at (previews rescale to their own width). */
export interface MapView {
  u: number;
  v: number;
  zoom: number;
  w: number;
}

export interface MapAttrs {
  id: string;
  kind: MapKind;
  title: string;
  /** image: storage path */
  path: string | null;
  /** image: height / width */
  aspect: number;
  /** geo: layer id (see GEO_LAYERS) */
  layer: string;
  /** geo: opacity of a historical layer over today's map (0.2–1) */
  opacity: number;
  pins: MapPin[];
  view: MapView | null;
}

// ------------------------------------------------------------------ projection

export const lonLatToUnit = (lon: number, lat: number): [number, number] => {
  const φ = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(φ) + 1 / Math.cos(φ)) / Math.PI) / 2];
};

export const unitToLonLat = (u: number, v: number): [number, number] => [
  u * 360 - 180,
  (Math.atan(Math.sinh(Math.PI * (1 - 2 * v))) * 180) / Math.PI,
];

/** Vyšší Brod (Hohenfurth) – default centre of a new historical map. */
export const VYSSI_BROD: [number, number] = lonLatToUnit(14.3114, 48.6197);

// ------------------------------------------------------------------ tile layers

export interface GeoLayer {
  id: string;
  label: string;
  /** One line under the layer picker. */
  note: string;
  attribution: string;
  maxZoom: number;
  /** Geographic coverage [west, south, east, north]; outside it no tiles are requested. */
  bounds?: [number, number, number, number];
  url: (z: number, x: number, y: number) => string;
}

const M = 20037508.342789244;
/** Web Mercator bbox of a tile for ArcGIS export requests. */
const tileBbox = (z: number, x: number, y: number) => {
  const span = (2 * M) / 2 ** z;
  const minx = -M + x * span;
  const maxy = M - y * span;
  return `${minx.toFixed(2)},${(maxy - span).toFixed(2)},${(minx + span).toFixed(2)},${maxy.toFixed(2)}`;
};
/** 512 px images for 256 px tiles = sharp on phones / retina. */
const arcgisExport = (service: string) => (z: number, x: number, y: number) =>
  `${service}/export?bbox=${tileBbox(z, x, y)}&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&transparent=false&f=image`;
const arcgisImage = (service: string, rule: string) => (z: number, x: number, y: number) =>
  `${service}/exportImage?bbox=${tileBbox(z, x, y)}&bboxSR=3857&imageSR=3857&size=512,512&format=jpg&renderingRule=${encodeURIComponent(
    JSON.stringify({ rasterFunction: rule }),
  )}&f=image`;

const JCK = "https://gis.kraj-jihocesky.cz/arcgis/rest/services/podkladove";
const SOUTH_BOHEMIA: [number, number, number, number] = [13.45, 48.5, 15.65, 49.65];
const CZECHIA: [number, number, number, number] = [12.05, 48.5, 18.9, 51.1];

export const OSM_ID = "osm";

/** Built at call time so the texts follow the current UI language. */
export function geoLayers(): GeoLayer[] {
  return [
    {
      id: "cadastre",
      label: tr("Stable cadastre (1826–1843)", "Stabilní katastr (1826–1843)"),
      note: tr(
        "Imperial imprints of the stable cadastre – South Bohemia only.",
        "Císařské otisky stabilního katastru – jen Jihočeský kraj.",
      ),
      attribution: "Jihočeský kraj · ČÚZK · © OpenStreetMap",
      maxZoom: 19,
      bounds: SOUTH_BOHEMIA,
      url: arcgisExport(`${JCK}/cisarske_otisky/MapServer`),
    },
    {
      id: "relief",
      label: tr("Terrain relief", "Reliéf terénu"),
      note: tr(
        "Bare landscape without buildings – closest to what the land looked like. Whole Czechia.",
        "Holá krajina bez staveb – nejblíž tomu, jak kraj vypadal. Celá ČR.",
      ),
      attribution: "ČÚZK DMR 5G · © OpenStreetMap",
      maxZoom: 18,
      bounds: CZECHIA,
      url: arcgisImage("https://ags.cuzk.gov.cz/arcgis2/rest/services/dmr5g/ImageServer", "GrayscaleHillshade"),
    },
    {
      id: "aerial1950",
      label: tr("Aerial photos 1950", "Letecké snímky 1950"),
      note: tr(
        "Before the Lipno dam and modern estates – South Bohemia only.",
        "Ještě před Lipnem a sídlišti – jen Jihočeský kraj.",
      ),
      attribution: "Jihočeský kraj · VGHMÚř · © OpenStreetMap",
      maxZoom: 18,
      bounds: SOUTH_BOHEMIA,
      url: arcgisExport(`${JCK}/orto1950/MapServer`),
    },
    {
      id: OSM_ID,
      label: tr("Today (OpenStreetMap)", "Dnešní mapa (OpenStreetMap)"),
      note: tr("Today's map of the whole world.", "Dnešní mapa celého světa."),
      attribution: "© OpenStreetMap",
      maxZoom: 19,
      url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    },
  ];
}

export const geoLayer = (id: string) => {
  const all = geoLayers();
  return all.find((l) => l.id === id) ?? all[0];
};

/** Does tile (z, x, y) touch the layer's coverage? */
export function tileInBounds(l: GeoLayer, z: number, x: number, y: number): boolean {
  if (!l.bounds) return true;
  const n = 2 ** z;
  const [w, s, e, nn] = l.bounds;
  const [u0, v0] = lonLatToUnit(w, nn);
  const [u1, v1] = lonLatToUnit(e, s);
  return (x + 1) / n > u0 && x / n < u1 && (y + 1) / n > v0 && y / n < v1;
}

// ------------------------------------------------------------------ helpers

export const newId = () =>
  typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now();

export function defaultGeoMap(): MapAttrs {
  return {
    id: newId(),
    kind: "geo",
    title: tr("Map", "Mapa"),
    path: null,
    aspect: 1,
    layer: "cadastre",
    opacity: 1,
    pins: [],
    view: { u: VYSSI_BROD[0], v: VYSSI_BROD[1], zoom: 14, w: 800 },
  };
}

/** "osm.org" link to the pin's place (geo maps). */
export function osmLink(u: number, v: number, zoom = 16): string {
  const [lon, lat] = unitToLonLat(u, v);
  return `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=${zoom}/${lat.toFixed(5)}/${lon.toFixed(5)}`;
}

/** Parse pins / view from stored JSON defensively. */
export function cleanPins(raw: unknown): MapPin[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p): p is MapPin => !!p && typeof p === "object" && typeof p.u === "number" && typeof p.v === "number")
    .map((p) => ({
      id: String(p.id || newId()),
      u: p.u,
      v: p.v,
      label: String(p.label ?? ""),
      note: p.note ? String(p.note) : undefined,
      color: PIN_COLORS.includes(p.color as PinColor) ? p.color : undefined,
      pageId: p.pageId ? String(p.pageId) : null,
    }));
}

export function cleanView(raw: unknown): MapView | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Partial<MapView>;
  if (![v.u, v.v, v.zoom].every((x) => typeof x === "number" && Number.isFinite(x))) return null;
  return { u: v.u!, v: v.v!, zoom: v.zoom!, w: typeof v.w === "number" && v.w > 0 ? v.w : 800 };
}

/** Search a place by name (OpenStreetMap Nominatim; only on the user's explicit search). */
export async function searchPlace(q: string): Promise<{ label: string; u: number; v: number }[]> {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&accept-language=${tr("en", "cs")}&q=${encodeURIComponent(q)}`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = (await res.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => {
    const [u, v] = lonLatToUnit(parseFloat(r.lon), parseFloat(r.lat));
    return { label: r.display_name, u, v };
  });
}
