import type { Can } from './cans';
import type { Ctx } from './pixels';
import { CANS } from './cans';
import { clamp, clearTextCache, ellipse, makeCanvas, rect, sprite, TAU, text, textSprite } from './pixels';

const { asin, cos, round } = Math;

export interface CanSprite {
  small: HTMLCanvasElement;
  label: HTMLCanvasElement;
}

const ICON_COLORS: Record<string, string> = {
  k: '#0d0e1f',
  K: '#0d0e1f',
  w: '#ffffff',
  r: '#d8402c',
  y: '#ffcb3d',
  g: '#2f8a4c',
  l: '#6cc060',
  b: '#3f7ec0',
  o: '#f0a860',
  n: '#6a2430',
  s: '#dfe9ec',
  c: '#fff4d0',
};
/* 작은 캔 15x24 */
function bakeSmall(o: Can) {
  const [c, g] = makeCanvas(15, 24);
  const [a, , z] = o.colors;
  rect(g, 2, 0, 11, 1, '#dfe9ec');
  rect(g, 1, 1, 13, 2, '#a8b8c4');
  rect(g, 3, 1, 9, 1, '#74869a');
  rect(g, 0, 3, 15, 18, a);
  rect(g, 0, 3, 15, 1, z);
  rect(g, 0, 20, 15, 1, z);
  rect(g, 1, 21, 13, 1, '#a8b8c4');
  rect(g, 2, 22, 11, 1, '#74869a');
  rect(g, 3, 23, 9, 1, '#4a5064');
  g.drawImage(sprite(o.icon, ICON_COLORS), 2, 6);
  g.fillStyle = 'rgba(13,14,31,.42)';
  g.fillRect(13, 3, 2, 18);
  g.fillRect(0, 3, 1, 18);
  g.fillStyle = 'rgba(13,14,31,.18)';
  g.fillRect(12, 3, 1, 18);
  g.fillStyle = 'rgba(255,255,255,.6)';
  g.fillRect(2, 4, 1, 16);
  return c;
}
/* 큰 캔: 라벨을 원통에 감는다 */
const CR = 46;
const TW = round(CR * TAU);
const TH = 150;
function bakeLabel(o: Can) {
  const [c, g] = makeCanvas(TW, TH);
  const [a, b, d] = o.colors;
  rect(g, 0, 0, TW, TH, a);
  const f = TW / 4;
  const k = TW * 0.75;
  if (o.id < 14) {
    rect(g, 0, 0, TW, 4, b);
    rect(g, 0, TH - 6, TW, 6, b);
    rect(g, 0, TH - 9, TW, 3, d);
  }
  g.save();
  g.translate(f, 50);
  g.scale(0.37, 0.37);
  o.art(g);
  g.restore();
  o.label.forEach((s, i) => s && text(g, s, f, 102 + i * 17, 11, b, 0.5, true));
  let y = 12;
  const bk = (h: string, s: string) => {
    text(g, h, k, y, 11, b, 0.5, true);
    y += 16;
    let l = '';
    for (const w of s.match(/\d+%?[、。]?|「|[^「][、。」？]*/g) ?? []) {
      if (l && textSprite(l + w, 9, b).width > 62) {
        text(g, l, k, y, 9, b, 0.5);
        y += 12;
        l = w;
      }
      else {
        l += w;
      }
    }
    text(g, l, k, y, 9, b, 0.5);
    y += 14;
  };
  bk('原材料', o.ingredients);
  bk('ご注意', o.caution);
  if (y < 126)
    rect(g, k - 22, 118, 44, 18, '#fff');
  if (y < 126) {
    for (let i = 0, x = k - 19; x < k + 18; i++) {
      const w = 1 + ((i * 7 + o.id * 3) % 2);
      rect(g, x, 120, w, 14, '#0d0e1f');
      x += w + 1 + (i % 3 === 0 ? 1 : 0);
    }
  }
  return c;
}
export function drawBigCan(g: Ctx, x: number, y: number, label: HTMLCanvasElement, rot: number, opened: boolean) {
  const r = CR;
  const h = TH;
  const e = 8;
  const t = y - h / 2;
  const b = y + h / 2;
  const m = g.createLinearGradient(x - r, 0, x + r, 0);
  const metal: [string, number][] = [
    ['#4a5064', 0],
    ['#ffffff', 0.26],
    ['#a8b8c4', 0.5],
    ['#dfe9ec', 0.72],
    ['#353a62', 1],
  ];
  metal.forEach((a) => m.addColorStop(a[1], a[0]));
  for (let j = 0; j < 8; j++) {
    g.fillStyle = m;
    const w = round(r - 1 - j * 0.9);
    g.fillRect(x - w, b + j, w * 2, 1);
  }
  ellipse(g, x, b + 7, 38, 6, '#4a5064', b + 7);
  g.save();
  for (let i = -r; i < r; i++) {
    const an = asin(clamp((i + 0.5) / r, -1, 1));
    const u = ((round(TW / 4 + ((an + rot) / TAU) * TW) % TW) + TW) % TW;
    const k = round(cos(an) * e);
    g.drawImage(label, u, 0, 1, h, x + i, round(t) + k, 1, h);
  }
  g.restore();
  const sh = g.createLinearGradient(x - r, 0, x + r, 0);
  const shade: [string, number][] = [
    ['rgba(13,14,31,.7)', 0],
    ['rgba(13,14,31,0)', 0.16],
    ['rgba(255,255,255,.42)', 0.24],
    ['rgba(255,255,255,.1)', 0.33],
    ['rgba(13,14,31,0)', 0.55],
    ['rgba(13,14,31,.72)', 1],
  ];
  shade.forEach((a) => sh.addColorStop(a[1], a[0]));
  g.fillStyle = sh;
  for (let i = -r; i < r; i++) {
    const k = round(cos(asin((i + 0.5) / r)) * e);
    g.fillRect(x + i, round(t) + k, 1, h);
  }
  const n = round(t) - 10;
  for (let j = 0; j <= 10; j++) {
    const w = round(38 + (j / 10) * 8);
    g.fillStyle = m;
    g.fillRect(x - w, n + j, w * 2, 1);
  }
  for (let i = -r; i < r; i++) {
    const k = round(cos(asin((i + 0.5) / r)) * e);
    g.fillRect(x + i, round(t), 1, k);
  }
  ellipse(g, x, n, 38, 7, '#dfe9ec');
  ellipse(g, x, n + 1, 35, 5, '#74869a');
  ellipse(g, x, n + 2, 32, 4, '#a8b8c4');
  if (opened)
    ellipse(g, x, n + 4, 11, 2, '#0a0a16');
  rect(g, x - 6, n - (opened ? 4 : 0), 12, 2, '#4a5064');
  rect(g, x - 6, n - (opened ? 4 : 0), 12, 1, '#dfe9ec');
}

/** 글꼴이 늦게 도착하면 다시 불러 캔 글자를 새로 그린다 */
export function bakeCans(): CanSprite[] {
  clearTextCache();
  return CANS.map((can) => ({ small: bakeSmall(can), label: bakeLabel(can) }));
}
