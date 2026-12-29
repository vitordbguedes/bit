import { whClass, type WhClass } from './aspects';
import { STOP, tokenize, type Token } from './text';
import type { Answer, Aspect, Base, Channel, Fact, Lang, Localized, LocalizedList, Policy, Topic } from './types';
import { addVec, findWord, unit, type Vec, type VectorTable } from './vectors';

/** Word of the base's own vocabulary. Facts and examples point to it by position. */
export interface VocabWord {
  norm: string;
  stem: string;
  vec?: Vec;
  /** 0..1. How much meaning the word carries in everyday language. */
  salience: number;
}

export interface Phrase {
  /** Words that matter. The name of the thing the fact is about is left out: it is given. */
  ids: number[];
  text: string;
  /** What kind of answer it asks for: a date, an amount, a person. */
  wh: WhClass;
  /** Every word, little ones included, with all names for the subject written the same way. */
  wording: string[];
  /** Meaning of the whole phrase: weighted sum of its word vectors, centred on the base. */
  meaning?: Float32Array;
}

export interface IndexedFact {
  fact: Fact;
  /** Language of the passage being searched (may differ from the question's). */
  lang: Lang;
  terms: Map<string, number>;
  length: number;
  words: number[];
  asks: Phrase[];
  passage: Phrase;
  /** Past its date: still found, so that Bit can say it is out of date, but never quoted. */
  expired: boolean;
}

export interface IndexedPolicy {
  policy: Policy;
  asks: Phrase[];
  /** Trigger words of the rule. */
  words: Token[][];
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
  /** Share of the facts with each aspect, 0..1. */
  aspectShare: ReadonlyMap<Aspect, number>;
  vocab: VocabWord[];
  vocabByNorm: Map<string, number>;
  stems: Map<string, number[]>;
  /** How rare each stem is inside this base, 0..1. "Card" says little in a base about a card. */
  rarity: Map<string, number>;
  idf: Map<string, number>;
  /** What every sentence of the base has in common. */
  center?: Float32Array;
  averageLength: number;
  subject: Set<string>;
  tables: VectorTable[];
}

/** The words Bit uses for a fact: the short version if there is one, otherwise the passage itself. */
export function wording(fact: Fact, lang: Lang, textLang: Lang): string {
  return fact.say?.[lang] ?? fact.text[lang] ?? fact.say?.[textLang] ?? pick(fact.text, textLang);
}

/** The ways to reach a person that belong under an answer: all of them on a handoff, one when it was the subject. */
export const channelsOf = (base: Base, answer: Answer): Channel[] =>
  base.kind !== 'real' ? [] : (base.channels ?? []).filter((c) => answer.outcome === 'handoff' || answer.evidence.some((id) => id.endsWith(`.contato.${c.kind}`)));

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

/** Weight of a word when comparing whole sentences: specific in the language and rare in the base. */
export const phraseWeight = (salience: number, rarity: number | undefined) => Math.max(0.12, salience) * (0.35 + 0.65 * (rarity ?? 1));

/** Fills in the meaning of every phrase and returns the common part that was removed. */
function meanings(phrases: Phrase[], vocab: VocabWord[], rarity: Map<string, number>, dims: number): Float32Array | undefined {
  if (!dims) return undefined;
  const sums = phrases.map((p) => {
    const v = new Float32Array(dims);
    let any = false;
    for (const id of p.ids) {
      const w = vocab[id]!;
      if (w.vec) {
        addVec(v, w.vec, phraseWeight(w.salience, rarity.get(w.stem)));
        any = true;
      }
    }
    return any ? unit(v) : undefined;
  });
  const center = new Float32Array(dims);
  const known = sums.filter((v) => v !== undefined);
  for (const v of known) for (let d = 0; d < dims; d++) center[d]! += v[d]! / known.length;
  sums.forEach((v, i) => {
    if (v) phrases[i]!.meaning = unit(v, center);
  });
  return center;
}

/** Mark that stands for "he", "Vitor" or "my store": who is asked about does not change what is asked. */
const SUBJECT = '#';

