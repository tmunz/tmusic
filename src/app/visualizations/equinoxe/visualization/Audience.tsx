import { useMemo, useRef } from 'react';
import { DataTexture, FloatType, RedFormat } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { CENTER, CHIN, FIGURE_OFFSET, FIGURE_SLOTS, HEAD, HEIGHT, ROWS, WIDTH, figureRises, rowLevels } from './hall';

export interface AudienceProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

/** How far a front-row figure stands up fully (px of the painting); rows further back by less, as their figures are
 * smaller. */
const LIFT = 46;
/** By how much its bands have to be louder than in normal music (`typicalLevel`) for a figure to start standing up, and
 * to stand fully. In normal music they are louder than that half the time, by .06 one time in ten and by .11 one time
 * in a hundred. */
const SEATED = 0.03;
const STANDING = 0.12;
/** Seconds the audience takes to sit down again after the input stops. */
const CALM = 0.8;

/** How grainy the painting's gaps are (standard deviation per channel, of 255), for where the gaps' colour shows. */
const GRAIN = [9.3, 13.5, 16];

const rowValues = (of: (row: (typeof ROWS)[number], scale: number) => number) =>
  ROWS.map(row => of(row, row.pitch / ROWS[0].pitch));

export const Audience = ({ sampleProvider, width, height, intensity = 1 }: AudienceProps) => {
  const { current: imageUrls } = useRef({
    image: require('./painting.jpg'),
    fallback: require('./fallback.jpg'),
    owner: require('./owner.png'),
    bottom: require('./bottom.png'),
  });
  const rises = useMemo(
    () =>
      new DataTexture(new Float32Array(FIGURE_SLOTS * ROWS.length), FIGURE_SLOTS, ROWS.length, RedFormat, FloatType),
    []
  );
  const rows = useMemo(
    () => ({
      rowY: { value: ROWS.map(row => row.y) },
      rowPitch: { value: ROWS.map(row => row.pitch) },
      rowFirst: { value: ROWS.map(row => row.first) },
      rowTilt: { value: ROWS.map(row => row.tilt) },
      // the highest a figure of the row reaches standing up (intensity up to 2), and the lowest pixel of its paint
      rowTop: { value: rowValues((row, scale) => row.y - (HEAD + 2 * LIFT) * scale - Math.abs(row.tilt) * 650 - 4) },
      rowBottom: { value: ROWS.map(row => row.bottom) },
    }),
    []
  );
  const music = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    if (sampleProvider.active) {
      // how far the shown time has moved on from the newest sample (0 to 1)
      const shown = Math.min(Math.max(sampleProvider.position(now) - sampleProvider.received + 1, 0), 1);
      const levels = rowLevels(sampleProvider.samples, shown);
      (rises.image.data as Float32Array).set(figureRises(levels, SEATED, STANDING));
      rises.needsUpdate = true;
      music.current = 1;
    } else {
      // the audience stays as it was and sits down
      music.current *= Math.exp(-delta / CALM);
    }
    return {
      rises: { value: rises },
      lift: { value: LIFT * intensity * music.current },
      ...rows,
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="contain"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;

        #define ROWS ${ROWS.length}
        const float WIDTH = ${WIDTH.toFixed(1)};
        const float HEIGHT = ${HEIGHT.toFixed(1)};
        const float CENTER = ${CENTER.toFixed(1)};
        const float CHIN = ${CHIN.toFixed(1)};
        // the V's edges rise this steeply to the sides of its tip (painting px per px), drawn a little low to hold all
        // of it (px of the front row); beside it the face ends this far below the binoculars
        const float V_SLOPE = 0.95;
        const float V_MARGIN = 6.;
        const float CHEEK = 20.;
        const float PITCH = ${ROWS[0].pitch.toFixed(3)};
        const int OFFSET = ${FIGURE_OFFSET};
        const int SLOTS = ${FIGURE_SLOTS};
        // uniform noise of the gaps' standard deviation
        const vec3 GRAIN = vec3(${GRAIN.map(value => ((value / 255) * Math.sqrt(12)).toFixed(4)).join(', ')});

        // the painting without its title
        uniform sampler2D image;
        // what the painting shows where no figure paints at rest (its gaps, the stage), elsewhere the gaps' colour
        uniform sampler2D fallback;
        // whose paint each pixel is at rest: red the row + 1 (0 none), green the figure + OFFSET
        uniform sampler2D owner;
        // per row (front row at the top) and column, the lowest pixel of its paint: red high, green low byte
        uniform sampler2D bottom;
        // per figure (x: figure + OFFSET, y: row), how far it stands up (0 to 1)
        uniform sampler2D rises;
        uniform float rowY[ROWS];
        uniform float rowPitch[ROWS];
        uniform float rowFirst[ROWS];
        uniform float rowTilt[ROWS];
        uniform float rowTop[ROWS];
        uniform float rowBottom[ROWS];
        // px a front-row figure stands up at a full rise
        uniform float lift;

        int byteOf(float value) {
          return int(value * 255. + .5);
        }

        float bottomOf(int row, int column) {
          vec4 low = texelFetch(bottom, ivec2(column, ROWS - 1 - row), 0);
          return float(byteOf(low.r) * 256 + byteOf(low.g));
        }

        // whether the pixel at x, y (painting px, y down) is figure k of the row at rest
        bool owns(float x, float y, int row, int k) {
          ivec2 at = ivec2(clamp(int(x), 0, int(WIDTH) - 1), int(HEIGHT) - 1 - clamp(int(y), 0, int(HEIGHT) - 1));
          vec4 own = texelFetch(owner, at, 0);
          return byteOf(own.r) == row + 1 && byteOf(own.g) == k + OFFSET;
        }

        vec3 paint(float x, float y) {
          return texture2D(image, vec2(x / WIDTH, 1. - y / HEIGHT)).rgb;
        }

        void main() {
          vec2 p = vec2(vUv.x * WIDTH, (1. - vUv.y) * HEIGHT);
          int column = clamp(int(p.x), 0, int(WIDTH) - 1);
          // the pixel row of p
          float line = floor(p.y);
          vec3 color = vec3(0.);
          bool found = false;
          // front row first: the first figure whose paint lands here covers everything behind it
          for (int r = 0; r < ROWS && !found; r++) {
            if (p.y < rowTop[r] || line > rowBottom[r]) continue;
            float b = bottomOf(r, column);
            // below the row's paint in this column
            if (line > b) continue;
            float scale = rowPitch[r] / PITCH;
            float nearest = floor((p.x - rowFirst[r]) / rowPitch[r] + .5);
            for (int dk = -1; dk <= 1; dk++) {
              int k = int(nearest) + dk;
              if (k + OFFSET < 0 || k + OFFSET >= SLOTS) continue;
              float x = rowFirst[r] + float(k) * rowPitch[r];
              float anchor = rowY[r] + rowTilt[r] * (x - CENTER);
              float up = texelFetch(rises, ivec2(k + OFFSET, r), 0).r * lift * scale;
              // the face (head, binoculars and the white V under them) moves up rigidly: its lower edge follows the V
              float face = max(anchor + (CHIN + V_MARGIN) * scale - V_SLOPE * abs(p.x - x), anchor + CHEEK * scale);
              // how much of the figure the row in front leaves visible below its chin
              float tip = bottomOf(r, clamp(int(x), 0, int(WIDTH) - 1)) - (anchor + CHIN * scale);
              float y = p.y + up;
              if (tip >= up) {
                // below the face the body stretches down to the lowest of its paint in this column, to about twice
                // its height at the most
                float rigid = min(face, b - 1.);
                if (y > rigid) y = (p.y * (b - rigid) + up * b) / (b - rigid + up);
              }
              if (owns(p.x, y, r, k)) {
                color = paint(p.x, y);
                found = true;
                break;
              }
              // the chin is hidden by the row in front: the whole figure moves up, and what was hidden below its paint
              // comes from the nearest figure of the row painted there (the same figure, in the same light)
              if (y > b) {
                for (int j = 1; j <= 6 && !found; j++) {
                  float side = float(j % 2 == 1 ? (j + 1) / 2 : -j / 2);
                  float xj = p.x + side * rowPitch[r];
                  float yj = y + side * rowPitch[r] * rowTilt[r];
                  if (xj >= 0. && xj < WIDTH && owns(xj, yj, r, k + int(side))) {
                    color = paint(xj, yj);
                    found = true;
                  }
                }
                if (found) break;
              }
            }
          }
          if (!found) {
            color = texture2D(fallback, vUv).rgb;
            // where a figure has moved away, the gaps' colour is flat: give it their grain, fixed to the painting
            ivec2 at = ivec2(column, int(HEIGHT) - 1 - clamp(int(line), 0, int(HEIGHT) - 1));
            int was = byteOf(texelFetch(owner, at, 0).r) - 1;
            if (was >= 0 && line <= bottomOf(was, column)) {
              color += (fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453) - .5) * GRAIN;
            }
          }
          gl_FragColor = vec4(color, 1.);
        }`}
    />
  );
};
