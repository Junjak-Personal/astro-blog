import type { Ctx } from './pixels';
import { context2d, curve, ellipse, line, makeCanvas, outline, rect, sprite, TAU, text } from './pixels';

const { cos, max, PI, round, sin, sqrt } = Math;

/* ---------- 자판기 ---------- */
export function bakeMachine() {
  const [c, g] = makeCanvas(100, 181);
  const O = '#161a33';
  rect(g, 2, 0, 96, 178, O);
  rect(g, 0, 2, 100, 174, O);
  rect(g, 1, 1, 98, 176, O);
  rect(g, 2, 1, 96, 175, '#dfe9ec');
  rect(g, 1, 2, 98, 173, '#dfe9ec');
  rect(g, 1, 2, 2, 173, '#ffffff');
  rect(g, 93, 2, 3, 173, '#a8b8c4');
  rect(g, 96, 2, 3, 173, '#74869a');
  rect(g, 2, 1, 94, 1, '#ffffff');
  rect(g, 1, 172, 98, 4, '#74869a');
  rect(g, 8, 178, 14, 3, O);
  rect(g, 78, 178, 14, 3, O);
  rect(g, 5, 4, 90, 19, O);
  rect(g, 6, 5, 88, 17, '#d8402c');
  rect(g, 6, 5, 88, 2, '#ff6a48');
  rect(g, 6, 20, 88, 2, '#a02028');
  text(g, '深夜自販機', 50, 6, 14, '#ffffff', 0.5, true);
  rect(g, 5, 25, 90, 102, O);
  rect(g, 6, 26, 88, 100, '#d4f8ea');
  for (let r = 0; r < 3; r++) {
    const y = 26 + r * 33;
    rect(g, 6, y, 88, 24, '#ffffff');
    rect(g, 6, y + 14, 88, 10, '#d4f8ea');
    rect(g, 6, y + 24, 88, 1, '#a2e0cc');
  }
  rect(g, 5, 129, 61, 15, O);
  rect(g, 68, 129, 27, 15, O);
  rect(g, 69, 130, 25, 13, '#a8b8c4');
  rect(g, 69, 130, 25, 1, '#ffffff');
  rect(g, 84, 132, 5, 9, '#4a5064');
  rect(g, 86, 133, 1, 7, '#0a0a16');
  rect(g, 72, 134, 8, 5, '#74869a');
  rect(g, 73, 135, 6, 3, '#4a5064');
  rect(g, 5, 146, 61, 26, O);
  rect(g, 6, 147, 59, 24, '#2e303e');
  rect(g, 69, 146, 26, 25, '#a86a18');
  rect(g, 68, 145, 26, 25, '#ffcb3d');
  rect(g, 68, 145, 26, 1, '#ffe98a');
  text(g, 'ノック', 81.5, 146, 7, '#a02028', 0.5);
  text(g, '厳禁', 80.5, 155, 11, '#a02028', 0.5, true);
  return c;
}

