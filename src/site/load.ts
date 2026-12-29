import { parseTable, type VectorTable } from '../engine/vectors';
import type { Base, Lang } from '../engine/types';

export interface BaseCard {
  id: string;
  kind: Base['kind'];
  name: Base['name'];
  about?: Base['about'];
  langs: Lang[];
  facts: number;
  version: string;
}

const cache = new Map<string, Promise<unknown>>();

/** One request per file. A failed one is forgotten, so that trying again really tries again. */
function once<T>(url: string, load: () => Promise<T>): Promise<T> {
  let hit = cache.get(url) as Promise<T> | undefined;
  if (!hit) {
    hit = load();
    hit.catch(() => cache.delete(url));
    cache.set(url, hit);
  }
  return hit;
}

async function get(url: string): Promise<Response> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res;
}

export const loadCards = (root: string): Promise<BaseCard[]> => once(`${root}bases/index.json`, async () => (await get(`${root}bases/index.json`)).json() as Promise<BaseCard[]>);
export const loadBase = (root: string, id: string): Promise<Base> => once(`${root}bases/${id}.json`, async () => (await get(`${root}bases/${id}.json`)).json() as Promise<Base>);

/** About 1.3 MB per language, so only the ones the conversation needs are fetched. */
export const loadTable = (root: string, lang: Lang): Promise<VectorTable> =>
  once(`${root}vectors/${lang}`, async () => {
    const [meta, words, data] = await Promise.all([
      once(`${root}vectors/meta.json`, async () => (await get(`${root}vectors/meta.json`)).json() as Promise<{ dims: number }>),
      get(`${root}vectors/${lang}.txt`).then((r) => r.text()),
      get(`${root}vectors/${lang}.bin`).then((r) => r.arrayBuffer()),
    ]);
    return parseTable(words, data, meta.dims);
  });
