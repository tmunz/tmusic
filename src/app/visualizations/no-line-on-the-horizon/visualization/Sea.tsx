import { useRef } from 'react';
import { Vector2, Vector4 } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { LOUDNESS_GLSL, useLoudness } from '../../../sampleProvider/useLoudness';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { createWaves } from './waves';

export interface SeaProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity: number;
}

const COUNT = 22;

export const Sea = ({ size, sampleProvider, intensity }: SeaProps) => {
  const readLoudness = useLoudness(sampleProvider);
  const { current: waves } = useRef(createWaves(COUNT));
  const { current: courses } = useRef(
    waves.map(
      ({ number, course, place }) => new Vector4(number * Math.sin(course), number * Math.cos(course), number, place)
    )
  );
  const { current: phases } = useRef(waves.map(({ phase }) => new Vector2(0, phase * 5)));
  const { current: imageUrls } = useRef({
    image: require('../no-line-on-the-horizon.jpg'),
    calm: require('./calm.jpg'),
  });

  const getUniforms = () => {
    const uniforms = readLoudness();
    if (sampleProvider.active) {
      // the samples are the clock of the waves
      const seconds = sampleProvider.position() / 60;
      waves.forEach(({ speed, phase }, i) => (phases[i].x = (phase - speed * seconds) % (2 * Math.PI)));
    }
    return {
      ...uniforms,
      intensity: { value: intensity },
      courses: { value: courses },
      phases: { value: phases },
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="contain"
      width={size}
      height={size}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;
        varying vec2 vSize;

        uniform sampler2D image;
        // the photo without its waves
        uniform sampler2D calm;
        // per wave: its course times its number of radians (across, away), that number, its place in the spectrum
        uniform vec4 courses[${COUNT}];
        uniform vec2 phases[${COUNT}];
        uniform float intensity;
        ${LOUDNESS_GLSL}

        // the photo within its white frame, in pixels of the cover, y down
        const vec4 PHOTO = vec4(82., 86., 834., 827.);
        const float HORIZON = 500.;
        const float BOTTOM = 911.;
        // how far away the oldest samples are, in heights of the camera
        const float FAR = 26.;

        float grain(vec2 at) {
          return fract(sin(dot(floor(at), vec2(12.9898, 78.233))) * 43758.5453) - .5;
        }

        // the light on the steep little ripples of the treble is as strong as on the swell
        float weight(float number) {
          return mix(1.15, .7, smoothstep(6., 60., number));
        }

        void main() {
          vec3 cover = texture2D(image, vUv).rgb;
          vec2 q = vec2(vUv.x, 1. - vUv.y) * 1000.;
          vec2 at = (q - PHOTO.xy) / PHOTO.zw;
          if (music <= 0. || at != clamp(at, 0., 1.)) {
            gl_FragColor = vec4(cover, 1.);
            return;
          }
          // the sky and the horizon stay as they are; the ripples of the photo begin below
          vec3 color = mix(cover, texture2D(calm, vec2(at.x, 1. - at.y)).rgb, smoothstep(530., 610., q.y));

          float below = (q.y - HORIZON) / (BOTTOM - HORIZON);
          if (below > .004) {
            // the point of the water, seen from one unit above it
            float away = 1. / below;
            vec2 water = vec2((q.x - 500.) / (BOTTOM - HORIZON) * away, away);
            // a pixel covers this much of the water
            float footprint = away * away / (BOTTOM - HORIZON) * max(1000. / vSize.y, .7);
            float age = log(away) / log(FAR);
            float slope = 0.;
            for (int i = 0; i < ${COUNT}; i++) {
              vec4 course = courses[i];
              float blurred = course.z * footprint * .6;
              if (blurred > 2.2) continue;
              float phase = dot(water, course.xy) + phases[i].x;
              // a wave does not begin along a straight line, and not within less than its length
              float back = min(1.8 / (course.z * away * log(FAR)), .12);
              float from = age + back * .8 * sin(water.x * course.z * .31 + phases[i].y);
              float raised = smoothstep(-.1, .1, (louder(from - back, course.w) + louder(from + back, course.w)) * .5);
              // sharper crests than troughs
              float wave = cos(phase) + .28 * cos(2. * phase);
              slope += wave * (.12 + raised * intensity) * exp(-blurred * blurred) * weight(course.z);
            }
            float light = slope * .085 * (1. - .55 * smoothstep(.3, 1., age));
            color *= 1. + 1.1 * light / (1. + 1.6 * abs(light));
          }

          color += grain(q * max(vSize.y / 1000., 1.)) / 255. * 3.;
          gl_FragColor = vec4(mix(cover, color, smoothstep(0., 1., music)), 1.);
        }`}
    />
  );
};
