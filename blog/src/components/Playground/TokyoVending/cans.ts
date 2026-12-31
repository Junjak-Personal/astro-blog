import type { Ctx, Point } from './pixels';
import { TAU } from './pixels';

/* 캔 15종의 문구와 그림 */
interface CanSpec {
  name: string;
  /** 캔 앞면에 두 줄로 들어가는 이름 */
  label: [string, string];
  reading: string;
  hot?: boolean;
  /** 숨은 캔을 얻는 방법. 도감의 빈 칸에 나온다 */
  hint?: string;
  colors: [body: string, ink: string, accent: string];
  description: string;
  taste: string;
  ingredients: string;
  caution: string;
  icon: string[];
  art: (q: Ctx) => void;
}
export interface Can extends CanSpec {
  id: number;
}

function stroke(q: Ctx, w: number, c: string, f: () => void) {
  q.lineWidth = w;
  q.strokeStyle = c;
  q.lineCap = 'round';
  q.lineJoin = 'round';
  q.beginPath();
  f();
  q.stroke();
}
function dot(q: Ctx, x: number, y: number, r: number, c: string, ry = r) {
  q.fillStyle = c;
  q.beginPath();
  q.ellipse(x, y, r, ry, 0, 0, TAU);
  q.fill();
}
function roundBox(q: Ctx, x: number, y: number, w: number, h: number, r: number, c: string) {
  q.fillStyle = c;
  q.beginPath();
  q.roundRect(x, y, w, h, r);
  q.fill();
}
function poly(q: Ctx, c: string, p: Point[]) {
  q.fillStyle = c;
  q.beginPath();
  p.forEach((a) => q.lineTo(...a));
  q.fill();
}

