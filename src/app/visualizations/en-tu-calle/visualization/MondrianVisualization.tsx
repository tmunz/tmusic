import { useCallback, useMemo } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { advance, click, createPainting, draw, rest } from './composition';
import { getOnset, isSilent, PARTS } from './onsets';
import { fragmentShader, MAX_BOXES } from './shaders/mondrian.gsgl';

// white, blue, red, yellow and the lines
const COLORS = ['#fffffa', '#225095', '#dd0100', '#fac901', '#000000'].map(hex =>
  [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
);
const MIN_SECONDS_BETWEEN_ONSETS = 0.25;
// The music writes the painting like a score: in this time from the left to the right, then from the left again,
// the lows at the bottom and the highs at the top.
const SECONDS_ACROSS = 4;
// how many moments of music are looked at in one go, when they came in faster than the pictures are drawn
const MAX_NEW_FRAMES = 12;

export interface MondrianVisualizationProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  borderWidth?: number;
}

export const MondrianVisualization = ({
  width,
  height,
  sampleProvider,
  borderWidth = 1.0,
}: MondrianVisualizationProps) => {
  const state = useMemo(
    () => ({
      painting: createPainting(),
      boxes: new Float32Array(MAX_BOXES * 4),
      colors: new Float32Array(MAX_BOXES * 3),
      frame: undefined as Float32Array | undefined,
      silent: true,
      time: 0,
      onsetTime: 0,
      startTime: 0,
    }),
    []
  );

  const getUniforms = useCallback(() => {
    const time = performance.now() / 1000;
    const frames = sampleProvider.samples;
    if (frames[0] !== state.frame) {
      const known = state.frame ? frames.indexOf(state.frame) : -1;
      state.frame = frames[0];
      state.silent = !sampleProvider.active || isSilent(frames);
      const fresh = known < 0 ? MAX_NEW_FRAMES : Math.min(known, MAX_NEW_FRAMES);
      for (let ago = fresh - 1; ago >= 0 && !state.silent; ago--) {
        const onset = getOnset(frames, ago);
        if (onset && time - state.onsetTime >= MIN_SECONDS_BETWEEN_ONSETS) {
          state.onsetTime = time;
          if (state.painting.resting) {
            state.startTime = time;
          }
          click(state.painting, width, height, {
            ...onset,
            x: ((time - state.startTime) / SECONDS_ACROSS) % 1,
            // a part of a single band tells no more than that: anywhere in its third
            y: (PARTS - onset.part - (onset.pitch ?? Math.random())) / PARTS,
          });
        }
      }
    }
    if (state.silent) {
      rest(state.painting);
    }
    advance(state.painting.root, Math.min(0.1, time - state.time));
    state.time = time;

    const boxes = draw(state.painting.root, width, height, borderWidth).slice(0, MAX_BOXES);
    boxes.forEach((box, i) => {
      state.boxes.set([box.left, box.top, box.right, box.bottom], i * 4);
      state.colors.set(COLORS[box.color], i * 3);
    });

    return {
      resolution: { value: { x: width, y: height } },
      boxes: { value: state.boxes },
      colors: { value: state.colors },
      count: { value: boxes.length },
    };
  }, [state, sampleProvider, width, height, borderWidth]);

  return (
    <ShaderImage
      objectFit="contain"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={fragmentShader}
    />
  );
};
