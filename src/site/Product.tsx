import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { channelsOf, pick } from '../engine/index';
import type { Answer, Base, Fact, Lang } from '../engine/types';
import { COPY, percent, put } from './copy';
import type { Asked, BitState } from './useBit';
import { VISITOR } from './useBit';

interface Props {
  bit: BitState;
  lang: Lang;
  /** On another site Bit is that site's assistant, so there is no choice of base. */
  single?: boolean;
}

/** The address of the "your text" tab, the same in every language. */
const OWN_TEXT = '#seu-texto';

const capital = (s: string) => s.replace(/\p{L}/u, (c) => c.toUpperCase());

/** The product: the question on one side, the source on the other, and a line between the sentence and its proof. */
export function Product({ bit, lang, single }: Props) {
  const copy = COPY[lang];
  const last = bit.turns.at(-1);
  const [focus, setFocus] = useState<{ turn: number; sentence: number }>();
  const [editing, setEditing] = useState(false);
  const active = focus ?? (last ? { turn: last.id, sentence: last.answer.sentences.findIndex((s) => s.facts.length > 0) } : undefined);
  const shown = bit.turns.find((t) => t.id === active?.turn) ?? last;
  const facts = shown?.answer.sentences[active?.sentence ?? -1]?.facts ?? [];
  const panel = useRef<HTMLDivElement>(null);
  const isVisitor = bit.baseId === VISITOR;

  // On a phone the tabs go past the edge: the chosen one comes into view, without moving the page.
  const tabs = useRef<HTMLDivElement>(null);
  const ready = bit.cards.length > 0;
  useEffect(() => {
    const bar = tabs.current;
    const tab = bar?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (bar && tab) bar.scrollLeft = tab.offsetLeft - (bar.clientWidth - tab.offsetWidth) / 2;
  }, [bit.baseId, ready]);

  const ask = (question: string) => {
    setFocus(undefined);
    setEditing(false);
    bit.ask(question);
  };
  const choose = (id: string) => {
    setFocus(undefined);
    setEditing(id === VISITOR);
    bit.choose(id);
  };

  // A link to #seu-texto lands on the form where the person pastes a text of their own.
  const { choose: setBase } = bit;
  useEffect(() => {
    if (single) return;
    const go = () => {
      if (location.hash !== OWN_TEXT) return;
      setFocus(undefined);
      setEditing(true);
      setBase(VISITOR);
      panel.current?.scrollIntoView({ block: 'start' });
    };
    go();
    window.addEventListener('hashchange', go);
    return () => window.removeEventListener('hashchange', go);
  }, [single, setBase]);

  return (
    <section className="product" ref={panel} aria-label="Bit">
      {!single && (
        <div className="bases" ref={tabs} role="group" aria-label={copy.bases}>
          {bit.cards.map((c) => (
            <button key={c.id} type="button" aria-pressed={bit.baseId === c.id} onClick={() => choose(c.id)}>
              {c.kind === 'real' ? 'Vitor' : pick(c.name, lang, 'pt')}
              <small>{c.kind === 'real' ? copy.real : copy.fictional}</small>
            </button>
          ))}
          {bit.cards.length > 0 && (
            <button type="button" aria-pressed={isVisitor} onClick={() => choose(VISITOR)}>
              {copy.yourText}
              <small>{copy.visitor.split(',')[1] ?? copy.visitor}</small>
            </button>
          )}
        </div>
      )}
      {bit.failed ? (
        <div className="failed" role="alert">
          <p>{copy.loadError}</p>
          <button type="button" className="solid" onClick={bit.retry}>
            {copy.retry}
          </button>
        </div>
      ) : (
        <div className="sides">
          <Conversation bit={bit} lang={lang} active={active} onFocus={setFocus} onAsk={ask} />
          {isVisitor && editing ? (
            <PasteForm lang={lang} onUse={(text) => bit.paste(text) && (setEditing(false), true)} />
          ) : (
            <Paper base={bit.base} answer={shown?.answer} active={facts} lang={lang} {...(isVisitor ? { onEdit: () => setEditing(true) } : {})} onPick={(fact) => {
              const i = shown?.answer.sentences.findIndex((s) => s.facts.includes(fact)) ?? -1;
              if (shown && i >= 0) setFocus({ turn: shown.id, sentence: i });
            }} />
          )}
          <Thread panel={panel} from={active ? `${active.turn}-${active.sentence}` : undefined} to={facts[0]} />
        </div>
      )}
    </section>
  );
}

