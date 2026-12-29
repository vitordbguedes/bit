import * as THREE from 'three';

export const INK = '#15160f';
export const MARK = '#ffe433';
const PAPER = '#f7f7f2';
const SANS = '"Bit Sans", system-ui, sans-serif';
const SERIF = '"Bit Text", Georgia, serif';

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** The same grain every time: a scene that explains a fixed calculation should not look different on each visit. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Grey noise with a direction: 1 gives grain, longer strokes give brushed metal. */
export function grain(size: number, stroke: number, low: number, high: number, seed = 7): THREE.CanvasTexture {
  const [c, g] = canvas(size, size);
  const next = random(seed);
  g.fillStyle = `rgb(${high},${high},${high})`;
  g.fillRect(0, 0, size, size);
  const dots = stroke > 1 ? size * 14 : size * size * 0.55;
  for (let i = 0; i < dots; i++) {
    const v = Math.round(low + next() * (high - low));
    g.fillStyle = `rgba(${v},${v},${v},${stroke > 1 ? 0.35 : 0.8})`;
    g.fillRect(next() * size - stroke / 2, next() * size, stroke > 1 ? stroke * (0.4 + next()) : 1.4, stroke > 1 ? 1 : 1.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const picture = (c: HTMLCanvasElement): THREE.CanvasTexture => {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

function fibres(g: CanvasRenderingContext2D, w: number, h: number, seed: number) {
  const next = random(seed);
  for (let i = 0; i < (w * h) / 420; i++) {
    g.strokeStyle = `rgba(60,58,40,${0.03 + next() * 0.05})`;
    g.beginPath();
    const x = next() * w;
    const y = next() * h;
    g.moveTo(x, y);
    g.lineTo(x + (next() - 0.5) * 22, y + (next() - 0.5) * 8);
    g.stroke();
  }
}

export function wrap(g: CanvasRenderingContext2D, text: string, width: number, most = Infinity): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (g.measureText(longer).width > width && line) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  if (line) lines.push(line);
  if (lines.length <= most) return lines;
  return [...lines.slice(0, most - 1), `${lines[most - 1]!.replace(/[\s,.;]*\S*$/, '')}…`];
}

/** A word cut into a slab. Its width in the texture follows the word. */
export function wordFace(word: string, heavy: boolean): { map: THREE.CanvasTexture; ratio: number } {
  const [, probe] = canvas(8, 8);
  probe.font = `700 120px ${SANS}`;
  const w = Math.ceil(probe.measureText(word).width) + 90;
  const [c, g] = canvas(w, 200);
  g.fillStyle = heavy ? MARK : '#2b2c24';
  g.fillRect(0, 0, w, 200);
  fibres(g, w, 200, word.length + 3);
  g.font = `700 120px ${SANS}`;
  g.fillStyle = heavy ? INK : '#b9baab';
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillText(word, w / 2, 106);
  return { map: picture(c), ratio: w / 200 };
}

export function cardFace(text: string, score: string, best: boolean, seed: number): THREE.CanvasTexture {
  const [c, g] = canvas(768, 500);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, 768, 500);
  fibres(g, 768, 500, seed + 11);
  if (best) {
    g.fillStyle = MARK;
    g.fillRect(0, 0, 768, 92);
  }
  g.fillStyle = INK;
  g.font = `700 56px ${SANS}`;
  g.textBaseline = 'middle';
  g.fillText(score, 40, 50);
  g.fillStyle = 'rgba(21,22,15,.25)';
  g.fillRect(0, 92, 768, 3);
  g.fillStyle = INK;
  g.font = `400 40px ${SERIF}`;
  g.textBaseline = 'alphabetic';
  wrap(g, text, 688, 6).forEach((l, i) => g.fillText(l, 40, 158 + i * 56));
  return picture(c);
}

export function blankCard(): THREE.CanvasTexture {
  const [c, g] = canvas(384, 250);
  g.fillStyle = '#e4e4da';
  g.fillRect(0, 0, 384, 250);
  fibres(g, 384, 250, 5);
  g.fillStyle = 'rgba(21,22,15,.22)';
  for (let i = 0; i < 6; i++) g.fillRect(24, 60 + i * 30, i === 5 ? 180 : 330, 6);
  return picture(c);
}

export interface Strip {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The source page. Returns where each cited line is, so that the marker can run over it. */
export function sheetFace(title: string, passages: { text: string; cited: boolean }[]): { map: THREE.CanvasTexture; strips: Strip[] } {
  const W = 1024;
  const H = 1360;
  const [c, g] = canvas(W, H);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, W, H);
  fibres(g, W, H, 23);
  g.fillStyle = INK;
  g.font = `700 58px ${SANS}`;
  let y = 128;
  for (const l of wrap(g, title, W - 160, 2)) {
    g.fillText(l, 80, y);
    y += 68;
  }
  y += 34;
  const strips: Strip[] = [];
  g.font = `400 42px ${SERIF}`;
  for (const p of passages) {
    for (const l of wrap(g, p.text, W - 160, 6)) {
      if (y > H - 80) return { map: picture(c), strips };
      g.fillStyle = p.cited ? INK : 'rgba(21,22,15,.62)';
      if (p.cited) strips.push({ x: 72 / W, y: (y - 42) / H, w: (g.measureText(l).width + 16) / W, h: 56 / H });
      g.fillText(l, 80, y);
      y += 62;
    }
    y += 36;
  }
  return { map: picture(c), strips };
}

export function label(text: string, colour: string): { map: THREE.CanvasTexture; ratio: number } {
  const [, probe] = canvas(8, 8);
  probe.font = `700 96px ${SANS}`;
  const w = Math.ceil(probe.measureText(text).width) + 20;
  const [c, g] = canvas(w, 120);
  g.font = `700 96px ${SANS}`;
  g.fillStyle = colour;
  g.textBaseline = 'middle';
  g.fillText(text, 10, 64);
  return { map: picture(c), ratio: w / 120 };
}

export function stripes(): THREE.CanvasTexture {
  const [c, g] = canvas(512, 64);
  g.fillStyle = MARK;
  g.fillRect(0, 0, 512, 64);
  g.fillStyle = INK;
  for (let x = -64; x < 512; x += 128) {
    g.beginPath();
    g.moveTo(x, 64);
    g.lineTo(x + 64, 0);
    g.lineTo(x + 128, 0);
    g.lineTo(x + 64, 64);
    g.fill();
  }
  return picture(c);
}
