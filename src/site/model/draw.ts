import { FOOTPRINT, type Plan } from './layout';

export type Rgb = readonly [number, number, number];

/** Colours live in the stylesheet, so light and dark mode have one source. */
export interface Palette {
  slab: Rgb;
  slabSide: Rgb;
  lot: Rgb;
  lotEdge: Rgb;
  rest: Rgb;
  candidate: Rgb;
  lit: Rgb;
  ink: Rgb;
  halo: Rgb;
  shadow: string;
  font: string;
}

export function readPalette(element: Element): Palette {
  const style = getComputedStyle(element);
  const read = (name: string) => style.getPropertyValue(name).trim();
  return {
    slab: hex(read('--model-slab')),
    slabSide: hex(read('--model-slab-side')),
    lot: hex(read('--model-lot')),
    lotEdge: hex(read('--model-lot-edge')),
    rest: hex(read('--model-rest')),
    candidate: hex(read('--model-candidate')),
    lit: hex(read('--model-lit')),
    ink: hex(read('--model-ink')),
    halo: hex(read('--card')),
    shadow: read('--model-shadow') || 'rgb(0 0 0 / 0.14)',
    font: read('--ui') || 'sans-serif',
  };
}

function hex(value: string): Rgb {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
  return m ? [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)] : [128, 128, 128];
}

const css = ([r, g, b]: Rgb) => `rgb(${r} ${g} ${b})`;
const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t].map(Math.round) as unknown as Rgb;
/** Lighter towards white (positive) or darker towards black (negative). */
const shade = (c: Rgb, amount: number): Rgb => mixRgb(c, amount > 0 ? [255, 255, 255] : [0, 0, 0], Math.abs(amount));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Plan units a column climbs at score 1. */
export const HEIGHT = 7.4;
/** Columns at rest: short stubs, so every fact is visible before any question. */
export const REST = 0.045;
const LOT = 0.12;
const SLAB = 0.7;
const TURN = (-27 * Math.PI) / 180;
const ELEVATION = (33 * Math.PI) / 180;
/** Where the light comes from, on the plan: front left. */
const LIGHT = norm(-0.8, 0.32);

function norm(x: number, y: number): [number, number] {
  const l = Math.hypot(x, y);
  return [x / l, y / l];
}

export interface Camera {
  /** 0 is the plan seen from above, 1 is the model seen from the side. */
  tilt: number;
  /** Small turn and lift from the pointer, in radians. */
  turn: number;
  lift: number;
  width: number;
  height: number;
}

export interface View {
  cos: number;
  sin: number;
  squash: number;
  up: number;
  k: number;
  cx: number;
  cy: number;
  ox: number;
  oy: number;
}

