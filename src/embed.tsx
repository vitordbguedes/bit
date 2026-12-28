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
    document.body.append(host);
  }
  host.hidden = false;
  root ??= createRoot(host);
  root.render(
    <StrictMode>
      <App embed langHint={options.lang} origem={options.origem} onClose={() => { if (host) host.hidden = true; }} />
    </StrictMode>,
  );
}

(window as Window & { BitEmbed?: { open: typeof open } }).BitEmbed = { open };
