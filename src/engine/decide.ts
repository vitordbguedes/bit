import type { BaseIndex, IndexedFact } from './index';
import { phraseMatch, rank, score, type Linear } from './rank';
import type { Reading } from './read';
import type { Aspect, Candidate, TermLink } from './types';

export const DECISION_FEATURES = ['top', 'margin', 'coverage', 'worst', 'topic', 'ask', 'soft', 'lex'] as const;

export interface Decision {
  topic: string;
  selected: string[];
  candidates: Candidate[];
  confidence: number;
  features: Record<string, number>;
  terms: TermLink[];
  missing: string[];
}

export interface EngineModel {
  version: string;
  rank: Linear;
  decide: Linear;
  /** Minimum similarity to a policy example for the policy to take over. */
  policy: number;
  /** Confidence from which Bit answers on its own. */
  threshold: number;
  trainedOn?: { questions: number; split: string };
}

const MAX_SENTENCES = 4;

/**
 * Which facts go into the answer. "What was the result?" asks for a list; "how much did
 * reach grow?" asks for one fact, and anything else would be noise.
 */
function choose(r: Reading, index: BaseIndex, candidates: Candidate[]): string[] {
  const top = candidates[0];
  if (!top) return [];
  const usable = (id: string) => !index.expired.has(id);
  const inTopic = candidates.filter((c) => c.topic === top.topic && usable(c.fact));
  const overview = (index.topicById.get(top.topic)?.overview ?? []).filter(usable);
  const extra = r.terms.filter((t) => t.role === 'content' && t.salience >= 0.3);
  const known = (r.topics.get(top.topic)?.strength ?? 0) > 0.5;
  const asked: Aspect[] = [...r.aspects.keys()].filter((a) => a !== 'resumo');

  let ids: string[] = [top.fact];
  if (known && !extra.length && !asked.length && overview.length) ids = overview.slice(0, MAX_SENTENCES);
  else if (known && !extra.length && asked.length) {
    const listed = inTopic.filter((c) => asked.includes(index.factById.get(c.fact)!.aspect));
    if (listed.some((c) => c.fact === top.fact)) ids = listed.filter((c) => c.score >= top.score * 0.5).slice(0, 3).map((c) => c.fact);
  } else {
    const second = inTopic[1];
    if (second && second.score >= top.score * 0.92 && (second.features['ask'] ?? 0) >= (top.features['ask'] ?? 0) * 0.95) ids.push(second.fact);
  }
  const order = new Map(index.facts.map((f, i) => [f.fact.id, i]));
  return ids.sort((x, y) => order.get(x)! - order.get(y)!);
}

/** Links each word of the question to the word in the chosen evidence that covers it. */
export function linkTerms(r: Reading, index: BaseIndex, selected: string[]): TermLink[] {
  const chosen = index.facts.filter((f) => selected.includes(f.fact.id));
  const words = new Set(chosen.flatMap((f) => f.words));
  const askWords = new Set(chosen.flatMap((f) => f.asks.flatMap((a) => a.ids)));
  const topics = new Set(chosen.map((f) => f.fact.topic));
  const aspects = new Set(chosen.map((f) => f.fact.aspect));
  return r.terms
    .filter((t) => t.sim.length && t.salience > 0)
    .map((t): TermLink => {
      const link: TermLink = { term: t.raw, weight: t.salience, support: 0 };
      const consider = (id: number, factor: number) => {
        const s = t.sim[id]! * factor;
        if (s <= link.support) return;
        const w = index.vocab[id]!;
        link.support = s;
        link.match = w.norm;
        link.via = w.norm === t.norm ? 'exact' : w.stem === t.stem ? 'stem' : t.typoOf === w.norm ? 'typo' : 'meaning';
      };
      for (const id of words) consider(id, 1);
      for (const id of askWords) consider(id, 0.85);
      if (t.role === 'topic' && link.support < 0.95) {
        for (const id of topics) {
          const s = r.topics.get(id)?.strength ?? 0;
          if (s > link.support) Object.assign(link, { support: s, via: 'topic' as const });
        }
      }
      if (t.aspect && aspects.has(t.aspect) && link.support < 0.85) Object.assign(link, { support: 0.85, via: 'aspect' as const });
      return link;
    });
}

export function decide(r: Reading, index: BaseIndex, model: EngineModel): Decision {
  const candidates = rank(r, index, model.rank);
  const top = candidates[0];
  const selected = choose(r, index, candidates);
  const terms = linkTerms(r, index, selected);
  const total = terms.reduce((s, t) => s + t.weight, 0);
  // Nothing left to explain: the question was only the subject ("who is Vitor?").
  const coverage = total ? terms.reduce((s, t) => s + t.weight * t.support, 0) / total : top?.features['topic'] ? 1 : 0;
  const worst = terms.reduce((m, t) => Math.max(m, t.weight * (1 - t.support)), 0);
  const rival = candidates.find((c) => c.topic !== top?.topic)?.score ?? 0;
  const features = {
    top: top?.score ?? 0,
    margin: (top?.score ?? 0) - rival,
    coverage,
    worst,
    topic: top?.features['topic'] ?? 0,
    ask: top?.features['ask'] ?? 0,
    soft: top?.features['soft'] ?? 0,
    lex: top?.features['lex'] ?? 0,
  };
  return {
    topic: top?.topic ?? '',
    selected,
    candidates,
    confidence: selected.length ? score(model.decide, features) : 0,
    features,
    terms,
    missing: terms.filter((t) => t.weight >= 0.45 && t.support < 0.4).map((t) => t.term),
  };
}

export function matchPolicy(r: Reading, index: BaseIndex): { id: string; score: number } | undefined {
  let found: { id: string; score: number } | undefined;
  for (const p of index.policies) {
    for (const a of p.asks) {
      const s = phraseMatch(r, a, index);
      if (!found || s > found.score) found = { id: p.policy.id, score: s };
    }
  }
  return found;
}

/** 0..1, how much the question sounds like the subject of the base, whatever the answer. */
export function domainFit(r: Reading, facts: IndexedFact[]): number {
  if (!facts.length) return 0;
  let sum = 0;
  let total = 0;
  for (const t of r.terms) {
    if (!t.sim.length || !t.salience) continue;
    let m = 0;
    for (const s of t.sim) if (s > m) m = s;
    sum += t.salience * m;
    total += t.salience;
  }
  return total ? sum / total : 0;
}
