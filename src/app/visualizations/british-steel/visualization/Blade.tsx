import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { between, COLUMNS, cutOf, DEPTH, LENGTH, slotOutline } from './wave';

export interface BladeProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
  contrast?: number;
  smoothness?: number;
}

/** Seconds in which the cover's slot turns into the wave when the music starts, and back when it stops. */
const OPENING = 0.6;
const CLOSING = 1.2;

export const Blade = ({ sampleProvider, width, height, intensity, contrast, smoothness }: BladeProps) => {
  const { current: slot } = useRef(slotOutline());
  const wave = useRef(slot);
  // from the cover's slot (0) to the wave (1)
  const music = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);
  const [cutTexture, updateCutTexture] = useSampleProviderTexture(
    sampleProvider,
    () => between(slot, wave.current, music.current * music.current * (3 - 2 * music.current)),
    () => COLUMNS,
    () => 2
  );
  const { current: imageUrls } = useRef({
    image: require('./cover.jpg'),
    steel: require('./steel.jpg'),
    hand: require('./hand.jpg'),
  });

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    if (sampleProvider.active) {
      wave.current = cutOf(sampleProvider.samplesLeft, sampleProvider.samplesRight, {
        lag: Math.min(Math.max(sampleProvider.received - sampleProvider.position(now), 0), 1),
        stereo: sampleProvider.stereo,
        intensity,
        contrast,
        smoothness,
      });
      music.current = Math.min(music.current + delta / OPENING, 1);
    } else {
      // the last wave stays in the steel while it closes to the cover's slot
      music.current = Math.max(music.current - delta / CLOSING, 0);
    }
    updateCutTexture();
    return {
      cut: { value: cutTexture },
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
        varying vec2 vSize;

        uniform sampler2D image;
        // around the slot: the blade without it, the hand behind the blade
        uniform sampler2D steel;
        uniform sampler2D hand;
        // the cut's outline along the slot, above its axis and below it
        uniform sampler2D cut;
        // 0 while the cover is shown as it is
        uniform float music;

        // all in pixels of the cover, y down
        const float COVER = 1500.;
        const vec4 AROUND = vec4(180., 380., 1110., 550.);
        const vec2 MIDDLE = vec2(733.5, 663.5);
        const vec2 ALONG = vec2(.95194, -.30632);
        const float LENGTH = ${LENGTH.toFixed(1)};
        const float DEPTH = ${DEPTH.toFixed(1)};
        const float COLUMNS = ${COLUMNS.toFixed(1)};
        const float STEP = 2. * LENGTH / COLUMNS;
        // distances from an edge are exact up to here
        const float NEAR = 10.;

        vec2 outline(float column, float row) {
          float inside = step(0., column) * step(column, COLUMNS - 1.);
          float at = (clamp(column, -.5, COLUMNS - .5) + .5) * STEP - LENGTH;
          return vec2(at, inside * texture2D(cut, vec2((column + .5) / COLUMNS, row)).r);
        }

        // the distance from the cut's upper (row .25) or lower edge (row .75), positive inside the cut
        float edge(vec2 p, float row) {
          float column = floor((p.x + LENGTH) / STEP - .5);
          float nearest = NEAR;
          float height = 0.;
          vec2 a = outline(column - 5., row);
          for (int i = -4; i <= 6; i++) {
            vec2 b = outline(column + float(i), row);
            vec2 ab = b - a;
            float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-6), 0., 1.);
            nearest = min(nearest, length(p - a - ab * t));
            if (i == 1) height = mix(a.y, b.y, clamp((p.x - a.x) / max(b.x - a.x, 1e-6), 0., 1.));
            a = b;
          }
          return abs(p.x) < LENGTH && p.y < height ? nearest : -nearest;
        }

        void main() {
          vec3 cover = texture2D(image, vUv).rgb;
          vec2 q = vec2(vUv.x, 1. - vUv.y) * COVER;
          vec2 around = (q - AROUND.xy) / AROUND.zw;
          vec2 p = vec2(dot(q - MIDDLE, ALONG), dot(q - MIDDLE, vec2(-ALONG.y, ALONG.x)));
          if (music <= 0. || abs(p.x) > LENGTH + NEAR || abs(p.y) > DEPTH + NEAR || around != clamp(around, 0., 1.)) {
            gl_FragColor = vec4(cover, 1.);
            return;
          }
          around.y = 1. - around.y;

          float above = edge(vec2(p.x, -p.y), .25);
          float below = edge(p, .75);
          float distance = min(above, below);

          // the edge catches the light like the slot's on the cover: bright above the cut, faint below it
          float upper = above < below ? 1. : 0.;
          vec3 blade = texture2D(steel, around).rgb;
          blade *= 1. - .22 * upper * max(1. - abs(distance + 4.3) / 1.6, 0.);
          blade = mix(blade, vec3(1., .99, .98), mix(.35, .95, upper) * max(1. - abs(distance + 1.6) / 1.7, 0.));

          float pixel = max(COVER / vSize.y, 1.);
          vec3 color = mix(blade, texture2D(hand, around).rgb, clamp(distance / pixel + .5, 0., 1.));
          gl_FragColor = vec4(mix(cover, color, smoothstep(0., .25, music)), 1.);
        }`}
    />
  );
};
