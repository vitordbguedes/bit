import { pick, salienceOf, vectorOf } from './index';
import { STOP, fold, stem, tokenize, type Token } from './text';
import type { Fact, Lang, Topic } from './types';
import { cosine, type Vec, type VectorTable } from './vectors';

export type ProblemKind = 'number' | 'unit' | 'name' | 'negation' | 'status' | 'unsupported';

export interface Problem {
  kind: ProblemKind;
  detail: string;
}

type Unit = 'percent' | 'points' | 'money' | 'hour' | 'day' | 'week' | 'month' | 'year' | 'none';

interface Quantity {
  value: number;
  unit: Unit;
  raw: string;
}

const UNIT_WORDS: [RegExp, Unit][] = [
  [/^(pontos? percentua(l|is)|percentage points?|puntos? porcentuales?|punt[io] percentual[ei]|points? de pourcentage)/, 'points'],
  [/^(%|por cento|percent|per cent|por ciento|per cento|pour cent)/, 'percent'],
  [/^(horas?|hours?|ore|ora|heures?|h\b)/, 'hour'],
  [/^(dias?|days?|giorn[oi]|jours?)/, 'day'],
  [/^(semanas?|weeks?|settiman[ae]|semaines?)/, 'week'],
  [/^(mes(es)?|months?|mes[ei]|mois)\b/, 'month'],
  [/^(anos?|years?|ann[oi]|ans?|annees?)\b/, 'year'],
];

const SCALE: [RegExp, number][] = [
  [/^(mil|thousand|mila|mille|k)\b/, 1e3],
  [/^(milhao|milhoes|million|millions|millon|millones|milione|milioni)\b/, 1e6],
];

const SPELLED: Record<Lang, Record<string, number>> = {
  pt: { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, trinta: 30 },
  en: { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirty: 30 },
  es: { dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, treinta: 30 },
  it: { due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11, dodici: 12, trenta: 30 },
  fr: { deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, trente: 30 },
};

/** Numbers with the unit that gives them meaning: "60%" and "60 percentage points" are different claims. */
export function quantities(text: string, lang: Lang): Quantity[] {
  const f = fold(text);
  const out: Quantity[] = [];
  for (const t of tokenize(text, lang)) {
    const value = t.number ?? SPELLED[lang][t.norm];
    if (value === undefined) continue;
    let rest = f.slice(t.end).replace(/^[\s\u00a0]+/, '');
    let v = value;
    for (const [re, k] of SCALE) {
      const m = re.exec(rest);
      if (m) {
        v = value * k;
        rest = rest.slice(m[0].length).replace(/^\s+/, '');
        break;
      }
    }
    let unit: Unit = /%$/.test(t.norm) ? 'percent' : 'none';
    if (unit === 'none') for (const [re, u] of UNIT_WORDS) if (re.test(rest)) { unit = u; break; }
    if (unit === 'none' && /(r\$|us\$|\$|\u20ac)\s*$/.test(f.slice(0, t.start))) unit = 'money';
    out.push({ value: Math.round(v * 1000) / 1000, unit, raw: text.slice(t.start, t.end) });
  }
  return out;
}