interface ConversationProps {
  bit: BitState;
  lang: Lang;
  active: { turn: number; sentence: number } | undefined;
  onFocus: (at: { turn: number; sentence: number }) => void;
  onAsk: (question: string) => void;
}

function Conversation({ bit, lang, active, onFocus, onAsk }: ConversationProps) {
  const copy = COPY[lang];
  const [draft, setDraft] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const asked = useRef(false);
  const last = bit.turns.at(-1);
  useEffect(() => {
    const box = log.current;
    const turn = box?.lastElementChild as HTMLElement | null;
    if (box && turn) box.scrollTop = turn.offsetTop - box.offsetTop - 16;
    // On a phone the conversation grows with the answer: keep it whole on the screen, but never move the page on arrival.
    if (!asked.current) return;
    const talk = box?.closest('.talk');
    // Lying down, the panel itself is what fills the screen.
    (talk?.getClientRects().length ? talk : box?.closest('.product'))?.scrollIntoView({ block: 'nearest' });
  }, [last?.id]);

  // One example, in the empty field, until the person writes something.
  const starter = bit.baseId === VISITOR ? (bit.ownText ? undefined : copy.sampleQuestions[1]) : (bit.base?.starters?.[lang] ?? bit.base?.starters?.en)?.[0];
  const hint = starter && bit.turns.length < 2 && !last?.answer.lead ? put(copy.example, { q: starter }) : copy.placeholder;

  // What to ask next, one click away. With a text of their own, only the person knows what is in it.
  const asks = !bit.base ? [] : bit.baseId === VISITOR ? (bit.ownText ? [] : copy.sampleQuestions.filter((q) => !bit.turns.some((t) => t.question === q))) : (last?.answer.asks ?? []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !bit.base) return;
    asked.current = true;
    onAsk(draft);
    setDraft('');
    // The keyboard would cover the answer.
    if (window.matchMedia('(hover: none)').matches) field.current?.blur();
  };

  return (
    <div className="talk">
      <div className="log" ref={log} role="log" aria-label={copy.conversation} aria-live="polite" tabIndex={0}>
        {!bit.base && <p className="waiting">{copy.loading}</p>}
        {bit.base && !last && bit.ownText && <p className="waiting">{put(copy.pasteReady, { n: bit.base.facts.length })}</p>}
        {bit.base && bit.turns.map((t) => <TurnView key={t.id} turn={t} base={bit.base!} lang={lang} active={active?.turn === t.id ? active.sentence : -1} onFocus={(sentence) => onFocus({ turn: t.id, sentence })} />)}
      </div>
      {(asks.length > 0 || last?.answer.go) && (
        <div className="asks" key={last?.id} role="group" aria-label={copy.asks}>
          {last?.answer.go && (
            <a className="go" href={last.answer.go.href} target="_blank" rel="noreferrer">
              {last.answer.go.text}
            </a>
          )}
          {asks.map((q) => (
            <button key={q} type="button" onClick={() => ((asked.current = true), onAsk(q))}>
              {q}
            </button>
          ))}
        </div>
      )}
      <form className="ask" onSubmit={submit}>
        <input ref={field} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={hint} aria-label={copy.placeholder} maxLength={600} autoComplete="off" enterKeyHint="send" />
        <button type="submit" className="solid" disabled={!bit.base}>
          {copy.send}
        </button>
      </form>
    </div>
  );
}

/** With the source under the conversation, a tap on the sentence takes the person to the proof. */
function showSource(claim: HTMLElement) {
  const paper = claim.closest('.sides')?.querySelector('.paper');
  if (paper && paper.getBoundingClientRect().top >= claim.closest('.talk')!.getBoundingClientRect().bottom - 1) paper.scrollIntoView({ block: 'nearest' });
}

interface TurnProps {
  turn: Asked;
  base: Base;
  lang: Lang;
  active: number;
  onFocus: (sentence: number) => void;
}

