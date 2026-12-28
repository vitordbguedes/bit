import { detectLang } from './text';
import type { Base, Fact, Lang, Topic } from './types';

const HEADING = /^(#{1,6}\s+.+|[^.!?]{3,70}:|\d+(?:\.\d+)*[.)]?\s+\p{Lu}[^.!?]{2,70})$/u;
const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;
const QUESTION = /^(?:[PQ]\s*[:.)]\s*)?(.{6,160}\?)$/;

const clean = (s: string) => s.replace(/[*_`]{1,3}/g, '').replace(/\s+/g, ' ').trim();

/** Breaks a paragraph into passages short enough to be quoted whole. */
function passages(text: string, limit = 260): string[] {
  const sentences = text.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]*(?:\s+|$)/g) ?? [text];
  const out: string[] = [];
  let current = '';
  for (const s of sentences) {
    if (current && (current + s).length > limit) {
      out.push(current.trim());
      current = '';
    }
    current += s;
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

/**
 * Turns pasted text (a policy, a FAQ, meeting notes) into a base. Headings become
 * topics, questions become examples, everything else becomes passages quoted as they are.
 */
export function baseFromText(input: string, options: { name?: string; lang?: Lang } = {}): Base {
  const text = input.replace(/\r\n?/g, '\n').slice(0, 200_000);
  const fallback = options.lang ?? 'pt';
  const guess = detectLang(text.slice(0, 4000), fallback);
  // "a", "as" and "à" also appear in Portuguese, so a short PT paste can look French.
  const frenchMarks = /[çœ]/i.test(text) || /\b(le|les|une|des|dans|avec|pour|est-ce)\b/i.test(text);
  const falseFrench = guess.lang === 'fr' && fallback !== 'fr' && !frenchMarks;
  const lang = guess.confident && !falseFrench ? guess.lang : fallback;
  const name = options.name ?? { pt: 'o seu texto', en: 'your text', es: 'tu texto', it: 'il tuo testo', fr: 'votre texte' }[lang];
  const topics: Topic[] = [];
  const facts: Fact[] = [];
  let topic: Topic | undefined;
  let question: string | undefined;

  const open = (title: string): Topic => {
    const t: Topic = { id: `t${topics.length + 1}`, name: { [lang]: title }, overview: [] };
    topics.push(t);
    return t;
  };

  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    let paragraph: string[] = [];
    const flush = () => {
      const body = clean(paragraph.join(' '));
      paragraph = [];
      if (body.length < 3) return;
      // A short label such as "Horário" names the topic. It is not a passage to quote.
      if (!/[.!?]/.test(body) && !/\d/.test(body) && body.split(/\s+/).length <= 4) {
        topic = open(body);
        return;
      }
      topic ??= open(clean(name));
      for (const p of passages(body)) {
        const id = `${topic.id}.${facts.length + 1}`;
        const heading = topic.name[lang];
        // The heading is how people ask. It is an example, not a sentence to quote.
        const examples = [...new Set([heading, question].filter((item): item is string => Boolean(item)))];
        const firstOfTopic = !facts.some((f) => f.topic === topic!.id);
        facts.push({
          id,
          topic: topic.id,
          aspect: 'regra',
          text: { [lang]: p },
          state: 'declarado',
          ...(firstOfTopic && examples.length ? { asks: { [lang]: examples } } : question ? { asks: { [lang]: [question] } } : {}),
        });
        if (topic.overview!.length < 3) topic.overview!.push(id);
      }
      question = undefined;
    };
    for (const line of lines) {
      const q = QUESTION.exec(clean(line));
      if (q) {
        flush();
        question = q[1]!;
      } else if (HEADING.test(line) && !BULLET.test(line)) {
        flush();
        topic = open(clean(line.replace(/^#+\s*/, '').replace(/^\d+(?:\.\d+)*[.)]?\s+/, '').replace(/:$/, '')));
      } else if (BULLET.test(line)) {
        flush();
        paragraph.push(line.replace(BULLET, ''));
        flush();
      } else paragraph.push(line.replace(/^[RA]\s*[:.)]\s*/, ''));
    }
    flush();
  }

  return {
    id: 'visitante',
    kind: 'visitante',
    version: new Date().toISOString().slice(0, 10),
    name: { pt: name, en: name, es: name, it: name, fr: name },
    owner: { pt: 'quem cuida desse texto', en: 'whoever owns this text', es: 'quien cuida de ese texto', it: 'chi cura questo testo', fr: 'la personne qui gère ce texte' },
    langs: [lang],
    topics: topics.filter((t) => facts.some((f) => f.topic === t.id)),
    facts,
  };
}
