import type { Lang } from '../engine/types';

/** Turned on when the repository is opened to the public. Until then a link to it would be a dead end. */
export const REPO_IS_PUBLIC: boolean = false;
export const REPO = 'https://github.com/vitordbguedes/bit';

const PORTFOLIO = 'https://vitordbguedes.github.io/vitor-guedes-portfolio/';
export const portfolio = (lang: Lang): string => (lang === 'pt' ? PORTFOLIO : `${PORTFOLIO}${lang}/`);
export const MAIL = 'vitordbguedes@gmail.com';
