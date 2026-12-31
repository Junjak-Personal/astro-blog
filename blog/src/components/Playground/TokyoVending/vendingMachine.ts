import type { Can } from './cans';
import type { CanSprite } from './canSprites';
import type { Motion } from './types';
import { createAlley } from './alley';
import { createAudio } from './audio';
import { CANS, DISPLAY_ORDER, SECRET_CAN } from './cans';
import { bakeCans } from './canSprites';
import { createCanViewer } from './canViewer';
import { countCollected, loadCollection, saveCollection } from './collection';
import { drawBook, drawTray } from './hud';
import { collectParts } from './parts';
import { clearTextCache, context2d, makeCanvas, PIXEL_FONTS, rnd, sprite } from './pixels';
import { createMachineState } from './types';

const { ceil, floor, max, min, random, round } = Math;

const SOUND_ON = ['...k....k..', '..kk..k..k.', 'kkkk...k.k.', 'kkkk.k.k.k.', 'kkkk.k.k.k.', 'kkkk...k.k.', '..kk..k..k.', '...k....k..'];
const SOUND_OFF = ['...k.......', '..kk.......', 'kkkk.k...k.', 'kkkk..k.k..', 'kkkk...k...', 'kkkk..k.k..', '..kk.k...k.', '...k.......'];
const JACKPOT_RATE = 0.14;
const FRAME_MS = 31;
/** 창이 열려 있을 때는 뒤의 골목을 천천히 그린다 */
const DIALOG_FRAME_MS = 120;