/* ---------- 고양이와 우산 ---------- */
/* 얼굴은 왼쪽 절반만 찍고 뒤집는다. 가운데 줄은 한 번만 쓴다 */
const FACE = [
  '..kk...........',
  '.kook..........',
  '.koook.........',
  '.kopook........',
  '.koppook.......',
  '.koppoookkkkkkk',
  '.kopoooooooOOOO',
  '.kooooooodOOOOd',
  'kooooooooodOOOd',
  'kOooooooooodooo',
  'kOOoooooooooooo',
  'kdddokkkkkooooo',
  'kOookgggggkoooo',
  'kddokgggggkoOOO',
  'kOookgggggkOwww',
  'kddookgggkOwwww',
  'kOOoookkkOwwwnn',
  'kOOOOOOOOwwwwnn',
  'kOqqOOOOwwwwwwn',
  '.kqqOOOwwwwwwwm',
  '.kOOOOwwwwwmwwm',
  '..kOOOwwwwwwmmw',
  '...kkOOwwwwwwww',
  '.....kkkwwwwwww',
  '........kkkkkkk',
];
const FUR: Record<string, string> = {
  k: '#3a2420',
  o: '#f0a860',
  O: '#ffc978',
  d: '#a86a18',
  w: '#fff4d0',
  p: '#ff9c88',
  q: '#ff9c88',
  g: '#6cc060',
  n: '#d8402c',
  m: '#7e5238',
};
export function bakeCat() {
  const full = FACE.map((r) => r + [...r].slice(0, 14).reverse().join(''));
  const head = sprite(full, FUR);
  const hg = context2d(head);
  for (const [x, y] of [
    [6, 9],
    [8, 10],
    [21, 9],
    [20, 10],
    [12, 10],
    [16, 10],
    [3, 15],
    [25, 15],
  ])
    rect(hg, x, y, 1, 1, '#ffe0a0');
  for (const x of [5, 19]) {
    rect(hg, x, 12, 5, 1, '#2f8a4c');
    rect(hg, x + 1, 15, 3, 1, '#a2e0cc');
  }
  /* 몸통: 등은 밝고 배와 허벅지 아래는 어둡다 */
  let [c, g] = makeCanvas(62, 34);
  ellipse(g, 33, 19, 20, 13, '#cf9860');
  ellipse(g, 33, 17, 19, 12, '#f0a860');
  ellipse(g, 31, 11, 13, 5, '#ffc978');
  ellipse(g, 31, 13, 14, 4, '#f0a860');
  ellipse(g, 45, 22, 9, 10, '#f0a860');
  ellipse(g, 43, 18, 5, 4, '#ffc978');
  ellipse(g, 43, 20, 6, 5, '#f0a860');
  for (let i = 0; i < 4; i++) {
    const x = 27 + i * 6;
    line(g, x, 6 + (i === 3 ? 2 : 0), x + 2, 11, '#a86a18', 2);
    line(g, x + 2, 11, x + 1, 16 - i, '#a86a18', 2);
    rect(g, x, 6 + (i === 3 ? 2 : 0), 1, 2, '#7e5238');
  }
  line(g, 48, 17, 52, 19, '#a86a18', 2);
  line(g, 49, 22, 53, 23, '#a86a18', 2);
  line(g, 49, 27, 53, 27, '#a86a18', 2);
  curve(g, 38, 17, 35, 25, 41, 31, '#a87048');
  curve(g, 38, 17, 42, 12, 48, 13, '#a87048');
  for (const [x, y] of [
    [22, 12],
    [24, 16],
    [30, 18],
    [34, 21],
    [28, 23],
    [40, 15],
    [46, 24],
    [43, 27],
    [36, 9],
  ]) {
    rect(g, x, y, 2, 1, '#ffe0a0');
    rect(g, x + 3, y + 2, 1, 1, '#cf9860');
  }
  ellipse(g, 45, 31, 8, 2, '#fff4d0');
  for (const x of [41, 44, 47]) rect(g, x, 30, 1, 3, '#cf9860');
  ellipse(g, 22, 24, 8, 8, '#fff4d0');
  for (let i = 0; i < 5; i++) rect(g, 18 + i * 2, 25 + (i % 2) * 2, 1, 3, '#ffe0a0');
  for (const x of [9, 20]) {
    ellipse(g, x, 30, 5, 3, '#fff4d0');
    rect(g, x - 4, 27, 8, 1, '#ffffff');
    for (const d of [-2, 1]) rect(g, x + d, 30, 1, 3, '#cf9860');
    rect(g, x - 4, 33, 9, 1, '#a2e0cc');
  }
  rect(g, 26, 33, 28, 1, '#72bba6');
  const body = outline(c, '#3a2420');
  /* 우산: 바깥 천, 살, 안쪽 그늘 */
  [c, g] = makeCanvas(66, 30);
  for (let j = 0; j < 22; j++) {
    const k = round(31 * sqrt(max(0, 1 - ((21 - j) / 22) ** 2)));
    rect(g, 32 - k, j + 2, k * 2 + 1, 1, '#ffcb3d');
  }
  for (let j = 0; j < 22; j++) {
    const q = sqrt(max(0, 1 - ((21 - j) / 22) ** 2));
    const y = j + 2;
    rect(g, 32 - 31 * q, y, 31 * q * 0.42, 1, '#ffe98a');
    rect(g, 32 + 12 * q, y, 10 * q, 1, '#e09a28');
    rect(g, 32 + 22 * q, y, 9 * q + 1, 1, '#a86a18');
  }
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 5; i++) ellipse(g, 7 + i * 12.5, 25, 6, 4, '#000');
  g.globalCompositeOperation = 'destination-over';
  ellipse(g, 32, 20, 29, 4, '#7e5238');
  ellipse(g, 32, 22, 24, 3, '#5a3a2c');
  g.globalCompositeOperation = 'source-over';
  for (const [x, c2] of [
    [13, '#fff4d0'],
    [26, '#ffe98a'],
    [38, '#a86a18'],
    [51, '#7e5238'],
  ] as const)
    curve(g, 32, 2, 32 + (x - 32) * 0.9, 7, x, 21, c2);
  ellipse(g, 18, 11, 4, 2, '#fff4d0');
  rect(g, 14, 14, 2, 3, '#ffffff');
  rect(g, 31, 0, 3, 3, '#5a3a2c');
  const umbrella = outline(c, '#161a33');
  return { head, body, umbrella };
}

