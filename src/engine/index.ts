import { STOP, tokenize, type Token } from './text';
import type { Aspect, Base, Fact, Lang, Localized, LocalizedList, Policy, Topic } from './types';
import { findWord, type Vec, type VectorTable } from './vectors';

/** Word of the base's own vocabulary. Facts and examples point to it by position. */
export interface VocabWord {
  norm: string;
  stem: string;
  vec?: Vec;
  /** 0..1. How much meaning the word carries in everyday language. */
  salience: number;
}

export interface Phrase {
  ids: number[];
  text: string;
}

export interface IndexedFact {
  fact: Fact;
  /** Language of the passage being searched (may differ from the question's). */
  lang: Lang;
  terms: Map<string, number>;
  length: number;
  words: number[];
  asks: Phrase[];
  /** Past its date: still found, so that Bit can say it is out of date, but never quoted. */
  expired: boolean;
}

export interface IndexedPolicy {
  policy: Policy;
  asks: Phrase[];
}

export interface IndexedTopic {
  topic: Topic;
  /** Each name and alias, split into words. */
  names: { norms: string[]; text: string }[];
}

export interface BaseIndex {
  base: Base;
  lang: Lang;
  /** Language whose texts were indexed. */
  textLang: Lang;
  facts: IndexedFact[];
  policies: IndexedPolicy[];
  topics: IndexedTopic[];
  topicById: Map<string, Topic>;
  factById: Map<string, Fact>;
  expired: ReadonlySet<string>;
  aspects: ReadonlySet<Aspect>;
  vocab: VocabWord[];
  vocabByNorm: Map<string, number>;
  stems: Map<string, number[]>;
  idf: Map<string, number>;
  averageLength: number;
  subject: Set<string>;
  tables: VectorTable[];
}

/** The words Bit uses for a fact: the short version if there is one, otherwise the passage itself. */
export function wording(fact: Fact, lang: Lang, textLang: Lang): string {
  return fact.say?.[lang] ?? fact.text[lang] ?? fact.say?.[textLang] ?? pick(fact.text, textLang);
}

export function pick(text: Localized | undefined, lang: Lang, textLang?: Lang): string {
  if (!text) return '';
  return text[lang] ?? (textLang ? text[textLang] : undefined) ?? text.pt ?? text.en ?? Object.values(text)[0] ?? '';
}

/** Weight of a word that is not in the frequency list: names, brands and jargon matter a lot. */
const UNKNOWN_SALIENCE = 1;

export function salienceOf(norm: string, lang: Lang, tables: VectorTable[]): number {
  if (STOP[lang].has(norm)) return 0;
  if (/^\d/.test(norm)) return 0.9;
  for (const t of tables) {
    const e = findWord(t, norm, false);
    // Zipf 6.5 is a word seen in every other sentence; 4 or less is specific enough to count fully.
    if (e) return Math.min(1, Math.max(0.12, (6.6 - e.zipf) / 2.4));
  }
  return norm.length < 3 ? 0.3 : UNKNOWN_SALIENCE;
}

export function vectorOf(norm: string, tables: VectorTable[]): Vec | undefined {
  for (const approximate of [false, true]) {
    for (const table of tables) {
      const e = findWord(table, norm, approximate);
      if (e) return { table, row: e.row };
    }
  }
  return undefined;
}

const FIELD = { text: 1, say: 0.8, topic: 1.6, ask: 0.9 };

