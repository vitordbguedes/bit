/** Runs the questions and prints what went right and wrong. `--split dev|test` and `--erros` list the mistakes. */
import { Bit } from '../src/engine/engine';
import { askQuestion, summarize, type Result } from '../src/engine/evaluate';
import { BASE_IDS, loadBase, loadTables } from './load';
import { DAY, loadQuestions } from './train';

const flag = (name: string) => process.argv.includes(`--${name}`);
const value = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1];
const split = flag('split') ? value('split') : 'dev';
const tables = flag('sem-vetores') ? {} : loadTables();
const bits = new Map(BASE_IDS.map((id) => [id as string, new Bit(loadBase(id), { tables, today: new Date(DAY) })]));
const results = loadQuestions().filter((q) => q.split === split).map((q) => askQuestion(bits.get(q.base)!, q));

const pct = (v: number) => `${(v * 100).toFixed(1)}%`.padStart(6);
const line = (name: string, rs: Result[]) => {
  const s = summarize(rs);
  console.log(`${name.padEnd(16)} n=${String(s.n).padStart(3)}  acerto ${pct(s.accuracy)}  respondidas ${pct(s.answered)}  risco ${pct(s.risk)}  invenção ${pct(s.invention)}`);
};
line(`total ${split}`, results);
for (const key of ['base', 'lang', 'category'] as const) for (const v of new Set(results.map((r) => r.question[key]))) line(v, results.filter((r) => r.question[key] === v));
if (flag('erros')) {
  for (const r of results.filter((r) => ['wrong', 'invented', 'missed', 'ignored'].includes(r.verdict))) {
    const e = r.question.expect;
    const want = 'facts' in e ? e.facts.map((f) => f.join('/')).join('+') : 'policy' in e ? `!${e.policy}` : e.outcome;
    console.log(`${r.verdict.padEnd(8)} ${r.question.id} [${r.question.lang}] ${r.question.before ? '... ' : ''}${r.question.question}\n    quer ${want}\n    deu  ${r.answer.outcome}${r.answer.trace.policy ? '!' + r.answer.trace.policy : ''} ${r.answer.confidence.toFixed(2)} ${r.answer.evidence.join(', ') || r.answer.trace.candidates[0]?.fact}`);
  }
}
