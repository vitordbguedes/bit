import { decide, domainFit, matchPolicy, type Decision, type EngineModel } from './decide';
import { buildIndex, pick, wording, type BaseIndex } from './index';
import { MODEL, PASTED, WORDS_ONLY } from './model';
import { PHRASES, fill, looksLikeInjection, moveOf, socialAct } from './phrases';
import { readQuestion, type Reading } from './read';
import { detectLang, fold } from './text';
import { emptyMemory, type Answer, type Aspect, type Base, type Lang, type Lead, type Memory, type Outcome, type Policy, type Sentence, type Trace } from './types';
import type { VectorTable } from './vectors';

export interface BitOptions {
  /** Word vectors by language. Without them the engine still works, on words alone. */
  tables?: Partial<Record<Lang, VectorTable>>;
  model?: EngineModel;
  /** Used to retire facts with an expiry date. */
  today?: Date;
}

export interface AskOptions {
  /** Interface language, used when the question is too short to tell. */
  lang?: Lang;
  threshold?: number;
  /** Keep the interface language even if the question is written in another one. */
  fixedLang?: boolean;
}

export interface Turn {
  answer: Answer;
  memory: Memory;
}

/** Rank from which a fact is worth showing next to a question it does not settle. */
const NEAR = 0.35;

const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now());

const JOIN: Record<Lang, RegExp> = {
  pt: /\?\s+(?=\S)|,?\s+e\s+(?=(?:qual|quais|quando|quant[oa]s?|o que|que|como|onde|quem|por que)\s)/i,
  en: /\?\s+(?=\S)|,?\s+and\s+(?=(?:what|which|how|where|when|who|why)\b)/i,
  es: /\?\s+(?=\S)|,?\s+y\s+(?=(?:cu[aá]|qu[eé]|c[oó]mo|d[oó]nde|qui[eé]n)\w*)/i,
  it: /\?\s+(?=\S)|,?\s+e\s+(?=(?:qua[ln]|cosa|come|dove|chi|perch[eé]|quant)\w*)/i,
  fr: /\?\s+(?=\S)|,?\s+et\s+(?=(?:quel|qui|quand|comment|o[uù]|pourquoi|combien)\w*)/i,
};

export class Bit {
  readonly base: Base;
  private readonly tables: Partial<Record<Lang, VectorTable>>;
  private readonly model: EngineModel;
  private readonly today: Date;
  private readonly indexes = new Map<Lang, BaseIndex>();

  constructor(base: Base, options: BitOptions = {}) {
    this.base = base;
    this.tables = options.tables ?? {};
    this.model = options.model ?? (base.kind === 'visitante' ? PASTED : Object.keys(this.tables).length ? MODEL : WORDS_ONLY);
    this.today = options.today ?? new Date();
  }

  get threshold(): number {
    return this.model.threshold;
  }

  /** Tables to consult for a question in `lang`: its own, English for loanwords, then the base's. */
  private tablesFor(lang: Lang): VectorTable[] {
    const order: Lang[] = [lang, 'en', ...this.base.langs];
    return [...new Set(order)].flatMap((l) => this.tables[l] ?? []);
  }

  index(lang: Lang): BaseIndex {
    let ix = this.indexes.get(lang);
    if (!ix) {
      ix = buildIndex(this.base, lang, this.tablesFor(lang), this.today);
      this.indexes.set(lang, ix);
    }
    return ix;
  }

  /** One turn of the conversation: the answer, an invitation to what comes next, and where to click. */
  ask(question: string, memory: Memory = emptyMemory(), options: AskOptions = {}): Turn {
    return this.guide(this.converse(question, memory, options), options.lang ?? this.base.langs[0] ?? 'pt');
  }

  /** The case or project that a fact, or its subject, leads to. */
  private pathOf(id: string | undefined): string | undefined {
    const { paths, facts, topics } = this.base;
    if (!paths || !id) return undefined;
    const topic = facts.find((f) => f.id === id)?.topic ?? '';
    return paths[id] ?? (topics.find((t) => t.id === topic)?.kind ? topic : paths[topic]);
  }

