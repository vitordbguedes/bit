/** Loads bases and word tables from disk, for the scripts and the tests. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseTable, type VectorTable } from '../src/engine/vectors';
import { LANGS, type Base, type Lang } from '../src/engine/types';

const PUBLIC = join(import.meta.dirname, '..', 'public');

export const loadBase = (id: string) => JSON.parse(readFileSync(join(PUBLIC, 'bases', `${id}.json`), 'utf8')) as Base;
export const BASE_IDS = ['vitor', 'tamarim', 'casa-murici', 'aroeira'] as const;

export function loadTable(lang: Lang): VectorTable {
  const { dims } = JSON.parse(readFileSync(join(PUBLIC, 'vectors', 'meta.json'), 'utf8')) as { dims: number };
  const bin = readFileSync(join(PUBLIC, 'vectors', `${lang}.bin`));
  return parseTable(readFileSync(join(PUBLIC, 'vectors', `${lang}.txt`), 'utf8'), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer, dims);
}

export const loadTables = (langs: readonly Lang[] = LANGS) => Object.fromEntries(langs.map((l) => [l, loadTable(l)])) as Partial<Record<Lang, VectorTable>>;