/** The question word by word. "What does he do?" is made of little words alone, and still says something. */
export function wordsOf(tokens: Token[], subject: ReadonlySet<string>): string[] {
  const out = tokens.map((t) => (subject.has(t.norm) ? SUBJECT : t.norm));
  return out.filter((w, i) => w !== SUBJECT || out[i - 1] !== SUBJECT);
}

const FIELD = { text: 1, say: 0.8, topic: 0.8 };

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

  const subject = new Set((base.subject?.[textLang] ?? []).concat(base.subject?.[lang] ?? []).flatMap((s) => tokenize(s, textLang).map((t) => t.norm)));
  const content = (text: string, l: Lang = textLang): Token[] => tokenize(text, l).filter((t) => !STOP[l].has(t.norm));
  const phrase = (text: string, l: Lang = textLang, given?: ReadonlySet<string>): Phrase => ({
    text,
    ids: content(text, l)
      .map((t) => ({ id: learn(t), norm: t.norm }))
      .filter((t) => !given?.has(t.norm))
      .map((t) => t.id),
    wh: whClass(text, l),
    wording: wordsOf(tokenize(text, l), subject),
  });
  /** Examples in the language of the question come first; the ones in the text's language still help. */
  const examples = (asks: LocalizedList | undefined, given?: ReadonlySet<string>): Phrase[] =>
    [...new Set([lang, textLang])].flatMap((l) => (asks?.[l] ?? []).map((a) => phrase(a, l, given)));
  /** Words of the names of a thing. */
  const namesOf = (topic: Topic | undefined): ReadonlySet<string> | undefined =>
    topic?.thing
      ? new Set([...new Set([lang, textLang])].flatMap((l) => [pick(topic.name, l, textLang), ...(topic.aliases?.[l] ?? [])].flatMap((n) => content(n, l).map((t) => t.norm))))
      : undefined;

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
    if (topic) add([pick(topic.name, textLang), ...(topic.aliases?.[textLang] ?? [])].join(' '), FIELD.topic, false);
    const given = namesOf(topic);
    const passage = phrase(wording(fact, textLang, textLang), textLang, given);
    return { fact, lang: textLang, terms, length, words: [...words], asks: examples(fact.asks, given), passage, expired: fact.validUntil !== undefined && fact.validUntil < day };
  });

  const df = new Map<string, number>();
  for (const f of facts) for (const s of f.terms.keys()) df.set(s, (df.get(s) ?? 0) + 1);
  const idf = new Map([...df].map(([s, n]) => [s, Math.log(1 + (facts.length - n + 0.5) / (n + 0.5))]));

  const mentions = new Map<string, number>();
  for (const f of facts) {
    const all = new Set([...f.words, ...f.asks.flatMap((a) => a.ids)].map((id) => vocab[id]!.stem));
    for (const w of all) mentions.set(w, (mentions.get(w) ?? 0) + 1);
  }
  const most = Math.log(facts.length + 1);
  const rarity = new Map([...mentions].map(([w, n]) => [w, most ? Math.log((facts.length + 1) / n) / most : 1]));

  const policies = (base.policies ?? []).map((policy): IndexedPolicy => ({
    policy,
    asks: examples(policy.asks),
    words: [...new Set([lang, textLang])].flatMap((l) => (policy.words?.[l] ?? []).map((w) => tokenize(w, l))),
  }));
  const phrases = [...facts.flatMap((f) => [f.passage, ...f.asks]), ...policies.flatMap((p) => p.asks)];
  const center = meanings(phrases, vocab, rarity, tables[0]?.dims ?? 0);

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
    policies,
    topics,
    topicById,
    factById: new Map(base.facts.map((f) => [f.id, f])),
    expired: new Set(facts.filter((f) => f.expired).map((f) => f.fact.id)),
    aspects: new Set(facts.map((f) => f.fact.aspect)),
    aspectShare: new Map([...new Set(facts.map((f) => f.fact.aspect))].map((a) => [a, facts.filter((f) => f.fact.aspect === a).length / facts.length])),
    vocab,
    vocabByNorm,
    stems,
    rarity,
    idf,
    ...(center ? { center } : {}),
    averageLength: facts.reduce((s, f) => s + f.length, 0) / Math.max(1, facts.length),
    subject,
    tables,
  };
}
