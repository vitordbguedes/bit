import { fold } from './text';
import type { Base, Lang, Localized } from './types';
import { quantities } from './verify';

export interface Finding {
  level: 'error' | 'warning';
  where: string;
  message: string;
}

const entries = (t: Localized | undefined) => Object.entries(t ?? {}) as [Lang, string][];

/** Checks a base before it is published. An error stops the build. */
export function lintBase(base: Base, today = new Date()): Finding[] {
  const out: Finding[] = [];
  const error = (where: string, message: string) => out.push({ level: 'error', where, message });
  const warn = (where: string, message: string) => out.push({ level: 'warning', where, message });

  const topics = new Set(base.topics.map((t) => t.id));
  const facts = new Map(base.facts.map((f) => [f.id, f]));
  if (facts.size !== base.facts.length) error(base.id, 'há fatos com o mesmo id');
  if (base.main && !topics.has(base.main)) error(base.id, `o tema principal "${base.main}" não existe`);

  for (const t of base.topics) {
    if (!base.facts.some((f) => f.topic === t.id)) error(t.id, 'tema sem nenhum fato');
    for (const id of t.overview ?? []) if (!facts.has(id)) error(t.id, `o resumo cita "${id}", que não existe`);
  }

  if (base.opening && !facts.has(base.opening)) error(base.opening, 'a conversa abre com um fato que não existe');
  for (const c of base.chips ?? []) if (!facts.has(c.fact)) error(c.fact, 'uma pergunta pronta aponta para um fato que não existe');
  for (const [from, to] of Object.entries(base.paths ?? {})) {
    if (from !== '*' && !topics.has(from) && !facts.has(from)) error(from, 'um caminho parte de um tema que não existe');
    if (!base.topics.some((t) => t.id === to && t.kind && t.url)) error(from, `o caminho leva a "${to}", que não é case nem projeto com página`);
  }
  for (const l of base.leads ?? []) {
    if (!facts.has(l.fact)) error(l.fact, 'a conversa convida para um fato que não existe');
    // An invitation is not a claim: a number in it would have no source beside it.
    for (const [lang, text] of entries(l.text)) if (/\d/.test(text)) error(l.fact, `o convite em ${lang} traz um número`);
  }

  const day = today.toISOString().slice(0, 10);
  const owner = new Map<string, string>();
  for (const f of base.facts) {
    if (!topics.has(f.topic)) error(f.id, `tema "${f.topic}" não existe`);
    if (f.validUntil && f.validUntil < day) warn(f.id, `venceu em ${f.validUntil} e não entra em resposta`);
    for (const lang of base.langs) if (!f.text[lang]) warn(f.id, `sem texto em ${lang}`);
    // A shorter wording may drop a number from the source, never add or change one.
    for (const [lang, say] of entries(f.say)) {
      const source = f.text[lang] ?? f.text.pt ?? '';
      const known = quantities(source, f.text[lang] ? lang : 'pt').map((q) => q.value);
      for (const q of quantities(say, lang)) if (!known.includes(q.value)) error(f.id, `a frase em ${lang} diz ${q.raw}, que não está na fonte`);
    }
    for (const [lang, text] of [...entries(f.text), ...entries(f.say)]) if (/[\u2014\u2013]/.test(text)) error(f.id, `travessão no texto em ${lang}`);
    for (const [lang, asks] of Object.entries(f.asks ?? {})) {
      for (const a of asks) {
        const key = `${lang}:${fold(a).replace(/[^a-z0-9 ]/g, '').trim()}`;
        const other = owner.get(key);
        if (other && other !== f.id) error(f.id, `a pergunta "${a}" já é exemplo de ${other}`);
        owner.set(key, f.id);
      }
    }
  }
  return out;
}
