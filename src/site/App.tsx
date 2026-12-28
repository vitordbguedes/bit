import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import report from '../../eval/report.json';
import { Bit } from '../engine/engine';
import { baseFromText } from '../engine/paste';
import { pick } from '../engine/index';
import { LANGS, emptyMemory, type Answer, type Base, type Fact, type Lang, type Memory } from '../engine/types';
import type { VectorTable } from '../engine/vectors';
import { siteBase } from './assets';
import { COPY } from './copy';
import { loadBase, loadIndex, loadTables, type BaseCard } from './load';
import { Maquete } from './model/Maquete';
import { ByLine, SigFooter } from './Signature';

type Page = 'ask' | 'method' | 'measure' | 'paste';

interface TurnView {
  question: string;
  answer: Answer;
}

interface AppProps {
  embed?: boolean;
  langHint?: string | undefined;
  origem?: string | undefined;
  onClose?: (() => void) | undefined;
}

const LANG_SET = new Set<string>(LANGS);

function readLang(hint?: string): Lang {
  const fromQuery = new URLSearchParams(window.location.search).get('lang');
  const stored = window.localStorage.getItem('vg-lang');
  const raw = hint ?? fromQuery ?? stored ?? 'pt';
  return LANG_SET.has(raw) ? (raw as Lang) : 'pt';
}

function pct(n: number): string {
  return `${(n * 100).toFixed(1)}%`;
}

