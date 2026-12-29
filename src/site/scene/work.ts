import { pick } from '../../engine/index';
import type { Base, Lang } from '../../engine/types';
import { COPY, percent } from '../copy';
import type { Asked } from '../useBit';
import type { Work } from './Line';

/** Turns the trace of a real answer into what the scene draws. No number is made up here. */
export function workOf(turn: Asked, base: Base, lang: Lang): Work {
  const { answer } = turn;
  const terms = new Map(answer.trace.terms.map((t) => [t.start, t.weight]));
  const words = [...turn.question.matchAll(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)].map((m) => ({ text: m[0], weight: terms.get(m.index) ?? 0 }));
  const text = (id: string) => {
    const f = base.facts.find((x) => x.id === id);
    return f ? pick(f.text, lang, base.langs[0] ?? 'pt') : '';
  };
  const passes = answer.evidence.length > 0;
  const topic = base.facts.find((f) => f.id === (answer.evidence[0] ?? answer.trace.candidates[0]?.fact))?.topic;
  const cited = base.facts.filter((f) => answer.evidence.includes(f.id));
  const rest = base.facts.filter((f) => f.topic === topic && !answer.evidence.includes(f.id));
  return {
    words,
    records: base.facts.length,
    ranked: answer.trace.candidates.slice(0, 7).map((c) => ({ at: base.facts.findIndex((f) => f.id === c.fact), text: text(c.fact), score: c.score })),
    confidence: answer.trace.policy ? 0 : answer.confidence,
    threshold: answer.threshold,
    passes,
    // Without an answer, what leaves the line is the note for the person who takes over.
    sheet: !passes
      ? { title: COPY[lang].outcome[answer.outcome], passages: [turn.question, ...answer.sentences.map((s) => s.text)].map((t) => ({ text: t, cited: false })) }
      : {
      title: pick(base.topics.find((t) => t.id === topic)?.name ?? base.name, lang, base.langs[0] ?? 'pt'),
      passages: [...cited, ...rest].slice(0, 7).map((f) => ({ text: text(f.id), cited: answer.evidence.includes(f.id) })),
    },
    percent: (n) => percent(n, lang, 0),
  };
}
