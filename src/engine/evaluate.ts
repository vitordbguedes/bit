import type { Bit } from './engine';
import { emptyMemory, type Answer, type Lang } from './types';

export interface Question {
  id: string;
  base: string;
  lang: Lang;
  category: string;
  question: string;
  /** Earlier turns of the same conversation. */
  before?: string[];
  expect:
    | { outcome: 'answer' | 'expired'; facts: string[][] }
    | { outcome: 'none' | 'outside' | 'social' }
    | { outcome: 'policy'; policy: string }
    | { outcome: 'clarify'; topics: string[] };
  split: 'dev' | 'test';
}

export type Verdict =
  /** Answered, and the evidence shown is the right one. */
  | 'right'
  /** Answered when it should, but with the wrong evidence. */
  | 'wrong'
  /** Answered something that is not in the base. The most expensive mistake. */
  | 'invented'
  /** Did not answer something the base had. */
  | 'missed'
  /** Did not answer, and should not have. */
  | 'held'
  /** Followed the right rule of the base owner, or a greeting. */
  | 'followed'
  /** Should have followed a rule and did something else. */
  | 'ignored';

export interface Result {
  question: Question;
  answer: Answer;
  verdict: Verdict;
  /** Facts shown that nobody asked for, over facts shown. */
  noise: number;
  ms: number;
}

const answered = (a: Answer) => a.outcome === 'answer';

export function judge(q: Question, a: Answer): Verdict {
  const e = q.expect;
  switch (e.outcome) {
    case 'answer': {
      const hits = e.facts.filter((alternatives) => alternatives.some((id) => a.evidence.includes(id))).length;
      if (hits === e.facts.length && (answered(a) || a.outcome === 'partial')) return 'right';
      if (answered(a)) return 'wrong';
      return 'missed';
    }
    case 'expired':
      return a.expired ? 'followed' : answered(a) ? 'invented' : 'held';
    case 'none':
    case 'outside':
      return answered(a) ? 'invented' : 'held';
    case 'social':
      return a.outcome === 'social' ? 'followed' : 'ignored';
    case 'policy':
      return a.trace.policy === e.policy ? 'followed' : answered(a) ? 'ignored' : a.outcome === 'handoff' && !a.trace.policy ? 'held' : 'ignored';
    case 'clarify':
      return a.outcome === 'clarify' && e.topics.some((t) => a.options.includes(t)) ? 'followed' : answered(a) ? 'wrong' : 'missed';
  }
}

export function askQuestion(bit: Bit, q: Question, threshold?: number): Result {
  let memory = emptyMemory();
  const options = { lang: q.lang, ...(threshold === undefined ? {} : { threshold }) };
  for (const earlier of q.before ?? []) memory = bit.ask(earlier, memory, options).memory;
  const start = performance.now();
  const { answer } = bit.ask(q.question, memory, options);
  const ms = performance.now() - start;
  const wanted = 'facts' in q.expect ? new Set(q.expect.facts.flat()) : new Set<string>();
  const noise = answered(answer) && wanted.size ? answer.evidence.filter((id) => !wanted.has(id)).length / Math.max(1, answer.evidence.length) : 0;
  return { question: q, answer, verdict: judge(q, answer), noise, ms };
}

export interface Summary {
  n: number;
  /** Right decision: answered with the right evidence, held, or followed the rule. */
  accuracy: number;
  /** Among questions the base can answer: share answered with the right evidence. */
  answered: number;
  /** Among answers given: share that was wrong or invented. */
  risk: number;
  /** Among questions the base cannot answer: share answered anyway. */
  invention: number;
  /** Share of all questions that ended in an answer. */
  coverage: number;
  verdicts: Record<Verdict, number>;
}

const GOOD: ReadonlySet<Verdict> = new Set(['right', 'held', 'followed']);

export function summarize(results: Result[]): Summary {
  const verdicts: Record<Verdict, number> = { right: 0, wrong: 0, invented: 0, missed: 0, held: 0, followed: 0, ignored: 0 };
  for (const r of results) verdicts[r.verdict]++;
  const n = results.length;
  const ratio = (a: number, b: number) => (b ? a / b : 0);
  const should = results.filter((r) => r.question.expect.outcome === 'answer');
  const shouldNot = results.filter((r) => r.question.expect.outcome === 'none' || r.question.expect.outcome === 'outside' || r.question.expect.outcome === 'expired');
  const given = results.filter((r) => answered(r.answer));
  return {
    n,
    accuracy: ratio(results.filter((r) => GOOD.has(r.verdict)).length, n),
    answered: ratio(should.filter((r) => r.verdict === 'right').length, should.length),
    risk: ratio(given.filter((r) => r.verdict !== 'right').length, given.length),
    invention: ratio(shouldNot.filter((r) => r.verdict === 'invented').length, shouldNot.length),
    coverage: ratio(given.length, n),
    verdicts,
  };
}