/* ---------- 100엔 동전: 앞은 숫자, 뒤는 벚꽃 ---------- */
function blossom(g: Ctx, x: number, y: number) {
  const p = [0, 1, 2, 3, 4].map((i) => {
    const a = -PI / 2 + (i / 5) * TAU;
    return [x + cos(a) * 5.2, y + sin(a) * 5.2, a];
  });
  for (const q of p) ellipse(g, q[0], q[1], 3, 3, '#4a5064');
  ellipse(g, x, y, 3, 3, '#4a5064');
  for (const q of p) {
    ellipse(g, q[0], q[1], 2, 2, '#ffffff');
    rect(g, x + cos(q[2]) * 7.3, y + sin(q[2]) * 7.3, 1, 1, '#4a5064');
    line(g, x + cos(q[2]) * 2, y + sin(q[2]) * 2, x + cos(q[2]) * 4, y + sin(q[2]) * 4, '#a8b8c4');
  }
  rect(g, x - 1, y, 3, 1, '#ffffff');
  rect(g, x, y - 1, 1, 3, '#ffffff');
}
export function bakeCoin() {
  return [0, 1].map((f) => {
    const [c, g] = makeCanvas(27, 27);
    ellipse(g, 13, 13, 13, 13, '#161a33');
    ellipse(g, 13, 13, 12, 12, '#74869a');
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      if (i % 2)
        rect(g, 13 + cos(a) * 12, 13 + sin(a) * 12, 1, 1, '#dfe9ec');
    }
    ellipse(g, 13, 13, 11, 11, '#ffffff');
    ellipse(g, 14, 14, 10, 10, '#74869a');
    ellipse(g, 13, 13, 10, 10, '#a8b8c4');
    ellipse(g, 12, 12, 9, 9, '#dfe9ec');
    ellipse(g, 14, 15, 8, 7, '#a8b8c4');
    ellipse(g, 12, 13, 8, 7, '#dfe9ec');
    if (f) {
      blossom(g, 13, 13);
    }
    else {
      const D = (x: number, p: string[]) => p.forEach((r, j) => [...r].forEach((k, i) => k === '1' && rect(g, x + i, 8 + j, 1, 1, '#4a5064')));
      const Z = ['0110', '1111', '1001', '1001', '1001', '1001', '1001', '1111', '0110'];
      g.save();
      D(5, ['011', '111', '011', '011', '011', '011', '011', '011', '111']);
      D(10, Z);
      D(16, Z);
      g.restore();
      for (const [x, y] of [
        [8, 9],
        [13, 9],
        [14, 9],
        [13, 15],
        [19, 9],
        [20, 9],
      ])
        rect(g, x - 1, y - 2, 1, 1, '#ffffff');
      for (let i = 0; i < 4; i++) rect(g, 8 + i * 3, 19, 2, 1, '#74869a');
      for (let i = 0; i < 3; i++) rect(g, 10 + i * 3, 21, 2, 1, '#74869a');
    }
    rect(g, 5, 6, 3, 1, '#ffffff');
    rect(g, 4, 7, 2, 2, '#ffffff');
    return c;
  });
}
export const bakeHeart = () => sprite(['.rr.rr.', 'rwrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'], { r: '#ff6a48', w: '#fff' });
