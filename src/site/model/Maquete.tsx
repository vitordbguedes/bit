import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { pick } from '../../engine/index';
import type { Answer, Base, Lang } from '../../engine/types';
import type { Copy } from '../copy';
import { type Camera, columnTop, drawModel, frame, type Heights, lotTop, type Palette, readPalette, REST, toPlan, toScreen, type View } from './draw';
import { layout, sceneOf, type Scene } from './layout';

export interface Shown {
  question: string;
  answer: Answer;
}

interface Props {
  base: Base | undefined;
  lang: Lang;
  copy: Copy;
  /** Starter questions of the base, asked in turn while nobody asks anything. */
  questions: readonly string[];
  /** Runs a demo question through the engine, with an empty memory. */
  ask: (question: string) => Answer | undefined;
  /** Last question the visitor asked. It holds the model until the conversation restarts. */
  focus: Shown | undefined;
}

const INTRO = 1800;
const HOLD = 7200;
const RISE = 1500;
const SINK = 900;
const STAGGER = 110;
const POINTER = { turn: (7 * Math.PI) / 180, lift: (5 * Math.PI) / 180 };

interface Tween {
  from: number;
  to: number;
  start: number;
  span: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const valueAt = (tw: Tween, now: number) => {
  const t = Math.min(1, Math.max(0, (now - tw.start) / tw.span));
  return tw.from + (tw.to - tw.from) * ease(t);
};

export function Maquete({ base, lang, copy, questions, ask, focus }: Props) {
  const plan = useMemo(() => (base ? layout(base) : undefined), [base]);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = useRef<Palette | null>(null);
  const view = useRef<View | null>(null);
  const [shown, setShown] = useState<Shown>();
  const [hover, setHover] = useState<string>();
  const display = focus ?? shown;
  const scene = useMemo<Scene>(() => (plan && display ? sceneOf(display.answer, plan) : { targets: new Map(), topics: [] }), [plan, display]);

  const motion = useRef({
    reduced: false,
    tilt: { from: 0, to: 0, start: 0, span: 1 } as Tween,
    introDone: false,
    /** No demo question before this time, so the first one rises after the camera settles. */
    readyAt: 0,
    turn: 0,
    lift: 0,
    aim: { turn: 0, lift: 0 },
    h: [] as Tween[],
    glow: [] as Tween[],
    step: -1,
    clock: 0,
    restart: true,
    wake: () => {},
  });

  const latest = useRef({ plan, questions, ask, focus, lang, copy, scene, hover });
  useLayoutEffect(() => {
    latest.current = { plan, questions, ask, focus, lang, copy, scene, hover };
  });

  const paint = useRef<(now: number) => boolean>(() => false);
  useLayoutEffect(() => {
    paint.current = (now: number) => {
      const el = box.current;
      const surface = canvas.current;
      const context = surface?.getContext('2d');
      const { plan: p, scene: sc, hover: hv } = latest.current;
      if (!el || !surface || !context || el.clientWidth === 0) return false;
      palette.current ??= readPalette(el);
      const { clientWidth: width, clientHeight: height } = el;
      fitCanvas(surface, context, width, height);
      if (!p) return false;
      const m = motion.current;
      const camera: Camera = { tilt: valueAt(m.tilt, now), turn: m.turn, lift: m.lift, width, height };
      const v = frame(p, camera);
      view.current = v;
      const state: Heights = { h: new Float32Array(p.columns.length), glow: new Float32Array(p.columns.length) };
      let moving = camera.tilt !== m.tilt.to || Math.abs(m.turn - m.aim.turn) > 1e-4 || Math.abs(m.lift - m.aim.lift) > 1e-4;
      p.columns.forEach((_, i) => {
        const h = m.h[i];
        const g = m.glow[i];
        state.h[i] = h ? valueAt(h, now) : REST;
        state.glow[i] = g ? valueAt(g, now) : 0;
        if ((h && now < h.start + h.span) || (g && now < g.start + g.span)) moving = true;
      });
      const nf = new Intl.NumberFormat(latest.current.lang, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
      drawModel(context, p, v, state, palette.current, { threshold: 0.6, thresholdLabel: latest.current.copy.model.threshold, format: (n) => nf.format(n) });
      const tags = new Map([...el.querySelectorAll<HTMLSpanElement>('.model-tag')].map((t) => [t.dataset.topic ?? '', t]));
      placeTags(context, p, v, state, sc.topics, hv, tags, width, palette.current);
      return moving;
    };
  });

  // Applies a scene: rising columns go up in the engine's order, the others sink together.
  useEffect(() => {
    if (!plan) return;
    const m = motion.current;
    const now = performance.now();
    plan.columns.forEach((c, i) => {
      const target = scene.targets.get(c.fact);
      const h = m.h[i];
      const g = m.glow[i];
      const fromH = h ? valueAt(h, now) : REST;
      const fromG = g ? valueAt(g, now) : 0;
      const start = target ? now + SINK * 0.4 + target.order * STAGGER : now;
      const span = m.reduced ? 0 : target ? RISE : SINK;
      m.h[i] = { from: fromH, to: target ? Math.max(REST, target.height) : REST, start: m.reduced ? now : start, span: Math.max(1, span) };
      m.glow[i] = { from: fromG, to: target?.lit ? 1 : 0, start: m.reduced ? now : start + RISE * 0.5, span: Math.max(1, span * 0.6) };
    });
    m.wake();
  }, [plan, scene]);

  // Another base: its columns start at rest.
  useEffect(() => {
    const m = motion.current;
    m.h = [];
    m.glow = [];
    m.wake();
  }, [plan]);

  // Another base or another language: the demo starts again from the first question.
  useEffect(() => {
    const m = motion.current;
    m.step = -1;
    m.restart = true;
    m.wake();
  }, [plan, questions]);

  // When the conversation restarts, the demo picks up after a short pause.
  useEffect(() => {
    const m = motion.current;
    if (!focus) m.clock = Math.max(m.clock, HOLD - 1200);
    m.wake();
  }, [focus]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const m = motion.current;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    m.reduced = motionQuery.matches;
    let onScreen = false;
    let request = 0;
    let last = 0;

    const advance = () => {
      const { plan: p, questions: qs, ask: run, focus: f } = latest.current;
      if (f || !p || qs.length === 0) return;
      m.step = (m.step + 1) % qs.length;
      const question = qs[m.step]!;
      const answer = run(question);
      if (answer) setShown({ question, answer });
    };

    const tick = (now: number) => {
      request = 0;
      const dt = last ? Math.min(100, now - last) : 0;
      last = now;
      if (!m.introDone) {
        m.tilt = m.reduced ? { from: 1, to: 1, start: now, span: 1 } : { from: 0, to: 1, start: now + 250, span: INTRO };
        m.readyAt = m.reduced ? now : now + 250 + INTRO * 0.7;
        m.introDone = true;
      }
      const { focus: f, questions: qs, plan: p } = latest.current;
      if (!f && p && qs.length > 0 && now >= m.readyAt) {
        if (!m.reduced) m.clock += dt;
        if (m.restart || (!m.reduced && m.clock >= HOLD)) {
          m.clock = 0;
          m.restart = false;
          advance();
        }
      }
      const follow = 1 - Math.exp(-dt / 260);
      m.turn += (m.aim.turn - m.turn) * follow;
      m.lift += (m.aim.lift - m.lift) * follow;
      const moving = paint.current(now);
      const demo = !m.reduced && !latest.current.focus && latest.current.questions.length > 1;
      if (onScreen && !document.hidden && (moving || demo)) {
        request = requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };

    m.wake = () => {
      if (!request && onScreen && !document.hidden) request = requestAnimationFrame(tick);
      else if (!onScreen || document.hidden) paint.current(performance.now());
    };

    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? false;
      if (onScreen) m.wake();
      else if (request) {
        cancelAnimationFrame(request);
        request = 0;
        last = 0;
      }
    });
    observer.observe(el);
    const visibility = () => {
      if (document.hidden && request) {
        cancelAnimationFrame(request);
        request = 0;
        last = 0;
      } else m.wake();
    };
    document.addEventListener('visibilitychange', visibility);
    const resize = new ResizeObserver(() => paint.current(performance.now()));
    resize.observe(el);
    const scheme = window.matchMedia('(prefers-color-scheme: dark)');
    const recolor = () => {
      palette.current = null;
      paint.current(performance.now());
    };
    scheme.addEventListener('change', recolor);
    const remotion = () => {
      m.reduced = motionQuery.matches;
      m.wake();
    };
    motionQuery.addEventListener('change', remotion);
    return () => {
      observer.disconnect();
      resize.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      scheme.removeEventListener('change', recolor);
      motionQuery.removeEventListener('change', remotion);
      if (request) cancelAnimationFrame(request);
      m.wake = () => {};
    };
  }, []);

