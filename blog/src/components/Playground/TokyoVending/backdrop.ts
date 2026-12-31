import type { Ctx } from './pixels';
import { curve, ellipse, line, makeCanvas, rect, text, textSprite, textVertical } from './pixels';

/* 도쿄 골목. 1 단위 = 도트 1개. 정적인 배경은 크기가 바뀔 때 한 번만 그린다. */
const { floor, max, min, round } = Math;

type Light = [x: number, y: number, radius: number, color: string, alpha: number, flicker: number];
type Lantern = [x: number, y: number, label: string, phase: number];
type Beacon = [x: number, y: number, phase: number];
type Sign = [x: number, y: number, w: number, h: number, color: string, flicker: number];

export function drawLantern(g: Ctx, x: number, y: number, ch: string) {
  rect(g, x - 2, y, 4, 1, '#0d0e1f');
  rect(g, x - 4, y + 1, 8, 1, '#a02028');
  rect(g, x - 5, y + 2, 10, 9, '#d8402c');
  rect(g, x - 4, y + 11, 8, 1, '#a02028');
  rect(g, x - 2, y + 12, 4, 1, '#0d0e1f');
  rect(g, x - 3, y + 2, 3, 9, '#ff6a48');
  for (let i = 0; i < 3; i++) rect(g, x - 5, y + 4 + i * 3, 10, 1, '#a02028');
  rect(g, x - 1, y + 13, 1, 3, '#e09a28');
  text(g, ch, x, y + 2, 7, '#fff4d0', 0.5);
}

