/**
 * Bit without a screen: `window.BitMotor.criar(lang)` for a page that already has its own panel.
 * It hands back plain data, one turn at a time, so that the page draws the conversation in its own style.
 */
import { Bit, type Turn } from './engine/engine';
import { channelsOf, pick } from './engine/index';
import { emptyMemory, type Lang, type Memory } from './engine/types';
import { loadBase, loadTable } from './site/load';
import { langFrom } from './site/prefs';

const script = document.currentScript as HTMLScriptElement | null;
const ROOT = new URL('.', script?.src || window.location.href).href;

export interface Line {
  outcome: Turn['answer']['outcome'];
  /** The reply itself. */
  text: string;
  /** What Bit says to carry the conversation on, when there is something. */
  next: string;
  links: { text: string; href: string }[];
  /** Questions ready to send. */
  asks: string[];
  /** The case or project this leads to. */
  go?: { text: string; href: string };
  /** Where the sentences came from. */
  sources: { text: string; href: string }[];
}

async function create(wanted: string, saved?: Memory) {
  const lang: Lang = langFrom(wanted);
  const base = await loadBase(ROOT, 'vitor');
  let bit = new Bit(base);
  let memory: Memory = saved ?? emptyMemory();
  // The word tables arrive while the person reads the greeting; until then Bit answers on the words alone.
  const ready = loadTable(ROOT, lang).then(
    (table) => void (bit = new Bit(base, { tables: { [lang]: table } })),
    () => undefined,
  );
  const line = ({ answer, memory: next }: Turn): Line => {
    memory = next;
    const facts = base.facts.filter((f) => answer.evidence.includes(f.id) && f.url && f.aspect !== 'contato');
    const pages = new Map(facts.map((f) => [f.url!, pick(base.topics.find((t) => t.id === f.topic)?.name ?? {}, lang, 'pt')]));
    return {
      outcome: answer.outcome,
      text: answer.sentences.map((s) => s.text).join(' '),
      next: answer.lead?.text ?? '',
      links: channelsOf(base, answer).flatMap((c) => (c.href ? [{ text: pick(c.label, lang, 'pt'), href: c.href }] : [])),
      asks: answer.asks ?? [],
      ...(answer.go ? { go: { text: answer.go.text, href: answer.go.href } } : {}),
      sources: [...pages].filter(([href]) => href !== answer.go?.href).slice(0, 2).map(([href, text]) => ({ text, href })),
    };
  };
  return {
    lang,
    ready,
    /** The greeting, which starts the conversation over. */
    open: () => line(bit.open(lang, true)!),
    ask: async (question: string) => {
      await Promise.race([ready, new Promise((r) => setTimeout(r, 1500))]);
      return line(bit.ask(question, memory, { lang, fixedLang: true }));
    },
    /** Plain data, to carry the conversation over to another page. */
    memory: () => memory,
  };
}

(window as Window & { BitMotor?: { criar: typeof create } }).BitMotor = { criar: create };
