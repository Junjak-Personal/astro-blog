import type { Alley } from './alley';
import type { Ctx } from './pixels';
import type { MachineState, Motion } from './types';
import { ellipse, rect, text } from './pixels';

/* 화면 아래의 동전 접시와 도감 */
const { round } = Math;

export function drawTray(g: Ctx, t: number, st: MachineState, motion: Motion, drawCoin: Alley['drawCoin']) {
  g.clearRect(0, 0, 68, 40);
  const r = (x: number, y: number, w: number, h: number, c: string) => rect(g, x, y, w, h, c);
  r(2, 13, 64, 26, '#0d0e1f');
  r(1, 14, 66, 24, '#0d0e1f');
  r(2, 14, 64, 24, '#7e5238');
  r(2, 14, 64, 1, '#f0a860');
  r(2, 15, 1, 22, '#cf9860');
  r(65, 15, 1, 22, '#5a3a2c');
  r(2, 37, 64, 1, '#3a2420');
  for (let i = 0; i < 7; i++) r(5 + i * 9, 36, 5, 1, '#a87048');
  r(4, 16, 60, 11, '#10302e');
  r(4, 16, 60, 1, '#0a0a16');
  for (let y = 18; y < 26; y += 3) {
    for (let x = 6 + (y % 2) * 2; x < 63; x += 4) r(x, y, 1, 1, '#2f6b58');
  }
  const n = st.credit || st.coin ? 2 : 3;
  const up = round(st.trayUp * 5) + (st.credit || st.coin ? 0 : st.trayHot ? 1 : 0);
  drawCoin(g, 14.5, 14, 1, 1);
  drawCoin(g, 54.5, 14, 1, 1);
  if (n > 2) {
    g.globalAlpha = 0.4;
    ellipse(g, 34, 24, 11, 2, '#0a0a16');
    g.globalAlpha = 1;
    drawCoin(g, 34.5, 14 - 1 - up, 1, 0);
  }
  /* 동전 위를 지나는 빛 */
  const k = (t * 40) % 190;
  if (k < 80 && !motion.reduced) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.globalAlpha = 0.6;
    for (let j = 0; j < 27; j++) r(k - j * 0.6, j, 4, 1, '#ffffff');
    g.restore();
  }
  text(g, st.credit ? '選んでね' : '100円を入れる', 34.5, 28, 7, st.credit ? '#ffe98a' : '#fff4d0', 0.5);
}

export function drawBook(g: Ctx, st: MachineState, n: number, cover: HTMLCanvasElement | null) {
  g.clearRect(0, 0, 56, 40);
  const r = (x: number, y: number, w: number, h: number, c: string) => rect(g, x, y, w, h, c);
  const u = 1 - round(st.bookUp * 3) - (st.bookHot ? 1 : 0);
  g.save();
  g.translate(0, u + 3);
  r(1, 2, 54, 32, '#0d0e1f');
  r(2, 1, 52, 34, '#0d0e1f');
  r(4, 3, 50, 30, '#cf9860');
  for (let i = 0; i < 3; i++) r(5, 30 + i, 48, 1, i % 2 ? '#fff4d0' : '#ffe0a0');
  for (let i = 0; i < 2; i++) r(52 + i, 4, 1, 28, i ? '#fff4d0' : '#ffe0a0');
  r(2, 2, 50, 28, '#a02028');
  r(2, 2, 50, 1, '#ff6a48');
  r(2, 2, 5, 31, '#6a1420');
  r(3, 3, 1, 28, '#8a3034');
  for (const y of [7, 24]) r(2, y, 5, 2, '#e09a28');
  r(9, 4, 41, 24, '#d8402c');
  r(9, 4, 41, 1, '#ff6a48');
  r(9, 27, 41, 1, '#6a1420');
  for (const [x, y] of [
    [9, 4],
    [48, 4],
    [9, 26],
    [48, 26],
  ])
    r(x, y, 2, 2, '#ffcb3d');
  r(12, 3, 17, 26, '#161a33');
  r(13, 4, 15, 24, '#353a62');
  r(13, 4, 15, 1, '#4e4a70');
  if (cover)
    g.drawImage(cover, 13, 4);
  else text(g, '?', 21, 8, 11, '#74869a', 0.5);
  text(g, '図鑑', 40, 5, 9, '#ffffff', 0.5);
  text(g, `${n}/15`, 40, 16, 9, '#ffe98a', 0.5);
  g.restore();
}
