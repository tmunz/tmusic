import { SIZE } from './pieces';

/** The filled O in SOUNDS on the album cover. */
export const HOLE = { x: 0.502 * SIZE, y: 0.154 * SIZE, radius: 0.042 * SIZE };
export const SHOT_SECONDS = 0.35;
export const SILENCE_SECONDS = 0.8;
const SILENCE = 0.05;

export interface Shot {
  progress: number;
  playing: boolean;
  silentFor: number;
}

export const createShot = (): Shot => ({ progress: 0, playing: false, silentFor: 0 });

/** A connected audio source may still be paused; wait for sound, and tolerate brief gaps in music. */
export const advanceShot = (shot: Shot, frames: ArrayLike<ArrayLike<number>>, active: boolean, delta: number): void => {
  const elapsed = Math.max(0, delta);
  const latest = frames[0];
  let sounding = false;
  if (active && latest) {
    for (let band = 0; band < latest.length; band++) {
      if (latest[band] > SILENCE) {
        sounding = true;
        break;
      }
    }
  }

  if (!active) {
    shot.playing = false;
    shot.silentFor = 0;
  } else if (sounding) {
    shot.playing = true;
    shot.silentFor = 0;
  } else {
    // Only the part of this frame after the silence grace belongs to the reverse animation.
    const before = shot.silentFor;
    shot.silentFor += elapsed;
    if (shot.playing && shot.silentFor >= SILENCE_SECONDS) {
      const forward = Math.max(0, SILENCE_SECONDS - before);
      shot.progress = Math.min(1, shot.progress + forward / SHOT_SECONDS);
      shot.progress = Math.max(0, shot.progress - (elapsed - forward) / SHOT_SECONDS);
      shot.playing = false;
      return;
    }
  }

  shot.progress = Math.min(1, Math.max(0, shot.progress + ((shot.playing ? 1 : -1) * elapsed) / SHOT_SECONDS));
};

/** The O punches open in place in about a tenth of a second, before the spray finishes spreading. */
export const getHole = (progress: number) => {
  const opened = Math.min(1, Math.max(0, progress / 0.28));
  return {
    x: HOLE.x,
    y: HOLE.y,
    scale: 1 - (1 - opened) ** 3,
  };
};