  useLayoutEffect(() => {
    paint.current(performance.now());
  });

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    const v = view.current;
    if (!el || !v || !plan) return;
    const rect = el.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    const m = motion.current;
    if (!m.reduced) {
      m.aim = { turn: (sx / rect.width - 0.5) * 2 * POINTER.turn, lift: (sy / rect.height - 0.5) * 2 * POINTER.lift };
      m.wake();
    }
    const [x, y] = toPlan(v, sx, sy);
    const lot = plan.lots.find((l) => x >= l.x && x <= l.x + l.w && y >= l.y && y <= l.y + l.d);
    setHover(lot?.topic);
  };

  const leave = () => {
    const m = motion.current;
    m.aim = { turn: 0, lift: 0 };
    m.wake();
    setHover(undefined);
  };

  const nf = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const tagged = [...new Set([...scene.topics, ...(hover ? [hover] : [])])];
  const counts = new Map<string, number>();
  plan?.columns.forEach((c) => counts.set(c.topic, (counts.get(c.topic) ?? 0) + 1));

  return (
    <figure className="model">
      <div ref={box} className="model-box" role="img" aria-label={copy.model.label} onPointerMove={point} onPointerDown={point} onPointerLeave={leave}>
        <canvas ref={canvas} />
        {base &&
          tagged.map((id) => (
            <span
              key={id}
              className="model-tag"
              data-hover={id === hover && !scene.topics.includes(id)}
              data-topic={id}
              aria-hidden="true"
            >
              {pick(base.topics.find((t) => t.id === id)?.name, lang) || id}
              {id === hover && <small>{copy.model.facts(counts.get(id) ?? 0)}</small>}
            </span>
          ))}
      </div>
      <figcaption className="model-read" aria-live="off">
        {display && (
          <>
            <span className="model-kicker">{focus ? copy.model.yours : copy.model.example}</span>
            <q>{display.question}</q>
            <span className="model-score">
              {copy.outcomes[display.answer.outcome]}
              {!display.answer.trace.policy && display.answer.outcome !== 'social' && (
                <>
                  {' · '}
                  {copy.model.confidence} {nf.format(display.answer.confidence)} / {copy.model.threshold} {nf.format(display.answer.threshold)}
                </>
              )}
            </span>
          </>
        )}
      </figcaption>
    </figure>
  );
}

