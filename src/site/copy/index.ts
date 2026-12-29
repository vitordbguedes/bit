import type { Lang } from '../../engine/types';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pt, type Copy } from './pt';

export const COPY: Record<Lang, Copy> = { pt, en, es, it, fr };
export type { Copy };

export const put = (template: string, values: Record<string, string | number>): string => template.replace(/\{(\w+)\}/g, (all, key: string) => String(values[key] ?? all));

/** No decimals when the number is whole: 83,5% and 90%. */
export const percent = (value: number, lang: Lang, digits = 1): string => new Intl.NumberFormat(lang, { style: 'percent', maximumFractionDigits: digits }).format(value);
export const number = (value: number, lang: Lang): string => new Intl.NumberFormat(lang, { maximumFractionDigits: 0 }).format(value);