function TurnView({ turn, base, lang, active, onFocus }: TurnProps) {
  const { answer } = turn;
  return (
    <article className="turn" data-outcome={answer.outcome}>
      {turn.question && <h3>{capital(turn.question)}</h3>}
      <p className="said">
        {answer.sentences.map((s, i) =>
          s.facts.length ? (
            <Fragment key={i}>
              {/* A real button would not flow with the text around it. */}
              <span role="button" tabIndex={0} className="claim" data-claim={`${turn.id}-${i}`} aria-pressed={active === i} onClick={(e) => (onFocus(i), showSource(e.currentTarget))} onPointerEnter={() => onFocus(i)} onFocus={() => onFocus(i)} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onFocus(i))}>
                {s.text}
              </span>{' '}
            </Fragment>
          ) : (
            <span key={i}>{s.text} </span>
          ),
        )}
        {answer.lead && <span className="lead">{answer.lead.text}</span>}
      </p>
      {channelsOf(base, answer).length > 0 && (
        <p className="channels">
          {channelsOf(base, answer).map((c) => (
            <a key={c.kind} href={c.href} target="_blank" rel="noreferrer">
              {pick(c.label, lang, 'pt')}
            </a>
          ))}
        </p>
      )}
    </article>
  );
}

interface PaperProps {
  base: Base | undefined;
  answer: Answer | undefined;
  active: string[];
  lang: Lang;
  onPick: (fact: string) => void;
  onEdit?: () => void;
}

