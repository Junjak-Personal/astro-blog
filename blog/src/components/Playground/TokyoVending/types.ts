export type LabLocale = 'ko' | 'en' | 'jp';

/** OS의 움직임 줄이기 설정. 바뀌면 같은 객체의 값이 바뀐다 */
export interface Motion {
  reduced: boolean;
}

interface ParticleBase {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  /** 남은 수명(초) */
  l: number;
}
export type Particle
  = | (ParticleBase & { kind: 'spark'; c: string; s: number })
    | (ParticleBase & { kind: 'heart' });

/** 자판기 조작과 그리기가 함께 쓰는 상태. 시간 값은 모두 초 단위로 줄어든다 */
export interface MachineState {
  /** 100엔이 들어가 있는지 */
  credit: boolean;
  /** 꺼내는 곳에 쌓인 캔 id */
  out: number[];
  /** 진열대에서 떨어지는 중인 칸 */
  falls: { i: number; t: number }[];
  /** 접시에서 투입구로 날아가는 동전 */
  coin: { x0: number; y0: number; t: number } | null;
  parts: Particle[];
  ledText: string;
  ledTime: number;
  hover: number;
  pointer: { x: number; y: number } | null;
  jackpot: number;
  shake: number;
  pet: number;
  shine: number;
  /** 15종을 모두 모으면 비가 그치고 dawn이 0에서 1로 간다 */
  sun: boolean;
  dawn: number;
  trayHot: boolean;
  trayUp: number;
  bookHot: boolean;
  bookUp: number;
}

export function createMachineState(): MachineState {
  return {
    credit: false,
    out: [],
    falls: [],
    coin: null,
    parts: [],
    ledText: '100円を入れてください',
    ledTime: 0,
    hover: -1,
    pointer: null,
    jackpot: 0,
    shake: 0,
    pet: 0,
    shine: 0,
    sun: false,
    dawn: 0,
    trayHot: false,
    trayUp: 0,
    bookHot: false,
    bookUp: 0,
  };
}
