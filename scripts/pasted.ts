/** Asks 42 questions about three texts pasted as they are. Nothing here is used in training. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Bit } from '../src/engine/engine';
import { baseFromText } from '../src/engine/paste';
import { emptyMemory, type Lang } from '../src/engine/types';
import { loadTables } from './load';

interface PastedQuestion {
  file: string;
  lang: Lang;
  q: string;
  /** Words the quoted passage must contain. Without them, the text does not answer the question. */
  has?: string;
}

export function evaluatePasted(tables = loadTables(), verbose = false) {
  const dir = join(import.meta.dirname, '..', 'eval', 'pasted');
  const questions = JSON.parse(readFileSync(join(dir, 'questions.json'), 'utf8')) as PastedQuestion[];
  const bits = new Map<string, Bit>();
  const out = { n: questions.length, answerable: questions.filter((q) => q.has).length, right: 0, wrong: 0, invented: 0, missed: 0, near: 0, held: 0 };
  for (const q of questions) {
    const bit = bits.get(q.file) ?? new Bit(baseFromText(readFileSync(join(dir, q.file), 'utf8'), { lang: q.lang }), { tables });
    bits.set(q.file, bit);
    const { answer } = bit.ask(q.q, emptyMemory(), { lang: q.lang, fixedLang: true });
    const quoted = (ids: string[]) => ids.map((id) => bit.base.facts.find((f) => f.id === id)?.text[q.lang] ?? '').join(' ');
    const given = answer.outcome === 'answer';
    const verdict = q.has ? (given ? (quoted(answer.evidence).includes(q.has) ? 'right' : 'wrong') : 'missed') : given ? 'invented' : 'held';
    out[verdict]++;
    if (verdict === 'missed' && quoted(answer.near).includes(q.has!)) out.near++;
    if (verbose) console.log(verdict.padEnd(9), answer.confidence.toFixed(2), q.q, '|', given ? quoted(answer.evidence) : `perto: ${quoted(answer.near)}`);
  }
  return out;
}

if (import.meta.main) console.log(JSON.stringify(evaluatePasted(undefined, true)));
