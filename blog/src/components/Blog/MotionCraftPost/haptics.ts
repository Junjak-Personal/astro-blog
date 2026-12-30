type HapticKind = 'tick' | 'snap' | 'pop';

class TactileAudio {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined')
      return null;
    const AudioCtx = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx)
      return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  /**
   * Synchronously unlocks Web Audio inside an iOS Safari touch/pointer gesture.
   * Safe to call repeatedly before playback.
   */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx)
      return;
    if (ctx.state !== 'running') {
      void ctx.resume().catch(() => {});
      // Trigger a 1-sample silent buffer to satisfy older iOS WebKit unlock checks
      try {
        const buffer = ctx.createBuffer(1, 1, 22050);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start(0);
      }
      catch {
        // Ignore if context is closed or restricted
      }
    }
  }

  private triggerTone(ctx: AudioContext, kind: HapticKind): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'tick') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1150, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.022);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.028);
      return;
    }

    if (kind === 'snap') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.048);
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.052);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.058);
      return;
    }

    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(680, now + 0.04);
    gain.gain.setValueAtTime(0.065, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  play(kind: HapticKind, enabled: boolean): void {
    if (!enabled)
      return;
    const ctx = this.ensureContext();
    if (!ctx)
      return;

    if (ctx.state === 'running') {
      this.triggerTone(ctx, kind);
      return;
    }

    // iOS Safari may report 'suspended' or 'interrupted' until resume() resolves inside gesture
    void ctx.resume()
      .then(() => {
        if (ctx.state === 'running') {
          this.triggerTone(ctx, kind);
        }
      })
      .catch(() => {});
  }
}

export const tactileAudio = new TactileAudio();