  /** Nobody is left without a next step: questions ready to send and the page that shows the subject best. */
  private guide({ answer, memory }: Turn, lang: Lang): Turn {
    const { base } = this;
    const index = this.index(lang);
    const say = PHRASES[lang];
    const last = answer.evidence.at(-1);
    // With nothing to answer, the page is the one the invitation is about, not whatever came up before.
    const spoken = this.pathOf(memory.shown.at(-1));
    const target = last ? this.pathOf(last) : answer.outcome === 'social' ? spoken : (this.pathOf(memory.lead) ?? spoken ?? base.paths?.['*']);
    const page = base.topics.find((t) => t.id === target);
    // A question that goes to a person, like pay, points to that person and to no project.
    const go = page?.kind && page.url && !answer.trace.policy ? { topic: page.id, text: fill(say[page.kind], { name: pick(page.name, lang, index.textLang) }), href: page.url } : undefined;

    const topicOf = (id: string) => index.factById.get(id)?.topic;
    const here = topicOf(last ?? memory.shown.at(-1) ?? '');
    const chips = base.chips?.map((c) => ({ fact: c.fact, text: pick(c.text, lang, 'en') })) ?? index.facts.filter((f) => f.fact.topic === here && !f.expired).flatMap((f) => (f.fact.asks?.[lang]?.[0] ? [{ fact: f.fact.id, text: f.fact.asks[lang]![0]! }] : []));
    const free = chips.filter((c) => !memory.shown.includes(c.fact) && !answer.evidence.includes(c.fact) && c.fact !== memory.lead);
    // First what continues the subject, then what the page is about, then the rest, one per subject.
    const near = [free.find((c) => topicOf(c.fact) === here), free.find((c) => topicOf(c.fact) === target)];
    const rest = free.filter((c, i) => topicOf(c.fact) !== here && topicOf(c.fact) !== target && free.findIndex((o) => topicOf(o.fact) === topicOf(c.fact)) === i);
    const starters = base.chips ? [] : (base.starters?.[lang] ?? []);
    const asks = [memory.lead ? say.accept : undefined, ...near.map((c) => c?.text), ...rest.map((c) => c.text), ...free.map((c) => c.text), ...starters]
      .filter((t): t is string => !!t && t !== answer.asked)
      .map((t) => t.replace(/\p{L}/u, (c) => c.toUpperCase()));
    const unique = [...new Set(asks)].slice(0, 3);
    return { answer: { ...answer, ...(unique.length && base.kind !== 'visitante' ? { asks: unique } : {}), ...(go ? { go } : {}) }, memory };
  }

  private converse(question: string, memory: Memory, options: AskOptions): Turn {
    const move = memory.pending ? undefined : moveOf(question);
    const { lead: offered, ...rest } = memory;
    const lang = options.fixedLang || move ? (options.lang ?? this.base.langs[0] ?? 'pt') : detectLang(question, options.lang ?? this.base.langs[0] ?? 'pt').lang;
    if (move === 'yes' && offered) return this.tell(offered, rest, { ...options, lang, fixedLang: true });
    // "Nice, and what about the results?": the reaction is not part of the question.
    const [, reaction, after] = question.match(/^([^,.!]{1,24})[,.!]+\s+(.{3,})$/s) ?? [];
    const turn = this.reply(!move && reaction && after && moveOf(reaction) ? after : question, rest, options);
    if (move === 'yes' && this.base.route && (memory.shown.length || memory.offered?.length)) {
      // "Go on", with no offer on the table: make one, instead of jumping to a subject nobody mentioned.
      const next = this.next(memory.shown.at(-1) ?? '', rest);
      if (next) {
        const answer: Answer = { ...turn.answer, outcome: 'social', sentences: [{ text: this.invite(next, lang), facts: [] }], evidence: [], near: [], missing: [], options: [], confidence: 0 };
        return { answer, memory: { ...rest, lead: next.fact, offered: [...(rest.offered ?? []), next.fact] } };
      }
    }
    if (move) {
      const answer: Answer = { ...turn.answer, outcome: 'social', sentences: [{ text: PHRASES[lang].open, facts: [] }], evidence: [], near: [], missing: [], options: [], confidence: 0 };
      return { answer, memory: rest };
    }
    return this.lead(turn, lang);
  }