function placeTags(
  context: CanvasRenderingContext2D,
  plan: NonNullable<ReturnType<typeof layout>>,
  v: View,
  state: Heights,
  topics: string[],
  hover: string | undefined,
  tags: Map<string, HTMLSpanElement>,
  width: number,
  colors: Palette,
): void {
  for (const tag of tags.values()) tag.dataset.visible = 'false';
  const placed: { left: number; top: number; right: number; bottom: number }[] = [];
  const ids = [...new Set([...topics, ...(hover ? [hover] : [])])];
  for (const id of ids) {
    const tag = tags.get(id);
    if (!tag) continue;
    let anchor: [number, number] | undefined;
    plan.columns.forEach((c, i) => {
      if (c.topic !== id) return;
      const top = toScreen(v, c.x, c.y, columnTop(state.h[i]!));
      if (!anchor || top[1] < anchor[1]) anchor = top;
    });
    if (!topics.includes(id)) {
      const lot = plan.lots.find((l) => l.topic === id);
      if (lot) anchor = toScreen(v, lot.x + lot.w / 2, lot.y + lot.d / 2, lotTop);
    }
    if (!anchor) continue;
    const w = tag.offsetWidth;
    const h = tag.offsetHeight;
    let left = Math.min(width - w - 4, Math.max(4, anchor[0] - w / 2));
    let top = anchor[1] - 18 - h;
    for (const other of placed) {
      if (left < other.right && left + w > other.left && top < other.bottom && top + h > other.top) top = other.top - h - 4;
    }
    if (top < 2) top = Math.min(anchor[1] + 12, 2 + placed.length * (h + 4));
    left = Math.round(left);
    top = Math.round(top);
    placed.push({ left, top, right: left + w, bottom: top + h });
    tag.style.transform = `translate(${left}px, ${top}px)`;
    tag.dataset.visible = 'true';
    const stemX = Math.round(Math.min(left + w - 6, Math.max(left + 6, anchor[0]))) + 0.5;
    const stemFrom = top + h < anchor[1] ? top + h : top;
    context.beginPath();
    context.moveTo(stemX, stemFrom);
    context.lineTo(stemX, anchor[1] - 2);
    context.strokeStyle = `rgb(${colors.ink.join(' ')})`;
    context.lineWidth = 1;
    context.stroke();
  }
}

function fitCanvas(surface: HTMLCanvasElement, context: CanvasRenderingContext2D, width: number, height: number): void {
  const density = Math.min(2, window.devicePixelRatio || 1);
  const pw = Math.round(width * density);
  const ph = Math.round(height * density);
  if (surface.width !== pw || surface.height !== ph) {
    surface.width = pw;
    surface.height = ph;
  }
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
}
