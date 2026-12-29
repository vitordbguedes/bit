import { useId, useMemo, useState, type PointerEvent } from 'react';
import report from '../../eval/report.json';
import type { Lang } from '../engine/types';
import { COPY, number, percent, put } from './copy';

const COIN: Record<Lang, string> = { pt: 'BRL', en: 'USD', es: 'EUR', it: 'EUR', fr: 'EUR' };
const START = { volume: 10000, wrong: 40, human: 8 };

export interface Prices {
  volume: number;
  wrong: number;
  human: number;
}

/**
 * Monthly cost of answering only above each threshold (Chow's rule): what is answered can be
 * wrong and cost money, what is not answered goes to a person and costs a handled case.
 */
export function costs(curve: { threshold: number; coverage: number; risk: number }[], { volume, wrong, human }: Prices) {
  return curve.map((c) => ({ threshold: c.threshold, answered: volume * c.coverage, mistakes: volume * c.coverage * c.risk, cost: volume * (c.coverage * c.risk * wrong + (1 - c.coverage) * human) }));
}

const W = 640;
const H = 300;
const PAD = { l: 12, r: 12, t: 34, b: 34 };

export function Cost({ lang }: { lang: Lang }) {
  const copy = COPY[lang].cost;
  const [prices, setPrices] = useState<Prices>(START);
  const [over, setOver] = useState<number>();
  const id = useId();
  const money = useMemo(() => new Intl.NumberFormat(lang, { style: 'currency', currency: COIN[lang], maximumFractionDigits: 0 }), [lang]);
  const points = costs(report.curve, prices);
  const best = points.reduce((a, b) => (b.cost < a.cost ? b : a));
  const top = Math.max(...points.map((p) => p.cost)) * 1.04;
  const low = Math.min(...points.map((p) => p.cost)) * 0.7;
  const x = (t: number) => PAD.l + t * (W - PAD.l - PAD.r);
  const y = (c: number) => H - PAD.b - ((c - low) / (top - low || 1)) * (H - PAD.t - PAD.b);
  const hover = over === undefined ? undefined : points[over];
  const now = points.find((p) => Math.abs(p.threshold - report.threshold) < 0.001)!;
  const always = points[0]!;
  const people = prices.volume * prices.human;
  const rows = [
    { name: copy.options.human, cost: people, best: false },
    { name: copy.options.always, cost: always.cost, best: false },
    { name: copy.options.best, cost: best.cost, best: true },
  ];
  const most = Math.max(...rows.map((r) => r.cost), 1);
  const find = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const t = (((e.clientX - box.left) / box.width) * W - PAD.l) / (W - PAD.l - PAD.r);
    setOver(Math.min(points.length - 1, Math.max(0, Math.round(t * (points.length - 1)))));
  };
  const fields = [
    { key: 'volume', label: copy.volume, min: 500, max: 100000, step: 500, show: number(prices.volume, lang) },
    { key: 'wrong', label: copy.wrong, min: 1, max: 300, step: 1, show: money.format(prices.wrong) },
    { key: 'human', label: copy.human, min: 1, max: 60, step: 1, show: money.format(prices.human) },
  ] as const;

  return (
    <section className="cost" id="cost">
      <div className="wide">
        <header>
          <h2>{copy.title}</h2>
          <p className="lead">{copy.lead}</p>
        </header>
        <div className="desk">
          <form className="levers" onSubmit={(e) => e.preventDefault()}>
            {fields.map((f) => (
              <div key={f.key}>
                <label htmlFor={`${id}${f.key}`}>{f.label}</label>
                <output htmlFor={`${id}${f.key}`}>{f.show}</output>
                <input id={`${id}${f.key}`} type="range" min={f.min} max={f.max} step={f.step} value={prices[f.key]} aria-valuetext={f.show} onChange={(e) => setPrices({ ...prices, [f.key]: Number(e.target.value) })} />
              </div>
            ))}
            <p className="fine">{put(copy.label, { n: report.questions.singles })}</p>
          </form>
          <div className="outcome">
            <p className="best">{put(copy.best, { t: percent(best.threshold, lang, 0) })}</p>
            <p>{put(copy.result, { a: number(best.answered, lang), w: number(best.mistakes, lang), h: number(prices.volume - best.answered, lang) })}</p>
            <figure>
              <figcaption>{copy.chart}</figcaption>
              <div className="plot">
                <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${copy.chart}. ${put(copy.tip, { t: percent(best.threshold, lang, 0), c: money.format(best.cost) })}`} onPointerMove={find} onPointerLeave={() => setOver(undefined)}>
                  <line className="axis" x1={PAD.l} x2={W - PAD.r} y1={H - PAD.b} y2={H - PAD.b} />
                  {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                    <text key={t} x={x(t)} y={H - 10} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'}>
                      {percent(t, lang, 0)}
                    </text>
                  ))}
                  <line className="now" x1={x(now.threshold)} x2={x(now.threshold)} y1={PAD.t - 12} y2={H - PAD.b} />
                  <text x={x(now.threshold)} y={PAD.t - 18} textAnchor="middle">
                    {copy.current}: {percent(now.threshold, lang, 0)}
                  </text>
                  <path className="curve" d={points.map((p, i) => `${i ? 'L' : 'M'}${x(p.threshold).toFixed(1)} ${y(p.cost).toFixed(1)}`).join('')} />
                  <circle className="dot" cx={x(best.threshold)} cy={y(best.cost)} r="7" />
                  <text className="value" x={x(0) + 2} y={y(always.cost) - 12}>
                    {money.format(always.cost)}
                  </text>
                  <text className="value" x={x(best.threshold)} y={y(best.cost) + (y(best.cost) > H - PAD.b - 34 ? -16 : 28)} textAnchor={best.threshold > 0.85 ? 'end' : best.threshold < 0.15 ? 'start' : 'middle'}>
                    {best === always ? '' : money.format(best.cost)}
                  </text>
                  {hover && (
                    <>
                      <line className="cross" x1={x(hover.threshold)} x2={x(hover.threshold)} y1={PAD.t} y2={H - PAD.b} />
                      <circle className="here" cx={x(hover.threshold)} cy={y(hover.cost)} r="5" />
                    </>
                  )}
                </svg>
                {hover && (
                  <p className="tip" style={{ left: `${(x(hover.threshold) / W) * 100}%`, top: `${(y(hover.cost) / H) * 100}%` }} data-side={hover.threshold > 0.6 ? 'left' : undefined}>
                    {put(copy.tip, { t: percent(hover.threshold, lang, 1), c: money.format(hover.cost) })}
                  </p>
                )}
              </div>
              <p className="axis-name">{copy.axis}</p>
            </figure>
            <dl className="bars">
              {rows.map((r) => (
                <div key={r.name} data-best={r.best || undefined}>
                  <dt>{r.name}</dt>
                  <dd>
                    <span className="bar" style={{ width: `${(r.cost / most) * 100}%` }} />
                    <span>
                      {money.format(r.cost)} {copy.perMonth}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </section>
  );
}
