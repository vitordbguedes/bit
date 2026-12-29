import { LANGS, type Lang } from '../engine/types';

/** Shared with the portfolio, which lives on the same origin. */
const KEY = 'vg-lang';
const known = (raw: string | null | undefined): Lang | undefined => LANGS.find((l) => l === raw?.slice(0, 2).toLowerCase());

/** Browsers can block storage (private windows, strict settings). The site must open anyway. */
function stored(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function firstLang(): Lang {
  return known(new URLSearchParams(window.location.search).get('lang')) ?? known(stored()) ?? 'pt';
}

export const langFrom = (raw: string | undefined): Lang => known(raw) ?? 'pt';

export function keepLang(lang: Lang): void {
  try {
    window.localStorage.setItem(KEY, lang);
  } catch {
    // Nothing to do: the choice lasts until the page closes.
  }
  const url = new URL(window.location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.set('lang', lang);
    window.history.replaceState(null, '', url);
  }
}
