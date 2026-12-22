import { useRef } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';

export interface MusicForTheMassesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

const SIZE_RATIO = 0.6;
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
          uniform float intensity;

          // moment: 0 (now) to 1 (the oldest that is known)
          float lows(float moment) {
            float y = clamp(moment, 0., 1.) * (lowsCount - 1.);
            float before = floor(y);
            float after = min(before + 1., lowsCount - 1.);
            float earlier = texture2D(lowsData, vec2(.5, (before + .5) / lowsCount)).r;
            float later = texture2D(lowsData, vec2(.5, (after + .5) / lowsCount)).r;
            return mix(earlier, later, y - before);
          }

          // transparent beyond its edges
          vec4 cover(vec2 uv) {
            if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
            return texture2D(image, uv);
          }

          // rings from the middle to the edge: the further out, the longer ago the lows that push it
          vec4 ripple(vec2 uv) {
            vec2 fromCenter = (uv - .5) * vec2(vSize.x / max(vSize.y, 1.), 1.);
            float reach = length(fromCenter) * 1.4;
            float wave = clamp((lows(reach) - lowsUsual) * 8., -1., 1.);
            vec2 outwards = normalize(uv - .5 + vec2(.00001));
            vec4 color = cover(uv - outwards * wave * .035 * intensity);
            color.rgb *= 1. + .35 * intensity * max(wave, 0.) * (1. - reach * .5);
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
