/** Compiles the bases in `bases/` into the files the site and the tests load. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { lintBase } from '../src/engine/lint';
import { LANGS, type Aspect, type Base, type Fact, type FactState, type Lang, type Localized, type LocalizedList, type Policy, type Topic } from '../src/engine/types';

const ROOT = join(import.meta.dirname, '..');
const OUT = join(ROOT, 'public', 'bases');
const read = <T>(path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T;

/** Format published by the portfolio. It is the only source of what Bit may say about Vitor. */
interface Portfolio {
  versao: number | string;
  temas: { id: string; tipo: string; nome: Localized; url?: string }[];
  fatos: {
    id: string;
    tema: string;
    aspecto: Aspect;
    texto: Localized;
    estado: FactState;
    fonte?: Localized;
    url?: string;
    periodo?: { inicio?: string | null; fim?: string | null };
  }[];
}

/** What Bit adds on top: shorter wording, other names and example questions. No new facts. */
interface Reading {
  topics: Record<string, { name: Localized; aliases: LocalizedList; overview: string[] }>;
  facts: Record<string, { say?: Localized; asks: LocalizedList }>;
  policies: Policy[];
  starters: LocalizedList;
  subject: LocalizedList;
}

/** Kinds of topic that have a name of their own and share questions with their siblings. */
const THINGS = new Set(['experiencia', 'lideranca', 'case', 'projeto']);

function vitor(): Base {
  const portfolio = read<Portfolio>('bases/vitor/portfolio.json');
  const reading = read<Reading>('bases/vitor/leitura.json');
  const unknown = Object.keys(reading.facts).filter((id) => !portfolio.fatos.some((f) => f.id === id));
  if (unknown.length) throw new Error(`leitura.json fala de fatos que o portfólio não publica: ${unknown.join(', ')}`);

  const topics = portfolio.temas.map((t): Topic => {
    const extra = reading.topics[t.id];
    return {
      id: t.id,
      // The full name belongs to the footer of the page; everywhere else it is just Vitor.
      name: Object.fromEntries(Object.entries({ ...extra?.name, ...t.nome }).map(([l, n]) => [l, n.replace('Vitor Guedes', 'Vitor')])),
      ...(extra ? { aliases: extra.aliases, overview: extra.overview } : { overview: portfolio.fatos.filter((f) => f.tema === t.id).slice(0, 3).map((f) => f.id) }),
      ...(THINGS.has(t.tipo) ? { thing: true } : {}),
      ...(t.tipo === 'case' || t.tipo === 'projeto' ? { kind: t.tipo } : {}),
      ...(t.url ? { url: t.url } : {}),
    };
  });
  const facts = portfolio.fatos.map((f): Fact => {
    const extra = reading.facts[f.id];
    const period = { ...(f.periodo?.inicio ? { inicio: f.periodo.inicio } : {}), ...(f.periodo?.fim ? { fim: f.periodo.fim } : {}) };
    return {
      id: f.id,
      topic: f.tema,
      aspect: f.aspecto,
      text: { ...f.texto },
      ...(extra?.say ? { say: extra.say } : {}),
      ...(extra ? { asks: extra.asks } : {}),
      ...(f.fonte ? { source: f.fonte } : {}),
      ...(f.url ? { url: f.url } : {}),
      state: f.estado,
      ...(Object.keys(period).length ? { period } : {}),
    };
  });
  const same = (text: string): Localized => Object.fromEntries(LANGS.map((l) => [l, text]));
  const langs = LANGS.filter((l) => facts.every((f) => f.text[l] ?? f.say?.[l])) as Lang[];
  return {
    id: 'vitor',
    kind: 'real',
    version: String(portfolio.versao),
    name: { pt: 'o trabalho do Vitor', en: "Vitor's work", es: 'el trabajo de Vitor', it: 'il lavoro di Vitor', fr: 'le travail de Vitor' },
    owner: { pt: 'o próprio Vitor', en: 'Vitor himself', es: 'el propio Vitor', it: 'Vitor in persona', fr: 'Vitor lui-même' },
    about: {
      pt: 'Base real, publicada pelo portfólio. Quem pergunta costuma ser recrutador.',
      en: 'Real base, published by the portfolio. The one asking is usually a recruiter.',
      es: 'Base real, publicada por el portafolio. Quien pregunta suele ser reclutador.',
      it: 'Base reale, pubblicata dal portfolio. Chi chiede di solito è un recruiter.',
      fr: 'Base réelle, publiée par le portfolio. La question vient souvent d’un recruteur.',
    },
    document: { pt: 'Fatos do portfólio', en: 'Portfolio facts', es: 'Hechos del portafolio', it: 'Fatti del portfolio', fr: 'Faits du portfolio' },
    main: 'perfil',
    subject: reading.subject,
    langs: langs.length ? langs : ['pt'],
    topics,
    facts,
    policies: reading.policies,
    channels: [
      { kind: 'email', label: same('vitordbguedes@gmail.com'), href: 'mailto:vitordbguedes@gmail.com' },
      { kind: 'linkedin', label: same('linkedin.com/in/vitormbguedes'), href: 'https://www.linkedin.com/in/vitormbguedes' },
      { kind: 'whatsapp', label: same('WhatsApp'), href: read<{ whatsapp: string }>('bases/vitor/contato.json').whatsapp },
    ],
    starters: reading.starters,
  };
}

const talk = read<Record<string, Pick<Base, 'leads' | 'route' | 'opening' | 'intro' | 'chips' | 'paths'>>>('bases/conversa/leads.json');
const bases = [vitor(), ...readdirSync(join(ROOT, 'bases')).filter((f) => f.endsWith('.json')).sort().map((f) => read<Base>(`bases/${f}`))].map((b): Base => {
  const extra = talk[b.id];
  // A ready-made question is one more way of asking for its fact.
  const facts = b.facts.map((f) => {
    const chip = extra?.chips?.find((c) => c.fact === f.id);
    if (!chip) return f;
    const asks = { ...f.asks };
    for (const l of b.langs) if (chip.text[l]) asks[l] = [...(asks[l] ?? []), chip.text[l]!];
    return { ...f, asks };
  });
  return { ...b, ...extra, facts };
});
mkdirSync(OUT, { recursive: true });
let errors = 0;
for (const base of bases) {
  const findings = lintBase(base);
  errors += findings.filter((f) => f.level === 'error').length;
  for (const f of findings.filter((f) => f.level === 'error')) console.error(`erro  ${base.id}  ${f.where}: ${f.message}`);
  const warnings = findings.filter((f) => f.level === 'warning');
  for (const f of warnings.slice(0, process.argv.includes('--tudo') ? undefined : 3)) console.warn(`aviso ${base.id}  ${f.where}: ${f.message}`);
  writeFileSync(join(OUT, `${base.id}.json`), JSON.stringify(base));
  console.log(`${base.id}: ${base.topics.length} temas, ${base.facts.length} fatos, ${base.policies?.length ?? 0} regras, idiomas ${base.langs.join(' ')}, ${warnings.length} avisos`);
}
writeFileSync(join(OUT, 'index.json'), JSON.stringify(bases.map((b) => ({ id: b.id, kind: b.kind, name: b.name, about: b.about, langs: b.langs, facts: b.facts.length, version: b.version }))));
if (errors) process.exit(1);
