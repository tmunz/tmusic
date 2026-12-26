import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { CENTRE, pouring, SOFTNESS, STREAM, THRESHOLD, THRESHOLD_RISE } from './light';

export interface StreamProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
  threshold?: number;
  contrast?: number;
  thresholdRise?: number;
}

/** Seconds the stream takes to run dry after the input stops. */
const CALM = 1;
/** Over how many samples each moment of the history is smoothed, and over how many bands (Gaussians' sigmas): the
 * music pours in rounded, flowing shapes. */
const SMOOTH = 5;
const BAND_SMOOTH = 1.2;

/** How far the shown time has moved on from the newest sample (0 to 1). */
const shownOf = (sampleProvider?: SampleProvider) =>
  sampleProvider
    ? Math.min(Math.max(sampleProvider.position(performance.now()) - sampleProvider.received + 1, 0), 1)
    : 0;

export const Stream = ({
  sampleProvider,
  width,
  height,
  intensity = 1,
  threshold = THRESHOLD,
  contrast = 1,
  thresholdRise = THRESHOLD_RISE,
}: StreamProps) => {
  // each channel's history, newest first; in mono the right one is silent and the left one pours to both sides
  const [leftTexture, updateLeftTexture] = useSampleProviderTexture(sampleProvider, sp =>
    pouring(sp?.samplesLeft ?? [], shownOf(sp), SMOOTH, BAND_SMOOTH)
  );
  const [rightTexture, updateRightTexture] = useSampleProviderTexture(sampleProvider, sp =>
    pouring(sp?.samplesRight ?? [], shownOf(sp), SMOOTH, BAND_SMOOTH)
  );
  const { current: imageUrls } = useRef({ image: require('./painting.jpg') });
  const music = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    if (sampleProvider.active) {
      updateLeftTexture();
      updateRightTexture();
      music.current = 1;
    } else {
      // the stream stays as it was and runs dry
      music.current *= Math.exp(-delta / CALM);
    }
    return {
      left: { value: leftTexture },
      right: { value: rightTexture },
      historySize: { value: { x: leftTexture.image.width, y: leftTexture.image.height } },
      stereo: { value: sampleProvider.stereo ? 1 : 0 },
      lag: { value: sampleProvider.received - sampleProvider.position(now) },
      gain: { value: intensity },
      threshold: { value: threshold },
      thresholdRise: { value: thresholdRise },
      softness: { value: SOFTNESS / Math.max(contrast, 0.01) },
      music: { value: music.current },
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

        // the cover without its light
        uniform sampler2D image;
        // each channel's history, newest row first, bands across
        uniform sampler2D left;
        uniform sampler2D right;
        uniform vec2 historySize;
        uniform float stereo;
        // how far the newest sample is ahead of the shown time (0 to 1)
        uniform float lag;
        uniform float gain;
        // the level at which a band starts to pour, and how much louder it has to be to pour fully (the contrast)
        uniform float threshold;
        // how much higher the threshold is at the cover's bottom edge than at the horizon
        uniform float thresholdRise;
        uniform float softness;
        // 1 while music comes in, fading to 0 after it stops
        uniform float music;

        // on the cover (x to the right, y down): the stream's middle, the horizon, how far its highest bands lie
        const vec3 STREAM = vec3(${STREAM.x}, ${STREAM.top}, ${STREAM.spread});
        // the bands' layout: the lowest ones in a narrow strip in the middle
        const float CENTRE = ${CENTRE};
        // the painted stream's colour near the horizon and at the cover's bottom edge
        const vec3 TOP = vec3(1., .9, .89);
        const vec3 BOTTOM = vec3(.96, .77, .75);

        float texel(sampler2D data, vec2 at) {
          return texture2D(data, (clamp(at, vec2(0.), historySize - 1.) + .5) / historySize).r;
        }

        vec4 bspline(float t) {
          float s = 1. - t;
          return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., -3. * t * t * t + 3. * t * t + 3. * t + 1., t * t * t) / 6.;
        }

        float rowAt(sampler2D data, vec4 w, float band, float row) {
          return w.x * texel(data, vec2(band - 1., row)) + w.y * texel(data, vec2(band, row))
            + w.z * texel(data, vec2(band + 1., row)) + w.w * texel(data, vec2(band + 2., row));
        }

        // a value of a channel's history between its bands and rows: a cubic B-spline both ways, smooth everywhere
        float history(sampler2D data, vec2 at) {
          vec2 i = floor(at);
          vec4 wx = bspline(at.x - i.x);
          vec4 wy = bspline(at.y - i.y);
          return wy.x * rowAt(data, wx, i.x, i.y - 1.) + wy.y * rowAt(data, wx, i.x, i.y)
            + wy.z * rowAt(data, wx, i.x, i.y + 1.) + wy.w * rowAt(data, wx, i.x, i.y + 2.);
        }

        void main() {
          vec2 q = vec2(vUv.x, 1. - vUv.y);
          vec3 color = texture2D(image, vUv).rgb;

          // the music pours down from the horizon like a liquid to the cover's edge, the whole history on the way;
          // the bass in the middle, the higher bands further out to the cover's sides, the left channel to the left and
          // the right one to the right (in mono the one channel to both sides)
          float way = (q.y - STREAM.y) / (1. - STREAM.y);
          float row = clamp(lag - 1. + max(way, 0.) * (historySize.y - 1.), 0., historySize.y - 1.);
          float across = pow(min(abs(q.x - STREAM.x) / STREAM.z, 1.), CENTRE);
          vec2 at = vec2(across * (historySize.x - 1.), row);
          float level = q.x < STREAM.x || stereo < .5 ? history(left, at) : history(right, at);
          // only where a band is louder than the threshold, so mostly the loud bass, in the middle; the threshold rises
          // on the way down, so the music pours less and less the further it has run
          float bar = threshold + thresholdRise * sqrt(clamp(way, 0., 1.));
          float liquid = smoothstep(bar, bar + softness, gain * level);
          liquid *= smoothstep(-.005, .005, way) * music;
          color = 1. - (1. - color) * (1. - mix(TOP, BOTTOM, clamp(way, 0., 1.)) * liquid);

          gl_FragColor = vec4(color, 1.);
        }`}
    />
  );
};
