import { readAspects, whClass, type WhClass } from './aspects';
import { salienceOf, vectorOf, type BaseIndex } from './index';
import { STOP, editDistance, fold, singular, tokenize, typoBudget, type Token } from './text';
import type { Aspect, Lang, Memory } from './types';
import { cosine, findWord } from './vectors';

export type Role = 'content' | 'topic' | 'aspect' | 'subject' | 'function';

export interface QueryTerm extends Token {
  role: Role;
  salience: number;
  /** Similarity to every word of the base, 0..1. Empty for function words. */
  sim: Float32Array;
  typoOf?: string;
  aspect?: Aspect;
}

export interface Reading {
  text: string;
  lang: Lang;
  terms: QueryTerm[];
  aspects: Map<Aspect, number>;
  topics: Map<string, { strength: number; via: 'alias' | 'context' }>;
  wh: WhClass;
  followUp: boolean;
  mentionsSubject: boolean;
}

/** Below this cosine two words are just neighbours by accident; above the ceiling they are synonyms. */
const COS_FLOOR = 0.42;
const COS_CEIL = 0.88;
const STEM_MATCH = 0.96;
const TYPO_MATCH = 0.9;
const MEANING_MAX = 0.92;

const FOLLOW: Record<Lang, RegExp> = {
  pt: /^(e|mas|ent[aã]o|certo|ok|t[aá])\b|\b(iss[oe]|ess[ae]s?|dess[ae]s?|ness[ae]s?|dis[st]o|nisso|del[ea]s?|l[aá]|mesm[oa]|outr[oa]s?)\b/i,
  en: /^(and|but|so|ok|then)\b|\b(it|its|that|this|those|these|there|them|same|others?)\b/i,
  es: /^(y|pero|entonces|vale)\b|\b(es[oae]s?|est[oae]s?|all[ií]|mism[oa]|otr[oa]s?)\b/i,
  it: /^(e|ma|allora|ok)\b|\b(quest[oaie]|quell[oaie]|ci[oò]|l[iì]|stess[oa]|altr[oaie])\b/i,
  fr: /^(et|mais|alors|ok)\b|\b(ce(la|tte|t|s)?|[cç]a|celui|celle|l[aà]|m[eê]me|autres?)\b/i,
};

/** Does the sequence of name words appear in the question? Allows one typo per long word. */
function findName(tokens: Token[], norms: string[], lang: Lang, known: (norm: string) => boolean): number[] | undefined {
  const n = norms.length;
  if (!n) return undefined;
  for (let i = 0; i + n <= tokens.length; i++) {
    const hit = norms.every((name, k) => {
      const t = tokens[i + k]!;
      if (t.norm === name || singular(t.norm, lang) === singular(name, lang)) return true;
      const budget = typoBudget(norms[k]!.length);
      return budget > 0 && !known(t.norm) && editDistance(t.norm, norms[k]!, budget) <= budget;
    });
    if (hit) return Array.from({ length: n }, (_, k) => i + k);
  }
  // "smartfit" for "smart fit", "comerfora" for "comer fora"
  if (n > 1) {
    const joined = norms.join('');
    const i = tokens.findIndex((t) => t.norm === joined || (joined.length >= 7 && editDistance(t.norm, joined, 1) <= 1));
    if (i >= 0) return [i];
  }
  return undefined;
}

export function readQuestion(text: string, lang: Lang, index: BaseIndex, memory: Memory): Reading {
  const tokens = tokenize(text, lang);
  const { tables, vocab } = index;
  const known = (norm: string) => tables.some((t) => findWord(t, norm, false) !== undefined);

  const topics: Reading['topics'] = new Map();
  const topicTokens = new Set<number>();
  for (const { topic, names } of index.topics) {
    names.forEach((name, i) => {
      const hit = findName(tokens, name.norms, lang, known);
      if (!hit) return;
      const strength = (i === 0 ? 1 : 0.92) * (name.norms.length === 1 && name.norms[0]!.length < 3 ? 0.8 : 1);
      topics.set(topic.id, { strength: Math.max(strength, topics.get(topic.id)?.strength ?? 0), via: 'alias' });
      hit.forEach((h) => topicTokens.add(h));
    });
  }

  const { scores: aspects, used } = readAspects(tokens, lang, index.aspects);
  const folded = fold(text);
  const contentCount = tokens.filter((t, i) => !STOP[lang].has(t.norm) && !topicTokens.has(i) && !index.subject.has(t.norm) && !used.has(i)).length;
  const followUp = topics.size === 0 && memory.topics.length > 0 && (FOLLOW[lang].test(text.trim()) || contentCount <= 1 || (contentCount <= 2 && aspects.size > 0));
  const { main } = index.base;
  if (topics.size === 0 && main && contentCount === 0 && !followUp && tokens.some((t) => index.subject.has(t.norm))) topics.set(main, { strength: 1, via: 'alias' });
  if (topics.size === 0) for (const id of memory.topics) topics.set(id, { strength: followUp ? 0.85 : 0.3, via: 'context' });

  const terms = tokens.map((t, i): QueryTerm => {
    const role: Role = topicTokens.has(i)
      ? 'topic'
      : index.subject.has(t.norm)
        ? 'subject'
        : used.has(i) && (STOP[lang].has(t.norm) || aspects.get(used.get(i)!)! >= 1)
          ? 'aspect'
          : STOP[lang].has(t.norm)
            ? 'function'
            : used.has(i)
              ? 'aspect'
              : 'content';
    const salience = role === 'function' || role === 'subject' ? 0 : salienceOf(t.norm, lang, tables) * (role === 'aspect' ? 0.55 : 1);
    const sim = new Float32Array(role === 'function' || role === 'subject' ? 0 : vocab.length);
    const term: QueryTerm = { ...t, role, salience, sim, ...(used.has(i) ? { aspect: used.get(i)! } : {}) };
    if (!sim.length) return term;

    const vec = t.number === undefined ? vectorOf(t.norm, tables) : undefined;
    const budget = t.number === undefined && !known(t.norm) ? typoBudget(t.norm.length) : 0;
    let typo: { d: number; norm: string } | undefined;
    for (let v = 0; v < vocab.length; v++) {
      const w = vocab[v]!;
      let s = 0;
      if (w.norm === t.norm) s = 1;
      else if (t.number === undefined && w.stem === t.stem && t.stem.length >= 3) s = STEM_MATCH;
      else {
        if (vec && w.vec) {
          const c = cosine(vec, w.vec);
          if (c > COS_FLOOR) s = Math.min(1, (c - COS_FLOOR) / (COS_CEIL - COS_FLOOR)) * MEANING_MAX;
        }
        if (budget && s < TYPO_MATCH && w.norm.length >= 5 && w.norm[0] === t.norm[0]) {
          const d = editDistance(t.norm, w.norm, budget);
          if (d <= budget) {
            s = TYPO_MATCH - 0.05 * (d - 1);
            if (!typo || d < typo.d) typo = { d, norm: w.norm };
          }
        }
      }
      sim[v] = s;
    }
    if (typo) term.typoOf = typo.norm;
    return term;
  });

  return {
    text,
    lang,
    terms,
    aspects,
    topics,
    wh: whClass(folded, lang),
    followUp,
    mentionsSubject: terms.some((t) => t.role === 'subject'),
  };
}
