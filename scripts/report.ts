/** Final measurement, on the questions that were never used to adjust anything. Writes eval/report.json. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bm25Guess, keywordGuess, type Guess } from '../src/engine/baseline';
import type { EngineModel } from '../src/engine/decide';
import { Bit } from '../src/engine/engine';
import { askQuestion, summarize, type Question, type Result } from '../src/engine/evaluate';
import type { BaseIndex } from '../src/engine/index';
import { detectLang } from '../src/engine/text';
import { BASE_IDS, loadBase, loadTables } from './load';
import { evaluatePasted } from './pasted';
import { DAY, loadQuestions, train } from './train';

const ROOT = join(import.meta.dirname, '..');
const MODEL = JSON.parse(readFileSync(join(ROOT, 'src', 'engine', 'model.json'), 'utf8')) as EngineModel;
const today = new Date(DAY);
const questions = loadQuestions();
const dev = questions.filter((q) => q.split === 'dev');
const test = questions.filter((q) => q.split === 'test');
const round = (v: number, d = 4) => Math.round(v * 10 ** d) / 10 ** d;

const tables = loadTables();
const engines = (model: EngineModel, t: typeof tables) => new Map(BASE_IDS.map((id) => [id as string, new Bit(loadBase(id), { tables: t, model, today })]));
const run = (bits: Map<string, Bit>, qs: Question[], threshold?: number) => qs.map((q) => askQuestion(bits.get(q.base)!, q, threshold));

/** Same random numbers every time, so that the report only changes when the engine does. */
function mulberry(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function interval(results: Result[], metric: (r: Result[]) => number): [number, number] {
  const random = mulberry(20261227);
  const values = Array.from({ length: 1000 }, () => metric(results.map(() => results[Math.floor(random() * results.length)]!))).sort((a, b) => a - b);
  return [round(values[25]!), round(values[974]!)];
}

const answerable = (q: Question) => q.expect.outcome === 'answer';
const unanswerable = (q: Question) => ['none', 'outside', 'expired'].includes(q.expect.outcome);
const single = (q: Question) => q.category !== 'double' && !q.before && (answerable(q) || unanswerable(q));

/** Compares methods on single questions only: the simpler ones have no memory and no rules. */
interface Point {
  confidence: number;
  right: boolean;
}
const wants = (q: Question, fact: string | undefined) => q.expect.outcome === 'answer' && q.expect.facts.flat().includes(fact ?? '');
const guesses = (qs: Question[], index: (q: Question) => BaseIndex, guess: (q: string, i: BaseIndex) => Guess): Point[] =>
  qs.map((q) => {
    const g = guess(q.question, index(q));
    return { confidence: g.fact ? g.confidence : -1, right: wants(q, g.fact) };
  });
const points = (results: Result[]): Point[] =>
  results.map((r) => ({
    confidence: r.answer.trace.policy || r.answer.outcome === 'social' || r.answer.expired ? -1 : r.answer.confidence,
    right: wants(r.question, r.answer.trace.candidates[0]?.fact),
  }));

/** Share of right decisions: answer when right, hold when it would be wrong or there is nothing to say. */
const decisions = (ps: Point[], qs: Question[], t: number) => {
  let right = 0;
  let given = 0;
  let held = 0;
  let invented = 0;
  const none = qs.filter(unanswerable).length;
  ps.forEach((p, i) => {
    if (p.confidence >= t) {
      given++;
      if (p.right) right++;
      else if (unanswerable(qs[i]!)) invented++;
    } else if (unanswerable(qs[i]!)) held++;
  });
  const n = qs.length;
  return { threshold: round(t, 3), accuracy: round((right + held) / n), answered: round(right / (n - none)), risk: round(given ? (given - right) / given : 0), invention: round(none ? invented / none : 0), coverage: round(given / n) };
};
const tuned = (ps: Point[], qs: Question[]) => {
  const ts = [...new Set(ps.map((p) => p.confidence).filter((c) => c > 0))].sort((a, b) => a - b);
  return ts.reduce((best, t) => (decisions(ps, qs, t).accuracy > decisions(ps, qs, best).accuracy ? t : best), ts[0] ?? 0);
};

const bits = engines(MODEL, tables);
run(bits, test); // First pass builds the indexes; only the second one is timed.
const results = run(bits, test);
const metrics = (rs: Result[]) => {
  const s = summarize(rs);
  return { n: s.n, accuracy: round(s.accuracy), answered: round(s.answered), risk: round(s.risk), invention: round(s.invention), coverage: round(s.coverage) };
};
const by = (key: 'base' | 'lang' | 'category') => Object.fromEntries([...new Set(test.map((q) => q[key]))].map((v) => [v, metrics(results.filter((r) => r.question[key] === v))]));

const singlesTest = test.filter(single);
const singlesDev = dev.filter(single);
const indexOf = (q: Question) => bits.get(q.base)!.index(detectLang(q.question, q.lang).lang);
const wordsOnly = train(dev, MODEL, {});
const plain = engines(wordsOnly, {});
const methods = {
  keywords: { dev: guesses(singlesDev, indexOf, keywordGuess), test: guesses(singlesTest, indexOf, keywordGuess), fixed: 0 },
  bm25: { dev: guesses(singlesDev, indexOf, bm25Guess), test: guesses(singlesTest, indexOf, bm25Guess) },
  noVectors: { dev: points(run(plain, singlesDev)), test: points(run(plain, singlesTest)) },
  full: { dev: points(run(bits, singlesDev)), test: points(run(bits, singlesTest)), fixed: MODEL.threshold },
};
const compared = Object.fromEntries(
  Object.entries(methods).map(([name, m]) => {
    const t = 'fixed' in m ? m.fixed : tuned(m.dev, singlesDev);
    return [name, { ...decisions(m.test, singlesTest, t), top1: round(m.test.filter((p, i) => answerable(singlesTest[i]!) && p.right).length / singlesTest.filter(answerable).length) }];
  }),
);

const steps = Array.from({ length: 41 }, (_, i) => i / 40);
const curve = steps.map((t) => decisions(methods.full.test, singlesTest, t));
const curveDev = steps.map((t) => decisions(methods.full.dev, singlesDev, t));

const bins = Array.from({ length: 10 }, (_, i) => {
  const inside = methods.full.test.filter((p) => p.confidence >= i / 10 && (p.confidence < (i + 1) / 10 || (i === 9 && p.confidence <= 1)));
  return { from: i / 10, n: inside.length, confidence: round(inside.reduce((s, p) => s + p.confidence, 0) / Math.max(1, inside.length)), right: round(inside.filter((p) => p.right).length / Math.max(1, inside.length)) };
});
const counted = bins.reduce((s, b) => s + b.n, 0);
const ece = round(bins.reduce((s, b) => s + (b.n / counted) * Math.abs(b.confidence - b.right), 0));
const pos = methods.full.test.filter((p) => p.right);
const neg = methods.full.test.filter((p) => !p.right);
const auroc = round(pos.reduce((s, p) => s + neg.reduce((a, q) => a + (p.confidence > q.confidence ? 1 : p.confidence === q.confidence ? 0.5 : 0), 0), 0) / (pos.length * neg.length));

/** Trained without ever seeing one of the bases, then asked about it. */
const unseen = Object.fromEntries(
  BASE_IDS.map((id) => {
    const others = BASE_IDS.filter((b) => b !== id);
    const model = train(dev.filter((q) => q.base !== id), MODEL, tables, others);
    const bit = new Bit(loadBase(id), { tables, model, today });
    return [id, metrics(test.filter((q) => q.base === id).map((q) => askQuestion(bit, q)))];
  }),
);

const ms = results.map((r) => r.ms).sort((a, b) => a - b);
const report = {
  version: MODEL.version,
  day: DAY,
  questions: { total: questions.length, dev: dev.length, test: test.length, singles: singlesTest.length },
  trainedOn: MODEL.trainedOn,
  threshold: MODEL.threshold,
  test: {
    ...metrics(results),
    verdicts: summarize(results).verdicts,
    ci: {
      accuracy: interval(results, (r) => summarize(r).accuracy),
      answered: interval(results, (r) => summarize(r).answered),
      risk: interval(results, (r) => summarize(r).risk),
      invention: interval(results, (r) => summarize(r).invention),
    },
    noise: round(results.reduce((s, r) => s + r.noise, 0) / Math.max(1, results.filter((r) => r.answer.outcome === 'answer').length)),
  },
  dev: metrics(run(bits, dev)),
  byBase: by('base'),
  byLang: by('lang'),
  byCategory: by('category'),
  methods: compared,
  curve,
  curveDev,
  calibration: { bins, ece, auroc },
  unseen,
  pasted: evaluatePasted(tables),
  latency: { p50: round(ms[Math.floor(ms.length * 0.5)]!, 2), p95: round(ms[Math.floor(ms.length * 0.95)]!, 2) },
};
mkdirSync(join(ROOT, 'public', 'eval'), { recursive: true });
const json = JSON.stringify(report, null, 1) + '\n';
writeFileSync(join(ROOT, 'eval', 'report.json'), json);
writeFileSync(join(ROOT, 'public', 'eval', 'report.json'), json);
writeFileSync(join(ROOT, 'public', 'eval', 'questions.json'), JSON.stringify(questions));
const show = (o: unknown) => console.log(JSON.stringify(o));
show(report.test); show(report.dev); show(report.byBase); show(report.byLang); show(report.byCategory); show(report.methods); show(report.calibration); show(report.unseen); show(report.pasted); show(report.latency);