const SPECS: CanSpec[] = [
  {
    name: '終電逃しコーヒー',
    label: ['終電逃し', 'コーヒー'],
    reading: 'しゅうでんのがしコーヒー',
    hot: true,
    colors: ['#5a3a2c', '#ffe0a0', '#d8402c'],
    description: '目の前でドアが閉まった終電の後ろ姿を、濃いめに抽出しました。',
    taste: '苦い。でも歩いてみると、夜風は悪くない。',
    ingredients: '全力疾走60%、脱力30%、豆10%',
    caution: 'タクシー代を思い出すと苦みが増します',
    icon: [
      '...........',
      '.sssssssss.',
      '.sccccccss.',
      '.sckcckcss.',
      '.sccccccss.',
      '.ggggggggg.',
      '.sysssssys.',
      '.sssssssss.',
      '..k.....k..',
      '.k.......k.',
      '...........',
    ],
    art(q) {
      roundBox(q, -70, -85, 140, 145, 18, '#dfe9ec');
      roundBox(q, -54, -68, 108, 62, 8, '#0d0e1f');
      roundBox(q, -70, 8, 140, 16, 0, '#6cc060');
      dot(q, -44, 40, 11, '#ffcb3d');
      dot(q, 44, 40, 11, '#ffcb3d');
      stroke(q, 8, '#ffe0a0', () => {
        q.moveTo(-40, 72);
        q.lineTo(-72, 108);
        q.moveTo(40, 72);
        q.lineTo(72, 108);
        q.moveTo(-54, 90);
        q.lineTo(54, 90);
      });
    },
  },
  {
    name: '月曜ゼロサイダー',
    label: ['月曜ゼロ', 'サイダー'],
    reading: 'げつようゼロサイダー',
    colors: ['#d4f8ea', '#1c5a34', '#d8402c'],
    description: '月曜成分を完全にカット。火曜は少量残っている場合があります。',
    taste: 'シュワッとくる。日曜の夜十時が一瞬止まる。',
    ingredients: '土曜70%、日曜の午前30%、月曜0%',
    caution: '効果は日曜の深夜0時までです',
    icon: [
      '..k.....k..',
      '.ggggggggg.',
      '.ggggggggg.',
      '.wwwwwwwww.',
      '.wrwwwwwrw.',
      '.wwrwwwrww.',
      '.wwwrwrwww.',
      '.wwwwrwwww.',
      '.wwwrwrwww.',
      '.wwrwwwrww.',
      '.wwwwwwwww.',
    ],
    art(q) {
      roundBox(q, -85, -85, 170, 170, 14, '#2f8a4c');
      roundBox(q, -72, -45, 144, 116, 6, '#fff');
      stroke(q, 16, '#d8402c', () => {
        q.moveTo(-42, -25);
        q.lineTo(42, 50);
        q.moveTo(42, -25);
        q.lineTo(-42, 50);
      });
      for (const x of [-45, 45]) roundBox(q, x - 7, -102, 14, 34, 4, '#0d0e1f');
    },
  },
  {
    name: '〆のラーメンスープ',
    label: ['〆のラーメン', 'スープ'],
    reading: 'しめのラーメンスープ',
    hot: true,
    colors: ['#d8402c', '#fff4d0', '#ffcb3d'],
    description: '二軒目のあと、必ず寄ったあの店の味。麺は入っていません。',
    taste: '濃い。明日の自分が何と言おうと、今は正しい。',
    ingredients: '豚骨79%、後悔20%、ねぎ1%',
    caution: '最初の一口はやけどに注意',
    icon: [
      '...w...w...',
      '..w...w....',
      '...w...w...',
      '...........',
      '.yyyyyyyyy.',
      '.yoyoyoyoy.',
      'kkkkkkkkkkk',
      '.ccccccccc.',
      '.ckckckckc.',
      '..ccccccc..',
      '...ccccc...',
    ],
    art(q) {
      for (let i = 0; i < 3; i++) {
        stroke(q, 9, '#ffcb3d', () => {
          for (let x = -70; x <= 70; x += 5) q.lineTo(x, -26 + i * 16 + Math.sin(x * 0.09 + i) * 8);
        });
      }
      poly(q, '#fff4d0', [
        [-95, 18],
        [95, 18],
        [62, 85],
        [-62, 85],
      ]);
      roundBox(q, -108, 10, 216, 18, 6, '#0d0e1f');
      stroke(q, 9, '#fff4d0', () => {
        for (const x of [-35, 5, 45]) {
          q.moveTo(x, -52);
          q.bezierCurveTo(x - 20, -70, x + 20, -85, x, -108);
        }
      });
    },
  },
  {
    name: '定時の風',
    label: ['定時の', '風'],
    reading: 'ていじのかぜ',
    colors: ['#6cbce8', '#161a33', '#ffffff'],
    description: 'エナジードリンクではありません。定時に会社を出たとき吹く、あの風です。',
    taste: '涼しい。肩が三センチほど下がった。',
    ingredients: '風100%',
    caution: '六時前に開けるとただの空気です',
    icon: [
      '......ww...',
      '.....w..w..',
      '........w..',
      'wwwwwwww...',
      '...........',
      '.wwwwwwwww.',
      '..........w',
      '.......w..w',
      '........ww.',
      'wwwwww.....',
      '......w....',
    ],
    art(q) {
      [
        [-95, -40, 70, 26],
        [-110, 0, 85, -30],
        [-80, 42, 45, 20],
      ].forEach(([x, y, e, r]) =>
        stroke(q, 15, '#fff', () => {
          q.moveTo(x, y);
          q.lineTo(e - 20, y);
          q.arc(e - 20, y - r, Math.abs(r), r > 0 ? Math.PI / 2 : -Math.PI / 2, r > 0 ? -Math.PI : Math.PI, r > 0);
        }),
      );
    },
  },
  {
    name: '縁側の麦茶',
    label: ['縁側の', '麦茶'],
    reading: 'えんがわのむぎちゃ',
    colors: ['#cf9860', '#3a2420', '#fff4d0'],
    description: '風鈴を聞きながら縁側で飲んだ、あの麦茶です。',
    taste: '香ばしい。どこかでセミが一度鳴いた。',
    ingredients: '麦40%、縁側30%、風鈴の音30%',
    caution: '眠くなることがあります',
    icon: [
      '.....k.....',
      '...bbbbb...',
      '..bwwwwwb..',
      '.bwrwwwrwb.',
      '.bwwwwwwwb.',
      '.bbbbbbbbb.',
      '.....k.....',
      '....ccc....',
      '....crc....',
      '....ccc....',
      '....ccc....',
    ],
    art(q) {
      stroke(q, 5, '#3a2420', () => {
        q.moveTo(0, -110);
        q.lineTo(0, 40);
      });
      q.fillStyle = '#b4e6f8';
      q.beginPath();
      q.arc(0, -40, 52, Math.PI * 0.85, Math.PI * 0.15);
      q.fill();
      dot(q, -20, -55, 12, '#d8402c');
      dot(q, 20, -45, 12, '#d8402c');
      roundBox(q, -52, -22, 104, 9, 3, '#3f7ec0');
      roundBox(q, -20, 30, 40, 78, 2, '#fff4d0');
      roundBox(q, -9, 42, 18, 40, 2, '#2f8a4c');
    },
  },
  {
    name: 'コンビニ前ビール味',
    label: ['コンビニ前', 'ビール味'],
    reading: 'コンビニまえビールあじ',
    colors: ['#2c5c9c', '#ffffff', '#ffcb3d'],
    description: 'コンビニの明かりの下で、立って飲む味。ノンアルコールです。',
    taste: '酔わない。なのに秘密をひとつ話しそうになった。',
    ingredients: '麦の香り50%、店の明かり25%、どうでもいい話25%',
    caution: '「もう一本だけ」にご注意ください',
    icon: [
      '..wwwwww...',
      '.wwwwwwww..',
      '.wwwwwwwwkk',
      '.yywyywyy.k',
      '.yyyyyyyy.k',
      '.yoyyoyoy.k',
      '.yyyyyyyy.k',
      '.yoyyoyoykk',
      '.yyyyyyyy..',
      '.yyyyyyyy..',
      '..oooooo...',
    ],
    art(q) {
      stroke(q, 15, '#fff', () => q.arc(55, 20, 30, -Math.PI / 2, Math.PI / 2));
      roundBox(q, -65, -45, 120, 135, 10, '#ffcb3d');
      for (const x of [-42, -10, 22]) roundBox(q, x, -10, 10, 78, 4, '#e09a28');
      dot(q, -42, -50, 30, '#fff');
      dot(q, 0, -62, 36, '#fff');
      dot(q, 38, -48, 26, '#fff');
    },
  },
  {
    name: '既読スルー炭酸水',
    label: ['既読スルー', '炭酸水'],
    reading: 'きどくスルーたんさんすい',
    colors: ['#ffffff', '#22284a', '#6cc060'],
    description: '返事はなく、泡だけがあります。',
    taste: 'ヒリヒリする。スマホを伏せたら少し楽になった。',
    ingredients: '水99%、「うん」1%',
    caution: '深夜の追いメッセージはお控えください',
    icon: [
      '.ggggggggg.',
      'ggggggggggg',
      'ggggggggggg',
      'ggkggkggkgg',
      'ggggggggggg',
      'ggggggggggg',
      '.ggggggggg.',
      '.......ggg.',
      '........gg.',
      '.k........g',
      'k.k..k.....',
    ],
    art(q) {
      roundBox(q, -90, -72, 180, 110, 26, '#6cc060');
      poly(q, '#6cc060', [
        [30, 30],
        [76, 30],
        [78, 76],
      ]);
      for (const x of [-42, 0, 42]) dot(q, x, -17, 12, '#22284a');
      for (const [x, y, r] of [
        [-70, 64, 10],
        [-36, 82, 7],
        [-6, 60, 8],
      ]) {
        stroke(q, 5, '#22284a', () => q.arc(x, y, r, 0, TAU));
      }
    },
  },
  {
    name: '午前三時ミルクティー',
    label: ['午前三時', 'ミルクティー'],
    reading: 'ごぜんさんじミルクティー',
    hot: true,
    colors: ['#ffc4d0', '#6a1420', '#fff4d0'],
    description: '感傷を200%配合。飲んだあとに書いた文章は、朝に読み返してください。',
    taste: '甘い。プレイリストが急に全部、自分の話になる。',
    ingredients: '紅茶30%、ミルク30%、昔の写真40%',
    caution: '開封後は送信ボタンを押さないでください',
    icon: [
      '...nnnnn...',
      '.nncccccnn.',
      '.ncccncccn.',
      'nccccnccccn',
      'nccccnccccn',
      'nccccnnnncn',
      'ncccccccccn',
      'ncccccccccn',
      '.ncccccccn.',
      '.nncccccnn.',
      '...nnnnn...',
    ],
    art(q) {
      dot(q, 0, -8, 92, '#6a1420');
      dot(q, 0, -8, 76, '#fff4d0');
      stroke(q, 13, '#6a1420', () => {
        q.moveTo(0, -60);
        q.lineTo(0, -8);
        q.lineTo(40, -8);
      });
      for (let i = 0; i < 4; i++) dot(q, Math.cos((i / 4) * TAU) * 62, Math.sin((i / 4) * TAU) * 62 - 8, 6, '#6a1420');
    },
  },
  {
    name: '梅雨明けソーダ',
    label: ['梅雨明け', 'ソーダ'],
    reading: 'つゆあけソーダ',
    colors: ['#3f7ec0', '#ffffff', '#ffcb3d'],
    description: '軒先のてるてる坊主が、ついに仕事をしました。今日の雨については知りません。',
    taste: '澄んでいる。傘をどこかに忘れてきた気がする。',
    ingredients: '晴れ間60%、炭酸30%、生乾きの靴下10%',
    caution: '雨の日に飲むと少し早いです',
    icon: [
      '....www....',
      '...wwwww...',
      '..wwwwwww..',
      '..wkwwwkw..',
      '..wwwwwww..',
      '...wrrrw...',
      '...yyyyy...',
      '..wwwwwww..',
      '.wwwwwwwww.',
      '.wwwwwwwww.',
      '.w.www.www.',
    ],
    art(q) {
      dot(q, 62, -68, 30, '#ffcb3d');
      poly(q, '#fff', [
        [-18, -5],
        [18, -5],
        [70, 95],
        [35, 82],
        [0, 98],
        [-35, 82],
        [-70, 95],
      ]);
      dot(q, 0, -38, 44, '#fff');
      dot(q, -16, -38, 6, '#161a33', 8);
      dot(q, 16, -38, 6, '#161a33', 8);
      stroke(q, 5, '#d8402c', () => q.arc(0, -30, 12, 0.3, Math.PI - 0.3));
      roundBox(q, -28, 0, 56, 12, 5, '#d8402c');
    },
  },
  {
    name: '初雪甘酒',
    label: ['初雪', '甘酒'],
    reading: 'はつゆきあまざけ',
    hot: true,
    colors: ['#dfe9ec', '#8a3034', '#3f7ec0'],
    description: '初雪の日に会おうという約束が、米粒のように浮かんでいます。',
    taste: '甘くて温かい。ふと窓の外を見てしまう。',
    ingredients: '米麹60%、米粒25%、守れなかった約束15%',
    caution: 'アルコールはなく、未練はあります',
    icon: [
      '.....b.....',
      '..b..b..b..',
      '...b.b.b...',
      '.b..bbb..b.',
      '..b.bbb.b..',
      'bbbbbbbbbbb',
      '..b.bbb.b..',
      '.b..bbb..b.',
      '...b.b.b...',
      '..b..b..b..',
      '.....b.....',
    ],
    art(q) {
      for (let i = 0; i < 6; i++) {
        q.save();
        q.translate(0, -8);
        q.rotate((i / 6) * TAU);
        stroke(q, 12, '#3f7ec0', () => {
          q.moveTo(0, 0);
          q.lineTo(0, -88);
          q.moveTo(-22, -74);
          q.lineTo(0, -50);
          q.lineTo(22, -74);
        });
        q.restore();
      }
    },
  },
  {
    name: 'おばあちゃんの抹茶',
    label: ['おばあちゃんの', '抹茶'],
    reading: 'おばあちゃんのまっちゃ',
    hot: true,
    colors: ['#2f8a4c', '#fff4d0', '#ffcb3d'],
    description: 'もう飲んだと言っても、もう一杯出てきます。',
    taste: 'ほろ苦い。「ご飯食べた？」と聞こえた気がする。',
    ingredients: '抹茶50%、和菓子10%、もっとお食べ40%',
    caution: '手ぶらでは帰れません',
    icon: [
      '...........',
      '....w.w....',
      '...w.w.....',
      '...........',
      '.kkkkkkkkk.',
      'klllllllllk',
      'knlllllllnk',
      '.knnnnnnnk.',
      '.knncnnnnk.',
      '..knnnnnk..',
      '...kkkkk...',
    ],
    art(q) {
      poly(q, '#5a3a2c', [
        [-92, -10],
        [92, -10],
        [64, 82],
        [-64, 82],
      ]);
      dot(q, 0, -10, 92, '#7e5238', 24);
      dot(q, 0, -9, 78, '#6cc060', 17);
      dot(q, -18, -12, 20, '#a2e0cc', 5);
      dot(q, 10, 38, 16, '#f0a860');
      stroke(q, 9, '#fff4d0', () => {
        for (const x of [-28, 18]) {
          q.moveTo(x, -48);
          q.bezierCurveTo(x - 20, -65, x + 20, -82, x, -102);
        }
      });
    },
  },
  {
    name: '山手線うたたねラテ',
    label: ['山手線', 'うたたねラテ'],
    reading: 'やまのてせんうたたねラテ',
    hot: true,
    colors: ['#6cc060', '#161a33', '#ffffff'],
    description: '一周して、元の場所。降りる駅はもう過ぎました。',
    taste: 'ぬくぬくする。隣の人の肩ではなかったと信じたい。',
    ingredients: 'ミルク50%、揺れ30%、暖かい座席20%',
    caution: '終点はありません',
    icon: [
      '..wwwwwww..',
      '.w.......w.',
      'w.kkkkk...w',
      'w....k....w',
      'w...k.kkk.w',
      'w..k....k.w',
      'w.kkkkkk..w',
      'w.....kkk.w',
      'w.........w',
      '.w.......w.',
      '..wwwwwww..',
    ],
    art(q) {
      stroke(q, 24, '#fff', () => q.ellipse(0, -5, 88, 72, 0, 0, TAU));
      for (let i = 0; i < 8; i++) dot(q, Math.cos((i / 8) * TAU) * 88, -5 + Math.sin((i / 8) * TAU) * 72, 7, '#2f8a4c');
      const z = (x: number, y: number, s: number) =>
        stroke(q, s * 0.28, '#161a33', () => {
          q.moveTo(x, y);
          q.lineTo(x + s, y);
          q.lineTo(x, y + s);
          q.lineTo(x + s, y + s);
        });
      z(-44, -14, 44);
      z(8, -34, 28);
      z(38, -50, 16);
    },
  },
  {
    name: '猫のおゆずり',
    label: ['猫の', 'おゆずり'],
    reading: 'ねこのおゆずり',
    hot: true,
    hint: '猫と仲良くなると',
    colors: ['#f0a860', '#3a2420', '#fff4d0'],
    description: '猫が下に敷いていた缶です。だから温かい。',
    taste: '香ばしい。猫が「ひと口だけ」という目で見ている。',
    ingredients: '体温38度、ゴロゴロ60%、毛 少々',
    caution: '毛は仕様です',
    icon: [
      'cc.......cc',
      'ccc.....ccc',
      'ccccccccccc',
      'ccccccccccc',
      'cckcccccKcc',
      'cckccccckcc',
      'ccccccccccc',
      'cccccrccccc',
      'ccckckckccc',
      '.ccccccccc.',
      '..ccccccc..',
    ],
    art(q) {
      poly(q, '#fff4d0', [
        [-78, 20],
        [-82, -88],
        [-26, -46],
        [26, -46],
        [82, -88],
        [78, 20],
      ]);
      dot(q, 0, 8, 80, '#fff4d0', 66);
      dot(q, -34, 0, 10, '#3a2420', 13);
      dot(q, 34, 0, 10, '#3a2420', 13);
      poly(q, '#d8402c', [
        [-10, 20],
        [10, 20],
        [0, 32],
      ]);
      stroke(q, 6, '#3a2420', () => {
        q.arc(-11, 34, 11, 0, Math.PI);
        q.moveTo(22, 34);
        q.arc(11, 34, 11, 0, Math.PI);
      });
    },
  },
  {
    name: '東京タワーの灯り',
    label: ['東京タワーの', '灯り'],
    reading: 'とうきょうタワーのあかり',
    hint: '東京タワーを見つめると',
    colors: ['#22284a', '#ffe0a0', '#ff6a48'],
    description: '明かりが消える直前の数秒を閉じ込めました。',
    taste: 'きらっとする。願い事をしたけど、内容は秘密。',
    ingredients: 'オレンジの光333、夜景50%、背伸び 少々',
    caution: '夜に飲むと帰りたくなくなります',
    icon: [
      '.....w.....',
      '.....r.....',
      '.....r.....',
      '....ooo....',
      '....r.r....',
      '....r.r....',
      '...ooooo...',
      '...r.r.r...',
      '..rr...rr..',
      '..r.....r..',
      '.rr.....rr.',
    ],
    art(q) {
      stroke(q, 10, '#ff6a48', () => {
        q.moveTo(0, -110);
        q.lineTo(0, -60);
        q.moveTo(-6, -60);
        q.quadraticCurveTo(-14, 30, -62, 95);
        q.moveTo(6, -60);
        q.quadraticCurveTo(14, 30, 62, 95);
        q.moveTo(-34, 55);
        q.lineTo(34, 55);
        q.moveTo(-24, 28);
        q.lineTo(34, 55);
        q.moveTo(24, 28);
        q.lineTo(-34, 55);
      });
      roundBox(q, -16, -62, 32, 14, 2, '#fff4d0');
      roundBox(q, -28, 0, 56, 20, 2, '#fff4d0');
    },
  },
  {
    name: '無名の缶',
    label: ['', ''],
    reading: 'むめいのかん',
    hint: '言うことを聞かないと',
    colors: ['#a8b8c4', '#4a5064', '#dfe9ec'],
    description: '何も書いてありません。何味かは、今日という日が決めます。',
    taste: '水だ。なのに不思議と、今日飲んだ中で一番おいしい。',
    ingredients: '不明',
    caution: 'ノック厳禁と書いたはずです',
    icon: ['...........'],
    art() {},
  },
];

export const CANS: Can[] = SPECS.map((spec, id) => ({ ...spec, id }));

/** 자판기에 진열된 순서 (캔 id) */
export const DISPLAY_ORDER = [1, 3, 0, 2, 4, 5, 7, 9, 6, 8, 10, 11];
export const SECRET_CAN = { cat: 12, tower: 13, note: 14 } as const;
