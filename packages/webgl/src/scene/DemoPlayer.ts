import type { FrameSnapshot } from '@constructive-3d/core';

import type { DemoFrames } from './DemoFrames';

export class DemoPlayer {
  private start?: { frame: number; time: number };
  private frame = 0;

  constructor(private readonly playback: DemoFrames, private readonly draw: (frame: FrameSnapshot) => void) {
    draw(playback.frames[0]);
  }

  get playing(): boolean { return this.start !== undefined; }
  get lastFrame(): number { return this.playback.frames.length - 1; }

  pause(): void {
    this.start = undefined;
  }

  play(time: number): void {
    if (this.playing) return;
    if (this.frame === this.lastFrame) this.seek(0);
    this.start = { frame: this.frame, time };
  }

  restart(time: number): void {
    this.seek(0);
    this.play(time);
  }

  seek(frame: number): void {
    this.pause();
    this.show(Math.max(0, Math.min(this.lastFrame, Math.round(frame))));
  }

  advance(time: number): void {
    if (!this.start) return;
    const elapsed = Math.max(0, time - this.start.time);
    const frame = this.start.frame + Math.floor(elapsed * this.playback.fps / 1000);
    this.show(Math.min(frame, this.lastFrame));
    if (this.frame === this.lastFrame) this.pause();
  }

  private show(frame: number): void {
    if (frame === this.frame) return;
    this.draw(this.playback.frames[frame]);
    this.frame = frame;
  }
}
