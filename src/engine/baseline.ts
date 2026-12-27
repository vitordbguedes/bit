import type { BaseIndex } from './index';
import { fold, STOP, tokenize } from './text';

export interface Guess {
  fact: string | undefined;
  confidence: number;
}

/** Minimum score for the keyword method to answer. Same value the previous Bit used. */
export const KEYWORD_MINIMUM = 1.5;

/**
 * How the previous version of Bit chose an answer: each keyword found at the start of a
 * word adds points, an identical question wins outright. Kept to measure what changed.
 */
export function keywordGuess(question: string, index: BaseIndex): Guess {
  const text = ` ${fold(question).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  let best: Guess & { score: number } = { fact: undefined, confidence: 0, score: 0 };
  for (const f of index.facts) {
    if (f.expired) continue;
    const words = new Set(f.asks.flatMap((a) => tokenize(a.text, index.lang).map((t) => t.norm)).filter((w) => !STOP[index.lang].has(w)));
    let score = 0;
    for (const w of words) if (text.includes(w.length < 4 ? ` ${w} ` : ` ${w}`)) score += 1 + Math.min(w.length, 14) / 7;
    if (f.asks.some((a) => ` ${fold(a.text).replace(/[^a-z0-9]+/g, ' ').trim()} ` === text)) score += 10;
    if (score > best.score) best = { fact: f.fact.id, confidence: score, score };
  }
  return best.score >= KEYWORD_MINIMUM ? best : { fact: undefined, confidence: best.score };
}

const K1 = 1.2;
const B = 0.75;

/** Plain BM25 over passages and example questions, the usual first step of a search tool. */
export function bm25Guess(question: string, index: BaseIndex): Guess {
  const docs = index.facts.map((f) => {
    const words = [...tokenize(f.passage.text, index.textLang), ...f.asks.flatMap((a) => tokenize(a.text, index.lang))].filter((t) => !STOP[index.lang].has(t.norm));
    const tf = new Map<string, number>();
    for (const t of words) tf.set(t.stem, (tf.get(t.stem) ?? 0) + 1);
    return { id: f.fact.id, tf, length: words.length, expired: f.expired };
  });
  const average = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, docs.length);
  const terms = [...new Set(tokenize(question, index.lang).filter((t) => !STOP[index.lang].has(t.norm)).map((t) => t.stem))];
  let best: Guess = { fact: undefined, confidence: 0 };
  let ceiling = 0;
  const idf = terms.map((t) => {
    const n = docs.filter((d) => d.tf.has(t)).length;
    const v = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
    ceiling += v;
    return v;
  });
  for (const d of docs) {
    if (d.expired) continue;
    let s = 0;
    terms.forEach((t, i) => {
      const f = d.tf.get(t) ?? 0;
      if (f) s += (idf[i]! * f * (K1 + 1)) / (f + K1 * (1 - B + (B * d.length) / average)) / (K1 + 1);
    });
    const confidence = ceiling ? s / ceiling : 0;
    if (confidence > best.confidence) best = { fact: d.id, confidence };
  }
  return best;
}
