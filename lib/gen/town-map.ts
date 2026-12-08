/**
 * Light "DM sketch" of a settlement as SVG: river, roads, walls with gates, square / green, houses,
 * church, castle, monastery, mines, fields, forest and numbered markers for the described places.
 * Deterministic for a seed (redrawing = new seed). Not a battle map – just orientation for the DM.
 */
import { seededRng, type Rng } from "./random";

export interface TownMapSpec {
  seed: number;
  village: boolean;
  houses: number;
  walls: boolean;
  castle: boolean;
  monastery: boolean;
  river: boolean;
  mining: boolean;
  /** Numbered places: `where` = square | church | castle | monastery | gate | river | edge | outside | street. */
  places: { n: number; where: string; kind?: string }[];
  /** "S" (sever) or "N" */
  north?: string;
}

type Pt = [number, number];

export const MAP_W = 600;
export const MAP_H = 420;

const P = {
  ground: "#f3ead3",
  field: "#e6d9b0",
  fieldLine: "#d4c393",
  forest: "#9fb889",
  forestDark: "#7f9c6c",
  water: "#9cc3dd",
  waterEdge: "#7aa9c8",
  road: "#d8c7a0",
  roadEdge: "#c4b089",
  house: "#a8885c",
  houseEdge: "#6b5236",
  wall: "#5b4630",
  stone: "#8d7a62",
  church: "#4a3a28",
  square: "#e9dcb9",
  marker: "#7c3aed",
  markerText: "#ffffff",
  text: "#3b2f20",
};

const add = (a: Pt, b: Pt): Pt => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Pt, k: number): Pt => [a[0] * k, a[1] * k];
const dir = (ang: number): Pt => [Math.cos(ang), Math.sin(ang)];
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const f = (n: number) => Math.round(n * 10) / 10;
const inside = (p: Pt, m = 0) => p[0] > m && p[0] < MAP_W - m && p[1] > m && p[1] < MAP_H - m;

function distToPolyline(p: Pt, line: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i];
    const b = line[i + 1];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
    best = Math.min(best, dist(p, [a[0] + t * dx, a[1] + t * dy]));
  }
  return best;
}

function segIntersect(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const r = [b[0] - a[0], b[1] - a[1]];
  const s = [d[0] - c[0], d[1] - c[1]];
  const den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den;
  const u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + t * r[0], a[1] + t * r[1]] : null;
}

function firstCrossing(line: Pt[], other: Pt[], closed = false): { p: Pt; i: number } | null {
  const o = closed ? [...other, other[0]] : other;
  for (let i = 0; i < line.length - 1; i++)
    for (let j = 0; j < o.length - 1; j++) {
      const x = segIntersect(line[i], line[i + 1], o[j], o[j + 1]);
      if (x) return { p: x, i };
    }
  return null;
}

const smoothPath = (pts: Pt[], close = false) => {
  if (pts.length < 2) return "";
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const cur = pts[i];
    const mid: Pt = [(prev[0] + cur[0]) / 2, (prev[1] + cur[1]) / 2];
    d += i === 1 ? ` L${f(mid[0])},${f(mid[1])}` : ` Q${f(prev[0])},${f(prev[1])} ${f(mid[0])},${f(mid[1])}`;
  }
  const last = pts[pts.length - 1];
  d += ` L${f(last[0])},${f(last[1])}`;
  return close ? d + " Z" : d;
};

const rect = (c: Pt, w: number, h: number, ang: number, fill: string, stroke: string, sw = 0.8, extra = "") =>
  `<rect x="${f(-w / 2)}" y="${f(-h / 2)}" width="${f(w)}" height="${f(h)}" transform="translate(${f(c[0])} ${f(c[1])}) rotate(${f((ang * 180) / Math.PI)})" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${extra}/>`;

