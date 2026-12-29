import { useCallback, useEffect, useRef, useState } from 'react';
import { Bit } from '../engine/engine';
import { baseFromText } from '../engine/paste';
import { emptyMemory, type Answer, type Base, type Lang, type Memory } from '../engine/types';
import type { VectorTable } from '../engine/vectors';
import { COPY } from './copy';
import { loadBase, loadCards, loadTable, type BaseCard } from './load';

export const VISITOR = 'visitante';

export interface Asked {
  id: number;
  /** What the person wrote. Empty when Bit speaks first. */
  question: string;
  /** The question the engine worked on, which a plain "yes" does not show. */
  read: string;
  answer: Answer;
}

export interface BitState {
  cards: BaseCard[];
  baseId: string;
  base: Base | undefined;
  turns: Asked[];
  failed: boolean;
  ask: (question: string) => void;
  choose: (id: string) => void;
  retry: () => void;
  paste: (text: string) => boolean;
  /** The person replaced the sample with a text of their own. */
  ownText: boolean;
}

export function useBit(root: string, lang: Lang): BitState {
  const [cards, setCards] = useState<BaseCard[]>([]);
  const [baseId, setBaseId] = useState('vitor');
  const [base, setBase] = useState<Base>();
  const [turns, setTurns] = useState<Asked[]>([]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pasted, setPasted] = useState<string>();
  const engine = useRef<Bit | undefined>(undefined);
  const memory = useRef<Memory>(emptyMemory());
  const count = useRef(0);
  const asked = useRef(false);

  const answerWith = useCallback((bit: Bit, question: string, l: Lang): Asked => {
    const turn = bit.ask(question, memory.current, { lang: l, fixedLang: true });
    memory.current = turn.memory;
    count.current += 1;
    return { id: count.current, question, read: turn.answer.asked ?? question, answer: turn.answer };
  }, []);

  useEffect(() => {
    let live = true;
    const start = (next: Base, tables: Partial<Record<Lang, VectorTable>>, fresh: boolean) => {
      engine.current = new Bit(next, { tables });
      if (fresh) {
        setBase(next);
        asked.current = false;
      }
      // Once the word tables arrive the opening example is worked out again; what the person asked stays as it was.
      if (asked.current) return;
      memory.current = emptyMemory();
      const hello = engine.current.open(lang);
      if (hello) {
        memory.current = hello.memory;
        count.current += 1;
        setTurns([{ id: count.current, question: '', read: hello.answer.asked ?? '', answer: hello.answer }]);
      } else setTurns(pasted === undefined ? [answerWith(engine.current, COPY[lang].sampleQuestions[0]!, lang)] : []);
    };
    (async () => {
      try {
        const [list, next] = await Promise.all([loadCards(root), baseId === VISITOR ? baseFromText(pasted ?? COPY[lang].sample, { name: COPY[lang].yourText, lang }) : loadBase(root, baseId)]);
        if (!live) return;
        setFailed(false);
        setCards(list);
        start(next, {}, true);
        const wanted = [...new Set<Lang>([lang, ...(next.langs.includes(lang) ? [] : (['en'] as const))])];
        const tables = Object.fromEntries(await Promise.all(wanted.map(async (l) => [l, await loadTable(root, l)] as const)));
        if (live) start(next, tables, false);
      } catch {
        // Without the word tables Bit goes on answering, on the words alone.
        if (live && !engine.current) setFailed(true);
      }
    })();
    return () => {
      live = false;
      engine.current = undefined;
    };
  }, [root, lang, baseId, pasted, attempt, answerWith]);

  const ask = useCallback(
    (question: string) => {
      const text = question.trim();
      if (!engine.current || !text) return;
      asked.current = true;
      const turn = answerWith(engine.current, text, lang);
      setTurns((old) => [...old, turn]);
    },
    [answerWith, lang],
  );

  const paste = useCallback((text: string) => {
    if (text.trim().split(/\s+/).length < 4) return false;
    setPasted(text === COPY[lang].sample ? undefined : text);
    return true;
  }, [lang]);

  return { cards, baseId, base, turns, failed, ask, choose: setBaseId, retry: useCallback(() => setAttempt((n) => n + 1), []), paste, ownText: baseId === VISITOR && pasted !== undefined };
}