/** w, h: 도트 수, groundH: 길바닥 높이(도트) */
export function buildBackdrop(w: number, h: number, groundH: number) {
  const gy = h - groundH;
  const cx = w / 2;
  /* 자판기의 왼쪽 위 */
  const X = cx - 50;
  const Y = gy - 181;
  const s = X;
  const wide = s >= 100;
  const vy = gy - 108;
  const lights: Light[] = [];
  const lan: Lantern[] = [];
  const blink: Beacon[] = [];
  const wins: [number, number][] = [];
  const sign: Sign[] = [];
  /* 배경은 늘 같은 모양이어야 해서 고정된 난수를 쓴다 */
  let seed = 23;
  const sr = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const rI = (a: number, b: number) => a + floor(sr() * (b - a));

  function vsign(g: Ctx, x: number, y: number, t: string, bgc: string, fc: string, k: number) {
    const H = [...t].length * 10 + 4;
    rect(g, x - 1, y - 1, 14, H + 2, '#0d0e1f');
    rect(g, x, y, 12, H, bgc);
    rect(g, x, y, 12, 1, '#ffffff');
    textVertical(g, t, x + 6.5, y + 2, 9, fc, 10);
    sign.push([x, y, 12, H, bgc, k]);
    lights.push([x + 6, y + H / 2, H * 0.9, bgc, 0.42, k + 1]);
  }
  function izakaya(g: Ctx, L: number) {
    const t = gy - 84;
    rect(g, 0, t + 8, L, gy - t - 8, '#3a2420');
    for (let x = 0; x < L; x += 6) rect(g, x, t + 8, 1, gy - t - 8, '#2a1626');
    /* 기와 처마 */
    for (let j = 0; j < 9; j++) rect(g, 0, t + j, L + j * 0.7, 1, j % 3 === 2 ? '#2e303e' : '#4a5064');
    for (let x = 0; x < L + 4; x += 5) {
      rect(g, x, t, 1, 9, '#2e303e');
      rect(g, x + 1, t + 7, 3, 2, '#74869a');
    }
    rect(g, 0, t + 9, L + 4, 2, '#0d0e1f');
    /* 간판 */
    const bw = min(116, L - 6);
    const bx0 = max(3, L - bw - 4);
    rect(g, bx0 - 1, t + 12, bw + 2, 18, '#0d0e1f');
    rect(g, bx0, t + 13, bw, 16, '#cf9860');
    rect(g, bx0, t + 13, bw, 1, '#ffe0a0');
    for (let i = 0; i < 9; i++) rect(g, bx0 + sr() * bw * 0.8, t + 15 + sr() * 12, 8 + sr() * 14, 1, '#a87048');
    text(g, bw > 96 ? '居酒屋 よふかし' : '居酒屋', bx0 + bw / 2, t + 15, 11, '#3a2420', 0.5, true);
    /* 문과 창호지 창 */
    const y = t + 34;
    const H = gy - y - 3;
    for (let x = L - 44, i = 0; x > -44; x -= 46, i++) {
      rect(g, x, y - 1, 42, H + 4, '#5a3a2c');
      if (i === 0) {
        rect(g, x + 3, y + 2, 36, H, '#ffc978');
        rect(g, x + 20, y + 2, 2, H, '#5a3a2c');
        for (const d of [3, 22]) {
          for (let k = 1; k < 4; k++) rect(g, x + d, y + 2 + k * 11, 17, 1, '#7e5238');
        }
        rect(g, x + 8, y + 22, 6, H - 22, '#cf9860');
        ellipse(g, x + 10, y + 20, 3, 3, '#cf9860');
        for (let k = 0; k < 4; k++) {
          rect(g, x + 2 + k * 10, y, 9, 17, '#1c3c6c');
          rect(g, x + 2 + k * 10, y, 1, 17, '#2c5c9c');
        }
        text(g, '酒', x + 11, y + 2, 11, '#fff4d0', 0.5);
        text(g, '場', x + 32, y + 2, 11, '#fff4d0', 0.5);
        rect(g, x, y - 2, 42, 2, '#cf9860');
      }
      else {
        rect(g, x + 3, y + 3, 36, 24, '#ffe0a0');
        for (let k = 1; k < 4; k++) rect(g, x + 3 + k * 9, y + 3, 1, 24, '#7e5238');
        rect(g, x + 3, y + 14, 36, 1, '#7e5238');
        rect(g, x + 3, y + 30, 36, H - 30, '#3a2420');
        for (let k = 0; k < 6; k++) rect(g, x + 4 + k * 6, y + 31, 4, H - 32, '#5a3a2c');
        if (i === 1) {
          rect(g, x + 8, y + 17, 7, 10, '#a87048');
          ellipse(g, x + 11, y + 14, 3, 3, '#a87048');
          rect(g, x + 24, y + 19, 8, 8, '#a87048');
          ellipse(g, x + 27, y + 16, 3, 3, '#a87048');
        }
      }
    }
    for (let x = L - 3, i = 0; x > 4; x -= 46, i++) lan.push([x + 3, t + 31, '酒', i]);
    if (L > 70) {
      const x = L - 66;
      for (let k = 0; k < 2; k++) {
        rect(g, x, gy - 10 - k * 10, 16, 10, '#e09a28');
        rect(g, x, gy - 10 - k * 10, 16, 1, '#ffcb3d');
        for (let i = 0; i < 3; i++) rect(g, x + 2 + i * 5, gy - 7 - k * 10, 3, 4, '#a86a18');
      }
      for (let i = 0; i < 3; i++) {
        rect(g, x + 2 + i * 5, gy - 24, 2, 4, '#5a3a2c');
      }
      const z = L - 92;
      rect(g, z, gy - 9, 11, 9, '#8a3034');
      rect(g, z - 1, gy - 10, 13, 2, '#a02028');
      for (let i = 0; i < 16; i++) rect(g, z + rI(-3, 13), gy - 11 - rI(0, 13), 2, 2, i % 3 ? '#2f8a4c' : '#6cc060');
    }
    lights.push([L - 24, gy - 24, 46, '#ffb050', 0.42, 0]);
    if (L > 100)
      lights.push([L - 90, gy - 36, 44, '#ffb050', 0.28, 0]);
  }
  function ramen(g: Ctx, x: number) {
    const t = max(4, gy - 204);
    const W = w - x;
    rect(g, x, t, W, gy - t, '#4a5064');
    rect(g, x, t, W, 3, '#74869a');
    rect(g, x, t, 1, gy - t, '#74869a');
    for (let y = t + 7; y < gy - 80; y += 4) {
      for (let k = x + (y % 8 ? 2 : 5); k < w; k += 8) rect(g, k, y, 6, 1, '#2e303e');
    }
    for (let f = 0; f < 3; f++) {
      for (let k = 0; k < 6; k++) {
        const X0 = x + 20 + k * 30;
        const y = t + 12 + f * 36;
        if (y > gy - 104)
          continue;
        rect(g, X0 - 1, y - 1, 20, 20, '#a8b8c4');
        const on = (f * 3 + k * 5) % 4 === 1;
        rect(g, X0, y, 18, 18, on ? '#ffe0a0' : '#161a33');
        rect(g, X0 + 8, y, 2, 18, '#a8b8c4');
        if (on) {
          for (let j = 1; j < 17; j += 3) rect(g, X0, y + j, 8, 1, '#cf9860');
        }
        else {
          rect(g, X0 + 2, y + 2, 1, 6, '#353a62');
          rect(g, X0 + 12, y + 4, 1, 8, '#353a62');
        }
        if ((f + k) % 3 === 0) {
          rect(g, X0 + 2, y + 21, 14, 8, '#dfe9ec');
          ellipse(g, X0 + 7, y + 25, 2, 2, '#4a5064');
          rect(g, X0 + 12, y + 23, 2, 4, '#74869a');
        }
      }
    }
    rect(g, x + W - 1, t, 1, 1, '#fff');
    /* 라멘집 */
    const y = gy - 78;
    rect(g, x + 2, y - 1, W, 19, '#0d0e1f');
    rect(g, x + 3, y, W, 17, '#ffcb3d');
    rect(g, x + 3, y, W, 1, '#fff4d0');
    rect(g, x + 3, y + 15, W, 2, '#d8402c');
    text(g, 'ラーメン', x + 9, y + 1, 14, '#a02028', 0, true);
    if (W > 130)
      text(g, '月見軒', x + 80, y + 2, 11, '#a02028', 0, true);
    sign.push([x + 3, y, W, 17, '#ffcb3d', 3]);
    lights.push([x + min(50, W * 0.6), y + 8, 58, '#ffd060', 0.5, 4]);
    const d = y + 19;
    const H = gy - d;
    rect(g, x + 3, d, W, H, '#6a2430');
    rect(g, x + 6, d + 3, W, H - 8, '#ffe0a0');
    for (let k = 0; k * 24 < W; k++) {
      rect(g, x + 6 + k * 24, d + 3, 2, H - 6, '#5a3a2c');
    }
    rect(g, x + 6, d + 36, W, 3, '#7e5238');
    for (let k = 0; k < W / 12; k++) {
      rect(g, x + 8 + k * 12, d + 2, 11, 15, '#d8402c');
      rect(g, x + 8 + k * 12, d + 2, 1, 15, '#ff6a48');
    }
    [...'らーめん'].forEach((c, k) => text(g, c, x + 14 + k * 12, d + 3, 9, '#fff4d0', 0.5));
    rect(g, x + 4, d + 1, W, 2, '#cf9860');
    for (let k = 0; k < 4; k++) {
      const q = x + 18 + k * 27;
      rect(g, q - 4, d + 26, 9, 11, k % 2 ? '#353a62' : '#5a3a2c');
      ellipse(g, q, d + 22, 3, 3, '#a87048');
      rect(g, q - 3, d + 18, 7, 2, '#3a2420');
      rect(g, q - 4, d + 45, 9, 2, '#a02028');
      rect(g, q, d + 47, 1, 9, '#4a5064');
    }
    rect(g, x + 3, gy - 4, W, 4, '#3a2420');
    lights.push([x + min(44, W * 0.5), gy - 22, 58, '#ffc070', 0.45, 0]);
    vsign(g, x - 9, max(6, gy - 196), 'カラオケ', '#c84470', '#ffffff', 1);
    vsign(g, x - 9, max(56, gy - 146), 'スナック', '#3f7ec0', '#ffffff', 2);
    if (W > 120)
      lan.push([x + W - 20, y + 20, '麺', 7]);
  }
  function pole(g: Ctx, poleX: number) {
    const x = poleX;
    const t = max(3, Y - (s >= 52 ? 30 : 22));
    const lampP = { x: x + (s >= 52 ? -14 : 9), y: t + (s >= 52 ? 38 : 26) };
    g.globalAlpha = 1;
    for (let i = 0; i < 6; i++) {
      const y = t + 3 + i * 3;
      curve(g, -4, y - 6 + i * 2, x * 0.5, y + 10 + i * 2, x, y, '#0a0a16');
      curve(g, x, y, (x + w) / 2, y + 18 + i * 6, w + 4, y - 8 + i * 3, '#0a0a16');
    }
    rect(g, x - 2, t, 5, gy - t + 1, '#74869a');
    rect(g, x - 2, t, 1, gy - t, '#a8b8c4');
    rect(g, x + 2, t, 1, gy - t, '#4a5064');
    for (const d of [3, 9]) {
      rect(g, x - 10, t + d, 21, 2, '#2e303e');
      for (const k of [-9, -4, 4, 9]) rect(g, x + k, t + d - 2, 1, 2, '#dfe9ec');
    }
    if (s >= 52) {
      rect(g, x - 9, t + 15, 7, 12, '#a8b8c4');
      rect(g, x - 9, t + 15, 2, 12, '#dfe9ec');
      rect(g, x - 4, t + 15, 2, 12, '#74869a');
    }
    line(g, x, lampP.y + 5, lampP.x, lampP.y - 1, '#a8b8c4');
    rect(g, lampP.x - 3, lampP.y, 7, 2, '#4a5064');
    rect(g, lampP.x - 3, lampP.y + 2, 7, 1, '#fff4d0');
    const p = gy - 96;
    rect(g, x - 5, p, 11, 32, '#0d0e1f');
    rect(g, x - 4, p + 1, 9, 30, '#2f8a4c');
    rect(g, x - 4, p + 1, 9, 1, '#6cc060');
    textVertical(g, '二丁目', x + 1, p + 3, 7, '#ffffff', 9);
    for (let i = 0; i < 24; i++) rect(g, x - 2, gy - 34 + i, 5, 1, (i >> 2) % 2 ? '#ffcb3d' : '#0d0e1f');
    lights.push([lampP.x, lampP.y + 4, 66, '#ffe0b0', 0.5, 0]);
    return lampP;
  }
  function mirror(g: Ctx, x: number) {
    rect(g, x, gy - 92, 2, 92, '#e09a28');
    rect(g, x, gy - 92, 1, 92, '#ffcb3d');
    ellipse(g, x + 1, gy - 96, 8, 8, '#e09a28');
    ellipse(g, x + 1, gy - 96, 6, 6, '#3f7ec0');
    ellipse(g, x + 1, gy - 95, 6, 5, '#22284a');
    rect(g, x - 3, gy - 93, 9, 1, '#ffc978');
    rect(g, x - 1, gy - 96, 2, 3, '#d8402c');
    rect(g, x - 2, gy - 101, 3, 1, '#fff');
  }
  function ground(g: Ctx) {
    const H = h - gy;
    const q = g.createLinearGradient(0, gy, 0, h);
    q.addColorStop(0, '#353a62');
    q.addColorStop(1, '#0d0e1f');
    g.fillStyle = q;
    g.fillRect(0, gy, w, H);
    for (let i = 0; i < (w * H) / 26; i++) rect(g, sr() * w, gy + 4 + sr() * H, 1, 1, sr() < 0.5 ? '#0d0e1f' : '#4e4a70');
    rect(g, 0, gy, w, 2, '#a8b8c4');
    rect(g, 0, gy + 2, w, 1, '#4a5064');
    for (let x = 0; x < w; x += 6) {
      rect(g, x, gy + 4, 5, 4, '#e09a28');
      rect(g, x + 1, gy + 5, 1, 1, '#ffe98a');
      rect(g, x + 3, gy + 5, 1, 1, '#ffe98a');
    }
    rect(g, 0, h - 5, w, 2, '#a8b8c4');
    if (s >= 80) {
      const t = textSprite('止まれ', 14, '#dfe9ec');
      g.globalAlpha = 0.85;
      g.drawImage(t, round(X * 0.42 - t.width), gy + 10, t.width * 2, round(t.height * 0.9));
      g.globalAlpha = 1;
    }
    const [mask, m] = makeCanvas(w, H);
    m.fillStyle = 'rgba(0,0,0,.42)';
    m.fillRect(0, 0, w, H);
    for (let i = 0; i < w / 22; i++) {
      const x = sr() * w;
      const y = 6 + sr() * (H - 8);
      ellipse(m, x, y, 10 + sr() * 22, 1 + floor(sr() * 3), 'rgba(0,0,0,.6)');
    }
    ellipse(m, cx, 14, 48, 6, 'rgba(0,0,0,.7)');
    return mask;
  }

  const [still, g] = makeCanvas(w, h);
  const sky = g.createLinearGradient(0, 0, 0, gy - 60);
  sky.addColorStop(0, '#0d0e1f');
  sky.addColorStop(0.45, '#22284a');
  sky.addColorStop(0.8, '#6a5672');
  sky.addColorStop(1, '#b87a72');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.28;
  for (let i = 0; i < 12; i++) {
    const x = sr() * w;
    const y = sr() * gy * 0.4;
    const r = 18 + sr() * 50;
    ellipse(g, x, y, r, 3 + floor(sr() * 4), '#4e4a70');
  }
  g.globalAlpha = 1;
  /* 고층 빌딩 */
  for (let l = 0; l < 2; l++) {
    for (let x = -6; x < w;) {
      const bw = 10 + floor(sr() * 16);
      const bh = (l ? 38 : 62) + floor(sr() * (l ? 34 : 52));
      const y = vy - bh + 22;
      rect(g, x, y, bw, gy - y, l ? '#161a33' : '#353a62');
      rect(g, x, y, 1, gy - y, l ? '#22284a' : '#4e4a70');
      if (sr() < 0.4) {
        rect(g, x + floor(bw / 2), y - 6, 1, 6, l ? '#161a33' : '#353a62');
        blink.push([x + floor(bw / 2), y - 7, sr() * 6]);
      }
      for (let yy = y + 3; yy < vy - 2; yy += 3) {
        for (let xx = x + 2; xx < x + bw - 2; xx += 3) {
          if (sr() < (l ? 0.34 : 0.2)) {
            const c = sr() < 0.7 ? '#ffc978' : sr() < 0.5 ? '#b4e6f8' : '#fff4d0';
            rect(g, xx, yy, l ? 2 : 1, 1, c);
            if (l && sr() < 0.1)
              wins.push([xx, yy]);
          }
        }
      }
      x += bw + (sr() < 0.3 ? floor(sr() * 6) : 0);
    }
  }
  /* 도쿄타워 */
  const tx = wide ? max(26, round(X * 0.36)) : s >= 52 ? round(X * 0.3) + 4 : w - 13;
  const tt = s >= 52 ? max(6, gy - 226) : max(8, gy - 238);
  const tb = vy + 4;
  const th = tb - tt;
  for (let y = 0; y < th; y++) {
    const k = y / th;
    const hw = k < 0.24 ? 0 : round(1 + 15 * ((k - 0.2) / 0.8) ** 1.9);
    const c = y % 3 === 0 ? '#ffc978' : '#ff6a48';
    if (!hw) {
      rect(g, tx, tt + y, 1, 1, y % 8 < 4 ? '#ffffff' : '#ff6a48');
      continue;
    }
    rect(g, tx - hw, tt + y, 2, 1, c);
    rect(g, tx + hw - 1, tt + y, 2, 1, '#d8402c');
    const p = (y % 9) / 9;
    const q = round((p * 2 - 1) * (hw - 1));
    rect(g, tx + q, tt + y, 1, 1, '#ff6a48');
    rect(g, tx - q, tt + y, 1, 1, '#ffc978');
    if (y % 9 === 0)
      rect(g, tx - hw, tt + y, hw * 2 + 1, 1, '#ff6a48');
  }
  rect(g, tx - 3, tt + th * 0.38, 7, 3, '#fff4d0');
  rect(g, tx - 3, tt + th * 0.38 + 3, 7, 1, '#a86a18');
  rect(g, tx - 7, tt + th * 0.63, 15, 5, '#fff4d0');
  rect(g, tx - 7, tt + th * 0.63 + 2, 15, 1, '#a86a18');
  rect(g, tx - 6, tt + th * 0.63 + 5, 13, 1, '#6a2430');
  lights.push([tx, tt + th * 0.5, th * 0.62, '#ff7a48', 0.5, 0]);
  const tower = { x: tx, y: tt, h: th, hitX: max(0, tx - 9), hitH: (s >= 52 ? th : gy - 181 - tt + 30) };
  /* 고가 철로 */
  rect(g, 0, vy, w, 1, '#a8b8c4');
  rect(g, 0, vy + 1, w, 3, '#74869a');
  rect(g, 0, vy + 4, w, 12, '#2f6b58');
  rect(g, 0, vy + 4, w, 1, '#4a9182');
  rect(g, 0, vy + 14, w, 2, '#10302e');
  for (let x = 3; x < w; x += 9) {
    rect(g, x, vy + 4, 1, 11, '#1c4a40');
    rect(g, x + 3, vy + 6, 1, 1, '#72bba6');
    rect(g, x + 3, vy + 12, 1, 1, '#72bba6');
  }
  for (let x = 20; x < w; x += 74) {
    rect(g, x, vy - 30, 2, 30, '#4a5064');
    rect(g, x - 8, vy - 28, 18, 1, '#4a5064');
  }
  line(g, 0, vy - 24, w, vy - 24, '#2e303e');
  /* 고가 밑 */
  rect(g, 0, vy + 16, w, gy - vy - 16, '#161a33');
  for (let x = 0; x < w; x += 5) rect(g, x, vy + 16 + sr() * 8, 3, gy - vy - 20, sr() < 0.5 ? '#0d0e1f' : '#22284a');
  const poleX = s >= 52 ? X - 17 : 6;
  const L = s >= 52 ? X - 30 : 0;
  if (L > 20)
    izakaya(g, L);
  if (s >= 52) {
    ramen(g, cx + 50 + (wide ? 26 : 22));
  }
  else {
    rect(g, w - 14, gy - 176, 14, 176, '#2e303e');
    vsign(g, w - 13, gy - 146, 'カラオケ', '#c84470', '#fff4d0', 0);
    vsign(g, w - 13, gy - 98, '居酒屋', '#d8402c', '#fff4d0', 1);
    rect(g, w - 13, gy - 58, 13, 54, '#ffc978');
    for (let y = gy - 58; y < gy - 4; y += 9) rect(g, w - 13, y, 13, 1, '#5a3a2c');
  }
  const lamp = pole(g, poleX);
  if (s >= 40)
    mirror(g, cx + 50 + (wide ? 13 : 11));
  const mask = ground(g);

  return { w, h, gy, cx, X, Y, s, wide, vy, poleX, lamp, tower, lights, lan, blink, wins, sign, still, mask };
}
export type Backdrop = ReturnType<typeof buildBackdrop>;