export function buildIndex(base: Base, lang: Lang, tables: VectorTable[] = [], today = new Date()): BaseIndex {
  const textLang: Lang = base.langs.includes(lang) ? lang : (base.langs.find((l) => l === 'en' || l === 'pt') ?? base.langs[0] ?? 'pt');
  const vocab: VocabWord[] = [];
  const vocabByNorm = new Map<string, number>();
  const stems = new Map<string, number[]>();

  const learn = (t: Token): number => {
    let id = vocabByNorm.get(t.norm);
    if (id === undefined) {
      id = vocab.length;
      const vec = t.number === undefined ? vectorOf(t.norm, tables) : undefined;
      vocab.push({ norm: t.norm, stem: t.stem, salience: salienceOf(t.norm, textLang, tables), ...(vec ? { vec } : {}) });
      vocabByNorm.set(t.norm, id);
      const list = stems.get(t.stem);
      if (list) list.push(id);
      else stems.set(t.stem, [id]);
    }
    return id;
  };

  const content = (text: string, l: Lang = textLang): Token[] => tokenize(text, l).filter((t) => !STOP[l].has(t.norm));
  const phrase = (text: string, l: Lang = textLang): Phrase => ({ text, ids: content(text, l).map(learn) });
  /** Examples in the language of the question come first; the ones in the text's language still help. */
  const examples = (asks: LocalizedList | undefined): Phrase[] =>
    [...new Set([lang, textLang])].flatMap((l) => (asks?.[l] ?? []).map((a) => phrase(a, l)));

  const topicById = new Map(base.topics.map((t) => [t.id, t]));
  const day = today.toISOString().slice(0, 10);

  const facts = base.facts.map((fact): IndexedFact => {
    const topic = topicById.get(fact.topic);
    const terms = new Map<string, number>();
    const words = new Set<number>();
    let length = 0;
    const add = (text: string, weight: number, evidence: boolean) => {
      for (const t of content(text)) {
        const id = learn(t);
        if (evidence) words.add(id);
        terms.set(t.stem, (terms.get(t.stem) ?? 0) + weight);
        length += weight;
      }
    };
    add(pick(fact.text, textLang), FIELD.text, true);
    if (fact.say?.[textLang]) add(fact.say[textLang], FIELD.say, true);
    if (topic) add([pick(topic.name, textLang), ...(topic.aliases?.[textLang] ?? [])].join(' '), FIELD.topic / 2, false);
    const asks = fact.asks?.[textLang] ?? [];
    for (const a of asks) add(a, FIELD.ask / Math.max(1, asks.length), false);
    return { fact, lang: textLang, terms, length, words: [...words], asks: examples(fact.asks), expired: fact.validUntil !== undefined && fact.validUntil < day };
  });

  const df = new Map<string, number>();
  for (const f of facts) for (const s of f.terms.keys()) df.set(s, (df.get(s) ?? 0) + 1);
  const idf = new Map([...df].map(([s, n]) => [s, Math.log(1 + (facts.length - n + 0.5) / (n + 0.5))]));

  const topics = base.topics.map((topic): IndexedTopic => {
    const texts = [pick(topic.name, textLang), ...(topic.aliases?.[textLang] ?? []), ...(textLang === lang ? [] : (topic.aliases?.[lang] ?? []))];
    return {
      topic,
      names: texts.map((text) => {
        const ts = tokenize(text, textLang).filter((t) => !STOP[textLang].has(t.norm) || text.split(' ').length === 1);
        return { text, norms: ts.map((t) => t.norm) };
      }),
    };
  });

  return {
    base,
    lang,
    textLang,
    facts,
    policies: (base.policies ?? []).map((policy) => ({ policy, asks: examples(policy.asks) })),
    topics,
    topicById,
    factById: new Map(base.facts.map((f) => [f.id, f])),
    expired: new Set(facts.filter((f) => f.expired).map((f) => f.fact.id)),
    aspects: new Set(facts.map((f) => f.fact.aspect)),
    vocab,
    vocabByNorm,
    stems,
    idf,
    averageLength: facts.reduce((s, f) => s + f.length, 0) / Math.max(1, facts.length),
    subject: new Set((base.subject?.[textLang] ?? []).concat(base.subject?.[lang] ?? []).flatMap((s) => tokenize(s, textLang).map((t) => t.norm))),
    tables,
  };
}
