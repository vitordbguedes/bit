import type { Copy } from './copy';

export const AUTHOR = {
  name: 'Vitor Guedes',
  portfolio: 'https://vitordbguedes.github.io/vitor-guedes-portfolio/',
  linkedin: 'https://www.linkedin.com/in/vitormbguedes',
};

export function SigMark({ full = false }: { full?: boolean }) {
  return (
    <span className="sig-mark" aria-label={full ? AUTHOR.name : 'Vitor'}>
      <i>V</i>itor{full && ' Guedes'}
      <sup aria-hidden="true">✦</sup>
    </span>
  );
}

export function ByLine({ copy }: { copy: Copy }) {
  return (
    <a className="byline" href={AUTHOR.portfolio} target="_blank" rel="noopener">
      {copy.by} <SigMark />
    </a>
  );
}

export function SigFooter({ copy }: { copy: Copy }) {
  return (
    <footer className="sig-foot">
      <a className="sig-foot-mark" href={AUTHOR.portfolio} target="_blank" rel="noopener">
        <SigMark full />
      </a>
      <p className="sig-foot-copy">{copy.copyright}</p>
      <p className="sig-foot-links">
        <a href={AUTHOR.portfolio} target="_blank" rel="noopener">
          {copy.portfolio} ↗
        </a>
        <a href={AUTHOR.linkedin} target="_blank" rel="noopener">
          LinkedIn ↗
        </a>
      </p>
      <p className="sig-foot-note">{copy.credit}</p>
    </footer>
  );
}
