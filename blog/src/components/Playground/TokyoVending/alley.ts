import type { AlleyAudio } from './audio';
import type { CanSprite } from './canSprites';
import type { Ctx, Point } from './pixels';
import type { MachineState, Motion } from './types';
import { buildBackdrop, drawLantern } from './backdrop';
import { DISPLAY_ORDER } from './cans';
import { clamp, context2d, ellipse, glow, line, makeCanvas, quantize, rect, rnd, TAU, text, textSprite } from './pixels';
import { bakeCat, bakeCoin, bakeHeart, bakeMachine } from './sprites';

const { abs, cos, floor, max, min, PI, random, round, sin } = Math;

interface Drop {
  x: number;
  y: number;
  l: number;
}
interface Ripple {
  x: number;
  y: number;
  t: number;
}

/** 빛, 전철, 비, 반사를 매 프레임 합성한 뒤 팔레트로 내린다 */
export function createAlley(canvas: HTMLCanvasElement, st: MachineState, motion: Motion, audio: AlleyAudio) {
  const g = context2d(canvas, true);
  const heart = bakeHeart();
  let cans: CanSprite[] = [];
  let scene = buildBackdrop(2, 2, 1);
  let machine = bakeMachine();
  let cat = bakeCat();
  let coinFaces = bakeCoin();
  let [refl, reflG] = makeCanvas(1, 1);
  let rain: Drop[] = [];
  let rip: Ripple[] = [];
  let boltP: Point[] = [];
  let train = -1;
  let trainAt = 3;
  let bolt = 0;
  let boltAt = 9;
  let sweep = -1;
  let sweepAt = 6;

  /** 캔버스를 w x h 도트로 맞추고 배경을 다시 그린다 */
  function resize(w: number, h: number, groundH: number, sprites: CanSprite[]) {
    cans = sprites;
    canvas.width = w;
    canvas.height = h;
    g.imageSmoothingEnabled = false;
    scene = buildBackdrop(w, h, groundH);
    machine = bakeMachine();
    cat = bakeCat();
    coinFaces = bakeCoin();
    [refl, reflG] = makeCanvas(w, groundH);
    return scene;
  }
  function clearRain() {
    rain = [];
  }
  /** 움직임 줄이기가 켜지면 지나가던 것들을 치운다 */
  function settle() {
    rain = [];
    rip = [];
    st.parts = [];
    train = -1;
    bolt = 0;
    sweep = -1;
    if (st.sun)
      st.dawn = 1;
  }

  const burst = (x: number, y: number, n: number, cs: string[], v = 60) => {
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU);
      const k = rnd(0.3, 1) * v;
      st.parts.push({
        kind: 'spark',
        x,
        y,
        vx: cos(a) * k,
        vy: sin(a) * k - v * 0.5,
        g: 150,
        l: rnd(0.5, 1.3),
        c: cs[floor(random() * cs.length)],
        s: random() < 0.3 ? 2 : 1,
      });
    }
  };

  /** face 0 = 숫자, 1 = 벚꽃. k는 앞뒤로 돌아간 정도 */
  function drawCoin(q: Ctx, x: number, y: number, k: number, face = k < 0 ? 1 : 0) {
    const w = max(3, round(27 * abs(k)));
    q.imageSmoothingEnabled = false;
    q.drawImage(coinFaces[face], round(x - w / 2), round(y - 13), w, 27);
  }

  function drawMachine(t: number) {
    const { X, Y } = scene;
    const sx = st.shake > 0 ? round(sin(t * 90) * st.shake * 6) : 0;
    const x = X + sx;
    const y = Y;
    g.drawImage(machine, x, y);
    /* 간판 둘레를 도는 전구 */
    const ph = floor(t * (st.jackpot ? 16 : 5));
    for (let i = 0; i < 15; i++) {
      for (const yy of [4, 22]) {
        const on = (i + ph + (yy > 9 ? 2 : 0)) % 3 === 0;
        rect(g, x + 7 + i * 6, y + yy, 2, 1, on ? (st.jackpot ? ['#ffcb3d', '#ff9c88', '#6cbce8'][i % 3] : '#ffe98a') : '#6a1420');
      }
    }
    for (let i = 0; i < 12; i++) {
      const o = cans[DISPLAY_ORDER[i]];
      const cX = x + 6 + (i % 4) * 22 + 3;
      const cY = y + 26 + floor(i / 4) * 33;
      if (st.falls.some((f) => f.i === i))
        continue;
      const hv = i === st.hover ? -1 : 0;
      rect(g, cX + 1, cY + 23, 14, 1, '#72bba6');
      g.drawImage(o.small, cX + (hv && sin(t * 20) > 0 ? 1 : 0), cY + hv);
    }
    for (const f of st.falls) {
      const cX = x + 9 + (f.i % 4) * 22;
      const cY = y + 26 + floor(f.i / 4) * 33;
      g.save();
      g.beginPath();
      g.rect(x + 6, y + 26, 88, 100);
      g.clip();
      const k = f.t;
      g.drawImage(cans[DISPLAY_ORDER[f.i]].small, cX + (k < 0.18 ? round(sin(k * 70)) : 0), round(cY + max(0, k - 0.18) ** 2 * 420));
      g.restore();
    }
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 2; c++) {
        const yy = y + 26 + r * 33 + 25;
        const xx = x + 6 + c * 44;
        const on = st.credit && sin(t * 6 + r + c) > -0.5;
        rect(g, xx, yy - 1, 44, 9, c ? (on ? '#ff6a48' : '#a02028') : on ? '#6cbce8' : '#2c5c9c');
        text(g, c ? 'あたたかい' : 'つめたい', xx + 22.5, yy, 7, on ? '#ffffff' : '#dfe9ec', 0.5);
      }
    }
    rect(g, x + 49, y + 26, 1, 100, '#a2e0cc');
    /* 유리에 스치는 빛 */
    const gl = (t * 46) % 420;
    if (gl < 150) {
      g.save();
      g.beginPath();
      g.rect(x + 6, y + 26, 88, 100);
      g.clip();
      g.globalAlpha = 0.55;
      for (let j = 0; j < 100; j++) rect(g, x + gl - j * 0.5, y + 26 + j, j % 2 ? 5 : 7, 1, '#ffffff');
      g.restore();
    }
    /* LED */
    rect(g, x + 6, y + 130, 59, 13, '#0a0a16');
    g.save();
    g.beginPath();
    g.rect(x + 7, y + 131, 57, 11);
    g.clip();
    const tx = textSprite(st.ledText, 7, '#a2e0cc');
    const W = tx.width;
    if (W < 58) {
      g.drawImage(tx, round(x + 35.5 - W / 2), y + 131);
    }
    else {
      const k = (max(0, st.ledTime - 0.9) * 34) % (W + 24);
      g.drawImage(tx, round(x + 8 - k), y + 131);
      g.drawImage(tx, round(x + 8 - k + W + 24), y + 131);
    }
    g.restore();
    /* 나오는 곳 */
    const n = st.out.length;
    const ky = n ? max(0, round(sin(t * 7) * 2)) : 0;
    if (n) {
      const b = sin(t * 8) > -0.2;
      g.drawImage(cans[st.out[0]].small, 0, 0, 15, 24, x + 28, y + 147, 15, 24);
      rect(g, x + 7, y + 148, 57, 22 - ky * 2, b ? '#ffcb3d' : '#e09a28');
      rect(g, x + 7, y + 148, 57, 1, '#ffe98a');
      text(g, n > 1 ? `取り出す${n}` : '取り出す', x + 36, y + 152, 11, '#161a33', 0.5, true);
    }
    else {
      rect(g, x + 7, y + 148, 57, 22, '#4a5064');
      rect(g, x + 7, y + 148, 57, 1, '#74869a');
      rect(g, x + 7, y + 168, 57, 2, '#2e303e');
      text(g, '取り出し口', x + 36, y + 153, 9, '#a8b8c4', 0.5);
    }
    rect(g, x + 90, y + 131, 2, 2, st.credit ? '#6cc060' : '#d8402c');
  }

  function drawCat(t: number) {
    const { X, Y } = scene;
    const x = X + 33;
    const y = Y - 34;
    const pet = st.pet > 0;
    const br = sin(t * 2) > 0.2 ? 1 : 0;
    g.drawImage(cat.umbrella, x - 1, Y - 50);
    line(g, x + 34, Y - 26, x + 43, y + 20, '#161a33', 3);
    line(g, x + 35, Y - 26, x + 44, y + 20, '#cf9860');
    /* 꼬리: 마디마다 줄무늬 */
    const w = sin(t * 1.7);
    const pts: Point[] = [];
    for (let i = 0; i <= 18; i++) {
      const k = i / 18;
      pts.push([x + 50 + 7 * sin(k * 2.2) + w * 3 * k * k, y + 30 - k * 22 + sin(k * 5 + t * 1.7) * k * 1.5]);
    }
    for (const p of pts) rect(g, p[0] - 1, p[1] - 1, 6, 5, '#3a2420');
    pts.forEach((p, i) => {
      rect(g, p[0], p[1], 4, 3, i > 15 ? '#fff4d0' : i % 5 > 2 ? '#a86a18' : '#f0a860');
      if (i <= 15)
        rect(g, p[0], p[1], 1, 3, i % 5 > 2 ? '#cf9860' : '#ffc978');
    });
    g.drawImage(cat.body, 0, 0, 62, 34, x, y - br, 62, 34 + br);
    const hx = x;
    const hy = y + (pet ? 2 : br ? 0 : 1);
    g.drawImage(cat.head, hx, hy);
    /* 목걸이와 방울 */
    rect(g, hx + 9, hy + 24, 11, 2, '#d8402c');
    rect(g, hx + 9, hy + 24, 11, 1, '#ff6a48');
    ellipse(g, hx + 14, hy + 27, 2, 2, '#e09a28');
    rect(g, hx + 13, hy + 25, 2, 1, '#ffe98a');
    rect(g, hx + 14, hy + 28, 1, 1, '#3a2420');
    /* 눈: 포인터를 따라본다 */
    const bl = t % 4.3 < 0.13 || t % 9.7 < 0.12;
    const mx = st.pointer ? clamp(round((st.pointer.x - hx - 14) / 45), -1, 1) : round(sin(t * 0.45));
    const my = st.pointer ? clamp(round((st.pointer.y - hy - 13) / 60), 0, 1) : 0;
    for (const e of [5, 19]) {
      const X0 = hx + e;
      const Y0 = hy + 12;
      if (pet || bl) {
        rect(g, X0 - 1, Y0 - 1, 7, 5, '#f0a860');
        if (pet) {
          rect(g, X0, Y0 + 1, 1, 2, '#3a2420');
          rect(g, X0 + 1, Y0, 3, 1, '#3a2420');
          rect(g, X0 + 4, Y0 + 1, 1, 2, '#3a2420');
        }
        else {
          rect(g, X0, Y0 + 2, 5, 1, '#3a2420');
        }
      }
      else {
        rect(g, X0 + 1 + mx, Y0 + my, 3, 3, '#0d0e1f');
        rect(g, X0 + 1 + mx, Y0 + my, 1, 1, '#ffffff');
        rect(g, X0 + 3 + mx, Y0 + 2 + my, 1, 1, '#a2e0cc');
      }
    }
    if (pet) {
      rect(g, hx + 13, hy + 21, 3, 2, '#ff9c88');
    }
    /* 수염, 가끔 까딱이는 귀 */
    for (const q of [-1, 1]) {
      const a = hx + 14 + q * 13;
      line(g, a, hy + 18, a + q * 6, hy + 17, '#fff4d0');
      line(g, a, hy + 20, a + q * 6, hy + 21, '#fff4d0');
    }
    if (t % 5.9 < 0.18) {
      rect(g, hx + 1, hy - 1, 3, 2, '#3a2420');
      rect(g, hx + 2, hy, 1, 2, '#f0a860');
    }
  }

  function render(t: number) {
    const { w, h, gy, cx, X, Y, s, wide, vy, poleX, lamp, tower, lights, lan, blink, wins, sign, still, mask } = scene;
    const D = 1 - st.dawn;
    g.drawImage(still, 0, 0);
    for (const b of blink) {
      if (sin(t * 2.2 + b[2]) > 0.1)
        rect(g, b[0], b[1], 1, 1, '#ff6a48');
    }
    if (sin(t * 2.6) > 0)
      rect(g, tower.x, tower.y - 1, 1, 1, '#ffffff');
    const v = wins[floor(t / 1.7) % (wins.length || 1)];
    if (v)
      rect(g, v[0], v[1], 2, 1, '#161a33');
    /* 전철 */
    if (train >= 0) {
      g.save();
      g.beginPath();
      g.rect(0, 0, poleX - 2, vy + 16);
      g.rect(poleX + 3, 0, (s >= 52 ? cx + 50 + (wide ? 26 : 22) - 10 : w - 14) - poleX - 3, vy + 16);
      g.clip();
      const n = 4;
      const L = 62;
      for (let i = 0; i < n; i++) {
        const x = round(w - train + i * (L + 2));
        if (x > w || x < -L)
          continue;
        const y = vy - 17;
        rect(g, x, y, L, 15, '#dfe9ec');
        rect(g, x, y, L, 1, '#ffffff');
        rect(g, x, y + 11, L, 2, '#6cc060');
        rect(g, x, y + 3, L, 1, '#6cc060');
        rect(g, x, y + 13, L, 2, '#4a5064');
        for (let k = 0; k < 6; k++) {
          rect(g, x + 3 + k * 10, y + 5, 7, 5, '#ffe98a');
          if ((k * 3 + i) % 4 === 0)
            rect(g, x + 5 + k * 10, y + 7, 3, 3, '#5a3a2c');
        }
        for (const k of [22, 42]) rect(g, x + k - 1, y + 4, 1, 9, '#74869a');
        if (i === 0) {
          rect(g, x, y + 4, 3, 6, '#161a33');
          rect(g, x, y + 11, 2, 2, '#fff4d0');
        }
      }
      g.globalAlpha = 0.5;
      for (let x = 0; x < w; x += 12) {
        if ((x + floor(train)) % 24 < 12)
          rect(g, x, vy, 8, 2, '#ffe98a');
      }
      g.globalAlpha = 1;
      glow(g, clamp(w - train, -60, w + 260), vy - 10, 70, '#ffe9a0', 0.55);
      g.restore();
    }
    for (const q of sign) {
      if (q[5] && (t * 1.3 + q[5] * 2.1) % 6 < 0.09) {
        g.globalAlpha = 0.6;
        rect(g, q[0], q[1], q[2], q[3], '#161a33');
        g.globalAlpha = 1;
      }
    }
    for (const l of lan) {
      const k = round(sin(t * 1.5 + l[3]) * 1.2);
      rect(g, l[0] - 1, l[1] - 1, 1, 2, '#0d0e1f');
      drawLantern(g, l[0] + k, l[1], l[2]);
    }
    for (const l of lights) glow(g, l[0], l[1], l[2], l[3], l[4] * (l[5] ? 0.88 + 0.12 * sin(t * 3 + l[5] * 2) : 1) * (1 - st.dawn * 0.5));
    for (const l of lan) glow(g, l[0], l[1] + 7, 24, '#ff5a30', 0.55 + 0.08 * sin(t * 5 + l[3]));
    const J = st.jackpot ? ['#ffcb3d', '#f08aa4', '#6cbce8', '#6cc060'][floor(t * 9) % 4] : '#c8fff0';
    glow(g, cx, gy - 96, 118, J, st.jackpot ? 0.95 : 0.62 + (t % 9 < 0.06 ? -0.3 : 0));
    if (st.shine > 0) {
      const a0 = t * 1.6;
      const q = tower;
      g.save();
      g.globalCompositeOperation = 'screen';
      for (let i = 0; i < 6; i++) {
        const a = a0 + (i / 6) * TAU;
        g.globalAlpha = st.shine * 0.5;
        g.fillStyle = ['#ff6a48', '#ffcb3d', '#6cbce8'][i % 3];
        g.beginPath();
        g.moveTo(q.x, q.y + q.h * 0.4);
        g.lineTo(q.x + cos(a) * w, q.y + q.h * 0.4 + sin(a) * w);
        g.lineTo(q.x + cos(a + 0.2) * w, q.y + q.h * 0.4 + sin(a + 0.2) * w);
        g.fill();
      }
      g.restore();
      glow(g, q.x, q.y + q.h * 0.5, q.h, '#ffe0a0', st.shine);
    }
    if (bolt > 0) {
      g.globalCompositeOperation = 'screen';
      g.globalAlpha = bolt * 0.4;
      rect(g, 0, 0, w, gy, '#8fb4ff');
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      if (bolt > 0.55) {
        for (let i = 1; i < boltP.length; i++) line(g, ...boltP[i - 1], ...boltP[i], '#ffffff');
      }
    }
    drawMachine(t);
    drawCat(t);
    if (st.credit || st.jackpot)
      glow(g, cx, Y + 76, 64, J, 0.3);
    if (st.out.length)
      glow(g, X + 36, Y + 159, 30, '#ffcb3d', 0.4 + 0.2 * sin(t * 8));
    if (sweep >= 0) {
      const x = -90 + sweep * (w + 180);
      glow(g, x, gy - 22, 92, '#ffe9b0', 0.75);
      glow(g, x - 14, gy - 12, 40, '#ffffff', 0.5);
    }
    /* 젖은 바닥: 바로 위 화면을 뒤집어 물결치게 비춘다 */
    const H = h - gy;
    reflG.globalCompositeOperation = 'source-over';
    reflG.clearRect(0, 0, w, H);
    for (let y = 0; y < H; y++) {
      const sy = gy - 1 - floor(y * 3.3);
      if (sy < 0)
        break;
      const d = round(sin(y * 0.8 + t * 3.2) * (0.4 + y * 0.05) + sin(y * 0.33 - t * 2.1) * (0.3 + y * 0.04));
      reflG.drawImage(canvas, 0, sy, w, 1, d, y, w, 1);
    }
    reflG.globalCompositeOperation = 'destination-in';
    reflG.drawImage(mask, 0, 0);
    g.save();
    g.globalCompositeOperation = 'screen';
    g.globalAlpha = 0.55;
    g.drawImage(refl, 0, gy + 2);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 0.62;
    g.drawImage(refl, 0, gy + 2);
    g.restore();
    for (const r of rip) {
      const k = floor(r.t * 5);
      g.fillStyle = k < 2 ? '#dfe9ec' : '#74869a';
      for (const q of [-1, 1]) {
        g.fillRect(round(r.x + q * k * 1.5), r.y, k > 1 ? 2 : 1, 1);
      }
      if (k > 1) {
        g.fillRect(round(r.x - k / 2), r.y - 1, k, 1);
        g.fillRect(round(r.x - k / 2), r.y + 1, k, 1);
      }
    }
    /* 빛 가까이의 빗줄기는 밝다 */
    const m = rain.length * D;
    for (let i = 0; i < m; i++) {
      const r = rain[i];
      if ((i % 5 && r.x > X && r.x < X + 100 && r.y > Y && r.y < gy) || (r.x > X + 30 && r.x < X + 96 && r.y > Y - 46 && r.y <= Y))
        continue;
      const n = abs(r.x - cx) < 74 || abs(r.x - lamp.x) < 16;
      rect(g, r.x, r.y, 1, r.l, n ? '#d4f8ea' : r.l > 5 ? '#74869a' : '#4e4a70');
      if (r.l > 5)
        rect(g, r.x - 1, r.y + r.l, 1, 2, n ? '#a2e0cc' : '#4e4a70');
    }
    if (!motion.reduced && D > 0.2) {
      for (let i = 0; i < 5; i++) {
        rect(g, X + rnd(2, 36), Y - rnd(1, 3), 1, 1, '#dfe9ec');
        const u = rnd(-28, 28);
        rect(g, X + 64 + u, Y - 50 + u * u * 0.021 - rnd(0, 3), 1, 1, '#fff4d0');
      }
    }
    for (const p of st.parts) {
      if (p.kind === 'heart')
        g.drawImage(heart, round(p.x), round(p.y));
      else rect(g, p.x, p.y, p.s, p.s, p.c);
    }
    if (st.coin) {
      const k = st.coin.t;
      const x = st.coin.x0 + (X + 87 - st.coin.x0) * k;
      const y = st.coin.y0 + (Y + 136 - st.coin.y0) * k - sin(k * PI) * 46;
      drawCoin(g, round(x), round(y), k > 0.9 ? 0.1 : cos(k * 16) * (1 - k * 0.35));
      glow(g, x, y, 18, '#ffffff', 0.4);
    }
    if (st.dawn) {
      g.globalAlpha = st.dawn * 0.34;
      const q = g.createLinearGradient(0, 0, 0, gy);
      q.addColorStop(0, '#ff9c88');
      q.addColorStop(1, '#ffe0a0');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
    }
    quantize(g, w, h, 15);
  }

  function step(dt: number) {
    const { w, h, gy, vy } = scene;
    st.ledTime += dt;
    st.shake = max(0, st.shake - dt * 2.4);
    st.pet = max(0, st.pet - dt);
    st.trayUp = max(0, st.trayUp - dt * 2.5);
    st.bookUp = max(0, st.bookUp - dt * 3);
    st.jackpot = max(0, st.jackpot - dt);
    st.shine = max(0, st.shine - dt / 4);
    for (const f of st.falls) f.t += dt;
    if (motion.reduced)
      return;
    if (st.sun && st.dawn < 1) {
      st.dawn = min(1, st.dawn + dt / 9);
      audio.setDawn(st.dawn);
    }
    if (train >= 0) {
      train += dt * 150;
      if (train > w + 300)
        train = -1;
    }
    else {
      trainAt -= dt;
      if (trainAt < 0) {
        train = 0;
        trainAt = rnd(9, 15);
        audio.rumble();
      }
    }
    bolt = max(0, bolt - dt * 2.2);
    if (!st.sun)
      boltAt -= dt;
    if (!st.sun && boltAt < 0) {
      bolt = 1;
      boltAt = rnd(16, 30);
      let x = rnd(0.1, 0.9) * w;
      let y = 0;
      boltP = [[x, y]];
      while (y < vy - 30) {
        x += rnd(-9, 9);
        y += rnd(5, 12);
        boltP.push([x, y]);
      }
      audio.thunder();
    }
    if (sweep >= 0) {
      sweep += dt / 2;
      if (sweep > 1)
        sweep = -1;
    }
    else {
      sweepAt -= dt;
      if (sweepAt < 0) {
        sweep = 0;
        sweepAt = rnd(12, 20);
        audio.whoosh();
      }
    }
    const n = floor(clamp((w * h) / 330, 70, 420));
    while (rain.length < n) rain.push({ x: rnd(0, w * 1.1), y: rnd(-20, h), l: random() < 0.35 ? 8 : random() < 0.5 ? 5 : 3 });
    for (const r of rain) {
      r.y += dt * (130 + r.l * 34);
      r.x -= dt * (14 + r.l * 4);
      if (r.y > h) {
        r.y = -10;
        r.x = rnd(0, w * 1.12);
      }
    }
    if (random() < 0.9 * (1 - st.dawn))
      rip.push({ x: rnd(0, w), y: round(rnd(gy + 9, h - 1)), t: 0 }, { x: rnd(0, w), y: round(rnd(gy + 9, h - 1)), t: 0 });
    for (const r of rip) r.t += dt * 2.4;
    rip = rip.filter((r) => r.t < 1);
    for (const p of st.parts) {
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.l -= dt;
    }
    st.parts = st.parts.filter((p) => p.l > 0);
  }

  return { resize, clearRain, settle, burst, drawCoin, render, step };
}
export type Alley = ReturnType<typeof createAlley>;