  /** What Bit says before anyone asks: who it is, what this is about, and a way in. */
  open(lang: Lang, brief = false): Turn | undefined {
    if (!this.base.opening) return undefined;
    const say = PHRASES[lang];
    const { answer, memory } = this.tell(this.base.opening, emptyMemory(), { lang, fixedLang: true });
    const intro = { text: this.base.intro ? pick(this.base.intro, lang, 'en') : say.intro, facts: [] };
    // Where there is no room for the source, the greeting makes no claim.
    if (brief && answer.lead) return this.guide({ answer: { ...answer, outcome: 'social', sentences: [intro], evidence: [], confidence: 0 }, memory: { ...memory, shown: [] } }, lang);
    const sentences = [intro, ...answer.sentences.slice(1), ...(answer.lead ? [] : [{ text: say.first, facts: [] }])];
    return this.guide({ answer: { ...answer, sentences }, memory }, lang);
  }

  /** Tells the fact the person agreed to hear, going through the same reading as if they had asked for it. */
  private tell(id: string, memory: Memory, options: AskOptions & { lang: Lang }): Turn {
    const { lang } = options;
    const index = this.index(lang);
    const fact = index.factById.get(id)!;
    const asked = fact.asks?.[lang]?.[0] ?? fact.asks?.[index.textLang]?.[0] ?? pick(fact.text, lang, index.textLang);
    const turn = this.reply(asked, { ...memory, topics: [fact.topic] }, options);
    const go = PHRASES[lang].go;
    const sentences = [{ text: go[memory.shown.length % go.length]!, facts: [] }, ...this.compose([id], lang, index)];
    const answer: Answer = { ...turn.answer, outcome: 'answer', sentences, evidence: [id], near: [], missing: [], options: [], asked: asked.replace(/\p{L}/u, (c) => c.toUpperCase()) };
    return this.lead({ answer, memory: { ...memory, topics: [fact.topic], aspects: [fact.aspect], shown: [...new Set([...memory.shown, id])] } }, lang);
  }

  /** Chooses where the conversation goes next. The person only hears the invitation, never the plan. */
  private lead({ answer, memory }: Turn, lang: Lang): Turn {
    const { leads, route } = this.base;
    const lost = answer.outcome === 'handoff' || answer.outcome === 'decline';
    const over = answer.trace.policy || answer.expired || answer.near.length || !(answer.outcome === 'answer' || answer.outcome === 'partial' || (lost && route));
    if (!leads || over) return { answer, memory };
    const next = this.next(lost ? undefined : (answer.evidence.at(-1) ?? ''), memory);
    if (!next) return { answer, memory };
    return { answer: { ...answer, lead: { text: this.invite(next, lang), fact: next.fact } }, memory: { ...memory, lead: next.fact, offered: [...(memory.offered ?? []), next.fact] } };
  }

  private invite(lead: Lead, lang: Lang): string {
    return pick(lead.text, lang, lead.text[lang] ? lang : 'en');
  }

  /** The next stop: first the rest of the subject on the table, then, where the owner allows it, a new one. */
  private next(last: string | undefined, memory: Memory): Lead | undefined {
    const { leads = [], route } = this.base;
    const facts = new Map(this.base.facts.map((f) => [f.id, f]));
    const topicOf = (id: string) => facts.get(id)?.topic;
    const day = this.today.toISOString().slice(0, 10);
    const free = leads.filter((l) => !memory.offered?.includes(l.fact) && !memory.shown.includes(l.fact) && !((facts.get(l.fact)?.validUntil ?? day) < day));
    const here = last === undefined ? undefined : topicOf(last);
    const same = here && free.find((l) => !l.bridge && topicOf(l.fact) === here);
    if (same || !route) return same || undefined;
    const seen = new Set(memory.shown.map(topicOf));
    const after = leads.findLastIndex((l) => topicOf(l.fact) === topicOf(last ?? memory.shown.at(-1) ?? ''));
    const bridges = free.filter((l) => l.bridge && !seen.has(topicOf(l.fact)));
    // After a good stretch of conversation, the useful next step is talking to the person behind the base.
    const contact = memory.shown.length >= 12 ? bridges.find((l) => facts.get(l.fact)?.aspect === 'contato') : undefined;
    // The greeting has no subject yet, so it follows the owner's order.
    const wanted = last === this.base.opening ? undefined : this.pathOf(last || memory.shown.at(-1));
    return contact ?? bridges.find((l) => topicOf(l.fact) === wanted) ?? bridges.find((l) => leads.indexOf(l) > after) ?? bridges[0];
  }

