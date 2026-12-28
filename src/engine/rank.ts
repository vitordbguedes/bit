import { phraseWeight, type BaseIndex, type IndexedFact, type Phrase } from './index';
import type { Reading } from './read';
import type { Candidate } from './types';
import { dot } from './vectors';

export const RANK_FEATURES = ['lex', 'soft', 'ask', 'sent', 'literal', 'topic', 'rival', 'aspect', 'aspectMiss', 'overview'] as const;
export type RankFeature = (typeof RANK_FEATURES)[number];

export interface Linear {
  bias: number;
  weights: Record<string, number>;
}

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export function score(model: Linear, features: Record<string, number>): number {
  let z = model.bias;
  for (const [k, w] of Object.entries(model.weights)) z += w * (features[k] ?? 0);
  return sigmoid(z);
}

const K1 = 1.2;
const B = 0.4;

const best = (sim: Float32Array, ids: number[]) => {
  let m = 0;
  for (const id of ids) if (sim[id]! > m) m = sim[id]!;
  return m;
};

/**
 * How close the question is to one of the example questions, counting both ways:
 * the question must be covered by the example and the example by the question.
 */
export function phraseMatch(r: Reading, phrase: Phrase, index: BaseIndex, given?: string): number {
  let covered = 0;
  let total = 0;
  const back = new Float32Array(phrase.ids.length);
  for (const t of r.terms) {
    if (!t.weight || (given && t.names?.has(given))) continue;
    let m = 0;
    for (let i = 0; i < phrase.ids.length; i++) {
      const s = t.sim[phrase.ids[i]!]!;
      if (s > m) m = s;
      if (s > back[i]!) back[i] = s;
    }
    covered += t.weight * m;
    total += t.weight;
  }
  // "What is FlightS?" has nothing left once the name is given, and neither has its example.
  if (!total && !phrase.ids.length && given) return r.wh === phrase.wh ? 1 : 0.9;
  if (!total || !phrase.ids.length) return 0;
  let askCovered = 0;
  let askTotal = 0;
  phrase.ids.forEach((id, i) => {
    const word = index.vocab[id]!;
    const w = phraseWeight(word.salience, index.rarity.get(word.stem));
    askCovered += w * back[i]!;
    askTotal += w;
  });
  const recall = covered / total;
  const precision = askCovered / askTotal;
  const f1 = recall + precision ? (2 * recall * precision) / (recall + precision) : 0;
  // "How much" and "when" about the same words are different questions.
  return f1 * (r.wh === phrase.wh ? 1 : r.wh === 'none' || phrase.wh === 'none' ? 0.94 : 0.86);
}

/** Closeness of meaning between the whole question and a whole phrase, 0..1. */
export function sentenceMatch(r: Reading, phrase: Phrase, given?: string): number {
  const m = r.meaning(given);
  return m && phrase.meaning ? Math.max(0, dot(m, phrase.meaning)) : 0;
}

/** Share of words two phrasings have in common, 0..1. One means the same question, word for word. */
export function literalMatch(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const left = new Map<string, number>();
  for (const w of b) left.set(w, (left.get(w) ?? 0) + 1);
  let same = 0;
  for (const w of a) {
    const n = left.get(w) ?? 0;
    if (n) {
      same++;
      left.set(w, n - 1);
    }
  }
  return (2 * same) / (a.length + b.length);
}

export function featuresOf(r: Reading, f: IndexedFact, index: BaseIndex): Record<RankFeature, number> {
  const top = r.topics.get(f.fact.topic);
  const topic = top?.strength ?? 0;
  // The name of a thing decides which facts are considered, not which of them answers.
  const thing = index.topicById.get(f.fact.topic)?.thing;
  const given = thing ? f.fact.topic : undefined;
  let rival = 0;
  for (const [id, t] of r.topics) {
    if (id === f.fact.topic || t.strength <= rival) continue;
    if (t.via === 'context' ? r.followUp : index.topicById.get(id)?.thing) rival = t.strength;
  }
  if (topic >= rival) rival = 0;

  const maxIdf = Math.log(1 + (index.facts.length + 0.5) / 0.5);
  let lex = 0;
  let lexMax = 0;
  let soft = 0;
  let softMax = 0;
  for (const t of r.terms) {
    if (!t.sim.length || !t.salience || (given && t.names?.has(given))) continue;
    const idf = index.idf.get(t.stem) ?? maxIdf;
    const tf = f.terms.get(t.stem) ?? 0;
    lexMax += idf * t.salience;
    if (tf) lex += (idf * t.salience * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * f.length) / index.averageLength)) / (K1 + 1);
    softMax += t.salience;
    let m = best(t.sim, f.words);
    if (t.names?.has(f.fact.topic)) m = Math.max(m, topic);
    if (t.role === 'aspect' && t.aspect === f.fact.aspect) m = Math.max(m, 0.9);
    soft += t.salience * m;
  }
  let ask = 0;
  let sent = 0;
  let literal = 0;
  for (const a of f.asks) {
    const same = literalMatch(r.wording, a.wording);
    literal = Math.max(literal, same);
    // The same words are the same question, even when all of them are little ones ("what does he do now?").
    ask = Math.max(ask, same === 1 ? 1 : phraseMatch(r, a, index, given));
    sent = Math.max(sent, same === 1 ? 1 : sentenceMatch(r, a, given));
  }

  let asked = 0;
  for (const v of r.aspects.values()) asked = Math.max(asked, v);
  // In a text where nearly everything is a rule, being a rule says nothing.
  const aspect = (r.aspects.get(f.fact.aspect) ?? 0) * (1 - (index.aspectShare.get(f.fact.aspect) ?? 0));
  // "Smart Fit?" wants the overview; "Smart Fit, first proposal?" wants something in particular.
  const extra = r.terms.reduce((sum, t) => (t.role === 'content' ? sum + t.salience : sum), 0);
  const overview = index.topicById.get(f.fact.topic)?.overview ?? [];
  const wantsOverview = topic > 0.5 && (r.aspects.has('resumo') || asked === 0);

  return {
    lex: lexMax ? lex / lexMax : 0,
    soft: softMax ? soft / softMax : 0,
    ask,
    sent,
    literal,
    topic,
    rival,
    aspect,
    aspectMiss: asked > 0 && aspect === 0 ? asked : 0,
    overview: wantsOverview && overview.includes(f.fact.id) ? (1 - overview.indexOf(f.fact.id) * 0.12) * Math.max(0, 1 - extra / 1.2) : 0,
  };
}

export function rank(r: Reading, index: BaseIndex, model: Linear): Candidate[] {
  return index.facts
    .map((f): Candidate => {
      const features = featuresOf(r, f, index);
      return { fact: f.fact.id, topic: f.fact.topic, score: score(model, features), features };
    })
    .sort((a, b) => b.score - a.score);
}
