/** Quality floor. If a change makes Bit answer worse, the site is not published. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTables, loadBase, BASE_IDS } from '../scripts/load';
import { DAY, loadQuestions } from '../scripts/train';
import { Bit } from '../src/engine/engine';
import { askQuestion, summarize } from '../src/engine/evaluate';

const report = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'eval', 'report.json'), 'utf8'));
const tables = loadTables();
const bits = new Map(BASE_IDS.map((id) => [id as string, new Bit(loadBase(id), { tables, today: new Date(DAY) })]));
const test = summarize(loadQuestions().filter((q) => q.split === 'test').map((q) => askQuestion(bits.get(q.base)!, q)));

describe('perguntas nunca usadas no ajuste', () => {
  it('mantém o piso de qualidade', () => {
    expect(test.accuracy).toBeGreaterThanOrEqual(0.8);
    expect(test.answered).toBeGreaterThanOrEqual(0.77);
    expect(test.risk).toBeLessThanOrEqual(0.1);
    expect(test.invention).toBeLessThanOrEqual(0.17);
  });

  it('o relatório publicado é o do motor atual', () => {
    expect(report.questions.test).toBe(test.n);
    expect(report.test.accuracy).toBeCloseTo(test.accuracy, 3);
    expect(report.test.risk).toBeCloseTo(test.risk, 3);
  });

  it('separa ajuste e teste: nenhuma pergunta está nos dois', () => {
    const all = loadQuestions();
    const key = (q: (typeof all)[number]) => `${q.base}|${q.lang}|${q.question.toLowerCase()}|${JSON.stringify(q.before ?? '')}`;
    const dev = new Set(all.filter((q) => q.split === 'dev').map(key));
    expect(all.filter((q) => q.split === 'test' && dev.has(key(q)))).toEqual([]);
  });
});