  private reply(question: string, memory: Memory, options: AskOptions): Turn {
    const text = question.trim().slice(0, 600);
    const steps: Trace['steps'] = [];
    let clock = now();
    const lap = (name: string) => {
      const t = now();
      steps.push({ name, ms: t - clock });
      clock = t;
    };

    const fallback = options.lang ?? this.base.langs[0] ?? 'pt';
    const langGuess = detectLang(text, fallback);
    const lang = options.fixedLang ? fallback : langGuess.lang;
    const index = this.index(lang);
    const threshold = options.threshold ?? this.model.threshold;
    lap('language');

    const say = PHRASES[lang];
    const values = { name: pick(this.base.name, lang), owner: pick(this.base.owner, lang) };
    const trace = (extra: Partial<Trace> = {}): Trace => ({
      lang,
      langGuess,
      aspects: [],
      topics: [],
      terms: [],
      candidates: [],
      features: {},
      steps,
      semantic: index.tables.length > 0,
      ...extra,
    });
    const reply = (outcome: Outcome, sentences: Sentence[], extra: Partial<Answer> = {}): Answer => ({
      outcome,
      lang,
      sentences,
      evidence: [...new Set(sentences.flatMap((s) => s.facts))],
      confidence: 0,
      threshold,
      near: [],
      missing: [],
      options: [],
      trace: trace(),
      ...extra,
    });
    const plain = (template: string, more: Record<string, string> = {}): Sentence => ({ text: fill(template, { ...values, ...more }), facts: [] });

    const act = socialAct(text);
    if (act) return { answer: reply('social', [plain(say[act])]), memory };
    if (!text) return { answer: reply('social', [plain(say.hello)]), memory };
    if (looksLikeInjection(text)) return { answer: reply('decline', [plain(say.injection)], { trace: trace({ policy: 'injection' }) }), memory };

    let asked = text;
    let state = memory;
    if (memory.pending) {
      const choice = this.resolvePending(text, memory.pending, index, lang);
      if (choice) {
        asked = memory.pending.question;
        state = { ...memory, topics: [choice] };
      }
    }

    const reading = readQuestion(asked, lang, index, state);
    if (state !== memory) for (const t of reading.topics.values()) t.strength = 1;
    lap('read');

    const decision = decide(reading, index, this.model);
    const policy = matchPolicy(reading, index, this.model.policy, decision.candidates[0]);
    lap('search');

    const tracing = (d: Decision, extra: Partial<Trace> = {}) =>
      trace({
        aspects: [...reading.aspects.keys()],
        topics: [...reading.topics].map(([id, t]) => ({ id, ...t })),
        terms: d.terms,
        candidates: d.candidates.slice(0, 8),
        features: d.features,
        ...extra,
      });

    if (policy && policy.score >= 0.5) {
      const rule = this.base.policies!.find((p) => p.id === policy.id)!;
      return {
        answer: reply(rule.outcome, [{ text: pick(rule.say, lang, index.textLang), facts: [] }], {
          trace: tracing(decision, { policy: rule.id }),
          ...(rule.urgent ? { urgent: true } : {}),
        }),
        memory: { ...emptyMemory(), topics: state.topics, shown: state.shown, ...(state.offered ? { offered: state.offered } : {}) },
      };
    }

    const parts = this.split(asked, lang, index, state, reading);
    const decisions = parts.length > 1 ? parts.map((r) => decide(r, index, this.model)) : [decision];

    const old = decisions.find((d) => d.confidence >= threshold && index.expired.has(d.candidates[0]?.fact ?? ''));
    if (old) {
      const fact = index.factById.get(old.candidates[0]!.fact)!;
      const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(fact.validUntil!));
      return {
        answer: reply('handoff', [plain(say.expired, { date })], { confidence: old.confidence, expired: { fact: fact.id, date: fact.validUntil! }, trace: tracing(old) }),
        memory: this.remember(state, [fact.topic], reading.aspects, []),
      };
    }
    const good = decisions.filter((d) => d.confidence >= threshold && d.selected.length > 0);
    lap('decide');