/** Fits the plinth, with room for a full column on every corner, in the box. */
export function frame(plan: Plan, cam: Camera): View {
  const fit = orient(cam.tilt, 0, 0);
  const cx = plan.width / 2;
  const cy = plan.depth / 2;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of [
    [0, 0],
    [plan.width, 0],
    [plan.width, plan.depth],
    [0, plan.depth],
    [plan.ruler.x, plan.ruler.y],
  ] as const) {
    const rx = (x - cx) * fit.cos - (y - cy) * fit.sin;
    const ry = (x - cx) * fit.sin + (y - cy) * fit.cos;
    for (const z of [-SLAB, HEIGHT + LOT]) {
      const sy = ry * fit.squash - z * fit.up;
      minX = Math.min(minX, rx);
      maxX = Math.max(maxX, rx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
  }
  // Room on the right for the ruler labels, which appear as the model tilts.
  const right = 46 * cam.tilt;
  const edge = 8;
  const k = Math.min((cam.width - right - 2 * edge) / (maxX - minX), (cam.height - 2 * edge) / (maxY - minY));
  const view = orient(cam.tilt, cam.turn, cam.lift);
  return {
    ...view,
    k,
    cx,
    cy,
    ox: edge + (cam.width - right - 2 * edge - (maxX - minX) * k) / 2 - minX * k,
    oy: edge + (cam.height - 2 * edge - (maxY - minY) * k) / 2 - minY * k,
  };
}

function orient(tilt: number, turn: number, lift: number) {
  const angle = TURN * tilt + turn;
  const elevation = mix(Math.PI / 2, ELEVATION, tilt) + lift;
  return { cos: Math.cos(angle), sin: Math.sin(angle), squash: Math.sin(elevation), up: Math.cos(elevation) };
}

/** Plan point, at a height in plan units, to CSS pixels. */
export function toScreen(v: View, x: number, y: number, z: number): [number, number] {
  const rx = (x - v.cx) * v.cos - (y - v.cy) * v.sin;
  const ry = (x - v.cx) * v.sin + (y - v.cy) * v.cos;
  return [v.ox + rx * v.k, v.oy + (ry * v.squash - z * v.up) * v.k];
}

/** CSS pixel to the plan, on the ground. */
export function toPlan(v: View, sx: number, sy: number): [number, number] {
  const rx = (sx - v.ox) / v.k;
  const ry = (sy - v.oy) / v.k / v.squash;
  return [v.cx + rx * v.cos + ry * v.sin, v.cy - rx * v.sin + ry * v.cos];
}

const depthOf = (v: View, x: number, y: number) => (x - v.cx) * v.sin + (y - v.cy) * v.cos;

export interface Heights {
  /** 0..1 per column, in plan order. */
  h: Float32Array;
  /** 0..1 per column: how lit it is. */
  glow: Float32Array;
}

export interface Rulings {
  threshold: number;
  thresholdLabel: string;
  format: (n: number) => string;
}

/** Top of a column, for tags. */
export const columnTop = (h: number) => LOT + Math.max(REST, h) * HEIGHT;
export const lotTop = LOT;

export function drawModel(context: CanvasRenderingContext2D, plan: Plan, v: View, state: Heights, colors: Palette, rulings: Rulings): void {
  const box = (x0: number, y0: number, x1: number, y1: number, z0: number, z1: number, top: Rgb, edge?: Rgb) => {
    const corners: [number, number][] = [
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ];
    const normals: [number, number][] = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];
    if (v.up > 0.01) {
      corners.forEach((a, i) => {
        const [nx, ny] = normals[i]!;
        if (nx * v.sin + ny * v.cos <= 0) return;
        const b = corners[(i + 1) % 4]!;
        const lit = (nx * LIGHT[0] + ny * LIGHT[1] + 1) / 2;
        context.beginPath();
        context.moveTo(...toScreen(v, a[0], a[1], z0));
        context.lineTo(...toScreen(v, b[0], b[1], z0));
        context.lineTo(...toScreen(v, b[0], b[1], z1));
        context.lineTo(...toScreen(v, a[0], a[1], z1));
        context.closePath();
        context.fillStyle = css(shade(top, -0.42 + lit * 0.36));
        context.fill();
      });
    }
    context.beginPath();
    corners.forEach(([x, y], i) => (i ? context.lineTo(...toScreen(v, x, y, z1)) : context.moveTo(...toScreen(v, x, y, z1))));
    context.closePath();
    context.fillStyle = css(top);
    context.fill();
    if (edge) {
      context.strokeStyle = css(edge);
      context.lineWidth = 0.75;
      context.stroke();
    }
  };

  box(0, 0, plan.width, plan.depth, -SLAB, 0, colors.slab);

  const glowOf = new Map<string, number>();
  plan.columns.forEach((c, i) => glowOf.set(c.topic, Math.max(glowOf.get(c.topic) ?? 0, state.glow[i]!)));
  const lots = [...plan.lots].sort((a, b) => depthOf(v, a.x + a.w / 2, a.y + a.d / 2) - depthOf(v, b.x + b.w / 2, b.y + b.d / 2));
  for (const lot of lots) {
    const tint = mixRgb(colors.lot, colors.lit, 0.16 * (glowOf.get(lot.topic) ?? 0));
    box(lot.x, lot.y, lot.x + lot.w, lot.y + lot.d, 0, LOT, tint, colors.lotEdge);
  }

  const half = FOOTPRINT / 2;
  if (v.up > 0.01) {
    context.beginPath();
    plan.columns.forEach((c, i) => {
      const z = Math.max(REST, state.h[i]!) * HEIGHT;
      const reach = (z * 0.55 * v.up) / 0.84;
      const dx = -LIGHT[0] * reach;
      const dy = -LIGHT[1] * reach;
      const points = [
        [c.x - half, c.y - half],
        [c.x + half, c.y - half],
        [c.x + half, c.y + half],
        [c.x - half, c.y + half],
      ].flatMap(([x, y]) => [
        [x!, y!],
        [x! + dx, y! + dy],
      ]) as [number, number][];
      hull(points).forEach(([x, y], k) => (k ? context.lineTo(...toScreen(v, x, y, LOT)) : context.moveTo(...toScreen(v, x, y, LOT))));
      context.closePath();
    });
    context.fillStyle = colors.shadow;
    context.fill();
  }

  const order = plan.columns.map((_, i) => i).sort((a, b) => depthOf(v, plan.columns[a]!.x, plan.columns[a]!.y) - depthOf(v, plan.columns[b]!.x, plan.columns[b]!.y));
  for (const i of order) {
    const c = plan.columns[i]!;
    const h = state.h[i]!;
    const risen = Math.min(1, Math.max(0, (h - REST) / 0.12));
    const top = mixRgb(mixRgb(colors.rest, colors.candidate, risen), colors.lit, state.glow[i]!);
    box(c.x - half, c.y - half, c.x + half, c.y + half, LOT, columnTop(h), top, risen > 0.5 ? shade(top, -0.22) : undefined);
  }

  drawRuler(context, plan, v, colors, rulings);
}

function drawRuler(context: CanvasRenderingContext2D, plan: Plan, v: View, colors: Palette, rulings: Rulings): void {
  if (v.up < 0.05) return;
  const { x, y } = plan.ruler;
  const at = (n: number) => toScreen(v, x, y, LOT + n * HEIGHT);
  const fade = Math.min(1, (v.up - 0.05) / 0.3);
  context.save();
  context.globalAlpha = fade;
  context.strokeStyle = css(colors.ink);
  context.fillStyle = css(colors.ink);
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(...at(0));
  context.lineTo(...at(1));
  for (const n of [0, 0.25, 0.5, 0.75, 1]) {
    const [sx, sy] = at(n);
    context.moveTo(sx - 3, sy);
    context.lineTo(sx + 3, sy);
  }
  context.stroke();

  const [tx, ty] = at(rulings.threshold);
  context.beginPath();
  context.moveTo(tx - 7, ty);
  context.lineTo(tx + 7, ty);
  context.lineWidth = 2;
  context.stroke();

  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  context.lineWidth = 3;
  context.strokeStyle = css(colors.halo);
  const label = (text: string, y: number, weight = '') => {
    context.font = `${weight} 11px ${colors.font}`.trim();
    context.strokeText(text, tx + 9, y);
    context.fillText(text, tx + 9, y);
  };
  const [, y0] = at(0);
  const [, y1] = at(1);
  label(rulings.format(0), y0);
  label(rulings.format(1), y1);
  label(rulings.format(rulings.threshold), ty - 6, '600');
  label(rulings.thresholdLabel, ty + 7);
  context.restore();
}

/** Convex hull, Andrew's monotone chain. */
function hull(points: [number, number][]): [number, number][] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