/** Build the SVG markup. */
export function townMapSvg(spec: TownMapSpec): string {
  const rng: Rng = seededRng(spec.seed);
  const r = (a: number, b: number) => a + rng() * (b - a);
  const out: string[] = [];
  const top: string[] = [];
  const c: Pt = [MAP_W / 2 + r(-30, 30), MAP_H / 2 + r(-20, 20)];
  const R = spec.village ? 62 + spec.houses * 1.2 : Math.min(170, 70 + spec.houses * 0.75);
  const reserved: { p: Pt; r: number }[] = [];
  const free = (p: Pt, rad: number) => reserved.every((x) => dist(p, x.p) > x.r + rad);

  // ---------------------------------------------------------------- river
  let river: Pt[] = [];
  const riverW = spec.village ? 12 : 18;
  let riverNormal: Pt = [0, 1];
  if (spec.river) {
    const ang = r(0, Math.PI);
    const d = dir(ang);
    riverNormal = [-d[1], d[0]];
    const off = (spec.village ? R * 0.55 : R * 0.7) + r(0, 20);
    const phase = r(0, 6);
    for (let t = -520; t <= 520; t += 14) {
      const base = add(add(c, mul(riverNormal, off)), mul(d, t));
      river.push(add(base, mul(riverNormal, Math.sin(t / 55 + phase) * 14)));
    }
    river = river.filter((p) => inside(p, -40));
  }
  const nearRiver = (p: Pt, m: number) => river.length > 0 && distToPolyline(p, river) < riverW / 2 + m;
  const awayFromRiver: Pt = mul(riverNormal, -1);

  // ---------------------------------------------------------------- background: fields + forest
  const fieldCount = spec.village ? 9 : 6;
  for (let i = 0; i < fieldCount; i++) {
    const a = r(0, Math.PI * 2);
    const p = add(c, mul(dir(a), R + r(25, 110)));
    if (!inside(p, 10) || nearRiver(p, 25)) continue;
    const w = r(40, 75);
    const h = r(22, 38);
    const ang = a + r(-0.3, 0.3);
    out.push(rect(p, w, h, ang, P.field, P.fieldLine, 0.8));
    for (let k = 1; k < 4; k++) {
      const y = -h / 2 + (h * k) / 4;
      out.push(
        `<line x1="${f(-w / 2)}" y1="${f(y)}" x2="${f(w / 2)}" y2="${f(y)}" transform="translate(${f(p[0])} ${f(p[1])}) rotate(${f((ang * 180) / Math.PI)})" stroke="${P.fieldLine}" stroke-width="0.7"/>`,
      );
    }
  }
  const forests = 4 + Math.floor(r(0, 3));
  for (let i = 0; i < forests; i++) {
    const a = r(0, Math.PI * 2);
    const p = add(c, mul(dir(a), R + r(110, 260)));
    if (!inside(p, -10)) continue;
    for (let k = 0; k < 22; k++) {
      const q = add(p, [r(-38, 38), r(-28, 28)]);
      if (nearRiver(q, 6) || dist(q, c) < R + 60) continue;
      out.push(`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="${f(r(4, 7.5))}" fill="${rng() < 0.3 ? P.forestDark : P.forest}"/>`);
    }
  }

  // ---------------------------------------------------------------- river drawing
  if (river.length) {
    const d = smoothPath(river);
    out.push(`<path d="${d}" fill="none" stroke="${P.waterEdge}" stroke-width="${riverW + 3}" stroke-linecap="round"/>`);
    out.push(`<path d="${d}" fill="none" stroke="${P.water}" stroke-width="${riverW}" stroke-linecap="round"/>`);
  }

  // ---------------------------------------------------------------- pond (villages)
  if (spec.village && (!spec.river || rng() < 0.4)) {
    for (let k = 0; k < 12; k++) {
      const p = add(c, mul(dir(r(0, Math.PI * 2)), R * r(0.9, 1.3)));
      if (inside(p, 30) && !nearRiver(p, 30)) {
        out.push(`<ellipse cx="${f(p[0])}" cy="${f(p[1])}" rx="${f(r(18, 28))}" ry="${f(r(10, 16))}" fill="${P.water}" stroke="${P.waterEdge}" stroke-width="1.5"/>`);
        reserved.push({ p, r: 30 });
        break;
      }
    }
  }

  // ---------------------------------------------------------------- roads
  const roadCount = spec.village ? 2 + (rng() < 0.4 ? 1 : 0) : spec.walls ? 3 + (rng() < 0.5 ? 1 : 0) : 3;
  const a0 = r(0, Math.PI * 2);
  const roads: Pt[][] = [];
  for (let i = 0; i < roadCount; i++) {
    const ang = spec.village && i === 1 ? a0 + Math.PI + r(-0.3, 0.3) : a0 + (i * Math.PI * 2) / roadCount + r(-0.35, 0.35);
    const pts: Pt[] = [c];
    let p = c;
    let a = ang;
    for (let k = 0; k < 60 && inside(p, -30); k++) {
      a += r(-0.12, 0.12);
      p = add(p, mul(dir(a), 18));
      pts.push(p);
    }
    roads.push(pts);
  }
  // secondary ring street (towns)
  const ring: Pt[] = [];
  if (!spec.village) {
    for (let i = 0; i < 14; i++) ring.push(add(c, mul(dir((i / 14) * Math.PI * 2), R * r(0.55, 0.65))));
  }
  for (const rd of roads) out.push(`<path d="${smoothPath(rd)}" fill="none" stroke="${P.roadEdge}" stroke-width="${spec.village ? 7 : 9}" stroke-linecap="round"/>`);
  if (ring.length) out.push(`<path d="${smoothPath([...ring, ring[0], ring[1]])}" fill="none" stroke="${P.roadEdge}" stroke-width="6"/>`);
  for (const rd of roads) out.push(`<path d="${smoothPath(rd)}" fill="none" stroke="${P.road}" stroke-width="${spec.village ? 5 : 7}" stroke-linecap="round"/>`);
  if (ring.length) out.push(`<path d="${smoothPath([...ring, ring[0], ring[1]])}" fill="none" stroke="${P.road}" stroke-width="4"/>`);

  // bridges / fords
  const bridges: Pt[] = [];
  if (river.length)
    for (const rd of roads) {
      const x = firstCrossing(rd, river);
      if (x) {
        const a = Math.atan2(rd[x.i + 1][1] - rd[x.i][1], rd[x.i + 1][0] - rd[x.i][0]);
        top.push(rect(x.p, riverW + 12, 8, a, P.stone, P.wall, 1));
        bridges.push(x.p);
      }
    }

  // ---------------------------------------------------------------- walls + gates
  let wall: Pt[] = [];
  const gates: { p: Pt; a: number }[] = [];
  if (spec.walls) {
    const n = 13;
    for (let i = 0; i < n; i++) wall.push(add(c, mul(dir((i / n) * Math.PI * 2), R * r(0.95, 1.07))));
    // keep the wall out of the river: pull vertices in
    wall = wall.map((p) => {
      let q = p;
      for (let k = 0; k < 10 && nearRiver(q, 8); k++) q = add(q, mul([c[0] - q[0], c[1] - q[1]], 0.08));
      return q;
    });
    for (const rd of roads) {
      const x = firstCrossing(rd, wall, true);
      if (x) gates.push({ p: x.p, a: Math.atan2(rd[x.i + 1][1] - rd[x.i][1], rd[x.i + 1][0] - rd[x.i][0]) });
    }
  }

  // ---------------------------------------------------------------- square / green, church, monastery, castle, mines
  const sqW = spec.village ? 46 : 34 + spec.houses * 0.18;
  const sqH = spec.village ? 30 : sqW * 0.72;
  const sqA = r(-0.4, 0.4);
  out.push(
    spec.village
      ? `<ellipse cx="${f(c[0])}" cy="${f(c[1])}" rx="${f(sqW / 2)}" ry="${f(sqH / 2)}" transform="rotate(${f((sqA * 180) / Math.PI)} ${f(c[0])} ${f(c[1])})" fill="#cfdcaa" stroke="${P.roadEdge}" stroke-width="1"/>`
      : rect(c, sqW, sqH, sqA, P.square, P.roadEdge, 1),
  );
  reserved.push({ p: c, r: Math.max(sqW, sqH) / 2 + 4 });

  const placeOnRing = (dist0: number, rad: number, prefer?: Pt): Pt => {
    for (let k = 0; k < 40; k++) {
      let a = r(0, Math.PI * 2);
      if (prefer && k < 20) a = Math.atan2(prefer[1], prefer[0]) + r(-0.9, 0.9);
      const p = add(c, mul(dir(a), dist0 * r(0.9, 1.1)));
      if (inside(p, rad + 4) && free(p, rad) && !nearRiver(p, rad)) return p;
    }
    return add(c, mul(dir(r(0, 6.28)), dist0));
  };

  const church = placeOnRing(Math.max(sqW, sqH) / 2 + 20, 16);
  reserved.push({ p: church, r: 18 });
  const ca = r(0, Math.PI);
  top.push(rect(church, 26, 12, ca, P.church, P.church, 0.5));
  top.push(rect(add(church, mul(dir(ca), -15)), 9, 9, ca, P.church, P.church, 0.5));
  if (spec.village) top.push(`<circle cx="${f(church[0])}" cy="${f(church[1])}" r="20" fill="none" stroke="${P.wall}" stroke-width="0.8" stroke-dasharray="2 2"/>`);

  let monastery: Pt | null = null;
  if (spec.monastery) {
    monastery = placeOnRing(spec.walls ? R * 0.72 : R + 30, 22);
    reserved.push({ p: monastery, r: 26 });
    const ma = r(-0.5, 0.5);
    top.push(rect(monastery, 38, 30, ma, P.stone, P.wall, 1.2));
    top.push(rect(monastery, 18, 12, ma, "#cfdcaa", P.wall, 0.8));
    top.push(rect(add(monastery, mul(dir(ma), -24)), 10, 18, ma, P.church, P.church, 0.5));
  }

  let castle: Pt | null = null;
  if (spec.castle) {
    castle = placeOnRing(R + (spec.village ? 48 : 44), 30, spec.river ? awayFromRiver : undefined);
    reserved.push({ p: castle, r: 34 });
    out.push(`<circle cx="${f(castle[0])}" cy="${f(castle[1])}" r="34" fill="none" stroke="${P.fieldLine}" stroke-width="1.2" stroke-dasharray="3 3"/>`);
    out.push(`<circle cx="${f(castle[0])}" cy="${f(castle[1])}" r="26" fill="none" stroke="${P.fieldLine}" stroke-width="1.2" stroke-dasharray="3 3"/>`);
    const poly: Pt[] = [];
    for (let i = 0; i < 6; i++) poly.push(add(castle, mul(dir((i / 6) * Math.PI * 2 + r(-0.2, 0.2)), r(12, 17))));
    top.push(`<path d="${smoothPath(poly, true).replace(/Q/g, "L")}" fill="${P.stone}" stroke="${P.wall}" stroke-width="2.2" stroke-linejoin="round"/>`);
    for (const q of poly.filter((_, i) => i % 2 === 0)) top.push(`<circle cx="${f(q[0])}" cy="${f(q[1])}" r="3.8" fill="${P.wall}"/>`);
    top.push(rect(castle, 8, 8, 0, P.church, P.church, 0.5));
    // path from the castle to the nearest road
    out.push(`<path d="M${f(castle[0])},${f(castle[1])} L${f(c[0] + (castle[0] - c[0]) * 0.55)},${f(c[1] + (castle[1] - c[1]) * 0.55)}" stroke="${P.road}" stroke-width="3" stroke-dasharray="4 3"/>`);
  }

  let mine: Pt | null = null;
  if (spec.mining) {
    mine = placeOnRing(R + 70, 30);
    reserved.push({ p: mine, r: 30 });
    for (let k = 0; k < 7; k++) {
      const q = add(mine, [r(-26, 26), r(-18, 18)]);
      const s = r(5, 9);
      top.push(`<path d="M${f(q[0] - s)},${f(q[1] + s * 0.6)} L${f(q[0])},${f(q[1] - s * 0.7)} L${f(q[0] + s)},${f(q[1] + s * 0.6)} Z" fill="${P.stone}" stroke="${P.wall}" stroke-width="0.8"/>`);
    }
  }

  // ---------------------------------------------------------------- houses
  const houses: { p: Pt; a: number }[] = [];
  const maxR = spec.walls ? R * 0.93 : spec.village ? R * 1.15 : R * 1.05;
  const tryHouse = (p: Pt, a: number, w: number, h: number) => {
    if (houses.length >= spec.houses) return;
    if (!inside(p, 8) || nearRiver(p, 11) || !free(p, 5)) return;
    if (spec.walls && wall.length && distToPolyline(p, [...wall, wall[0]]) < 9) return;
    if (houses.some((x) => dist(x.p, p) < 9.5)) return;
    for (const rd of roads) if (distToPolyline(p, rd) < 6) return;
    if (ring.length && distToPolyline(p, [...ring, ring[0]]) < 5) return;
    houses.push({ p, a });
    out.push(rect(p, w, h, a, P.house, P.houseEdge, 0.7));
  };
  const along = (line: Pt[], limit: number, step: number, side: number[]) => {
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i];
      const b = line[i + 1];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const n: Pt = [-Math.sin(ang), Math.cos(ang)];
      const seg = dist(a, b);
      for (let t = 0; t < seg; t += step) {
        const p = add(a, mul(dir(ang), t));
        if (dist(p, c) > limit) return;
        for (const s of side) tryHouse(add(p, mul(n, s * r(10, 13))), ang + r(-0.08, 0.08), r(8, 11), r(6, 8));
      }
    }
  };
  for (let pass = 0; pass < 3 && houses.length < spec.houses; pass++) {
    for (const rd of roads) along(rd, maxR * (pass === 2 ? 1.15 : 1), pass === 0 ? 11 : 9, [1, -1]);
    if (ring.length) along([...ring, ring[0]], Infinity, 10, [1, -1]);
    // fill blocks between streets (towns)
    if (!spec.village && pass > 0)
      for (let k = 0; k < spec.houses * 2 && houses.length < spec.houses; k++) {
        const p = add(c, mul(dir(r(0, 6.28)), r(25, maxR)));
        tryHouse(p, r(-0.3, 0.3) + sqA, r(8, 11), r(6, 8));
      }
  }
  // a few houses outside the gates (suburbs)
  for (const g of gates) for (let k = 1; k <= 3; k++) tryHouse(add(g.p, add(mul(dir(g.a), 14 + k * 11), mul([-Math.sin(g.a), Math.cos(g.a)], (k % 2 ? 1 : -1) * 11))), g.a, 9, 7);

  // walls on top of houses
  if (wall.length) {
    top.push(`<path d="${smoothPath([...wall, wall[0], wall[1]])}" fill="none" stroke="${P.wall}" stroke-width="4" stroke-linejoin="round"/>`);
    for (const q of wall) top.push(rect(q, 7, 7, 0, P.stone, P.wall, 1.2));
    for (const g of gates) {
      top.push(rect(g.p, 12, 9, g.a, P.stone, P.wall, 1.4));
      top.push(rect(g.p, 12, 3, g.a, P.road, P.road, 0));
    }
  }

  // ---------------------------------------------------------------- markers
  let gi = 0;
  let ri = 0;
  const used: Pt[] = [];
  const nudge = (p: Pt): Pt => {
    let q = p;
    for (let k = 0; k < 12 && used.some((u) => dist(u, q) < 26); k++) q = add(q, mul(dir(r(0, 6.28)), 15));
    used.push(q);
    return q;
  };
  const riverSpot = (): Pt | null => {
    if (!river.length) return null;
    const near = river.filter((p) => inside(p, 20)).sort((a, b) => dist(a, c) - dist(b, c));
    const p = near[Math.min(near.length - 1, ri * 3)];
    ri++;
    return p ? add(p, mul(riverNormal, -(riverW / 2 + 8))) : null;
  };
  for (const pl of spec.places) {
    let p: Pt | null = null;
    switch (pl.where) {
      case "square":
        p = add(c, mul(dir(r(0, 6.28)), used.length ? 18 : 0));
        break;
      case "church":
        p = church;
        break;
      case "castle":
        p = castle;
        break;
      case "monastery":
        p = monastery;
        break;
      case "gate":
        p = gates.length ? gates[gi++ % gates.length].p : null;
        break;
      case "river":
        p = bridges.length && ri === 0 && rng() < 0.5 ? bridges[0] : riverSpot();
        break;
      case "outside":
        p = pl.kind === "mine" && mine ? mine : placeOnRing(R + 40, 10);
        break;
      case "edge":
        p = placeOnRing(R * 0.85, 8);
        break;
    }
    if (!p) p = houses.length ? houses[Math.floor(r(0, houses.length))].p : placeOnRing(R * 0.5, 8);
    const q = nudge(p);
    top.push(
      `<g><circle cx="${f(q[0])}" cy="${f(q[1])}" r="12" fill="${P.marker}" stroke="#fff" stroke-width="1.5"/><text x="${f(q[0])}" y="${f(q[1] + 4.5)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${P.markerText}">${pl.n}</text></g>`,
    );
  }

  // north arrow
  const na: Pt = [MAP_W - 26, 30];
  top.push(
    `<g><path d="M${na[0]},${na[1] - 14} L${na[0] + 6},${na[1] + 6} L${na[0]},${na[1] + 2} L${na[0] - 6},${na[1] + 6} Z" fill="${P.text}"/><text x="${na[0]}" y="${na[1] + 19}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="${P.text}">${spec.north ?? "N"}</text></g>`,
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_W} ${MAP_H}" width="${MAP_W}" height="${MAP_H}"><rect width="${MAP_W}" height="${MAP_H}" fill="${P.ground}"/>${out.join("")}${top.join("")}<rect x="1" y="1" width="${MAP_W - 2}" height="${MAP_H - 2}" fill="none" stroke="${P.wall}" stroke-width="2"/></svg>`;
}