function Paper({ base, answer, active, lang, onPick, onEdit }: PaperProps) {
  const copy = COPY[lang];
  const box = useRef<HTMLDivElement>(null);
  const first = active[0] ?? answer?.near[0];

  useEffect(() => {
    const mark = box.current?.querySelector<HTMLElement>(first ? `[data-fact="${CSS.escape(first)}"]` : '[data-none]');
    if (!box.current) return;
    const top = mark ? mark.offsetTop - box.current.clientHeight / 3 : 0;
    box.current.scrollTo({ top: Math.max(0, top), behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [first, answer]);

  if (!base) return <div className="paper" aria-busy="true" />;
  const textLang = base.langs.includes(lang) ? lang : (base.langs.find((l) => l === 'en') ?? base.langs[0] ?? 'pt');
  const cited = answer?.evidence ?? [];
  const near = answer?.near ?? [];
  const rule = answer?.trace.policy ? base.policies?.find((p) => p.id === answer.trace.policy) : undefined;
  const wanted = [...new Set([...cited, ...near].flatMap((id) => base.facts.find((f) => f.id === id)?.topic ?? []))];
  const whole = base.kind === 'visitante';
  const topics = whole ? base.topics.map((t) => t.id) : wanted;
  const document = pick(base.document ?? base.name, lang, textLang);
  const judged = answer && !answer.trace.policy && answer.outcome !== 'social' && answer.outcome !== 'clarify';
  const line = cited.length ? copy.sourceOf : near.length ? copy.nearest : rule ? copy.rule : copy.nothing;

  return (
    <div className="paper" ref={box} role="region" aria-label={copy.source} tabIndex={0} lang={textLang}>
      <header>
        <p className="doc">{capital(whole ? copy.yourText : document)}</p>
        <p className="why" lang={lang}>
          {line}
        </p>
        {judged && (
          <div className="verdict" lang={lang} data-sure={cited.length > 0 || undefined}>
            <strong>{copy.outcome[answer.outcome]}</strong>
            <span className="gauge" aria-hidden="true" style={{ '--sure': answer.confidence, '--least': answer.threshold } as React.CSSProperties} />
            <span>{put(copy.sure, { c: percent(answer.confidence, lang, 0), t: percent(answer.threshold, lang, 0) })}</span>
          </div>
        )}
        {onEdit && (
          <button type="button" className="plain" onClick={onEdit}>
            {copy.pasteEdit}
          </button>
        )}
      </header>
      {rule && !cited.length && (
        <p className="passage" lang={lang}>
          {pick(rule.reason, lang, textLang)}
        </p>
      )}
      {topics.map((id) => {
        const topic = base.topics.find((t) => t.id === id);
        const facts = base.facts.filter((f) => f.topic === id);
        return (
          <section key={id}>
            {topic && pick(topic.name, textLang, textLang) && <h4>{pick(topic.name, textLang, textLang)}</h4>}
            {facts.map((f) => (
              <Passage key={f.id} fact={f} textLang={textLang} lang={lang} kind={cited.includes(f.id) ? 'cited' : near.includes(f.id) ? 'near' : 'rest'} active={active.includes(f.id)} meta={!whole} onPick={() => onPick(f.id)} />
            ))}
          </section>
        );
      })}
      {!topics.length && (
        <section>
          <h4 lang={lang}>{copy.topics}</h4>
          <ul className="contents">
            {base.topics.map((t) => (
              <li key={t.id}>{pick(t.name, lang, textLang)}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const day = (iso: string, lang: Lang) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat(lang, { year: 'numeric', ...(m ? { month: 'short' } : {}), ...(d ? { day: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)));
};

function Passage({ fact, textLang, lang, kind, active, meta, onPick }: { fact: Fact; textLang: Lang; lang: Lang; kind: 'cited' | 'near' | 'rest'; active: boolean; meta: boolean; onPick: () => void }) {
  const copy = COPY[lang];
  const text = pick(fact.text, textLang, textLang);
  const when = fact.validUntil
    ? put(copy.until, { d: day(fact.validUntil, lang) })
    : fact.period?.inicio && fact.period.fim && fact.period.inicio !== fact.period.fim
      ? put(copy.period, { a: day(fact.period.inicio, lang), b: day(fact.period.fim, lang) })
      : fact.period?.inicio
        ? put(fact.period.fim ? '{d}' : copy.since, { d: day(fact.period.inicio, lang) })
        : '';
  return (
    <div className="passage" data-fact={fact.id} data-kind={kind} data-active={active || undefined} onPointerEnter={kind === 'cited' ? onPick : undefined}>
      <p>{kind === 'rest' ? text : <mark>{text}</mark>}</p>
      {meta && kind !== 'rest' && (
        <p className="origin" lang={lang}>
          {[copy.state[fact.state], fact.source && pick(fact.source, lang, textLang), when].filter(Boolean).join(' · ')}
          {fact.url && (
            <>
              {' · '}
              <a href={fact.url} target="_blank" rel="noreferrer">
                {copy.open}
              </a>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function PasteForm({ lang, onUse }: { lang: Lang; onUse: (text: string) => boolean }) {
  const copy = COPY[lang];
  const [text, setText] = useState(copy.sample);
  const [short, setShort] = useState(false);
  return (
    <form
      className="paper paste"
      onSubmit={(e) => {
        e.preventDefault();
        setShort(!onUse(text));
      }}
    >
      <label htmlFor="bit-paste">{copy.pasteLabel}</label>
      <textarea id="bit-paste" value={text} onChange={(e) => setText(e.target.value)} maxLength={200000} aria-describedby="bit-paste-note" />
      <p id="bit-paste-note" className="origin" role={short ? 'alert' : undefined}>
        {short ? copy.pasteShort : copy.pasteNote}
      </p>
      <button type="submit" className="solid">
        {copy.pasteUse}
      </button>
    </form>
  );
}

/** Draws the line from the sentence to the passage that supports it. Only where both are side by side. */
function Thread({ panel, from, to }: { panel: React.RefObject<HTMLDivElement | null>; from: string | undefined; to: string | undefined }) {
  const path = useRef<SVGPathElement>(null);
  useLayoutEffect(() => {
    const draw = () => {
      const line = path.current;
      const sides = line?.closest('.sides');
      const claim = from && panel.current?.querySelector(`[data-claim="${from}"]`);
      const mark = to && panel.current?.querySelector(`[data-fact="${CSS.escape(to)}"] mark`);
      if (!line || !sides) return;
      line.setAttribute('d', '');
      if (!claim || !mark) return;
      const box = sides.getBoundingClientRect();
      const log = claim.closest('.log')!.getBoundingClientRect();
      const paper = mark.closest('.paper')!.getBoundingClientRect();
      if (paper.left < log.right - 4) return;
      const lines = claim.getClientRects();
      const a = lines[lines.length - 1];
      const b = mark.getClientRects()[0];
      // A closed window has no geometry.
      if (!a || !b) return;
      const ay = a.top + a.height / 2;
      const by = b.top + b.height / 2;
      if (ay < log.top || ay > log.bottom || by < paper.top || by > paper.bottom) return;
      const x1 = a.right - box.left + 4;
      const x2 = b.left - box.left - 2;
      const bend = Math.max(24, (x2 - x1) / 2);
      line.setAttribute('d', `M${x1} ${ay - box.top}C${x1 + bend} ${ay - box.top} ${x2 - bend} ${by - box.top} ${x2} ${by - box.top}`);
    };
    draw();
    const root = panel.current;
    if (!root) return;
    const watch = new ResizeObserver(draw);
    watch.observe(root);
    root.addEventListener('scroll', draw, true);
    const late = window.setTimeout(draw, 350);
    return () => {
      watch.disconnect();
      root.removeEventListener('scroll', draw, true);
      window.clearTimeout(late);
    };
  }, [panel, from, to]);

  return (
    <svg className="thread" aria-hidden="true">
      <path ref={path} />
    </svg>
  );
}
