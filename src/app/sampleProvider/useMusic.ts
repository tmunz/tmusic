import { useRef } from 'react';
import { SampleProvider } from './SampleProvider';

/** Seconds in which the music takes over from the cover when it starts, and gives it back when it stops. */
const START = 0.6;
const END = 1.2;

/** To be read once per picture: `music` goes from 0 (the cover as it is) to 1, `lag` is the part of the newest sample that
 * has not been reached yet. */
export const useMusic = (sampleProvider: SampleProvider) => {
  const music = useRef(0);
  const lag = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  return () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    if (sampleProvider.active) {
      lag.current = Math.min(Math.max(sampleProvider.received - sampleProvider.position(now), 0), 1);
      music.current = Math.min(music.current + delta / START, 1);
    } else {
      music.current = Math.max(music.current - delta / END, 0);
    }
    return { music: music.current, lag: lag.current };
  };
};
