import { beforeAll, describe, expect, it } from 'vitest';
import { Bit } from '../src/engine/engine';
import { channelsOf } from '../src/engine/index';
import { lintBase } from '../src/engine/lint';
import { emptyMemory } from '../src/engine/types';
import { verifySentence } from '../src/engine/verify';
import { BASE_IDS, loadBase, loadTables } from '../scripts/load';
import { evaluatePasted } from '../scripts/pasted';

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

  it('cita a Camila só no trabalho dela e no case de refresh de marca', () => {
    const allowed = new Set(['camila', 'refresh-de-marca']);
    for (const f of base.facts) {
      if (allowed.has(f.topic)) continue;
      for (const lang of langs) expect(wording(f.id, lang), `${f.id} ${lang}`).not.toContain('Camila');
    }
  });

  it('ao falar do iFood, diz na mesma resposta que o projeto não é oficial', () => {
    for (const lang of langs) expect(wording('comer-fora-ia.resumo.produto', lang), lang).toMatch(/não oficial|unofficial|no oficial|non ufficiale|non officiel/);
  });

  it('nome completo não aparece na conversa, e a abertura curta não afirma nada', () => {
    expect(JSON.stringify(base.topics.map((t) => t.name))).not.toContain('Vitor Guedes');
    for (const f of base.facts) expect(JSON.stringify([f.text, f.say ?? '']), f.id).not.toMatch(/Vitor Guedes|Comunicação Social/);
    for (const lang of langs) {
      const { answer, memory } = vitor.open(lang, true)!;
      expect(answer.sentences).toHaveLength(1);
      expect(answer.evidence).toEqual([]);
      expect(memory.lead).toBe('foco.acao.ia');
    }
  });

  it('entende a pergunta curta depois de "quem é"', () => {
    for (const [question, fact] of [['e com IA?', 'foco.acao.ia'], ['e com dados?', 'foco.acao.dados']] as const) {
      const { memory } = vitor.ask('quem é o Vitor?', vitor.open('pt', true)!.memory, { lang: 'pt', fixedLang: true });
      expect(vitor.ask(question, memory, { lang: 'pt', fixedLang: true }).answer.evidence, question).toContain(fact);
    }
  });

  it('toda pergunta pronta é respondida pelo fato certo, em cada língua, e leva a um case ou projeto', () => {
    for (const lang of langs) {
      for (const c of base.chips!) {
        for (const memory of [vitor.open(lang, true)!.memory, vitor.ask(base.chips![3]!.text[lang]!, emptyMemory(), { lang, fixedLang: true }).memory]) {
          const { answer } = vitor.ask(c.text[lang]!, memory, { lang, fixedLang: true });
          expect(answer.evidence, `${lang} ${c.text[lang]}`).toContain(c.fact);
          expect(answer.asks!.length, `${lang} ${c.fact}`).toBe(3);
          expect(answer.asks).not.toContain(c.text[lang]);
          if (!c.fact.startsWith('contato')) expect(answer.go?.href, `${lang} ${c.fact}`).toMatch(/^https:/);
        }
      }
    }
  });

  it('o caminho acompanha o assunto da conversa', () => {
    const go = (q: string) => vitor.ask(q, emptyMemory(), { lang: 'pt', fixedLang: true }).answer.go?.topic;
    expect(go('Que línguas ele fala?')).toBe('campanha-internacional');
    expect(go('Como ele usa dados para decidir?')).toBe('contraprova');
    expect(go('Como surgiu o FlightS?')).toBe('flights');
    expect(vitor.open('pt', true)!.answer.go).toBeUndefined();
  });

  it('não escreve número de telefone, só oferece o link do WhatsApp', () => {
    for (const f of base.facts) expect(JSON.stringify([f.text, f.say ?? '', f.asks ?? '']), f.id).not.toMatch(/\+55|\b\d{4,5}-\d{4}\b|\d{10,}/);
    for (const c of base.channels!) expect(JSON.stringify(c)).not.toMatch(/\d{4}/);
    for (const question of ['Qual é o telefone dele?', 'Me passa o número dele']) {
      const { answer } = vitor.ask(question, emptyMemory(), { lang: 'pt', fixedLang: true });
      expect(answer.evidence).toEqual(['contato.contato.whatsapp']);
      expect(channelsOf(base, answer).map((c) => c.kind)).toEqual(['whatsapp']);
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

  it('"hoje" fala dos projetos próprios, e o emprego só aparece quando perguntam por ele', () => {
    for (const lang of langs) {
      expect(wording('perfil.contexto.hoje', lang), lang).toMatch(/\b20\b/);
      expect(wording('perfil.contexto.hoje', lang), lang).not.toContain('Camila');
    }
    const today = vitor.ask('O que ele faz hoje?', emptyMemory(), { lang: 'pt', fixedLang: true }).answer;
    expect(today.outcome).toBe('answer');
    expect(today.sentences.map((s) => s.text).join(' ')).not.toContain('Camila');
    const work = vitor.ask('Onde ele trabalha?', emptyMemory(), { lang: 'pt', fixedLang: true }).answer;
    expect(work.outcome).toBe('answer');
    expect(work.sentences.map((s) => s.text).join(' ')).toContain('Camila');
  });

  it.each([
    ['Quando a Farol começou?', 'fevereiro de 2023'],
    ['A Farol ainda funciona?', 'novembro de 2026'],
    ['Quando foi o Prêmio Prisma?', '2025'],
  ])('sabe a data: %s', (question, date) => {
    const { answer } = vitor.ask(question, emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('answer');
    expect(answer.sentences.map((s) => s.text).join(' ')).toContain(date);
  });

  it('diz onde ele mora sem chutar cidade', () => {
    const { answer } = vitor.ask('Onde ele mora?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).not.toBe('answer');
    expect(answer.sentences.map((s) => s.text).join(' ')).not.toMatch(/São Paulo|Salvador/);
  });

  it('não cita ferramenta que ele não usou nem quem construiu o código por marca', () => {
    const all = JSON.stringify(base.facts.map((f) => [f.text, f.say]));
    expect(all).not.toMatch(/Databricks|Zapier|Replit|FastAPI|GPT|\bCursor\b|\bv0\b/);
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
      'foco.acao.produto': ['React', 'TypeScript', '20'],
      'foco.acao.ia': ['API', 'Gemini', 'A mesa compartilhada'],
      'foco.ferramenta.martech': ['Buzzmonitor', 'Meta Business Suite', 'Google Analytics', 'n8n', '120'],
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

describe('resposta', () => {
  const vitor = new Bit(loadBase('vitor'), { tables, today });
  const casa = new Bit(loadBase('casa-murici'), { tables, today });

  it('um exemplo escrito pelo dono da base é respondido, mesmo só com palavras pequenas', () => {
    const base = loadBase('vitor');
    let right = 0;
    let all = 0;
    for (const f of base.facts) {
      for (const question of f.asks?.pt?.slice(0, 1) ?? []) {
        const { answer } = vitor.ask(question, emptyMemory(), { lang: 'pt', fixedLang: true });
        all++;
        if (answer.evidence.includes(f.id)) right++;
      }
    }
    expect(right / all).toBeGreaterThan(0.95);
  });

  it('leva a conversa adiante com respostas curtas, sem repetir convite', () => {
    const say = (words: string[], from = vitor.open('pt')!) => {
      const turns = [from];
      for (const w of words) turns.push(vitor.ask(w, turns.at(-1)!.memory, { lang: 'pt', fixedLang: true }));
      return turns;
    };
    const turns = say(['sim', 'conta mais', 'legal', 'quero', 'pode', 'e depois?', 'claro', 'bora']);
    for (const [i, t] of turns.entries()) {
      expect(t.answer.outcome).toBe('answer');
      if (i) expect(t.answer.evidence).toEqual([turns[i - 1]!.memory.lead]);
    }
    const leads = turns.map((t) => t.answer.lead?.fact);
    expect(new Set(leads).size).toBe(leads.length);
    const no = say(['agora não']).at(-1)!;
    expect(no.answer.evidence).toEqual([]);
    expect(no.memory.lead).toBeUndefined();
    // Changing the subject wins over the invitation on the table.
    expect(say(['ele sabe inglês?']).at(-1)!.answer.evidence).toContain('idiomas.resumo.niveis');
  });

  it('um "sim" sem convite aberto recebe um convite, e não um assunto que ninguém citou', () => {
    let memory = emptyMemory();
    const ask = (q: string) => {
      const turn = vitor.ask(q, memory, { lang: 'pt', fixedLang: true });
      memory = turn.memory;
      return turn.answer;
    };
    ask('quem é o vitor?');
    // Results lead to the case behind them, not to a subject nobody mentioned.
    expect(ask('legal, e o que ele já fez de resultado?').lead?.fact).toBe('smart-fit.contexto.situacao');
    ask('agora não');
    const invite = ask('sim');
    expect(invite.evidence).toEqual([]);
    expect(invite.sentences[0]!.text).toMatch(/\?$/);
    const { lead } = memory;
    expect(ask('sim').evidence).toEqual([lead]);
  });

  it('sem resposta, o botão acompanha o convite, e pergunta que vai para uma pessoa não leva a projeto', () => {
    const { answer } = vitor.ask('receita de bolo', vitor.ask('o que é a mesa compartilhada?', emptyMemory(), { lang: 'pt', fixedLang: true }).memory, { lang: 'pt', fixedLang: true });
    expect(answer.lead!.fact.startsWith(answer.go!.topic)).toBe(true);
    const pay = vitor.ask('quanto ele ganha?', emptyMemory(), { lang: 'pt', fixedLang: true }).answer;
    expect(pay.go).toBeUndefined();
    expect(pay.asks).toHaveLength(3);
  });

  it('um "sim" sem nada combinado não vira resposta', () => {
    const { answer } = casa.ask('sim', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('social');
    expect(answer.evidence).toEqual([]);
  });

  it('todo convite leva a um fato que o motor também responderia se fosse perguntado', () => {
    for (const id of ['vitor', 'tamarim', 'casa-murici', 'aroeira']) {
      const base = loadBase(id);
      const bit = new Bit(base, { tables });
      for (const lang of base.langs) {
        for (const l of base.leads ?? []) {
          const memory = { ...emptyMemory(), topics: [base.facts.find((f) => f.id === l.fact)!.topic], lead: l.fact };
          const { answer } = bit.ask(lang === 'pt' ? 'sim' : 'ok', memory, { lang, fixedLang: true });
          expect(answer.evidence, `${lang} ${l.fact}`).toEqual([l.fact]);
          expect(answer.confidence, `${lang} ${l.fact}`).toBeGreaterThanOrEqual(answer.threshold);
          expect(answer.trace.policy, `${lang} ${l.fact}`).toBeUndefined();
        }
      }
    }
  });

  it('sem resposta segura, mostra o registro mais próximo e não o dá como resposta', () => {
    const { answer } = vitor.ask('Ele já fez teste A/B?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('handoff');
    expect(answer.evidence).toEqual([]);
    for (const c of answer.near) expect(answer.trace.candidates.map((x) => x.fact)).toContain(c);
  });

  it('não promete entrega fora do país', () => {
    const { answer } = casa.ask('Vocês entregam em Portugal?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.sentences.map((s) => s.text).join(' ')).toContain('só no Brasil');
  });

  it('responde sem as tabelas de palavras, enquanto elas não chegam', () => {
    const { answer } = new Bit(loadBase('vitor'), { today }).ask('Quem é o Vitor?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('answer');
    expect(answer.trace.semantic).toBe(false);
  });
});

describe('texto colado', () => {
  it('nunca inventa, e aponta o trecho certo em pelo menos três de cada quatro perguntas', () => {
    const r = evaluatePasted(tables);
    expect(r.invented).toBe(0);
    expect(r.wrong).toBeLessThanOrEqual(1);
    expect((r.right + r.near) / r.answerable).toBeGreaterThanOrEqual(0.75);
  });
});
