export type LabWeatherMode = 'clear' | 'rain' | 'snow';

interface RainDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  color: string;
}

interface SplashDot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  color: string;
}

interface SnowFlake {
  x: number;
  y: number;
  vy: number;
  phase: number;
  amp: number;
  freq: number;
  large: boolean;
}

interface StarDot {
  x: number;
  y: number;
  phase: number;
  speed: number;
  color: string;
}

export class LabWeatherLayer {
  private readonly width: number;
  private readonly horizonY: number;
  private mode: LabWeatherMode;
  private rng = 0x5EED1234;
  private elapsed = 0;

  private readonly rain: RainDrop[] = [];
  private readonly splashes: SplashDot[] = [];
  private readonly snow: SnowFlake[] = [];
  private readonly stars: StarDot[] = [];

  constructor(width: number, horizonY: number, initialMode: LabWeatherMode = 'rain') {
    this.width = width;
    this.horizonY = horizonY;
    this.mode = initialMode;
    this.seedParticles();
  }

  private rand(): number {
    this.rng = (Math.imul(this.rng, 1664525) + 1013904223) >>> 0;
    return this.rng / 0x100000000;
  }

  private seedParticles(): void {
    const rainPalette = ['#5f85b8', '#7fb1e6', '#9cd4ff', '#4b6b99'];
    for (let i = 0; i < 64; i++) {
      const foreground = i % 3 === 0;
      this.rain.push({
        x: this.rand() * this.width,
        y: this.rand() * this.horizonY,
        vx: foreground ? -26 : -17,
        vy: foreground ? 175 + this.rand() * 45 : 120 + this.rand() * 35,
        len: foreground ? 5 : 3,
        color: rainPalette[i % rainPalette.length]!,
      });
    }

    for (let i = 0; i < 54; i++) {
      this.snow.push({
        x: this.rand() * this.width,
        y: this.rand() * this.horizonY,
        vy: 14 + this.rand() * 20,
        phase: this.rand() * Math.PI * 2,
        amp: 6 + this.rand() * 10,
        freq: 1.1 + this.rand() * 1.4,
        large: i % 4 === 0,
      });
    }

    const starPalette = ['#cbd7ff', '#9bb8f5', '#ffe5b8'];
    for (let i = 0; i < 28; i++) {
      this.stars.push({
        x: Math.floor(this.rand() * this.width),
        y: Math.floor(4 + this.rand() * (this.horizonY - 52)),
        phase: this.rand() * Math.PI * 2,
        speed: 1.2 + this.rand() * 2.2,
        color: starPalette[i % starPalette.length]!,
      });
    }
  }

  setMode(mode: LabWeatherMode): void {
    this.mode = mode;
    if (mode !== 'rain') {
      this.splashes.length = 0;
    }
  }

  getParticleCount(): number {
    if (this.mode === 'rain')
      return this.rain.length + this.splashes.length;
    if (this.mode === 'snow')
      return this.snow.length;
    return this.stars.length;
  }

  update(dt: number, reducedMotion: boolean): void {
    const step = reducedMotion ? 0 : Math.min(dt, 0.05);
    this.elapsed += step;
    if (step <= 0)
      return;

    if (this.mode === 'rain') {
      for (let i = 0; i < this.rain.length; i++) {
        const r = this.rain[i]!;
        r.x += r.vx * step;
        r.y += r.vy * step;
        if (r.y >= this.horizonY) {
          if (this.splashes.length < 36 && this.rand() < 0.35) {
            this.splashes.push({
              x: r.x,
              y: this.horizonY - 1,
              vx: (this.rand() - 0.5) * 26,
              vy: -(16 + this.rand() * 18),
              age: 0,
              life: 0.22 + this.rand() * 0.14,
              color: r.color,
            });
          }
          r.y = -r.len - this.rand() * 24;
          r.x = this.rand() * (this.width + 24);
        }
        if (r.x < -8) {
          r.x += this.width + 16;
        }
      }

      for (let i = this.splashes.length - 1; i >= 0; i--) {
        const s = this.splashes[i]!;
        s.age += step;
        if (s.age >= s.life) {
          this.splashes.splice(i, 1);
          continue;
        }
        s.x += s.vx * step;
        s.y += s.vy * step;
        s.vy += 120 * step;
      }
    }
    else if (this.mode === 'snow') {
      for (let i = 0; i < this.snow.length; i++) {
        const f = this.snow[i]!;
        f.y += f.vy * step;
        f.x += Math.sin(this.elapsed * f.freq + f.phase) * f.amp * step;
        if (f.y >= this.horizonY) {
          f.y = -3 - this.rand() * 18;
          f.x = this.rand() * this.width;
        }
        if (f.x < -4)
          f.x += this.width + 8;
        if (f.x > this.width + 4)
          f.x -= this.width + 8;
      }
    }
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.mode === 'clear') {
      for (let i = 0; i < this.stars.length; i++) {
        const st = this.stars[i]!;
        const blink = 0.45 + 0.55 * Math.sin(this.elapsed * st.speed + st.phase);
        if (blink < 0.35)
          continue;
        ctx.fillStyle = st.color;
        ctx.fillRect(st.x, st.y, 1, 1);
      }
      return;
    }

    if (this.mode === 'rain') {
      for (let i = 0; i < this.rain.length; i++) {
        const r = this.rain[i]!;
        const px = Math.round(r.x);
        const py = Math.round(r.y);
        ctx.fillStyle = r.color;
        for (let k = 0; k < r.len; k++) {
          const sy = py - k;
          if (sy < 0 || sy >= this.horizonY)
            continue;
          const sx = px + Math.floor(k * 0.25);
          ctx.fillRect(sx, sy, 1, 1);
        }
      }
      for (let i = 0; i < this.splashes.length; i++) {
        const s = this.splashes[i]!;
        ctx.fillStyle = s.color;
        ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      }
      return;
    }

    for (let i = 0; i < this.snow.length; i++) {
      const f = this.snow[i]!;
      const px = Math.round(f.x);
      const py = Math.round(f.y);
      if (py < 0 || py >= this.horizonY)
        continue;
      ctx.fillStyle = f.large ? '#e8f1ff' : '#a8c2e8';
      ctx.fillRect(px, py, f.large ? 2 : 1, f.large ? 2 : 1);
    }
  }
}
