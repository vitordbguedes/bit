/** Fits the two small models of the engine (ranking and decision) on the dev questions only. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECISION_FEATURES, decide, type EngineModel } from '../src/engine/decide';
import { Bit } from '../src/engine/engine';
import type { Question } from '../src/engine/evaluate';
import { RANK_FEATURES, featuresOf, score, type Linear } from '../src/engine/rank';
import { readQuestion } from '../src/engine/read';
import { detectLang } from '../src/engine/text';
import { emptyMemory } from '../src/engine/types';
import { BASE_IDS, loadBase, loadTables } from './load';

const ROOT = join(import.meta.dirname, '..');
export const loadQuestions = () => readFileSync(join(ROOT, 'eval', 'questions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Question);

interface Sample {
  x: number[];
  y: number;
  w: number;
}

/** Logistic regression by Newton steps, with L2 on the weights but not on the intercept. */
function fit(samples: Sample[], names: readonly string[], l2: number): Linear {
  const n = names.length + 1;
  const beta = new Array<number>(n).fill(0);
  for (let step = 0; step < 40; step++) {
    const g = new Array<number>(n).fill(0);
    const h = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const s of samples) {
      const x = [1, ...s.x];
      const p = 1 / (1 + Math.exp(-x.reduce((sum, v, i) => sum + v * beta[i]!, 0)));
      const v = Math.max(1e-6, p * (1 - p)) * s.w;
      for (let i = 0; i < n; i++) {
        g[i]! += (s.y - p) * s.w * x[i]!;
        for (let j = 0; j <= i; j++) h[i]![j]! += v * x[i]! * x[j]!;
      }
    }
    for (let i = 0; i < n; i++) {
      if (i) g[i]! -= l2 * beta[i]!;
      h[i]![i]! += i ? l2 : 1e-6;
      for (let j = i + 1; j < n; j++) h[i]![j] = h[j]![i]!;
    }
    const delta = solve(h, g);
    delta.forEach((d, i) => (beta[i]! += d));
    if (Math.max(...delta.map(Math.abs)) < 1e-6) break;
  }
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { bias: round(beta[0]!), weights: Object.fromEntries(names.map((k, i) => [k, round(beta[i + 1]!)])) };
}

function solve(a: number[][], b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const k = m[r]![c]! / m[c]![c]!;
      for (let j = c; j <= n; j++) m[r]![j]! -= k * m[c]![j]!;
    }
  }
  return m.map((row, i) => row[n]! / row[i]!);
}

export function train(questions: Question[], start: EngineModel): EngineModel {
  const tables = loadTables();
  const bits = new Map(BASE_IDS.map((id) => [id as string, new Bit(loadBase(id), { tables, model: start })]));
  const readings = questions
    .filter((q) => ['answer', 'none', 'outside', 'expired'].includes(q.expect.outcome) && q.category !== 'double')
    .map((q) => {
      const bit = bits.get(q.base)!;
      let memory = emptyMemory();
      for (const earlier of q.before ?? []) memory = bit.ask(earlier, memory, { lang: q.lang }).memory;
      const index = bit.index(detectLang(q.question, q.lang).lang);
      return { q, index, reading: readQuestion(q.question, index.lang, index, memory) };
    });

  let model = start;
  for (let round = 0; round < 3; round++) {
    const pairs: Sample[] = [];
    for (const { q, index, reading } of readings) {
      const wanted = new Set('facts' in q.expect ? q.expect.facts.flat() : []);
      if (!wanted.size) continue;
      const all = index.facts.map((f) => ({ f: featuresOf(reading, f, index), y: wanted.has(f.fact.id) ? 1 : 0 }));
      const hard = all.filter((a) => !a.y).sort((a, b) => score(model.rank, b.f) - score(model.rank, a.f)).slice(0, 12);
      for (const a of [...all.filter((a) => a.y), ...hard]) pairs.push({ x: RANK_FEATURES.map((k) => a.f[k]), y: a.y, w: a.y ? 1 / wanted.size : 0.25 });
    }
    model = { ...model, rank: fit(pairs, RANK_FEATURES, 0.5) };
  }

  const decisions = readings.map(({ q, index, reading }): Sample => {
    const d = decide(reading, index, model);
    const good = 'facts' in q.expect && q.expect.facts.flat().includes(d.candidates[0]?.fact ?? '');
    return { x: DECISION_FEATURES.map((k) => d.features[k] ?? 0), y: good ? 1 : 0, w: 1 };
  });
  return { ...model, decide: fit(decisions, DECISION_FEATURES, 0.5), trainedOn: { questions: readings.length, split: 'dev' } };
}

if (import.meta.main) {
  const path = join(ROOT, 'src', 'engine', 'model.json');
  const start = JSON.parse(readFileSync(path, 'utf8')) as EngineModel;
  const dev = loadQuestions().filter((q) => q.split === 'dev');
  const model = { ...train(dev, start), version: '2.0.0' };
  writeFileSync(path, JSON.stringify(model, null, 2) + '\n');
  console.log(JSON.stringify(model, null, 2));
}
