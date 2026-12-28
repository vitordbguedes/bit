import { parseTable, type VectorTable } from '../engine/vectors';
import { LANGS, type Base, type Lang } from '../engine/types';
import { assetUrl } from './assets';

export interface BaseCard {
  id: string;
  kind: Base['kind'];
  name: Base['name'];
  about?: Base['about'];
  langs: Lang[];
  facts: number;
  version: string;
}

export async function loadIndex(base: string): Promise<BaseCard[]> {
  const res = await fetch(assetUrl(base, 'bases/index.json'));
  if (!res.ok) throw new Error('bases');
  return (await res.json()) as BaseCard[];
}

export async function loadBase(base: string, id: string): Promise<Base> {
  const res = await fetch(assetUrl(base, `bases/${id}.json`));
  if (!res.ok) throw new Error(id);
  return (await res.json()) as Base;
}

export async function loadTables(base: string, langs: readonly Lang[] = LANGS): Promise<Partial<Record<Lang, VectorTable>>> {
  const meta = (await fetch(assetUrl(base, 'vectors/meta.json')).then((r) => r.json())) as { dims: number };
  const entries = await Promise.all(
    langs.map(async (lang) => {
      const [list, data] = await Promise.all([
        fetch(assetUrl(base, `vectors/${lang}.txt`)).then((r) => r.text()),
        fetch(assetUrl(base, `vectors/${lang}.bin`)).then((r) => r.arrayBuffer()),
      ]);
      return [lang, parseTable(list, data, meta.dims)] as const;
    }),
  );
  return Object.fromEntries(entries);
}