    const clarify = decisions.length === 1 && decision.confidence >= threshold * 0.6 ? this.ambiguity(reading, decision, index) : [];
    if (clarify.length > 1) {
      return {
        answer: reply('clarify', [plain(say.clarify, { options: this.names(clarify, lang, index) })], { options: clarify, confidence: decision.confidence, trace: tracing(decision) }),
        memory: { ...state, pending: { question: asked, options: clarify } },
      };
    }

    if (good.length > 0) {
      const selected = [...new Set(good.flatMap((d) => d.selected))];
      const sentences = this.compose(selected, lang, index);
      const complete = good.length === decisions.length;
      const missing = [...new Set(decisions.filter((d) => !good.includes(d)).flatMap((d) => d.missing))];
      const answer = reply(complete ? 'answer' : 'partial', sentences, {
        confidence: Math.min(...good.map((d) => d.confidence)),
        missing,
        trace: tracing(good[0]!),
      });
      return { answer, memory: this.remember(state, good.map((d) => d.topic), reading.aspects, selected) };
    }

    const top = reading.topics.get(decision.topic);
    if (decision.selected.length > 0 && top && top.strength >= 0.8 && index.topicById.get(decision.topic)?.thing) {
      const topic = index.topicById.get(decision.topic)!;
      const facts = (topic.overview?.length ? topic.overview : decision.selected).filter((id) => !index.expired.has(id)).slice(0, 2);
      const terms = decision.missing.slice(0, 3).map((t) => `“${t}”`);
      const lead = terms.length ? say.partial : say.partialPlain;
      const list = terms.length > 1 ? `${terms.slice(0, -1).join(', ')} ${say.and} ${terms[terms.length - 1]}` : (terms[0] ?? '');
      const sentences = [plain(lead, { terms: list, topic: pick(topic.name, lang, index.textLang) }), ...this.compose(facts, lang, index)];
      return {
        answer: reply('partial', sentences, {
          confidence: decision.confidence,
          missing: decision.missing,
          trace: tracing(decision),
        }),
        memory: this.remember(state, [topic.id], reading.aspects, facts),
      };
    }

