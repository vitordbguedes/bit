import type { BaseIndex, IndexedFact, IndexedPolicy } from './index';
import { phraseMatch, rank, score, sentenceMatch, type Linear } from './rank';
import type { Reading } from './read';
import { singular, type Token } from './text';
import type { Aspect, Candidate, Lang, TermLink } from './types';

export const DECISION_FEATURES = ['top', 'margin', 'gap', 'coverage', 'worst', 'topic', 'ask', 'sent', 'literal', 'lex', 'focus', 'amiss'] as const;
export const POLICY_FEATURES = ['ask', 'sent', 'word', 'factAsk', 'factSent'] as const;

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
  /** Chance that a question belongs to a rule of the base owner. */
  policy: Linear;
  /** Confidence from which Bit answers on its own. */
  threshold: number;
  trainedOn?: { examples: number; hidden: number; questions: number; split: string };
}

const MAX_SENTENCES = 4;
/** Confidence when the question is one of the owner's own examples. */
const WRITTEN = 0.97;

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
    if (second && second.score >= top.score * 0.92 && (second.features['ask'] ?? 0) >= (top.features['ask'] ?? 0) * 0.85) ids.push(second.fact);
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
      const link: TermLink = { term: t.raw, start: t.start, weight: t.salience, support: 0 };
      const strength = Math.max(0, ...[...topics].filter((id) => t.names?.has(id)).map((id) => r.topics.get(id)?.strength ?? 0));
      if (strength > 0) return { ...link, support: strength, via: 'topic' };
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
      if (t.aspect && aspects.has(t.aspect) && link.support < 0.85) Object.assign(link, { support: 0.85, via: 'aspect' as const });
      return link;
    });
}

export function decide(r: Reading, index: BaseIndex, model: EngineModel): Decision {
  const candidates = rank(r, index, model.rank);
  const top = candidates[0];
  const selected = choose(r, index, candidates);
  const terms = linkTerms(r, index, selected);
  // The name of the subject is given. What has to be covered is what was asked about it.
  const open = terms.filter((t) => t.via !== 'topic');
  const total = open.reduce((s, t) => s + t.weight, 0);
  const coverage = total ? open.reduce((s, t) => s + t.weight * t.support, 0) / total : top?.features['topic'] ? 1 : 0;
  const worst = open.reduce((m, t) => Math.max(m, t.weight * (1 - t.support)), 0);
  const wanted = r.focus === undefined ? undefined : terms.find((t) => t.start === r.terms[r.focus!]!.start);
  const rival = candidates.find((c) => c.topic !== top?.topic)?.score ?? 0;
  const next = candidates.find((c) => c.topic === top?.topic && c !== top && !selected.includes(c.fact))?.score ?? 0;
  const features = {
    top: top?.score ?? 0,
    margin: (top?.score ?? 0) - rival,
    gap: (top?.score ?? 0) - next,
    coverage,
    worst,
    topic: top?.features['topic'] ?? 0,
    ask: top?.features['ask'] ?? 0,
    sent: top?.features['sent'] ?? 0,
    literal: top?.features['literal'] ?? 0,
    lex: top?.features['lex'] ?? 0,
    focus: wanted && wanted.via !== 'topic' ? 1 - wanted.support : 0,
    amiss: amiss(r, index, selected, wanted),
  };
  // Word for word one of the examples the owner wrote for this fact: there is nothing left to guess.
  const written = features.literal === 1;
  return {
    topic: top?.topic ?? '',
    selected,
    candidates,
    confidence: selected.length ? Math.max(score(model.decide, features), written ? WRITTEN : 0) : 0,
    features,
    terms,
    missing: terms.filter((t) => t.weight >= 0.45 && t.support < 0.4).map((t) => t.term),
  };
}

const AMOUNT = /\d|\b(um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|sete|oito|nove|dez|one|two|three|four|five|six|seven|eight|nine|ten|dos|cuatro|ocho|diez|due|tre|quattro|otto|deux|trois|quatre|huit|dix|nenhum|no|none|free|gr[aá]tis)\b/i;

/**
 * 0..1. The question asks how many or how much, and the chosen passage has no amount, or has
 * an amount of something else: "how many employees?" is not answered by "three accounts".
 */
function amiss(r: Reading, index: BaseIndex, selected: string[], wanted: TermLink | undefined): number {
  if (r.wh !== 'amount') return 0;
  if (!index.facts.some((f) => selected.includes(f.fact.id) && AMOUNT.test(f.passage.text))) return 1;
  return wanted && wanted.via !== 'topic' && wanted.support < 0.6 ? 1 - wanted.support : 0;
}

/** "golpes" is "golpe", but "cobre" (covers) is not "cobraram" (they charged). */
const sameWord = (a: Token, b: Token, lang: Lang) => a.norm === b.norm || singular(a.norm, lang) === singular(b.norm, lang) || (a.stem === b.stem && a.stem.length >= 5);
const says = (terms: Token[], words: Token[], lang: Lang) => terms.some((_, i) => words.every((w, k) => terms[i + k] !== undefined && sameWord(terms[i + k]!, w, lang)));

export function policyFeatures(r: Reading, p: IndexedPolicy, index: BaseIndex, top: Candidate | undefined): Record<(typeof POLICY_FEATURES)[number], number> {
  return {
    ask: Math.max(0, ...p.asks.map((a) => phraseMatch(r, a, index))),
    sent: Math.max(0, ...p.asks.map((a) => sentenceMatch(r, a))),
    word: p.words.some((w) => says(r.terms, w, r.lang)) ? 1 : 0,
    factAsk: top?.features['ask'] ?? 0,
    factSent: top?.features['sent'] ?? 0,
  };
}

/** The rule of the base owner that fits the question best, with its chance of being the right one. */
export function matchPolicy(r: Reading, index: BaseIndex, model: Linear, top: Candidate | undefined): { id: string; score: number; features: Record<string, number> } | undefined {
  let found: { id: string; score: number; features: Record<string, number> } | undefined;
  for (const p of index.policies) {
    const features = policyFeatures(r, p, index, top);
    const s = score(model, features);
    if (!found || s > found.score) found = { id: p.policy.id, score: s, features };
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
