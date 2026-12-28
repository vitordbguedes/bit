import { beforeAll, describe, expect, it } from 'vitest';
import { Bit } from '../src/engine/engine';
import { lintBase } from '../src/engine/lint';
import { baseFromText } from '../src/engine/paste';
import { emptyMemory } from '../src/engine/types';
import { verifySentence } from '../src/engine/verify';
import { BASE_IDS, loadBase, loadTables } from '../scripts/load';

const tables = loadTables();
const today = new Date('2026-12-27');

describe('bases', () => {
  it('compila as quatro bases sem erro de lint', () => {
    for (const id of BASE_IDS) {
      const findings = lintBase(loadBase(id), today).filter((f) => f.level === 'error');
      expect(findings, id).toEqual([]);
    }
  });
});

describe('motor', () => {
  let vitor: Bit;
  beforeAll(() => {
    vitor = new Bit(loadBase('vitor'), { tables, today });
  });

  it('responde quem é Vitor com o fato do perfil', () => {
    const { answer } = vitor.ask('Quem é Vitor Guedes?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('answer');
    expect(answer.evidence).toContain('perfil.resumo.atuacao');
    expect(answer.sentences.some((s) => s.facts.includes('perfil.resumo.atuacao'))).toBe(true);
  });

  it('recusa o que está fora da base', () => {
    const { answer } = vitor.ask('Qual a capital da França?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(['decline', 'handoff']).toContain(answer.outcome);
    expect(answer.evidence).toEqual([]);
  });

  it('não inventa número que a fonte não tem', () => {
    const fact = loadBase('vitor').facts.find((f) => f.id === 'perfil.resumo.atuacao');
    expect(fact).toBeTruthy();
    const base = loadBase('vitor');
    const problems = verifySentence('Ele atendeu 999999 clientes.', { lang: 'pt', facts: [fact!], topics: base.topics, allowed: ['Vitor Guedes'], tables: [] });
    expect(problems.length).toBeGreaterThan(0);
  });
});

describe('texto colado', () => {
  it('vira base citável', () => {
    const base = baseFromText('Horário\n\nA loja abre às 9h e fecha às 18h.\n\nTroca\n\nA troca vale por 7 dias.', { name: 'Loja', lang: 'pt' });
    expect(base.kind).toBe('visitante');
    expect(base.facts.length).toBeGreaterThan(0);
    const bit = new Bit(base, { tables, today });
    const { answer } = bit.ask('Qual o horário da loja?', emptyMemory(), { lang: 'pt', fixedLang: true, threshold: 0.5 });
    expect(answer.outcome).toBe('answer');
    expect(answer.sentences.some((s) => s.text.includes('9h'))).toBe(true);
    const hours = bit.ask('Horário de funcionamento', emptyMemory(), { lang: 'pt', fixedLang: true, threshold: 0.5 });
    expect(hours.answer.outcome).toBe('answer');
    expect(hours.answer.sentences.some((s) => s.text.includes('9h'))).toBe(true);
    const price = bit.ask('Qual o preço?', emptyMemory(), { lang: 'pt', fixedLang: true, threshold: 0.5 });
    expect(price.answer.outcome).not.toBe('answer');
    expect(price.answer.sentences.some((s) => s.text.includes('9h'))).toBe(false);
  });
});
