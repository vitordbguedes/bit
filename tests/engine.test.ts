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

describe('base vitor', () => {
  const base = loadBase('vitor');
  const langs = ['pt', 'en', 'es', 'it', 'fr'] as const;
  const wording = (id: string, lang: (typeof langs)[number]) => {
    const f = base.facts.find((x) => x.id === id)!;
    return f.say?.[lang] ?? f.text[lang]!;
  };
  let vitor: Bit;
  beforeAll(() => {
    vitor = new Bit(base, { tables, today });
  });

  it('cita a Camila só no trabalho atual e no case de refresh de marca', () => {
    const allowed = new Set(['camila', 'refresh-de-marca']);
    for (const f of base.facts) {
      if (allowed.has(f.topic) || f.id === 'perfil.contexto.hoje') continue;
      for (const lang of langs) expect(wording(f.id, lang), `${f.id} ${lang}`).not.toContain('Camila');
    }
  });

  it('abre "quem é" pelo posicionamento, sem a Camila', () => {
    const overview = base.topics.find((t) => t.id === 'perfil')!.overview!;
    expect(overview[0]).toBe('perfil.resumo.atuacao');
    expect(overview).not.toContain('perfil.contexto.hoje');
    for (const lang of langs) expect(overview.map((id) => wording(id, lang)).join(' ')).not.toContain('Camila');
    const { answer } = vitor.ask('Quem é Vitor Guedes?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.sentences.map((s) => s.text).join(' ')).not.toContain('Camila');
    expect(answer.sentences[0]!.text).toContain('MarTech');
  });

  it('o trabalho atual vem depois do posicionamento', () => {
    for (const lang of langs) {
      const text = wording('perfil.contexto.hoje', lang);
      expect(text.indexOf('Camila'), lang).toBeGreaterThan(text.indexOf('.'));
    }
  });

  it('conta 20 projetos próprios, com nove no portfólio', () => {
    const nine = { pt: 'nove', en: 'nine', es: 'nueve', it: 'nove', fr: 'neuf' };
    for (const lang of langs) {
      const text = wording('perfil.contexto.projetos', lang);
      expect(text, lang).toMatch(/\b20\b/);
      expect(text, lang).toContain(nine[lang]);
      expect(text.indexOf('20'), lang).toBeLessThan(text.indexOf(nine[lang]));
    }
    const { answer } = vitor.ask('Quantos projetos ele tem?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.evidence).toEqual(['perfil.contexto.projetos']);
  });

  it('explica cada frente do foco com o que o portfólio mostra', () => {
    const evidence: Record<string, string[]> = {
      'foco.resumo.frentes': ['MarTech'],
      'foco.acao.produto': ['Claude Code', 'React', 'TypeScript', '20'],
      'foco.acao.ia': ['Claude Code', 'API', 'Gemini', 'A mesa compartilhada'],
      'foco.ferramenta.martech': ['Buzzmonitor', 'CRM', 'Meta Business Suite', 'Google Analytics', 'n8n', '120'],
      'foco.acao.dados': ['KPI', 'SQL', 'Python', 'Power BI'],
      'foco.acao.negocio': ['business case', 'R$ 0', '762'],
      'foco.resultado.pessoas': ['Smart Fit', '60', '120', 'Agência Farol', 'Galáxia Comunicação', '30'],
    };
    for (const [id, words] of Object.entries(evidence)) {
      expect(base.facts.find((f) => f.id === id)?.topic, id).toBe('foco');
      for (const lang of langs) for (const w of words) expect(wording(id, lang), `${id} ${lang}`).toContain(w);
    }
  });

  it.each([
    ['pt', 'Qual é o foco dele?', 'foco.resumo.frentes'],
    ['pt', 'Ele entende de MarTech?', 'foco.ferramenta.martech'],
    ['pt', 'Ele tem visão de negócio?', 'foco.acao.negocio'],
    ['pt', 'Como ele usa dados para decidir?', 'foco.acao.dados'],
    ['pt', 'Qual é o impacto do trabalho dele nas pessoas?', 'foco.resultado.pessoas'],
    ['pt', 'Como são os produtos dele com IA?', 'foco.acao.ia'],
    ['pt', 'Ele entende de produto digital?', 'foco.acao.produto'],
    ['en', 'What is his focus?', 'foco.resumo.frentes'],
    ['en', 'Does he know MarTech?', 'foco.ferramenta.martech'],
    ['es', '¿Cuál es su enfoque?', 'foco.resumo.frentes'],
    ['it', 'Ha visione di business?', 'foco.acao.negocio'],
    ['fr', 'Quel est son positionnement ?', 'foco.resumo.frentes'],
  ] as const)('[%s] %s → %s', (lang, question, fact) => {
    const { answer } = vitor.ask(question, emptyMemory(), { lang, fixedLang: true });
    expect(answer.outcome).toBe('answer');
    expect(answer.evidence).toContain(fact);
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
