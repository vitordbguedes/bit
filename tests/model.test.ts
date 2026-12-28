import { beforeAll, describe, expect, it } from 'vitest';
import { Bit } from '../src/engine/engine';
import { emptyMemory } from '../src/engine/types';
import { FOOTPRINT, layout, sceneOf, type Plan } from '../src/site/model/layout';
import { BASE_IDS, loadBase, loadTables } from '../scripts/load';

describe('maquete', () => {
  const base = loadBase('vitor');
  let plan: Plan;
  let bit: Bit;
  beforeAll(() => {
    plan = layout(base);
    bit = new Bit(base, { tables: loadTables(['pt', 'en']), today: new Date('2026-12-27') });
  });

  it('põe cada fato numa coluna e cada tema num quarteirão', () => {
    expect(plan.columns.map((c) => c.fact).sort()).toEqual(base.facts.map((f) => f.id).sort());
    expect(new Set(plan.lots.map((l) => l.topic))).toEqual(new Set(base.facts.map((f) => f.topic)));
    for (const c of plan.columns) {
      const lot = plan.lots.find((l) => l.topic === c.topic)!;
      expect(c.x - FOOTPRINT / 2).toBeGreaterThanOrEqual(lot.x);
      expect(c.x + FOOTPRINT / 2).toBeLessThanOrEqual(lot.x + lot.w);
      expect(c.y - FOOTPRINT / 2).toBeGreaterThanOrEqual(lot.y);
      expect(c.y + FOOTPRINT / 2).toBeLessThanOrEqual(lot.y + lot.d);
    }
  });

  it('não sobrepõe quarteirões e cabe na base', () => {
    for (const id of BASE_IDS) {
      const p = layout(loadBase(id));
      p.lots.forEach((a, i) => {
        expect(a.x).toBeGreaterThan(0);
        expect(a.y).toBeGreaterThan(0);
        expect(a.x + a.w).toBeLessThan(p.width);
        expect(a.y + a.d).toBeLessThan(p.depth);
        for (const b of p.lots.slice(i + 1)) {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.d <= b.y || b.y + b.d <= a.y;
          expect(apart, `${id}: ${a.topic} e ${b.topic}`).toBe(true);
        }
      });
    }
  });

  it('acende os fatos citados na altura da confiança e deixa os outros candidatos na nota da busca', () => {
    const { answer } = bit.ask('Qual foi o resultado do case Smart Fit?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('answer');
    const scene = sceneOf(answer, plan);
    for (const id of answer.evidence) expect(scene.targets.get(id)).toMatchObject({ lit: true, height: answer.confidence });
    for (const c of answer.trace.candidates) {
      if (answer.evidence.includes(c.fact)) continue;
      expect(scene.targets.get(c.fact)).toMatchObject({ lit: false, height: c.score });
    }
    expect(scene.targets.size).toBe(new Set([...answer.evidence, ...answer.trace.candidates.map((c) => c.fact)]).size);
    expect(scene.topics).toEqual(['smart-fit']);
  });

  it('não acende nada quando o Bit passa a pergunta para uma pessoa', () => {
    const { answer } = bit.ask('Qual é a pretensão salarial dele?', emptyMemory(), { lang: 'pt', fixedLang: true });
    expect(answer.outcome).toBe('handoff');
    const scene = sceneOf(answer, plan);
    expect([...scene.targets.values()].some((t) => t.lit)).toBe(false);
    expect(scene.topics).toEqual([]);
  });

  it('fica em repouso sem pergunta', () => {
    expect(sceneOf(undefined, plan).targets.size).toBe(0);
  });
});
