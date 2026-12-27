/**
 * Word vectors reduced from ConceptNet Numberbatch 19.08 (see semantic/README.md).
 * One table per language, all in the same space, so a question in English can match
 * a passage in Portuguese.
 */
export interface VectorTable {
  dims: number;
  words: string[];
  rows: Uint32Array;
  /** Zipf frequency times ten: 70 is "de", 30 is a word most people see once a month. */
  zipf: Uint8Array;
  data: Int8Array;
  norms: Float32Array;
}

export interface WordEntry {
  row: number;
  zipf: number;
}

/** `list` has one word per line: word, row and frequency separated by tabs, sorted by word. */
export function parseTable(list: string, data: ArrayBuffer, dims: number): VectorTable {
  const lines = list.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  const words = new Array<string>(lines.length);
  const rows = new Uint32Array(lines.length);
  const zipf = new Uint8Array(lines.length);
  let row = 0;
  lines.forEach((line, i) => {
    const [w = '', r = '', z = ''] = line.split('\t');
    words[i] = w;
    // Rows are written as differences from the previous line: they compress much better.
    row += Number(r);
    rows[i] = row;
    zipf[i] = Number(z);
  });
  const int8 = new Int8Array(data);
  const count = int8.length / dims;
  const norms = new Float32Array(count);
  for (let r = 0; r < count; r++) {
    let sum = 0;
    for (let d = r * dims; d < (r + 1) * dims; d++) sum += int8[d]! * int8[d]!;
    norms[r] = Math.sqrt(sum) || 1;
  }
  return { dims, words, rows, zipf, data: int8, norms };
}

const commonPrefix = (a: string, b: string) => {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
};

/**
 * Finds a word, or the closest one that shares most of its beginning
 * ("estudou" is not in the list, "estudo" is).
 */
export function findWord(t: VectorTable, word: string, approximate = true): (WordEntry & { exact: boolean }) | undefined {
  let lo = 0;
  let hi = t.words.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t.words[mid]! < word) lo = mid + 1;
    else hi = mid;
  }
  if (t.words[lo] === word) return { row: t.rows[lo]!, zipf: t.zipf[lo]! / 10, exact: true };
  if (!approximate || word.length < 5 || /\d/.test(word)) return undefined;
  let best = -1;
  let bestPrefix = 0;
  for (let i = Math.max(0, lo - 6); i < Math.min(t.words.length, lo + 6); i++) {
    const w = t.words[i]!;
    const p = commonPrefix(w, word);
    if (p > bestPrefix || (p === bestPrefix && best >= 0 && w.length < t.words[best]!.length)) {
      best = i;
      bestPrefix = p;
    }
  }
  const need = Math.max(4, Math.ceil(word.length * 0.6));
  if (best < 0 || bestPrefix < need || t.words[best]!.length - bestPrefix > 3 || word.length - bestPrefix > 4) return undefined;
  return { row: t.rows[best]!, zipf: Math.min(t.zipf[best]! / 10, 3.5), exact: false };
}

export interface Vec {
  table: VectorTable;
  row: number;
}

export function cosine(a: Vec, b: Vec): number {
  const n = a.table.dims;
  const da = a.table.data;
  const db = b.table.data;
  let i = a.row * n;
  let j = b.row * n;
  let sum = 0;
  for (const end = i + n; i < end; i++, j++) sum += da[i]! * db[j]!;
  return sum / (a.table.norms[a.row]! * b.table.norms[b.row]!);
}

/** Adds the direction of a word to `into`, scaled by `weight`. */
export function addVec(into: Float32Array, v: Vec, weight: number): void {
  const n = v.table.dims;
  const k = weight / v.table.norms[v.row]!;
  for (let d = 0, i = v.row * n; d < n; d++, i++) into[d]! += v.table.data[i]! * k;
}

/** Scales to length 1, after removing what every sentence of the base has in common. */
export function unit(v: Float32Array, center?: Float32Array): Float32Array {
  const length = (x: Float32Array) => Math.hypot(...x) || 1;
  const n = length(v);
  const out = v.map((x, d) => x / n - (center?.[d] ?? 0));
  const m = length(out);
  return out.map((x) => x / m);
}

export function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}
