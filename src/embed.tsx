import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { App } from './site/App';
import './site/styles.css';

const script = document.currentScript as HTMLScriptElement | null;
const base = script?.src ? new URL('.', script.src).href : new URL('.', window.location.href).href;
(window as Window & { __BIT_BASE__?: string }).__BIT_BASE__ = base;

let root: Root | undefined;
let host: HTMLDivElement | undefined;

function open(options: { lang?: string; origem?: string } = {}) {
  if (!host) {
    host = document.createElement('div');
    host.id = 'bit-embed-root';
    // Bit's stylesheet styles html and body, so it stays inside a shadow root and the host page keeps its look.
    const shadow = host.attachShadow({ mode: 'open' });
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('bit.css', base).href;
    const mount = document.createElement('div');
    shadow.append(link, mount);
    document.body.append(host);
    root = createRoot(mount);
  }
  host.hidden = false;
  root?.render(
    <StrictMode>
      <App embed langHint={options.lang} origem={options.origem} onClose={() => { if (host) host.hidden = true; }} />
    </StrictMode>,
  );
}

(window as Window & { BitEmbed?: { open: typeof open } }).BitEmbed = { open };