    const named = [...reading.topics].filter(([, t]) => t.via === 'alias').map(([id]) => id);
    const inside = reading.mentionsSubject || top !== undefined || domainFit(reading, index.facts) >= 0.55;
    const best = decision.candidates[0]?.score ?? 0;
    const near = decision.candidates.filter((c) => c.score >= NEAR && c.score >= best * 0.7 && !index.expired.has(c.fact)).slice(0, 2).map((c) => c.fact);
    return {
      answer: reply(inside || near.length ? 'handoff' : 'decline', [plain(near.length ? say.unsure : inside ? say.handoff : say.outside)], {
        near,
        confidence: decision.confidence,
        missing: decision.missing,
        trace: tracing(decision),
      }),
      // Even without an answer, the subject that was named stays on the table for the next question.
      memory: named.length ? this.remember(state, named, reading.aspects, []) : state,
    };
  }

  /** Sentences in reading order, one per fact, each carrying its source. */
  private compose(ids: string[], lang: Lang, index: BaseIndex): Sentence[] {
    const order = new Map(index.facts.map((f, i) => [f.fact.id, i]));
    const sorted = [...ids].filter((id) => order.has(id)).sort((a, b) => order.get(a)! - order.get(b)!);
    const out = sorted.map((id): Sentence => {
      const f = index.factById.get(id)!;
      return { text: wording(f, lang, index.textLang), facts: [id] };
    });
    const foreign = sorted.some((id) => !index.factById.get(id)!.say?.[lang] && !index.factById.get(id)!.text[lang]);
    if (foreign) out.unshift({ text: PHRASES[lang].foreign, facts: [] });
    return out;
  }

  private names(ids: string[], lang: Lang, index: BaseIndex): string {
    const list = ids.map((id) => pick(index.topicById.get(id)?.name ?? {}, lang, index.textLang));
    return list.length > 1 ? `${list.slice(0, -1).join(', ')} ${PHRASES[lang].or} ${list.at(-1)}` : (list[0] ?? '');
  }

  private remember(memory: Memory, topics: string[], aspects: Map<Aspect, number>, shown: string[]): Memory {
    return { topics: [...new Set(topics)].slice(0, 2), aspects: [...aspects.keys()], shown: [...new Set([...memory.shown, ...shown])], ...(memory.offered ? { offered: memory.offered } : {}) };
  }

  /** Two questions in one sentence are answered separately when each has its own subject. */
  private split(text: string, lang: Lang, index: BaseIndex, memory: Memory, whole: Reading): Reading[] {
    const pieces = text.split(JOIN[lang]).map((p) => p.trim()).filter((p) => p.length > 3);
    if (pieces.length < 2) return [whole];
    const read: Reading[] = [];
    let carry = memory;
    for (const p of pieces.slice(0, 3)) {
      const r = readQuestion(p, lang, index, carry);
      read.push(r);
      const own = [...r.topics].filter(([, t]) => t.via === 'alias').map(([id]) => id);
      if (own.length) carry = { ...memory, topics: own };
    }
    const alias = [...whole.topics].filter(([, t]) => t.via === 'alias');
    if (alias.length === 1) for (const r of read) if (![...r.topics.values()].some((t) => t.via === 'alias')) r.topics = new Map([[alias[0]![0], { strength: 0.9, via: 'context' as const }]]);
    return read;
  }

  /** The question fits several things equally well and names none: "what are the measurements?" */
  private ambiguity(r: Reading, d: Decision, index: BaseIndex): string[] {
    const top = d.candidates[0];
    if (!top || !index.topicById.get(top.topic)?.thing || r.topics.has(top.topic)) return [];
    // The owner wrote this very question for one fact only: that settles which one is meant.
    if (top.features['literal'] === 1 && d.candidates.filter((c) => c.features['literal'] === 1).length === 1) return [];
    const seen: string[] = [];
    for (const c of d.candidates) {
      if (seen.length >= 4 || c.score < top.score * 0.75) break;
      const close = (c.features['ask'] ?? 0) >= (top.features['ask'] ?? 0) * 0.8;
      if (index.topicById.get(c.topic)?.thing && close && !seen.includes(c.topic)) seen.push(c.topic);
    }
    return seen;
  }

  private resolvePending(text: string, pending: NonNullable<Memory['pending']>, index: BaseIndex, lang: Lang): string | undefined {
    const ordinal = /^(?:o |a |the |el |la |il |le )?(1|2|3|4|primeir|segund|terceir|first|second|third|primer|tercer|prim|second|terz|premi|deuxi|troisi)/.exec(fold(text));
    if (ordinal) {
      const k = ['1', 'primeir', 'first', 'primer', 'prim', 'premi'].includes(ordinal[1]!) ? 0 : ['2', 'segund', 'second', 'deuxi'].includes(ordinal[1]!) ? 1 : ordinal[1] === '4' ? 3 : 2;
      return pending.options[k];
    }
    const r = readQuestion(text, lang, index, emptyMemory());
    return pending.options.find((id) => r.topics.get(id)?.via === 'alias');
  }

  policy(id: string): Policy | undefined {
    return this.base.policies?.find((p) => p.id === id);
  }
}
