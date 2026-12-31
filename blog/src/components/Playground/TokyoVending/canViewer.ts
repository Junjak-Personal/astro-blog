import type { AlleyAudio } from './audio';
import type { Can } from './cans';
import type { MachineParts } from './parts';
import type { Motion } from './types';
import { drawBigCan } from './canSprites';
import { clamp, context2d, ellipse, glow, quantize, rect, rnd, TAU } from './pixels';

const { cos, floor, min, PI, random, round, sin } = Math;

interface PuffBase {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  l: number;
}
type Puff = (PuffBase & { kind: 'steam' }) | (PuffBase & { kind: 'fizz'; c: string });

/** 뽑은 캔을 돌려 보고 여는 창 */
export function createCanViewer(parts: MachineParts, motion: Motion, audio: AlleyAudio, signal: AbortSignal) {
  const { viewer, viewerCanvas } = parts;
  const g = context2d(viewerCanvas, true);
  let can: Can | null = null;
  let label: HTMLCanvasElement | null = null;
  let frame = 0;
  let last = 0;
  let time = 0;
  let rot = 0;
  let spinSpeed = 0;
  let pop = 0;
  /** 한 번이라도 직접 돌렸는지 */
  let handled = false;
  let opened = false;
  let grabX: number | null = null;
  let puffs: Puff[] = [];

  function show(next: Can, nextLabel: HTMLCanvasElement, count: number, fresh: boolean) {
    can = next;
    label = nextLabel;
    handled = false;
    opened = false;
    // 끌던 중에 Esc로 닫으면 pointerup이 오지 않는다
    grabX = null;
    time = 0;
    last = 0;
    rot = fresh && !motion.reduced ? -9 : 0;
    spinSpeed = 0;
    pop = motion.reduced ? 1 : 0;
    puffs = [];

    parts.viewerTag.classList.toggle('is-hot', Boolean(can.hot));
    parts.viewerTag.textContent = (can.hot ? 'あたたかい' : 'つめたい') + (count > 1 ? `・${count}本目` : fresh ? '・はじめての缶' : '');
    parts.viewerName.textContent = can.name;
    parts.viewerReading.textContent = can.reading;
    parts.viewerDescription.textContent = can.description;
    parts.viewerBack.replaceChildren(`原材料：${can.ingredients}`, document.createElement('br'), `ご注意：${can.caution}`);
    parts.viewerBack.hidden = true;
    parts.viewerTaste.hidden = true;
    parts.openCan.hidden = false;
    parts.keepCan.textContent = fresh ? '図鑑に入れる' : '閉じる';
    if (!viewer.open)
      viewer.showModal();
    viewer.scrollTop = 0;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    if (!viewer.open || !can || !label)
      return;
    frame = requestAnimationFrame(tick);
    if (now - last < 31)
      return;
    const dt = min(0.05, (now - last) / 1000);
    last = now;
    draw(dt, can, label);
  }

  function draw(dt: number, { hot }: Can, canLabel: HTMLCanvasElement) {
    time += dt;
    g.fillStyle = '#0d0e1f';
    g.fillRect(0, 0, 160, 220);
    pop = min(1, pop + dt * 1.8);
    const e = 1 - (1 - pop) ** 3;
    if (grabX === null) {
      rot += spinSpeed;
      spinSpeed *= 0.9;
      if (!motion.reduced && !handled)
        rot += (sin(time * 0.9) * 0.28 - rot) * 0.1;
    }

    const light = hot ? '#ff7a48' : '#6cbce8';
    g.save();
    g.globalAlpha = 0.3 * e;
    g.fillStyle = light;
    for (let i = 0; i < 10; i++) {
      const a = (motion.reduced ? 0 : time * 0.25) + (i / 10) * TAU;
      g.beginPath();
      g.moveTo(80, 112);
      g.lineTo(80 + cos(a) * 200, 112 + sin(a) * 200);
      g.lineTo(80 + cos(a + 0.3) * 200, 112 + sin(a + 0.3) * 200);
      g.fill();
    }
    g.restore();
    glow(g, 80, 112, 110 * e, light, 0.75);
    // 뒷면이 보이면 원재료를 글로도 보여 준다
    if (handled && cos(rot) < -0.4)
      parts.viewerBack.hidden = false;

    const y = round(118 + (1 - e) * 160 + (motion.reduced ? 0 : sin(time * 1.7) * 3));
    ellipse(g, 80, 212, 38, 4, '#0a0a16');
    drawBigCan(g, 80, y, canLabel, rot, opened);
    /* 차가운 캔의 물방울 */
    if (!hot && pop === 1) {
      for (let i = 0; i < 22; i++) {
        const x = 80 + ((i * 37) % 80) - 40;
        const yy = y - 66 + ((i * 53) % 128) + (i % 4 ? 0 : floor(time * 5) % 14);
        const z = i % 3 > 1 ? 2 : 1;
        rect(g, x, yy, z, z + 1, '#ffffff');
        rect(g, x + z, yy + z, 1, 1, '#2c5c9c');
      }
    }
    /* 금속에 반짝이는 별 */
    const star = (time % 2.2) / 0.4;
    if (star < 1 && !motion.reduced) {
      const k = round(sin(star * PI) * 6);
      rect(g, 57 - k, y - 60, k * 2 + 1, 1, '#fff');
      rect(g, 57, y - 60 - k, 1, k * 2 + 1, '#fff');
    }
    if (!motion.reduced && (hot || opened) && random() < (opened ? 0.5 : 0.25))
      puffs.push({ kind: 'steam', x: 80 + rnd(-18, 18), y: y - 88, vx: rnd(-4, 4), vy: -rnd(14, 26), r: rnd(1, 3), l: 1.2 });
    for (const p of puffs) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.l -= dt;
      if (p.kind === 'steam') {
        p.r += dt * 3;
        g.globalAlpha = clamp(p.l, 0, 1) * 0.55;
        ellipse(g, p.x + sin(p.y * 0.2) * 2, p.y, round(p.r), round(p.r), '#dfe9ec');
        g.globalAlpha = 1;
      }
      else {
        p.vy += 170 * dt;
        rect(g, p.x, p.y, p.r, p.r, p.c);
      }
    }
    puffs = puffs.filter((p) => p.l > 0);
    quantize(g, 160, 220, 14);
  }

  function openCan() {
    if (!can)
      return;
    audio.unlock();
    audio.psst();
    opened = true;
    parts.openCan.hidden = true;
    parts.viewerTaste.textContent = can.taste;
    parts.viewerTaste.hidden = false;
    if (!motion.reduced) {
      for (let i = 0; i < 46; i++) {
        puffs.push({
          kind: 'fizz',
          x: 80 + rnd(-9, 9),
          y: 32,
          vx: rnd(-60, 60),
          vy: -rnd(20, 95),
          r: random() < 0.4 ? 2 : 1,
          l: rnd(0.6, 1.5),
          c: ['#ffffff', '#b4e6f8', '#ffe98a'][i % 3],
        });
      }
    }
    // scrollIntoView는 뒤의 블로그 페이지까지 움직일 수 있어 창만 스크롤한다
    const below = parts.viewerTaste.getBoundingClientRect().bottom - viewer.getBoundingClientRect().bottom;
    if (below > 0)
      viewer.scrollTop += below;
  }

  function release() {
    grabX = null;
  }
  viewerCanvas.addEventListener('pointerdown', (e) => {
    grabX = e.clientX;
    spinSpeed = 0;
    handled = true;
    viewerCanvas.setPointerCapture(e.pointerId);
  }, { signal });
  viewerCanvas.addEventListener('pointermove', (e) => {
    if (grabX === null)
      return;
    const d = ((e.clientX - grabX) / 320) * 3.6;
    grabX = e.clientX;
    rot -= d;
    spinSpeed = -d;
  }, { signal });
  viewerCanvas.addEventListener('pointerup', release, { signal });
  viewerCanvas.addEventListener('pointercancel', release, { signal });
  parts.openCan.addEventListener('click', openCan, { signal });
  parts.keepCan.addEventListener('click', () => viewer.close(), { signal });

  return {
    show,
    destroy: () => cancelAnimationFrame(frame),
  };
}
