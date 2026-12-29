/**
 * Bit inside another site: one file, `window.BitEmbed.open({ lang })`.
 * It lives in a shadow root and a native dialog, so the host page keeps its own look, language
 * and storage, and the browser takes care of Escape, focus and what is behind.
 */
import { createRoot, type Root } from 'react-dom/client';
import { COPY } from './site/copy';
import { portfolio } from './site/config';
import { langFrom } from './site/prefs';
import { Product } from './site/Product';
import { Symbol } from './site/Seal';
import productCss from './site/styles/product.css?inline';
import embedCss from './site/styles/embed.css?inline';
import { useBit } from './site/useBit';
import type { Lang } from './engine/types';

const script = document.currentScript as HTMLScriptElement | null;
const ROOT = new URL('.', script?.src || window.location.href).href;

let root: Root | undefined;
let dialog: HTMLDialogElement | undefined;

function fonts() {
  const files = [
    ['Bit Sans', 'atkinson-next.woff2', '200 800'],
    ['Bit Text', 'literata.woff2', '200 900'],
  ] as const;
  for (const [family, file, weight] of files) {
    const face = new FontFace(family, `url("${ROOT}fonts/${file}")`, { weight, display: 'swap' });
    document.fonts.add(face);
    face.load().catch(() => undefined);
  }
}

function Panel({ lang }: { lang: Lang }) {
  const copy = COPY[lang];
  const bit = useBit(ROOT, lang);
  return (
    <div className="bit" lang={lang}>
      <header className="bar">
        <strong>Bit</strong>
        <a href={portfolio(lang)} aria-label={copy.home}>
          <Symbol size={20} />
        </a>
        <button type="button" onClick={() => dialog?.close()}>
          {copy.close}
        </button>
      </header>
      <Product bit={bit} lang={lang} single />
    </div>
  );
}

function open(options: { lang?: string; origem?: string } = {}) {
  const lang = langFrom(options.lang ?? document.documentElement.lang);
  if (!dialog) {
    fonts();
    const host = document.createElement('div');
    host.id = 'bit-embed';
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `${productCss}\n${embedCss}`;
    dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Bit');
    // A click on the backdrop lands on the dialog itself.
    dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
    shadow.append(style, dialog);
    document.body.append(host);
    root = createRoot(dialog);
  }
  root?.render(<Panel key={lang} lang={lang} />);
  if (!dialog.open) dialog.showModal();
}

(window as Window & { BitEmbed?: { open: typeof open; close: () => void } }).BitEmbed = { open, close: () => dialog?.close() };
