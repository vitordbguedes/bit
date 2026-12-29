import { useEffect, useState } from 'react';
import report from '../../eval/report.json';
import { LANGS, type Lang } from '../engine/types';
import { MAIL, portfolio, REPO, REPO_IS_PUBLIC } from './config';
import { COPY, number, put } from './copy';
import { Cost } from './Cost';
import { Evidence } from './Evidence';
import { Inside } from './Inside';
import { firstLang, keepLang } from './prefs';
import { Product } from './Product';
import { Stamp, Symbol } from './Seal';
import { useBit } from './useBit';

const ROOT = new URL('.', window.location.href).href;
const NAMES: Record<Lang, string> = { pt: 'Português', en: 'English', es: 'Español', it: 'Italiano', fr: 'Français' };

export function App() {
  const [lang, setLang] = useState(firstLang);
  const copy = COPY[lang];
  const bit = useBit(ROOT, lang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = copy.title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', copy.description);
  }, [lang, copy]);

  return (
    <>
      <div className="opening">
        <header className="top">
          <p className="who">
            <a href={portfolio(lang)} aria-label={copy.home}>
              Vitor Guedes
            </a>
            <span>Bit</span>
          </p>
          <nav aria-label="Bit">
            <a href="#inside">{copy.nav.inside}</a>
            <a href="#cost">{copy.nav.cost}</a>
            <a href="#evidence">{copy.nav.evidence}</a>
            <a href="#sheet">{copy.nav.sheet}</a>
          </nav>
          <div className="tools">
            <select
              aria-label={copy.language}
              value={lang}
              onChange={(e) => {
                const next = e.target.value as Lang;
                keepLang(next);
                setLang(next);
              }}
            >
              {LANGS.map((l) => (
                <option key={l} value={l}>
                  {NAMES[l]}
                </option>
              ))}
            </select>
            {REPO_IS_PUBLIC && <a href={REPO}>{copy.code}</a>}
          </div>
        </header>
        <main id="top">
          <div className="claimline">
            <h1>{copy.headline}</h1>
            <div>
              <p>{copy.sub}</p>
              <p className="author">
                <Symbol size={18} /> {copy.by}
              </p>
            </div>
          </div>
          <div className="bit">
            <Product bit={bit} lang={lang} />
          </div>
        </main>
      </div>

      <section className="problem">
        <div className="wide">
          <h2>{copy.problem.title}</h2>
          <div>
            {copy.problem.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
        </div>
      </section>

      <Inside turn={bit.turns.at(-1)} base={bit.base} lang={lang} />
      <Cost lang={lang} />
      <Evidence lang={lang} />

      <section className="next">
        <div className="wide">
          <h2>{copy.next.title}</h2>
          <div>
            <p>{copy.next.body}</p>
            <a className="solid" href={`mailto:${MAIL}?subject=${encodeURIComponent(copy.next.subject)}`}>
              {copy.next.mail}
            </a>
          </div>
        </div>
      </section>

      <section className="sheet" id="sheet">
        <div className="wide">
          <div className="sheet-head">
            <h2>{copy.sheet.title}</h2>
            <Stamp />
          </div>
          <div>
            <dl>
              {copy.sheet.rows.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{put(value!, { n: number(report.questions.total, lang) })}</dd>
                </div>
              ))}
              {REPO_IS_PUBLIC && (
                <div>
                  <dt>{copy.sheet.codeRow}</dt>
                  <dd>
                    <a href={REPO}>{REPO.replace('https://', '')}</a>
                  </dd>
                </div>
              )}
            </dl>
            <p>
              {copy.sheet.selection} <a href={portfolio(lang)}>{copy.sheet.others}</a>
            </p>
          </div>
        </div>
      </section>

      <footer>
        <div className="wide">
          <a className="sign" href={portfolio(lang)} aria-label="Vitor Guedes">
            <Symbol size={24} />
            <span>Vitor Guedes</span>
          </a>
          <p>
            {copy.rights}
            <br />
            {copy.credit}
          </p>
          <p>{copy.vectors}</p>
        </div>
      </footer>
    </>
  );
}
