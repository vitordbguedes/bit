/** Fits the three small models of the engine: ranking, decision and rules. The test questions are never read here. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECISION_FEATURES, POLICY_FEATURES, decide, policyFeatures, type EngineModel } from '../src/engine/decide';
import { Bit } from '../src/engine/engine';
import { baseFromText } from '../src/engine/paste';
import type { Question } from '../src/engine/evaluate';
import { RANK_FEATURES, featuresOf, score, type Linear } from '../src/engine/rank';
import type { BaseIndex } from '../src/engine/index';
import { readQuestion, type Reading } from '../src/engine/read';
import { detectLang } from '../src/engine/text';
import { emptyMemory, type Base, type Lang } from '../src/engine/types';
import { BASE_IDS, loadBase, loadTables } from './load';

const ROOT = join(import.meta.dirname, '..');
/** Day the evaluation pretends to be, so that expired facts stay expired and nothing else changes. */
export const DAY = '2026-12-27';
export const loadQuestions = () => readFileSync(join(ROOT, 'eval', 'questions.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l) as Question);

interface Sample {
  x: number[];
  y: number;
  w: number;
}

/** Logistic regression by Newton steps, with L2 on the weights but not on the intercept. */
export function fit(samples: Sample[], names: readonly string[], l2: number): Linear {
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

/** The same index with one example question taken out, as if nobody had written it. */
function withoutAsk(index: BaseIndex, id: string, text: string): BaseIndex {
  return { ...index, facts: index.facts.map((f) => (f.fact.id === id ? { ...f, asks: f.asks.filter((a) => a.text !== text) } : f)) };
}

/** The same index without the fact: whoever asks about it now must be sent to a person. */
function withoutFact(index: BaseIndex, id: string): BaseIndex {
  const topics = new Map([...index.topicById].map(([k, t]) => [k, { ...t, overview: (t.overview ?? []).filter((o) => o !== id) }]));
  return { ...index, topicById: topics, facts: index.facts.filter((f) => f.fact.id !== id) };
}

interface Case {
  reading: Reading;
  index: BaseIndex;
  wanted: Set<string>;
  weight: number;
}

/**
 * Where the examples come from. The base itself is the teacher: each example question is
 * hidden from the index and asked, and then its whole fact is hidden, which turns the same
 * question into one Bit should not answer. The dev questions, written by hand, weigh more.
 */
export function cases(questions: Question[], model: EngineModel, tables = loadTables(), bases: readonly string[] = BASE_IDS) {
  const today = new Date(DAY);
  const bits = new Map(bases.map((id) => [id, new Bit(loadBase(id as (typeof BASE_IDS)[number]), { tables, model, today })]));
  const known: Case[] = [];
  const hidden: Case[] = [];
  const rules: { reading: Reading; index: BaseIndex; policy?: string }[] = [];
  for (const bit of bits.values()) {
    for (const lang of bit.base.langs) {
      const index = bit.index(lang);
      for (const f of index.facts) {
        for (const a of f.asks) {
          const reading = readQuestion(a.text, lang, index, emptyMemory());
          known.push({ reading, index: withoutAsk(index, f.fact.id, a.text), wanted: new Set([f.fact.id]), weight: 1 });
          hidden.push({ reading, index: withoutFact(index, f.fact.id), wanted: new Set(), weight: 0.4 });
          rules.push({ reading, index });
        }
      }
      for (const p of index.policies) {
        for (const a of p.asks) {
          const without = { ...index, policies: index.policies.map((x) => (x === p ? { ...p, asks: p.asks.filter((o) => o !== a) } : x)) };
          rules.push({ reading: readQuestion(a.text, lang, index, emptyMemory()), index: without, policy: p.policy.id });
        }
      }
    }
  }
  const dev: Case[] = [];
  for (const q of questions) {
    const bit = bits.get(q.base);
    if (!bit) continue;
    let memory = emptyMemory();
    for (const earlier of q.before ?? []) memory = bit.ask(earlier, memory, { lang: q.lang }).memory;
    const index = bit.index(detectLang(q.question, q.lang).lang);
    const reading = readQuestion(q.question, index.lang, index, memory);
    if (q.expect.outcome === 'policy') rules.push({ reading, index, policy: q.expect.policy });
    else rules.push({ reading, index });
    if (q.category === 'double' || q.expect.outcome === 'policy' || q.expect.outcome === 'social' || q.expect.outcome === 'clarify') continue;
    dev.push({ reading, index, wanted: new Set('facts' in q.expect ? q.expect.facts.flat() : []), weight: 4 });
  }
  return { known, hidden, dev, rules };
}

/** The base as if someone had pasted its document: titles and sentences, no examples and no other names. */
function asPasted(base: Base, lang: Lang): { base: Base; from: Map<string, string[]> } {
  const text = base.topics
    .map((t) => [`# ${t.name[lang] ?? t.name.pt}`, ...base.facts.filter((f) => f.topic === t.id).map((f) => f.text[lang] ?? '')].join('\n\n'))
    .join('\n\n');
  const pasted = baseFromText(text, { lang });
  const from = new Map(base.facts.map((f) => [f.id, pasted.facts.filter((p) => f.text[lang]?.includes(p.text[lang] ?? '#')).map((p) => p.id)]));
  return { base: pasted, from };
}

/** Same teacher as `cases`, for text nobody prepared: the examples ask, but the index never sees them. */
export function pastedCases(questions: Question[], tables = loadTables(), bases: readonly string[] = BASE_IDS): ReturnType<typeof cases> {
  const known: Case[] = [];
  const hidden: Case[] = [];
  const dev: Case[] = [];
  for (const id of bases) {
    const full = loadBase(id);
    for (const lang of full.langs) {
      const { base, from } = asPasted(full, lang);
      const index = new Bit(base, { tables, today: new Date(DAY) }).index(lang);
      for (const f of full.facts) {
        const wanted = from.get(f.id) ?? [];
        if (!wanted.length) continue;
        const without = wanted.reduce(withoutFact, index);
        for (const a of f.asks?.[lang] ?? []) {
          const reading = readQuestion(a, lang, index, emptyMemory());
          known.push({ reading, index, wanted: new Set(wanted), weight: 1 });
          hidden.push({ reading, index: without, wanted: new Set(), weight: 0.6 });
        }
      }
      for (const q of questions) {
        if (q.base !== id || q.lang !== lang || q.before || !['answer', 'none', 'outside'].includes(q.expect.outcome) || q.category === 'double') continue;
        const wanted = 'facts' in q.expect ? q.expect.facts.flat().flatMap((x) => from.get(x) ?? []) : [];
        dev.push({ reading: readQuestion(q.question, lang, index, emptyMemory()), index, wanted: new Set(wanted), weight: 4 });
      }
    }
  }
  return { known, hidden, dev, rules: [] };
}

export function train(questions: Question[], start: EngineModel, tables = loadTables(), bases: readonly string[] = BASE_IDS, source?: ReturnType<typeof cases>): EngineModel {
  const { known, hidden, dev, rules } = source ?? cases(questions, start, tables, bases);
  let model = start;
  for (let round = 0; round < 2; round++) {
    const pairs: Sample[] = [];
    for (const { index, reading, wanted, weight } of [...known.map((k) => ({ ...k, weight: 0.05 * k.weight })), ...dev.map((k) => ({ ...k, weight: 1 }))]) {
      if (!wanted.size) continue;
      const all = index.facts.map((f) => ({ f: featuresOf(reading, f, index), y: wanted.has(f.fact.id) ? 1 : 0 }));
      const hard = all.filter((a) => !a.y).sort((a, b) => score(model.rank, b.f) - score(model.rank, a.f)).slice(0, 10);
      for (const a of [...all.filter((a) => a.y), ...hard]) pairs.push({ x: RANK_FEATURES.map((k) => a.f[k]), y: a.y, w: weight * (a.y ? 1 / wanted.size : 0.3) });
    }
    model = { ...model, rank: fit(pairs, RANK_FEATURES, 1) };
  }

  const outcome = (c: Case): Sample => {
    const d = decide(c.reading, c.index, model);
    return { x: DECISION_FEATURES.map((k) => d.features[k] ?? 0), y: c.wanted.has(d.candidates[0]?.fact ?? '') ? 1 : 0, w: c.weight };
  };
  const shape = fit([...known, ...hidden, ...dev].map(outcome), DECISION_FEATURES, 1);
  // Last step: the scale of the confidence comes from the hand-written questions alone.
  const z = (x: number[]) => DECISION_FEATURES.reduce((sum, k, i) => sum + shape.weights[k]! * x[i]!, shape.bias);
  const scale = fit(dev.map(outcome).map((s) => ({ ...s, x: [z(s.x)], w: 1 })), ['z'], 0.5);
  const k = scale.weights['z']!;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  const decision: Linear = { bias: round(shape.bias * k + scale.bias), weights: Object.fromEntries(Object.entries(shape.weights).map(([n, w]) => [n, round(w * k)])) };

  const ruled = rules.flatMap(({ reading, index, policy }) => {
    const top = decide(reading, index, model).candidates[0];
    return index.policies.map((p): Sample => ({ x: POLICY_FEATURES.map((f) => policyFeatures(reading, p, index, top)[f]), y: p.policy.id === policy ? 1 : 0, w: p.policy.id === policy ? 3 : 1 }));
  });
  return {
    ...model,
    decide: decision,
    policy: ruled.length ? fit(ruled, POLICY_FEATURES, 1) : start.policy,
    trainedOn: { examples: known.length, hidden: hidden.length, questions: questions.length, split: 'dev' },
  };
}

if (import.meta.main) {
  const path = join(ROOT, 'src', 'engine', 'model.json');
  const start = JSON.parse(readFileSync(path, 'utf8')) as EngineModel;
  const dev = loadQuestions().filter((q) => q.split === 'dev');
  const save = (file: string, model: EngineModel) => writeFileSync(join(ROOT, 'src', 'engine', file), JSON.stringify({ ...model, version: '2.1.0' }, null, 2) + '\n');
  const model = train(dev, start);
  save('model.json', model);
  console.log(JSON.stringify(model));
  // The same engine without word vectors: used while they load, or when they cannot be loaded.
  save('model.words.json', train(dev, start, {}));
  // And for pasted text, where nobody wrote examples.
  save('model.paste.json', train(dev, start, undefined, undefined, pastedCases(dev)));
}