export function App({ embed = false, langHint, origem, onClose }: AppProps) {
  const assets = useMemo(() => siteBase(), []);
  const [lang, setLang] = useState<Lang>(() => readLang(langHint));
  const copy = COPY[lang];
  const [page, setPage] = useState<Page>('ask');
  const [cards, setCards] = useState<BaseCard[]>([]);
  const [baseId, setBaseId] = useState(origem === 'portfolio' ? 'vitor' : 'vitor');
  const [base, setBase] = useState<Base>();
  const [tables, setTables] = useState<Partial<Record<Lang, VectorTable>>>();
  const [error, setError] = useState<string>();
  const [draft, setDraft] = useState('');
  const [memory, setMemory] = useState<Memory>(emptyMemory());
  const [turns, setTurns] = useState<TurnView[]>([]);
  const [picked, setPicked] = useState<{ fact: Fact; answer: Answer }>();
  const [inspect, setInspect] = useState<Answer>();
  const [paste, setPaste] = useState('');
  const [pasteName, setPasteName] = useState('');
  const engine = useRef<Bit | undefined>(undefined);
  const loadError = useRef(copy.loadError);

  useEffect(() => {
    loadError.current = copy.loadError;
    document.documentElement.lang = lang;
    window.localStorage.setItem('vg-lang', lang);
  }, [lang, copy.loadError]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [index, wordTables] = await Promise.all([loadIndex(assets), loadTables(assets)]);
        if (!live) return;
        setCards(index);
        setTables(wordTables);
      } catch {
        if (live) setError(loadError.current);
      }
    })();
    return () => {
      live = false;
    };
  }, [assets]);

  useEffect(() => {
    if (!tables) return;
    let live = true;
    (async () => {
      try {
        const next = baseId === 'visitante' && base?.kind === 'visitante' ? base : await loadBase(assets, baseId);
        if (!live) return;
        setBase(next);
        engine.current = new Bit(next, { tables });
        setTurns([]);
        setMemory(emptyMemory());
        setPicked(undefined);
        setInspect(undefined);
      } catch {
        if (live) setError(loadError.current);
      }
    })();
    return () => {
      live = false;
    };
    // base is only reused for pasted text
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, baseId, tables]);

  const ask = (text: string) => {
    const bit = engine.current;
    if (!bit || !text.trim()) return;
    const turn = bit.ask(text, memory, { lang, fixedLang: true, ...(base?.kind === 'visitante' ? { threshold: 0.5 } : {}) });
    setTurns((prev) => [...prev, { question: text.trim(), answer: turn.answer }]);
    setMemory(turn.memory);
    setInspect(turn.answer);
    const first = turn.answer.evidence[0];
    const fact = first ? bit.base.facts.find((f) => f.id === first) : undefined;
    setPicked(fact ? { fact, answer: turn.answer } : undefined);
    setDraft('');
  };

  const questions = useMemo(() => base?.starters?.[lang] ?? base?.starters?.pt ?? [], [base, lang]);
  const askDemo = useCallback(
    (text: string) => engine.current?.ask(text, emptyMemory(), { lang, fixedLang: true, ...(base?.kind === 'visitante' ? { threshold: 0.5 } : {}) }).answer,
    [base, lang],
  );

  const usePaste = () => {
    if (!tables || paste.trim().length < 8) return;
    const next = baseFromText(paste, pasteName ? { name: pasteName, lang } : { lang });
    setBase(next);
    setBaseId('visitante');
    engine.current = new Bit(next, { tables });
    setTurns([]);
    setMemory(emptyMemory());
    setPage('ask');
  };

  const shell = (
    <div className={embed ? 'embed-shell panel' : undefined}>
      {embed && (
        <div className="embed-bar">
          <span>Bit</span>
          <button type="button" className="ghost" onClick={onClose}>
            {copy.close}
          </button>
        </div>
      )}
      <div className={embed ? undefined : 'wrap'}>
        {!embed && (
          <header className="top">
            <div className="top-bar">
              <p className="brand">
                <a href="https://vitordbguedes.github.io/vitor-guedes-portfolio/">Vitor Guedes</a>
              </p>
              <div className="lang" role="group" aria-label={copy.lang}>
                {(['pt', 'en', 'es'] as Lang[]).map((id) => (
                  <button key={id} type="button" className={lang === id ? 'on' : undefined} aria-pressed={lang === id} onClick={() => setLang(id)}>
                    {id.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="top-text">
              <div className="title-row">
                <h1>{copy.title}</h1>
                <ByLine copy={copy} />
              </div>
              <p className="lede">{copy.lede}</p>
            </div>
            <p className="legend">{copy.model.legend}</p>
            <Maquete base={base} lang={lang} copy={copy} questions={questions} ask={askDemo} focus={turns.at(-1)} />
          </header>
        )}
        {!embed && (
          <nav className="tabs">
            {(['ask', 'method', 'measure', 'paste'] as Page[]).map((id) => (
              <button key={id} type="button" aria-current={page === id ? 'page' : undefined} onClick={() => setPage(id)}>
                {id === 'ask' ? copy.navAsk : id === 'method' ? copy.navMethod : id === 'measure' ? copy.navMeasure : copy.navPaste}
              </button>
            ))}
          </nav>
        )}
        {error && <p className="status">{error}</p>}
        {!error && !base && <p className="status">{copy.loading}</p>}
        {base && page === 'ask' && (
          <Ask
            copy={copy}
            lang={lang}
            setLang={setLang}
            cards={cards}
            base={base}
            baseId={baseId}
            setBaseId={setBaseId}
            draft={draft}
            setDraft={setDraft}
            ask={ask}
            turns={turns}
            picked={picked}
            setPicked={setPicked}
            inspect={inspect}
            setInspect={setInspect}
            reset={() => {
              setTurns([]);
              setMemory(emptyMemory());
              setPicked(undefined);
              setInspect(undefined);
            }}
          />
        )}
        {page === 'method' && !embed && (
          <section className="page">
            <h2>{copy.methodTitle}</h2>
            <ul>
              {copy.method.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        )}
        {page === 'measure' && !embed && <Measure copy={copy} />}
        {page === 'paste' && !embed && (
          <section className="page paste">
            <h2>{copy.pasteTitle}</h2>
            <p>{copy.pasteLead}</p>
            <p>
              <input value={pasteName} onChange={(e) => setPasteName(e.target.value)} placeholder={copy.pasteName} />
            </p>
            <p>
              <textarea rows={12} value={paste} onChange={(e) => setPaste(e.target.value)} />
            </p>
            <button type="button" className="send" onClick={usePaste}>
              {copy.pasteGo}
            </button>
          </section>
        )}
        {!embed && (base || error) && <SigFooter copy={copy} />}
      </div>
    </div>
  );

  return shell;
}

function Ask(props: {
  copy: (typeof COPY)[Lang];
  lang: Lang;
  setLang: (lang: Lang) => void;
  cards: BaseCard[];
  base: Base;
  baseId: string;
  setBaseId: (id: string) => void;
  draft: string;
  setDraft: (v: string) => void;
  ask: (text: string) => void;
  turns: TurnView[];
  picked?: { fact: Fact; answer: Answer } | undefined;
  setPicked: (v: { fact: Fact; answer: Answer } | undefined) => void;
  inspect?: Answer | undefined;
  setInspect: (v: Answer | undefined) => void;
  reset: () => void;
}) {
  const { copy, lang, base } = props;
  return (
    <>
      <div className="tools">
        <label>
          {copy.base}
          <select value={props.baseId === 'visitante' ? 'visitante' : props.baseId} onChange={(e) => props.setBaseId(e.target.value)}>
            {props.cards.map((card) => (
              <option key={card.id} value={card.id}>
                {pick(card.name, lang)} · {copy.kinds[card.kind]}
              </option>
            ))}
            {props.baseId === 'visitante' && <option value="visitante">{pick(base.name, lang)}</option>}
          </select>
        </label>
        <button type="button" className="ghost" onClick={props.reset}>
          {copy.reset}
        </button>
      </div>
      <div className="board">
        <section className="panel">
          <div className="thread">
            {props.turns.map((turn, i) => (
              <div key={`${turn.question}-${i}`}>
                <div className="msg user">{turn.question}</div>
                <div className="msg bit">
                  {turn.answer.sentences.map((sentence, s) => (
                    <button
                      key={`${sentence.text}-${s}`}
                      type="button"
                      className="sentence"
                      aria-pressed={props.picked?.fact.id === sentence.facts[0]}
                      onClick={() => {
                        const id = sentence.facts[0];
                        const fact = id ? base.facts.find((f) => f.id === id) : undefined;
                        props.setPicked(fact ? { fact, answer: turn.answer } : undefined);
                        props.setInspect(turn.answer);
                      }}
                    >
                      {sentence.text}
                    </button>
                  ))}
                  <div className={`meta${turn.answer.urgent ? ' urgent' : ''}`}>
                    {copy.outcomes[turn.answer.outcome]} · {turn.answer.confidence.toFixed(2)}
                  </div>
                  {turn.answer.outcome === 'clarify' && (
                    <div className="chips">
                      {turn.answer.options.map((id) => {
                        const topic = base.topics.find((t) => t.id === id);
                        return (
                          <button key={id} type="button" className="chip" onClick={() => props.ask(pick(topic?.name, lang) || id)}>
                            {pick(topic?.name, lang) || id}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {(turn.answer.outcome === 'handoff' || turn.answer.urgent) && base.channels && (
                    <div className="chips">
                      {base.channels.map((ch) => (
                        <a key={ch.kind} className="chip" href={ch.href}>
                          {pick(ch.label, lang)}
                        </a>
                      ))}
                    </div>
                  )}
                  {turn.answer.suggestions.length > 0 && (
                    <div className="chips">
                      {turn.answer.suggestions.map((s) => (
                        <button key={s.text} type="button" className="chip" onClick={() => props.ask(s.text)}>
                          {s.text}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              props.ask(props.draft);
            }}
          >
            <input value={props.draft} onChange={(e) => props.setDraft(e.target.value)} placeholder={copy.placeholder} />
            <button className="send" type="submit">
              {copy.send}
            </button>
          </form>
          {(base.starters?.[lang] ?? base.starters?.pt ?? []).length > 0 && props.turns.length === 0 && (
            <div className="chips">
              {(base.starters?.[lang] ?? base.starters?.en ?? []).map((text) => (
                <button key={text} type="button" className="chip" onClick={() => props.ask(text)}>
                  {text}
                </button>
              ))}
            </div>
          )}
        </section>
        <aside className="panel side">
          <h2>{copy.source}</h2>
          {!props.picked && <p className="status">{copy.emptySource}</p>}
          {props.picked && (
            <article className="fact">
              <small>
                {copy.passage} · {props.picked.fact.state}
                {props.picked.fact.source ? ` · ${pick(props.picked.fact.source, lang)}` : ''}
              </small>
              <p>{pick(props.picked.fact.text, lang, base.langs[0])}</p>
              {props.picked.fact.url && (
                <p>
                  <a href={props.picked.fact.url}>{props.picked.fact.url}</a>
                </p>
              )}
            </article>
          )}
          {props.inspect && (
            <article className="fact">
              <h2>{copy.inspector}</h2>
              <p className="meta">
                {copy.outcomes[props.inspect.outcome]} · {props.inspect.confidence.toFixed(2)} / {props.inspect.threshold.toFixed(2)}
              </p>
              <p className="meta">{props.inspect.trace.topics.map((t) => t.id).join(', ') || '·'}</p>
              <p className="meta">{props.inspect.trace.candidates.slice(0, 3).map((c) => `${c.fact} ${c.score.toFixed(2)}`).join(' · ')}</p>
              {props.inspect.trace.policy && base.policies && (
                <p>{pick(base.policies.find((p) => p.id === props.inspect?.trace.policy)?.reason, lang)}</p>
              )}
            </article>
          )}
        </aside>
      </div>
    </>
  );
}

function Measure({ copy }: { copy: (typeof COPY)[Lang] }) {
  const test = report.test;
  const label = copy.measure;
  return (
    <section className="page">
      <h2>{copy.measureTitle}</h2>
      <p>{copy.measureLead}</p>
      <table>
        <tbody>
          <tr>
            <th>{label.n}</th>
            <td>{test.n}</td>
          </tr>
          <tr>
            <th>{label.accuracy}</th>
            <td>{pct(test.accuracy)}</td>
          </tr>
          <tr>
            <th>{label.answered}</th>
            <td>{pct(test.answered)}</td>
          </tr>
          <tr>
            <th>{label.risk}</th>
            <td>{pct(test.risk)}</td>
          </tr>
          <tr>
            <th>{label.invention}</th>
            <td>{pct(test.invention)}</td>
          </tr>
          <tr>
            <th>{label.threshold}</th>
            <td>{report.threshold}</td>
          </tr>
          <tr>
            <th>p50</th>
            <td>{report.latency.p50} ms</td>
          </tr>
        </tbody>
      </table>
      <p>{copy.measureNote}</p>
      <table>
        <thead>
          <tr>
            <th>{label.method}</th>
            <th>{label.accuracy}</th>
            <th>{label.risk}</th>
            <th>{label.invention}</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(report.methods).map(([name, row]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{pct(row.accuracy)}</td>
              <td>{pct(row.risk)}</td>
              <td>{pct(row.invention)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
