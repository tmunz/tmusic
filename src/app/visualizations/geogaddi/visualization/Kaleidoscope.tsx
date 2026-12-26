import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { LOUDNESS_GLSL, useLoudness } from '../../../sampleProvider/useLoudness';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { advanceTurning, createTurning } from './turning';

export interface KaleidoscopeProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity: number;
}

export const Kaleidoscope = ({ width, height, sampleProvider, intensity }: KaleidoscopeProps) => {
  const readLoudness = useLoudness(sampleProvider);
  const { current: turning } = useRef(createTurning());
  // the cover without its lettering
  const { current: imageUrls } = useRef({ image: require('./kaleidoscope.jpg') });

  const getUniforms = () => {
    const uniforms = readLoudness();
    if (sampleProvider.active) advanceTurning(turning, sampleProvider.samples, sampleProvider.received, intensity);
    // between the last two samples, like everything else
    const angle = turning.angle + (turning.previous - turning.angle) * uniforms.lag.value;
    return { ...uniforms, turned: { value: angle % ((2 * Math.PI) / 3) } };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="fill"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;
        varying vec2 vSize;

        uniform sampler2D image;
        uniform float turned;
        ${LOUDNESS_GLSL}

        const float PI = 3.14159265;
        // where two of the three mirrors of the cover meet, in pixels of the cover, y down
        const vec2 CENTER = vec2(425., 474.);
        const float SECTOR = PI / 3.;
        // how far from there the third one is: at the edge of the cover
        const float THIRD = 571.;
        // the dark middle, and how far out the oldest sample is
        const float INNER = 190.;
        const float OUTER = 640.;

        // what the three mirrors show at a point, seen from CENTER: they repeat the cover's right third without end
        vec2 reflected(vec2 p) {
          for (int i = 0; i < 9; i++) {
            float a = mod(atan(p.y, p.x) + .5 * SECTOR, 2. * SECTOR);
            a = (a > SECTOR ? 2. * SECTOR - a : a) - .5 * SECTOR;
            p = length(p) * vec2(cos(a), sin(a));
            if (p.x <= THIRD) break;
            p.x = 2. * THIRD - p.x;
          }
          return p;
        }

        // the angle (from straight up) seen in the mirrors: 0 to SECTOR
        float mirrored(float angle) {
          float a = mod(angle, 2. * SECTOR);
          return a > SECTOR ? 2. * SECTOR - a : a;
        }

        // the scene in front of the mirrors: the cover's right third, which reaches the farthest
        vec3 scene(float angle, float radius) {
          float a = 2. * SECTOR - mirrored(angle);
          vec2 at = CENTER + radius * vec2(sin(a), -cos(a));
          // beyond the edge of the cover it goes back
          at.x = 997. - abs(997. - at.x);
          return texture2D(image, vec2(at.x, 1000. - at.y) / 1000.).rgb;
        }

        // the cover's colours from its dark red to the light behind the trees
        vec3 glow(float x) {
          vec3 c = mix(vec3(.60, .06, .10), vec3(.80, .12, .14), clamp(x / .16, 0., 1.));
          c = mix(c, vec3(.93, .26, .13), clamp((x - .16) / .2, 0., 1.));
          c = mix(c, vec3(.98, .55, .15), clamp((x - .36) / .22, 0., 1.));
          c = mix(c, vec3(1., .86, .16), clamp((x - .58) / .24, 0., 1.));
          return mix(c, vec3(1., .98, .62), clamp((x - .82) / .3, 0., 1.));
        }

        void main() {
          // the cover is as high as the page, or as wide on an upright one
          vec2 q = (vUv - .5) * vec2(1000., -1000.) * vSize / min(vSize.x, vSize.y) + vec2(CENTER.x, 500.);
          vec2 p = reflected(q - CENTER);
          vec2 at = CENTER + p;
          vec3 cover = texture2D(image, vec2(at.x, 1000. - at.y) / 1000.).rgb;
          vec2 inside = min(q, 1000. - q);
          // the branch in its lower right corner is not in the mirrors
          float own = smoothstep(0., 150., min(inside.x, inside.y)) * smoothstep(210., 330., length(q - 1000.));
          if (own > 0.) cover = mix(cover, texture2D(image, vec2(q.x, 1000. - q.y) / 1000.).rgb, own);
          if (music <= 0.) {
            gl_FragColor = vec4(cover, 1.);
            return;
          }
          float radius = length(p);
          float angle = mirrored(atan(p.x, -p.y));

          vec3 color = scene(angle + turned, radius);
          // how much light comes through at this point of the scene
          float light = clamp((color.g - .1) / .82, 0., 1.);
          float age = clamp((radius - INNER) / (OUTER - INNER), 0., 1.);
          float heard = smoothstep(-.12, .1, louder(age, pow(angle / SECTOR, 1.6)));
          float seen = light * mix(.34, 1.22, heard);
          // the film's grain stays
          float grain = clamp(dot(color - glow(light), vec3(.333)), -.05, .035);
          color = glow(seen) + grain * .8;
          gl_FragColor = vec4(mix(cover, color, smoothstep(0., 1., music)), 1.);
        }`}
    />
  );
};