const NEGATION: Record<Lang, RegExp> = {
  pt: /\b(nao|nunca|nenhum|nenhuma|jamais|sem|nem)\b/g,
  en: /\b(not|never|no|none|without|cannot|n't|neither|nor)\b/g,
  es: /\b(no|nunca|ningun|ninguna|jamas|sin|ni)\b/g,
  it: /\b(non|mai|nessun|nessuno|nessuna|senza|ne)\b/g,
  fr: /\b(ne|n'|pas|jamais|aucun|aucune|sans|ni)\b/g,
};

/** Claims of maturity that a prototype or a simulation must not make by accident. */
const STATUS: Record<Lang, RegExp> = {
  pt: /\b(em producao|usuarios reais|usuarios ativos|clientes usam|validad[oa]s?|lancad[oa]s?|oficia(l|is)|em parceria|comprovad[oa]s?|garanti(do|da|mos)|lider de mercado|premiad[oa]s?)\b/g,
  en: /\b(in production|real users|active users|customers use|validated|launched|official|in partnership|proven|guarantee[ds]?|market leader|award-winning)\b/g,
  es: /\b(en produccion|usuarios reales|usuarios activos|clientes usan|validad[oa]s?|lanzad[oa]s?|oficia(l|les)|en alianza|comprobad[oa]s?|garantizad[oa]s?|lider del mercado|premiad[oa]s?)\b/g,
  it: /\b(in produzione|utenti reali|utenti attivi|clienti usano|validat[oaie]|lanciat[oaie]|ufficial[ei]|in partnership|dimostrat[oaie]|garantit[oaie]|leader di mercato|premiat[oaie])\b/g,
  fr: /\b(en production|utilisateurs reels|utilisateurs actifs|clients utilisent|valide(e|s|es)?|lance(e|s|es)?|officiel(le|s|les)?|en partenariat|prouve(e|s|es)?|garanti(e|s|es)?|leader du marche|prime(e|s|es)?)\b/g,
};

const count = (text: string, re: RegExp) => (fold(text).match(re) ?? []).length;

interface EvidenceWords {
  norms: Set<string>;
  stems: Set<string>;
  vecs: Vec[];
}

const SUPPORT_FLOOR = 0.55;

export interface VerifyContext {
  lang: Lang;
  facts: Fact[];
  topics: Topic[];
  /** Names that may always appear: the base, its owner, the assistant. */
  allowed: string[];
  tables: VectorTable[];
}

/** Checks one sentence against the facts it claims to be based on. */
export function verifySentence(sentence: string, ctx: VerifyContext): Problem[] {
  const { lang, facts, tables } = ctx;
  const problems: Problem[] = [];
  if (!facts.length) return [{ kind: 'unsupported', detail: sentence }];

  const passages = facts.flatMap((f) => [pick(f.text, lang), f.say ? pick(f.say, lang) : '']).filter(Boolean);
  const names = ctx.topics.flatMap((t) => [pick(t.name, lang), ...(t.aliases?.[lang] ?? [])]);
  const evidence = passages.join(' \n ');

  const known = passages.flatMap((p) => quantities(p, lang)).concat(facts.flatMap((f) => (f.period ? dates(f.period) : [])));
  for (const q of quantities(sentence, lang)) {
    const same = known.filter((k) => Math.abs(k.value - q.value) < 1e-6);
    if (!same.length) problems.push({ kind: 'number', detail: q.raw });
    else if (q.unit !== 'none' && !same.some((k) => k.unit === q.unit)) {
      if (same.some((k) => k.unit !== 'none') || q.unit === 'percent' || q.unit === 'points') problems.push({ kind: 'unit', detail: q.raw });
    } else if (q.unit === 'none' && same.every((k) => k.unit === 'points' || k.unit === 'percent')) problems.push({ kind: 'unit', detail: q.raw });
  }

  const allowed = new Set(fold([evidence, ...names, ...ctx.allowed].join(' ')).match(/[a-z0-9]+/g) ?? []);
  for (const name of properNames(sentence, lang)) {
    const missing = (fold(name).match(/[a-z0-9]+/g) ?? []).filter((w) => !allowed.has(w) && !STOP[lang].has(w));
    if (missing.length) problems.push({ kind: 'name', detail: name });
  }

  const negSentence = count(sentence, NEGATION[lang]);
  const negEvidence = passages.map((p) => count(p, NEGATION[lang]));
  if (negSentence > 0 && negEvidence.every((n) => n === 0)) problems.push({ kind: 'negation', detail: sentence });
  else if (negSentence === 0 && negEvidence.length > 0 && negEvidence.every((n) => n > 0) && closeTo(sentence, passages, lang)) problems.push({ kind: 'negation', detail: sentence });

  for (const claim of fold(sentence).match(STATUS[lang]) ?? []) {
    if (!fold(evidence).includes(claim)) problems.push({ kind: 'status', detail: claim });
  }

  const support = supportOf(sentence, [evidence, ...names, ...ctx.allowed].join(' '), lang, tables);
  if (support < SUPPORT_FLOOR) problems.push({ kind: 'unsupported', detail: sentence });
  return problems;
}

function dates(period: NonNullable<Fact['period']>): Quantity[] {
  return [period.inicio, period.fim].flatMap((d) => (d ? d.split('-').map((n) => ({ value: Number(n), unit: 'none' as const, raw: n })) : []));
}

/** Capitalised words that are not simply opening the sentence. */
function properNames(text: string, lang: Lang): string[] {
  const toks = tokenize(text, lang);
  const out: string[] = [];
  let current: Token[] = [];
  const flush = () => {
    if (current.length) out.push(text.slice(current[0]!.start, current[current.length - 1]!.end));
    current = [];
  };
  toks.forEach((t, i) => {
    const opens = i === 0 || /[.!?:]\s*["'\u201c]?$/.test(text.slice(0, t.start));
    const capital = /^\p{Lu}/u.test(t.raw) && t.raw.length > 1;
    if (capital && !(opens && !/^\p{Lu}{2,}/u.test(t.raw))) current.push(t);
    else flush();
  });
  flush();
  return out;
}

function evidenceWords(text: string, lang: Lang, tables: VectorTable[]): EvidenceWords {
  const toks = tokenize(text, lang).filter((t) => !STOP[lang].has(t.norm));
  return {
    norms: new Set(toks.map((t) => t.norm)),
    stems: new Set(toks.map((t) => t.stem)),
    vecs: [...new Set(toks.map((t) => t.norm))].flatMap((n) => vectorOf(n, tables) ?? []),
  };
}

function supportOf(sentence: string, evidence: string, lang: Lang, tables: VectorTable[]): number {
  const ev = evidenceWords(evidence, lang, tables);
  let sum = 0;
  let total = 0;
  for (const t of tokenize(sentence, lang)) {
    if (STOP[lang].has(t.norm) || t.number !== undefined) continue;
    const w = salienceOf(t.norm, lang, tables);
    let s = ev.norms.has(t.norm) ? 1 : ev.stems.has(stem(t.norm, lang)) ? 0.95 : 0;
    if (!s) {
      const v = vectorOf(t.norm, tables);
      if (v) for (const e of ev.vecs) s = Math.max(s, Math.min(1, Math.max(0, (cosine(v, e) - 0.35) / 0.45)));
    }
    sum += w * s;
    total += w;
  }
  return total ? sum / total : 1;
}

/** Same words except for the negation: the case where dropping a "not" flips the meaning. */
function closeTo(sentence: string, passages: string[], lang: Lang): boolean {
  const mine = tokenize(sentence, lang).filter((t) => !STOP[lang].has(t.norm)).map((t) => t.stem);
  return passages.some((p) => {
    const theirs = new Set(tokenize(p, lang).map((t) => t.stem));
    return mine.length > 0 && mine.filter((s) => theirs.has(s)).length / mine.length > 0.75;
  });
}
