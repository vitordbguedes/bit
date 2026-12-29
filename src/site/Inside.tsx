import { useEffect, useMemo, useRef, useState } from 'react';
import type { Base, Lang } from '../engine/types';
import { COPY, number, percent, put } from './copy';
import type { Line } from './scene/Line';
import { workOf } from './scene/work';
import type { Asked } from './useBit';

const STEPS = ['read', 'search', 'decide', 'show'] as const;

/** The calculation behind the last answer, built as a production line that follows the reading. */
export function Inside({ turn, base, lang }: { turn: Asked | undefined; base: Base | undefined; lang: Lang }) {
  const copy = COPY[lang].inside;
  const stage = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const line = useRef<Line | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [plain, setPlain] = useState(false);
  const [current, setCurrent] = useState(0);
  const work = useMemo(() => (turn && base ? workOf(turn, base, lang) : undefined), [turn, base, lang]);

  // three.js is only fetched when the reader gets near the scene.
  useEffect(() => {
    const host = stage.current;
    if (!host) return;
    let gone = false;
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        Promise.all([import('./scene/Line'), document.fonts.load('700 40px "Bit Sans"'), document.fonts.load('400 40px "Bit Text"')])
          .then(([{ Line }]) => {
            if (gone) return;
            line.current = new Line(host, window.matchMedia('(prefers-reduced-motion: reduce)').matches);
            line.current.resize();
            setReady(true);
          })
          .catch(() => setPlain(true));
      },
      { rootMargin: '900px 0px' },
    );
    near.observe(host);
    return () => {
      gone = true;
      near.disconnect();
      line.current?.dispose();
      line.current = undefined;
    };
  }, []);

  useEffect(() => {
    if (ready && work) line.current?.show(work);
  }, [ready, work]);

  useEffect(() => {
    const host = stage.current;
    const steps = list.current;
    if (!host || !steps) return;
    const follow = () => {
      const items = [...steps.children] as HTMLElement[];
      const box = host.getBoundingClientRect();
      // Side by side, a stage is current when it is level with the middle; stacked, when it is just under the scene.
      const stacked = steps.getBoundingClientRect().left < box.right - 40 && box.width > window.innerWidth * 0.8;
      const eye = stacked ? (box.bottom + window.innerHeight) / 2 : window.innerHeight / 2;
      const middles = items.map((el) => {
        const r = el.getBoundingClientRect();
        return r.top + r.height / 2;
      });
      let p = 0;
      for (let i = 0; i < middles.length - 1; i++) if (eye > middles[i]!) p = i + Math.min(1, (eye - middles[i]!) / (middles[i + 1]! - middles[i]!));
      line.current?.goTo(p);
      setCurrent(Math.round(p));
    };
    const seen = new IntersectionObserver(([e]) => line.current?.setVisible(!!e?.isIntersecting));
    seen.observe(host);
    const sized = new ResizeObserver(() => line.current?.resize());
    sized.observe(host);
    follow();
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => {
      seen.disconnect();
      sized.disconnect();
      window.removeEventListener('scroll', follow);
      window.removeEventListener('resize', follow);
    };
  }, [ready]);

  const answer = turn?.answer;
  const total = answer?.trace.steps.reduce((s, x) => s + x.ms, 0) ?? 0;
  const ms = total < 1 ? copy.lessMs : put(copy.ms, { n: number(total, lang) });
  const p = (n: number) => percent(n, lang, 0);
  const sure = answer ? { c: p(answer.confidence), t: p(answer.threshold) } : { c: '', t: '' };
  const heavy = [...(answer?.trace.terms ?? [])].sort((a, b) => b.weight - a.weight).slice(0, 3).map((t) => t.term);
  const hundred = (n: number | undefined) => number((n ?? 0) * 100, lang);
  const notes = answer && {
    read: heavy.length ? put(copy.steps.read.note, { w: heavy.join(', ') }) : '',
    search: answer.trace.candidates.length ? put(copy.steps.search.note, { s: hundred(answer.trace.candidates[0]?.score), r: hundred(answer.trace.candidates[1]?.score) }) : '',
    decide: answer.trace.policy ? copy.steps.decide.rule : put(answer.evidence.length ? copy.steps.decide.yes : copy.steps.decide.no, sure),
    show: put(answer.evidence.length ? copy.steps.show.yes : copy.steps.show.no, { n: answer.evidence.length, ms }),
  };

  return (
    <section className="inside" id="inside" data-plain={plain || undefined}>
      <header className="wide">
        <h2>{copy.title}</h2>
        <p className="lead">{put(copy.lead, { q: turn?.question ?? '' })}</p>
      </header>
      <div className="walk">
        <div className="stage" ref={stage} role="img" aria-label={copy.scene} data-ready={ready || undefined} />
        <ol ref={list}>
          {STEPS.map((id, i) => (
            <li key={id} data-current={current === i || undefined}>
              <h3>{copy.steps[id].title}</h3>
              <p>{put(copy.steps[id].body, { n: base?.facts.length ?? 0 })}</p>
              {notes?.[id] && <p className="note">{notes[id]}</p>}
            </li>
          ))}
        </ol>
      </div>
      <p className="wide after">{copy.policy}</p>
    </section>
  );
}
