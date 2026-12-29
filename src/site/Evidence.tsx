import report from '../../eval/report.json';
import type { Lang } from '../engine/types';
import { COPY, number, percent, put } from './copy';

const METHODS = ['keywords', 'bm25', 'noVectors', 'full'] as const;

export function Evidence({ lang }: { lang: Lang }) {
  const copy = COPY[lang].evidence;
  const limits = COPY[lang].limits;
  const q = report.questions;
  const most = Math.max(...METHODS.map((m) => report.methods[m].risk));
  const p = report.pasted;
  return (
    <>
      <section className="evidence" id="evidence">
        <div className="wide">
          <header>
            <h2>{copy.title}</h2>
            <p className="lead">{put(copy.lead, { n: number(q.total, lang), d: number(q.dev, lang), t: number(q.test, lang) })}</p>
          </header>
          <dl className="numbers">
            {(['accuracy', 'answered', 'risk'] as const).map((k) => (
              <div key={k}>
                <dt>{copy.facts[k]}</dt>
                <dd>{percent(report.test[k], lang)}</dd>
                <dd className="fine">{put(copy.ci, { a: percent(report.test.ci[k][0]!, lang), b: percent(report.test.ci[k][1]!, lang) })}</dd>
              </div>
            ))}
          </dl>
          <div className="compare">
            <figure>
              <figcaption>
                {copy.compare}
                <small>{put(copy.compareNote, { n: q.singles })}</small>
              </figcaption>
              <dl className="bars">
                {METHODS.map((m) => (
                  <div key={m} data-best={m === 'full' || undefined}>
                    <dt>{copy.methods[m]}</dt>
                    <dd>
                      <span className="bar" style={{ width: `${(report.methods[m].risk / most) * 100}%` }} />
                      <span>{number(report.methods[m].risk * 100, lang)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <details>
                <summary>{copy.asTable}</summary>
                <div className="scroll" tabIndex={0} role="region" aria-label={copy.compare}>
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{copy.table.method}</th>
                        <th scope="col">{copy.table.risk}</th>
                        <th scope="col">{copy.table.answered}</th>
                        <th scope="col">{copy.table.accuracy}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {METHODS.map((m) => (
                        <tr key={m}>
                          <th scope="row">{copy.methods[m]}</th>
                          <td>{percent(report.methods[m].risk, lang)}</td>
                          <td>{percent(report.methods[m].answered, lang)}</td>
                          <td>{percent(report.methods[m].accuracy, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </figure>
            <div className="pasted">
              <h3>{copy.pasted.title}</h3>
              <p>{put(copy.pasted.body, { n: p.n, u: p.n - p.answerable, i: p.invented, a: p.answerable, r: p.right, s: p.near, m: p.answerable - p.right - p.near })}</p>
              <p>
                {copy.files} <a href="./eval/questions.json">{copy.questions}</a>, <a href="./eval/report.json">{copy.report}</a>.
              </p>
            </div>
          </div>
        </div>
      </section>
      <section className="limits">
        <div className="wide">
          <h2>{limits.title}</h2>
          <dl>
            {limits.items.map(([title, body]) => (
              <div key={title}>
                <dt>{title}</dt>
                <dd>{put(body!, { p: percent(report.byCategory.paraphrase.accuracy, lang, 0), n: percent(report.byCategory['near-miss'].invention, lang, 0) })}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </>
  );
}
