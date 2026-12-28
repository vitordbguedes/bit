import type { Answer, Base } from '../../engine/types';

/** A topic seen as a city block: a lot with one column per fact. */
export interface Lot {
  topic: string;
  x: number;
  y: number;
  w: number;
  d: number;
}

export interface Column {
  fact: string;
  topic: string;
  /** Centre of the footprint, in plan units. */
  x: number;
  y: number;
}

export interface Plan {
  width: number;
  depth: number;
  lots: Lot[];
  columns: Column[];
  /** Where the height ruler stands, just off the front right corner of the plinth. */
  ruler: { x: number; y: number };
}

/** Side of a column footprint. The grid step is 1. */
export const FOOTPRINT = 0.62;
const PAD = 0.3;
const STREET = 0.85;
const MARGIN = 1.9;
const ASPECT = 1.2;
const RULER = 1.1;

interface Block {
  topic: string;
  facts: string[];
  cols: number;
  rows: number;
  w: number;
  d: number;
}

/** Lays the base out as a scale model. Same base, same plan: the order comes from the base. */
export function layout(base: Base): Plan {
  const known = new Set(base.topics.map((t) => t.id));
  const order = [...base.topics.map((t) => t.id), ...new Set(base.facts.map((f) => f.topic).filter((t) => !known.has(t)))];
  const blocks: Block[] = order
    .map((topic) => {
      const facts = base.facts.filter((f) => f.topic === topic).map((f) => f.id);
      const cols = Math.ceil(Math.sqrt(facts.length));
      const rows = Math.ceil(facts.length / Math.max(1, cols));
      return { topic, facts, cols, rows, w: cols + 2 * PAD, d: rows + 2 * PAD };
    })
    .filter((b) => b.facts.length > 0)
    .sort((a, b) => b.d - a.d || b.w - a.w);

  if (blocks.length === 0) return { width: 2 * MARGIN + 4, depth: 2 * MARGIN + 3, lots: [], columns: [], ruler: { x: 2 * MARGIN + 4 + RULER, y: 2 * MARGIN + 3 } };

  const widest = Math.max(...blocks.map((b) => b.w));
  const total = blocks.reduce((s, b) => s + b.w + STREET, 0);
  let best: { shelves: Block[][]; w: number; d: number; cost: number } | undefined;
  for (let target = widest; target <= total; target += 0.5) {
    const shelves = shelve(blocks, target);
    const w = Math.max(...shelves.map(rowWidth));
    const d = shelves.reduce((s, row) => s + Math.max(...row.map((b) => b.d)), 0) + STREET * (shelves.length - 1);
    const cost = w * d * (1 + 0.8 * Math.abs(Math.log(w / d / ASPECT)));
    if (!best || cost < best.cost) best = { shelves, w, d, cost };
  }

  const { shelves, w: inner, d: innerDepth } = best!;
  const lots: Lot[] = [];
  const columns: Column[] = [];
  let y = MARGIN;
  for (const row of shelves) {
    const spare = inner - rowWidth(row);
    // Short last rows stay centred instead of stretching their streets.
    const spread = row.length > 1 && spare < inner * 0.3 ? spare / (row.length - 1) : 0;
    let x = MARGIN + (spread ? 0 : spare / 2);
    for (const b of row) {
      lots.push({ topic: b.topic, x, y, w: b.w, d: b.d });
      b.facts.forEach((fact, i) => {
        columns.push({ fact, topic: b.topic, x: x + PAD + (i % b.cols) + 0.5, y: y + PAD + Math.floor(i / b.cols) + 0.5 });
      });
      x += b.w + STREET + spread;
    }
    y += Math.max(...row.map((b) => b.d)) + STREET;
  }
  const width = inner + 2 * MARGIN;
  const depth = innerDepth + 2 * MARGIN;
  return { width, depth, lots, columns, ruler: { x: width + RULER, y: depth } };
}

function shelve(blocks: Block[], target: number): Block[][] {
  const shelves: Block[][] = [];
  let row: Block[] = [];
  for (const b of blocks) {
    if (row.length && rowWidth([...row, b]) > target) {
      shelves.push(row);
      row = [];
    }
    row.push(b);
  }
  if (row.length) shelves.push(row);
  return shelves;
}

const rowWidth = (row: Block[]) => row.reduce((s, b) => s + b.w, 0) + STREET * (row.length - 1);

export interface Target {
  /** 0..1, on the same scale as the ruler. */
  height: number;
  lit: boolean;
  /** Rising order, so the cited facts go up first. */
  order: number;
}

export interface Scene {
  targets: Map<string, Target>;
  /** Topics that get a name tag: where the cited facts are, or the options of a question back. */
  topics: string[];
}

/**
 * What the engine said, as heights. Cited facts rise to the confidence of the answer and light up.
 * The other facts the search ranked rise to their ranking score and stay grey. Nothing else moves.
 */
export function sceneOf(answer: Answer | undefined, plan: Plan): Scene {
  const targets = new Map<string, Target>();
  if (!answer) return { targets, topics: [] };
  const inPlan = new Map(plan.columns.map((c) => [c.fact, c]));
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  answer.evidence.forEach((fact, i) => {
    if (inPlan.has(fact)) targets.set(fact, { height: clamp(answer.confidence), lit: true, order: i });
  });
  answer.trace.candidates.forEach((c, i) => {
    if (!targets.has(c.fact) && inPlan.has(c.fact)) targets.set(c.fact, { height: clamp(c.score), lit: false, order: answer.evidence.length + i });
  });
  const cited = [...new Set(answer.evidence.map((f) => inPlan.get(f)?.topic).filter((t): t is string => t !== undefined))];
  const topics = answer.outcome === 'clarify' ? answer.options.filter((t) => plan.lots.some((l) => l.topic === t)) : cited;
  return { targets, topics: topics.slice(0, 3) };
}
