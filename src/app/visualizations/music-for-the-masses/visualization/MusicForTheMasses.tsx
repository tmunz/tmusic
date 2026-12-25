import { useRef } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';

export interface MusicForTheMassesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

const SIZE_RATIO = 0.8;
// the part of the frequency bands, from the lowest on, that counts as the lows (the bands are equally wide)
const LOWS = 0.03;

// The level of the lows at each moment that is known, the latest first: of all the lowest bands together.
// A single band is not to be relied on: with many bands, the analyzer leaves some of them empty, the lowest one first.
export const getLows = (frames: ArrayLike<ArrayLike<number>>): Float32Array => {
  const lows = new Float32Array(frames.length);
  if (frames.length === 0 || frames[0].length === 0) {
    return lows;
  }
  const lowBands = Math.max(1, Math.round(frames[0].length * LOWS));
  for (let i = 0; i < frames.length; i++) {
    let sum = 0;
    for (let band = 0; band < lowBands; band++) {
      sum += frames[i][band];
    }
    lows[i] = sum / lowBands;
  }
  return lows;
};

const lowsOf = (sampleProvider?: SampleProvider) => getLows(sampleProvider?.samples ?? []);
const oneColumn = () => 1;
const momentsOf = (sampleProvider?: SampleProvider) => sampleProvider?.sampleSize ?? 0;

export const MusicForTheMasses = ({ sampleProvider, canvas, intensity = 1 }: MusicForTheMassesProps) => {
  const [lowsTexture, updateLowsTexture] = useSampleProviderTexture(sampleProvider, lowsOf, oneColumn, momentsOf);
  const { current: imageUrls } = useRef({
    image: require('./speaker.png'),
  });

  const getUniforms = () => {
    updateLowsTexture();
    // without sound, the cover is left as it is
    const isActive = sampleProvider.active;
    const lows = getLows(sampleProvider.samples);
    const lowsUsual = lows.reduce((sum, value) => sum + value, 0) / Math.max(lows.length, 1);
    return {
      lowsData: { value: lowsTexture },
      lowsCount: { value: lowsTexture.image.height },
      lowsUsual: { value: isActive ? lowsUsual : 0 },
      lag: { value: sampleProvider.received - sampleProvider.position(performance.now()) },
      intensity: { value: isActive ? intensity : 0 },
    };
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <ShaderImage
        imageUrls={imageUrls}
        objectFit="contain"
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        getUniforms={getUniforms}
        fragmentShader={`
          precision mediump float;

          uniform sampler2D image;
          varying vec2 vUv;
          varying vec2 vSize;
          // the level of the lows, a row per moment (the latest first)
          uniform sampler2D lowsData;
          uniform float lowsCount;
          uniform float lowsUsual;
          uniform float lag;
          uniform float intensity;

          // where the light comes from (as in the photo: the top left)
          const vec2 LIGHT = vec2(-.6, .8);
          // how strongly a ring's flanks catch or lose the light
          const float RELIEF = 1.;

          float lowsAt(float row) {
            float r = clamp(row, 0., lowsCount - 1.);
            return texture2D(lowsData, vec2(.5, (r + .5) / lowsCount)).r;
          }

          // the lows at a fractional row of the history (0 the latest), smooth over the rows (a cubic B-spline):
          // the level and how much it changes per row
          vec2 lows(float row) {
            float r = floor(row), f = row - r, g = 1. - f;
            float a = lowsAt(r - 1.), b = lowsAt(r), c = lowsAt(r + 1.), d = lowsAt(r + 2.);
            float level = (g * g * g * a + (3. * f * f * f - 6. * f * f + 4.) * b
              + (-3. * f * f * f + 3. * f * f + 3. * f + 1.) * c + f * f * f * d) / 6.;
            float change = (-g * g * a + (3. * f * f - 4. * f) * b + (-3. * f * f + 2. * f + 1.) * c + f * f * d) / 2.;
            return vec2(level, change);
          }

          // transparent beyond its edges
          vec4 cover(vec2 uv) {
            if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
            return texture2D(image, uv);
          }

          // rings from the middle to the edge: the further out, the longer ago the lows that push it. The whole
          // history spans the horn from its throat to its rim, so the sample size sets how fast the rings travel;
          // they glide on between two samples
          vec4 ripple(vec2 uv) {
            vec2 fromCenter = (uv - .5) * vec2(vSize.x / max(vSize.y, 1.), 1.);
            float reach = length(fromCenter) * 2.;
            float rows = lowsCount - 1.;
            vec2 low = lows(reach * rows + lag - 1.);
            float push = (low.x - lowsUsual) * 8.;
            float wave = push / sqrt(1. + push * push);
            vec2 outwards = normalize(uv - .5 + vec2(.00001));
            vec4 color = cover(uv - outwards * wave * .035 * intensity);
            color.rgb *= 1. + .35 * intensity * max(wave, 0.) * (1. - reach * .5);
            // the ring stands out of the horn: the flank that faces the light gets brighter, the other one darker
            float steep = .035 * 8. * low.y * rows * 2. / pow(1. + push * push, 1.5);
            color.rgb *= 1. - RELIEF * intensity * steep * dot(outwards, normalize(LIGHT));
            return color;
          }

          void main() {
            gl_FragColor = ripple(vUv);
          }
        `}
      />
    </div>
  );
};