/** 동전, 뽑기, 도감, 화면 크기와 정리를 맡는다. destroy()를 부르면 타이머도 소리도 남지 않는다. */
export function createVendingMachine(stage: HTMLElement) {
  const parts = collectParts(stage);
  const listeners = new AbortController();
  const { signal } = listeners;
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motion: Motion = { reduced: motionQuery.matches };
  const st = createMachineState();
  const audio = createAudio();
  const alley = createAlley(parts.scene, st, motion, audio);
  const viewer = createCanViewer(parts, motion, audio, signal);
  const trayG = context2d(parts.coinCanvas);
  const bookG = context2d(parts.bookCanvas);
  const got = loadCollection();
  const timers = new Set<number>();
  /** 나오기로 정해졌지만 아직 떨어지지 않은 숨은 캔 */
  const pendingGifts = new Set<number>();

  let sprites: CanSprite[] = [];
  let destroyed = false;
  let active = false;
  let frame = 0;
  let last = 0;
  let time = 3;
  let busy = false;
  let pets = 0;
  let knocks = 0;
  let lastCan: Can | null = null;
  let ledTimer = 0;
  let stageW = 0;
  let stageH = 0;
  let dpr = 0;
  /* P: 도트 하나의 CSS 픽셀 크기, ox와 oy: 캔버스가 놓인 자리 */
  let P = 3;
  let ox = 0;
  let oy = 0;
  /* 자판기의 왼쪽 위와 화면 가운데(도트) */
  let X = 0;
  let Y = 0;
  let cx = 0;

  function later(run: () => void, ms: number) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      run();
    }, ms);
    timers.add(id);
    return id;
  }
  function cancel(id: number) {
    window.clearTimeout(id);
    timers.delete(id);
  }
  const wait = (ms: number) => new Promise<void>((resolve) => void later(resolve, ms));
  const dialogOpen = () => parts.viewer.open || parts.catalog.open;

  /* ---------- LED ---------- */
  function setLed(message: string) {
    st.ledText = message;
    st.ledTime = 0;
  }
  function led(message: string, ms = 3200, quiet = false) {
    setLed(message);
    if (!quiet)
      parts.led.textContent = message;
    cancel(ledTimer);
    ledTimer = later(idle, ms);
  }
  function idle() {
    const now = new Date();
    const clock = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')} 営業中`;
    const message = st.credit ? '選んでね' : st.sun ? '東京、もうすぐ朝です' : clock;
    if (message !== st.ledText)
      setLed(message);
    cancel(ledTimer);
    ledTimer = later(idle, 8000);
  }
  function sync() {
    const n = countCollected(got);
    parts.count.textContent = `${n}/15`;
    parts.door.setAttribute('aria-label', st.out.length ? `缶を取り出す、${st.out.length}本` : '取り出し口、空');
    if (n === 15 && !st.sun) {
      st.sun = true;
      if (motion.reduced)
        st.dawn = 1;
      later(() => led('全部そろいました。雨が上がります', 8000), 600);
    }
  }

  /* ---------- 동전과 뽑기 ---------- */
  function insertCoin() {
    audio.unlock();
    if (st.credit)
      return led('もう入ってます');
    if (busy)
      return;
    busy = true;
    const from = parts.coinCanvas.getBoundingClientRect();
    const base = stage.getBoundingClientRect();
    st.coin = {
      x0: (from.left + from.width / 2 - base.left - ox) / P,
      y0: (from.top + from.height * 0.35 - base.top - oy) / P,
      t: motion.reduced ? 1 : 0,
    };
  }
  function stepCoin(dt: number) {
    if (!st.coin)
      return;
    st.coin.t += dt / 0.62;
    if (st.coin.t < 1)
      return;
    st.coin = null;
    busy = false;
    st.credit = true;
    audio.clink();
    if (!motion.reduced)
      alley.burst(X + 87, Y + 136, 12, ['#ffffff', '#ffe98a', '#a2e0cc'], 45);
    idle();
    parts.led.textContent = '100円入りました。飲み物を選んでください';
  }
  async function drop(id: number, ms = 700) {
    await wait(motion.reduced ? 50 : ms);
    st.out.push(id);
    audio.thunk();
    st.shake = motion.reduced ? 0 : 0.5;
    if (!motion.reduced)
      alley.burst(X + 36, Y + 150, 8, ['#ffffff', '#ffcb3d'], 35);
    sync();
  }
  async function buy(can: Can, slot: number) {
    audio.unlock();
    if (busy)
      return;
    if (!st.credit) {
      led(`${can.name} 100円`);
      audio.tone(196, 0.12);
      st.trayUp = motion.reduced ? 0 : 1;
      return;
    }
    busy = true;
    st.credit = false;
    audio.tone(1319, 0.08);
    st.hover = -1;
    const fall = { i: slot, t: 0 };
    st.falls.push(fall);
    await drop(can.id);
    st.falls = st.falls.filter((f) => f !== fall);

    const win = random() < JACKPOT_RATE;
    for (let k = 0; k < (motion.reduced ? 1 : 13); k++) {
      setLed(Array.from({ length: 4 }, () => floor(rnd(0, 10))).join(' '));
      audio.tone(800 + k * 40, 0.03, 0.02);
      await wait(75);
    }
    if (win) {
      led('7777 アタリ! もう1本', 4200);
      st.jackpot = 3.5;
      [784, 988, 1175, 1568].forEach((freq, i) => audio.tone(freq, 0.16, 0.05, 'square', i * 0.09));
      if (!motion.reduced)
        alley.burst(cx, Y + 60, 70, ['#ffcb3d', '#ff6a48', '#6cbce8', '#6cc060', '#ffffff'], 120);
      await drop(floor(rnd(0, 12)), 900);
    }
    else {
      led(`${[...String(floor(rnd(1000, 7000)))].join(' ')} ハズレ`, 1700);
    }
    busy = false;
  }

  /* ---------- 숨은 캔 ---------- */
  function gift(id: number, message: string) {
    if (got[id] || st.out.includes(id) || pendingGifts.has(id))
      return false;
    pendingGifts.add(id);
    led(message, 4500);
    void drop(id, 900).then(() => pendingGifts.delete(id));
    return true;
  }
  function petCat() {
    audio.unlock();
    audio.meow();
    pets++;
    st.pet = 0.35;
    for (let i = 0; i < 3; i++)
      st.parts.push({ kind: 'heart', x: X + rnd(38, 62), y: Y - rnd(20, 30), vx: rnd(-6, 6), vy: -rnd(16, 30), g: 0, l: rnd(0.8, 1.3) });
    if (pets >= 5 && gift(SECRET_CAN.cat, '猫がどいてくれました'))
      return;
    led(['ゴロゴロ', 'ニャー', 'もっと', 'そこそこ'][pets % 4], 1600);
  }
  function gazeTower() {
    audio.unlock();
    st.shine = 1;
    [523, 659, 784, 1047].forEach((freq, i) => audio.tone(freq, 0.3, 0.04, 'square', i * 0.1));
    if (!gift(SECRET_CAN.tower, 'タワーから何か転がってきた'))
      led('東京タワーがきらり');
  }
  function knock() {
    audio.unlock();
    knocks++;
    audio.thunk();
    st.shake = motion.reduced ? 0 : 0.6;
    if (knocks >= 7 && gift(SECRET_CAN.note, 'わかった、わかったよ'))
      return;
    led(['いたっ', 'やさしくして', '書いてあるでしょ', 'やめてってば', 'しつこいと…', 'もうすこしで…'][(knocks - 1) % 6], 1700);
  }

  /* ---------- 꺼내기와 도감 ---------- */
  function takeCan() {
    audio.unlock();
    const id = st.out.shift();
    if (id === undefined)
      return led('まだ空っぽです');
    got[id] = (got[id] ?? 0) + 1;
    lastCan = CANS[id];
    st.bookUp = motion.reduced ? 0 : 1;
    saveCollection(got);
    sync();
    audio.tone(523, 0.08);
    audio.tone(784, 0.2, 0.05, 'square', 0.08);
    viewer.show(CANS[id], sprites[id].label, got[id], true);
  }
  function shelfButton(can: Can) {
    const button = document.createElement('button');
    const caption = document.createElement('span');
    const count = got[can.id] ?? 0;
    const [canvas, g] = makeCanvas(15, 24);
    g.drawImage(sprites[can.id].small, 0, 0);
    button.type = 'button';
    button.disabled = !count;
    button.dataset.testid = `tokyo-vending-shelf-${can.id}`;
    caption.textContent = count ? can.name + (count > 1 ? ` ×${count}` : '') : can.hint ?? 'まだ出会っていない味';
    button.append(canvas, caption);
    button.addEventListener('click', () => {
      parts.catalog.close();
      viewer.show(can, sprites[can.id].label, count, false);
    });
    return button;
  }
  function openCatalog() {
    audio.unlock();
    parts.shelf.replaceChildren(...CANS.map(shelfButton));
    parts.catalog.showModal();
  }
  /** 바깥을 눌러 닫기. 안에서 끌기 시작해 바깥에서 손을 떼면 닫지 않는다 */
  function closeOnBackdrop(dialog: HTMLDialogElement) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dialog;
    }, { signal });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog && pressedOutside)
        dialog.close();
    }, { signal });
  }

  /* ---------- 화면 ---------- */
  function drawSoundIcon(on: boolean) {
    const g = context2d(parts.soundCanvas);
    g.clearRect(0, 0, 11, 8);
    g.drawImage(sprite(on ? SOUND_ON : SOUND_OFF, { k: '#0d0e1f' }), 0, 0);
  }
  function layout() {
    dpr = max(1, window.devicePixelRatio || 1);
    P = max(1.5, floor(min((stageH - 112) / 229, stageW / 118, 5) * dpr) / dpr);
    const cols = ceil(stageW / P);
    const w = cols + (cols % 2);
    const h = ceil(stageH / P);
    ox = floor((stageW - w * P) / 2);
    oy = stageH - h * P;
    const scene = alley.resize(w, h, round(112 / P), sprites);
    ({ X, Y, cx } = scene);
    Object.assign(parts.scene.style, {
      width: `${w * P}px`,
      height: `${h * P}px`,
      transform: `translate(${ox}px, ${oy}px)`,
    });
    parts.machine.style.setProperty('--u', `${P}px`);
    Object.assign(parts.machine.style, { left: `${ox + X * P}px`, top: `${oy + Y * P}px` });
    Object.assign(parts.tower.style, {
      left: `${ox + scene.tower.hitX * P}px`,
      top: `${max(0, oy + scene.tower.y * P)}px`,
      width: `${19 * P}px`,
      height: `${scene.tower.hitH * P}px`,
    });
    for (const canvas of [parts.coinCanvas, parts.bookCanvas])
      Object.assign(canvas.style, { width: `${canvas.width * P}px`, height: `${canvas.height * P}px` });
  }
  function draw() {
    const cover = lastCan ?? CANS.findLast((can) => got[can.id]);
    alley.render(time);
    drawTray(trayG, time, st, motion, alley.drawCoin);
    drawBook(bookG, st, countCollected(got), cover ? sprites[cover.id].small : null);
  }
  function build() {
    if (destroyed || !stageW)
      return;
    sprites = bakeCans();
    layout();
    draw();
  }
  function handleResize() {
    const { clientWidth, clientHeight } = stage;
    if (!clientWidth || !clientHeight)
      return;
    if (clientWidth === stageW && clientHeight === stageH && max(1, window.devicePixelRatio || 1) === dpr)
      return;
    stageW = clientWidth;
    stageH = clientHeight;
    alley.clearRain();
    layout();
    draw();
  }
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (!stageW || now - last < (dialogOpen() ? DIALOG_FRAME_MS : FRAME_MS))
      return;
    const dt = min(0.05, (now - last) / 1000);
    last = now;
    if (!motion.reduced)
      time += dt;
    alley.step(dt);
    stepCoin(dt);
    draw();
  }

  /** 화면에 보일 때만 그리고 소리를 낸다 */
  function setActive(next: boolean) {
    if (destroyed || next === active)
      return;
    active = next;
    audio.setActive(active);
    cancelAnimationFrame(frame);
    if (active)
      frame = requestAnimationFrame(tick);
  }

  /* ---------- 입력 ---------- */
  function click(button: HTMLButtonElement, run: () => void) {
    button.addEventListener('click', run, { signal });
  }
  function hover(button: HTMLButtonElement, enter: () => void, leave: () => void) {
    button.addEventListener('pointerenter', enter, { signal });
    button.addEventListener('focus', enter, { signal });
    button.addEventListener('pointerleave', leave, { signal });
    button.addEventListener('blur', leave, { signal });
  }
  parts.canButtons.forEach((button, slot) => {
    const can = CANS[DISPLAY_ORDER[slot]];
    hover(button, () => {
      st.hover = slot;
      if (!busy)
        led(can.name, 5000, true);
    }, () => {
      if (st.hover === slot)
        st.hover = -1;
    });
    click(button, () => void buy(can, slot));
  });
  hover(parts.coin, () => {
    st.trayHot = true;
  }, () => {
    st.trayHot = false;
  });
  hover(parts.book, () => {
    st.bookHot = true;
  }, () => {
    st.bookHot = false;
  });
  click(parts.coin, insertCoin);
  click(parts.book, openCatalog);
  click(parts.door, takeCan);
  click(parts.cat, petCat);
  click(parts.tower, gazeTower);
  click(parts.note, knock);
  click(parts.catalogClose, () => parts.catalog.close());
  click(parts.sound, () => {
    const on = audio.toggle();
    parts.sound.setAttribute('aria-pressed', String(on));
    drawSoundIcon(on);
  });
  closeOnBackdrop(parts.viewer);
  closeOnBackdrop(parts.catalog);
  parts.viewer.addEventListener('close', () => {
    if (st.out.length)
      led('もう1本あります');
    else
      idle();
  }, { signal });
  /* 고양이의 눈이 마우스를 따라간다 */
  stage.addEventListener('pointermove', (e) => {
    const base = stage.getBoundingClientRect();
    st.pointer = e.pointerType === 'mouse' ? { x: (e.clientX - base.left - ox) / P, y: (e.clientY - base.top - oy) / P } : null;
  }, { signal });
  stage.addEventListener('pointerleave', () => {
    st.pointer = null;
  }, { signal });
  motionQuery.addEventListener('change', () => {
    motion.reduced = motionQuery.matches;
    if (motion.reduced)
      alley.settle();
    audio.setDawn(st.dawn);
  }, { signal });
  window.addEventListener('resize', handleResize, { signal });
  const resizeObserver = new ResizeObserver(handleResize);

  function destroy() {
    destroyed = true;
    active = false;
    cancelAnimationFrame(frame);
    listeners.abort();
    resizeObserver.disconnect();
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    viewer.destroy();
    audio.destroy();
    parts.viewer.close();
    parts.catalog.close();
    clearTextCache();
  }

  /* ---------- 시작 ---------- */
  drawSoundIcon(true);
  sprites = bakeCans();
  handleResize();
  resizeObserver.observe(stage);
  sync();
  led('100円を入れてください', 7000);
  Promise.all(PIXEL_FONTS.map((font) => document.fonts.load(font, 'あ漢'))).then(build).catch(() => {});

  return { setActive, destroy };
}
export type VendingMachine = ReturnType<typeof createVendingMachine>;
