/** Languages the engine can read and answer in. */
export const LANGS = ['pt', 'en', 'es', 'it', 'fr'] as const;
export type Lang = (typeof LANGS)[number];
export type Localized = Partial<Record<Lang, string>>;
export type LocalizedList = Partial<Record<Lang, string[]>>;

/**
 * What a fact is about. The keys are in Portuguese because they are part of the
 * data contract with the portfolio (dados/portfolio.json).
 */
export const ASPECTS = [
  'resumo',
  'contexto',
  'papel',
  'acao',
  'resultado',
  'ferramenta',
  'periodo',
  'limite',
  'contato',
  'regra',
  'prazo',
  'valor',
  'caminho',
  'excecao',
] as const;
export type Aspect = (typeof ASPECTS)[number];

export type FactState = 'medido' | 'declarado' | 'simulado' | 'prototipo' | 'ficticio';

export interface Fact {
  id: string;
  topic: string;
  aspect: Aspect;
  /** The passage as published in the source. This is what gets highlighted. */
  text: Localized;
  /** How Bit says it. Falls back to `text` when the base has no separate wording. */
  say?: Localized;
  /** Example questions this fact answers. They help retrieval and never enter the test set. */
  asks?: LocalizedList;
  source?: Localized;
  url?: string;
  state: FactState;
  period?: { inicio?: string; fim?: string };
  /** ISO date after which the fact can no longer be used in an answer. */
  validUntil?: string;
}

export interface Topic {
  id: string;
  name: Localized;
  /** Other names people use for this topic, including common misspellings. */
  aliases?: LocalizedList;
  /**
   * True for something with a name of its own that shares questions with its siblings: a
   * product, a project, an employer. "How much is the sofa?" must never bring the price of
   * the table. False for subjects such as billing or refunds.
   */
  thing?: boolean;
  /** Has a page worth sending someone to. */
  kind?: 'case' | 'projeto';
  /** Facts that answer "tell me about this", in reading order. */
  overview?: string[];
  url?: string;
}

/** A subject the base owner decided Bit must not settle on its own. */
export interface Policy {
  id: string;
  outcome: 'handoff' | 'decline';
  urgent?: boolean;
  asks: LocalizedList;
  /** Words the owner ties to this rule ("stolen", "lawyer"). They weigh in, they do not decide alone. */
  words?: LocalizedList;
  say: Localized;
  /** Why the rule exists. Shown in the inspector. */
  reason: Localized;
}

/** An invitation to one more fact, said at the end of a reply the way a person would. */
export interface Lead {
  fact: string;
  text: Localized;
  /** Opens a new subject. The others only make sense while their subject is on the table. */
  bridge?: boolean;
}

export interface Channel {
  kind: 'email' | 'phone' | 'whatsapp' | 'linkedin' | 'chat' | 'app';
  label: Localized;
  href?: string;
}

export interface Base {
  id: string;
  kind: 'real' | 'ficticia' | 'visitante';
  version: string;
  name: Localized;
  /** Who answers when Bit does not. */
  owner: Localized;
  /** One line on what the base is and who asks. */
  about?: Localized;
  /** Name of the source document, shown above the passages. */
  document?: Localized;
  /** Topic that answers "who is" and "what is" when no other subject is named. */
  main?: string;
  /** Words that refer to the subject of the base ("ele", "vitor", "minha loja"). */
  subject?: LocalizedList;
  langs: Lang[];
  topics: Topic[];
  facts: Fact[];
  policies?: Policy[];
  channels?: Channel[];
  starters?: LocalizedList;
  /** Where the conversation may go next, in the owner's order. It never shows up as a menu. */
  leads?: Lead[];
  /** Questions ready to send, in the owner's order. */
  chips?: Lead[];
  /** From a subject, or one of its facts, to the case or project that shows it best. */
  paths?: Record<string, string>;
  /** How Bit introduces itself here. */
  intro?: Localized;
  /** The fact Bit opens the conversation with. */
  opening?: string;
  /** The leads may move on to another subject once the current one is told. */
  route?: boolean;
}

export type Outcome = 'answer' | 'partial' | 'clarify' | 'handoff' | 'decline' | 'social';

export interface Sentence {
  text: string;
  facts: string[];
}

export interface TermLink {
  /** Word as typed by the person. */
  term: string;
  /** Where it starts in the question. */
  start: number;
  /** 0..1, how much this word matters to the question. */
  weight: number;
  /** 0..1, how well the chosen evidence covers it. */
  support: number;
  /** Word in the evidence that covers it, when there is one. */
  match?: string;
  via?: 'exact' | 'stem' | 'typo' | 'meaning' | 'topic' | 'aspect';
}

export interface Candidate {
  fact: string;
  topic: string;
  score: number;
  features: Record<string, number>;
}

export interface Trace {
  lang: Lang;
  langGuess: { lang: Lang; confident: boolean };
  aspects: Aspect[];
  topics: { id: string; strength: number; via: 'alias' | 'context' | 'evidence' }[];
  terms: TermLink[];
  candidates: Candidate[];
  features: Record<string, number>;
  policy?: string;
  steps: { name: string; ms: number }[];
  semantic: boolean;
}

export interface Answer {
  outcome: Outcome;
  lang: Lang;
  sentences: Sentence[];
  /** Fact ids in the order they are cited. */
  evidence: string[];
  confidence: number;
  threshold: number;
  /** Without an answer, the facts that came closest. They are shown, never given as the answer. */
  near: string[];
  /** Words of the question the base has nothing about. */
  missing: string[];
  /** Topics to choose from when the question is ambiguous. */
  options: string[];
  /** How the reply hands the turn back. Not evidence, and never a claim. */
  lead?: { text: string; fact: string };
  /** Questions the person can send with one click. */
  asks?: string[];
  /** The case or project this conversation leads to. */
  go?: { topic: string; text: string; href: string };
  /** The question this reply answers, when the person only said "yes" or "go on". */
  asked?: string;
  urgent?: boolean;
  /** Set when the only record on the subject is past its date. */
  expired?: { fact: string; date: string };
  trace: Trace;
}

/** What the engine carries from one turn to the next. */
export interface Memory {
  topics: string[];
  aspects: Aspect[];
  shown: string[];
  /** Set after a "which one do you mean?" so a one-word reply can be resolved. */
  pending?: { question: string; options: string[] };
  /** The fact Bit just offered to tell. */
  lead?: string;
  /** Everything already offered, so that no invitation comes twice. */
  offered?: string[];
}

export const emptyMemory = (): Memory => ({ topics: [], aspects: [], shown: [] });
