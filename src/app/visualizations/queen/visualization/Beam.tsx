import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { LOUDNESS_GLSL, useLoudness } from '../../../sampleProvider/useLoudness';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';

export interface BeamProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity: number;
}

export const Beam = ({ size, sampleProvider, intensity }: BeamProps) => {
  const readLoudness = useLoudness(sampleProvider);
  const { current: imageUrls } = useRef({
    image: require('./photo.jpg'),
    field: require('./field.jpg'),
    front: require('./front.png'),
  });

  const getUniforms = ({ viewport }: { viewport: { dpr: number } }) => ({
    ...readLoudness(),
    intensity: { value: intensity },
    dpr: { value: viewport.dpr },
  });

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

        // the photo of the cover, without the lettering
        uniform sampler2D image;
        // its brightness without the grain and the singer
        uniform sampler2D field;
        // the singer and the stage, which stay as they are
        uniform sampler2D front;
        uniform float intensity;
        uniform float dpr;
        ${LOUDNESS_GLSL}

        // the beam on the cover, in its pixels, y down: where its edges meet, their angles, where it leaves the lamp
        // and where the oldest sample is
        const vec2 LAMP = vec2(111., 60.);
        const float UPPER = radians(28.);
        const float LOWER = radians(69.);
        const float NEAR = 100.;
        const float FAR = 1120.;
        const float DARK = 28.;

        // the colour of the photo for each brightness (0 to 255)
        vec3 film(float light) {
          vec3 c = mix(vec3(37., 27., 28.), vec3(48., 35., 46.), clamp((light - 28.) / 14., 0., 1.));
          c = mix(c, vec3(68., 44., 92.), clamp((light - 42.) / 19., 0., 1.));
          c = mix(c, vec3(106., 49., 118.), clamp((light - 61.) / 18., 0., 1.));
          c = mix(c, vec3(161., 76., 140.), clamp((light - 79.) / 36., 0., 1.));
          c = mix(c, vec3(212., 144., 180.), clamp((light - 115.) / 55., 0., 1.));
          c = mix(c, vec3(247., 214., 215.), clamp((light - 170.) / 55., 0., 1.));
          return mix(c, vec3(253., 245., 236.), clamp((light - 225.) / 20., 0., 1.)) / 255.;
        }

        float chance(vec2 cell) {
          return fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        }

        // the grain of the film, equally strong everywhere; on small screens a pixel is a grain
        float grain(vec2 q, float pixel) {
          vec2 at = pixel < 1.2 ? q / 1.7 : gl_FragCoord.xy + .5;
          vec2 i = floor(at);
          vec2 f = at - i;
          vec2 g = 1. - f;
          float a = mix(chance(i), chance(i + vec2(1., 0.)), f.x);
          float b = mix(chance(i + vec2(0., 1.)), chance(i + vec2(1., 1.)), f.x);
          return (mix(a, b, f.y) - .5) * 3.46 / sqrt(dot(vec2(f.x, g.x), vec2(f.x, g.x)) * dot(vec2(f.y, g.y), vec2(f.y, g.y)));
        }

        void main() {
          vec3 cover = texture2D(image, vUv).rgb;
          vec2 q = vec2(vUv.x, 1. - vUv.y) * 1000.;
          vec2 from = q - LAMP;
          float way = length(from);
          float angle = atan(from.y, from.x);
          float within = smoothstep(UPPER - .1, UPPER + .02, angle) * (1. - smoothstep(LOWER - .02, LOWER + .13, angle))
            * smoothstep(NEAR - 5., NEAR + 30., way) * (1. - texture2D(front, vUv).r) * smoothstep(0., 1., music);
          if (within <= 0.) {
            gl_FragColor = vec4(cover, 1.);
            return;
          }

          // the sound leaves the lamp as light: the treble along the upper edge of the beam, the bass along the lower
          float across = clamp((LOWER - angle) / (LOWER - UPPER), 0., 1.);
          float age = clamp((way - NEAR) / (FAR - NEAR), 0., 1.);
          float place = pow(across, 1.5);
          float side = .6 / history.x;
          float heard = smoothstep(-.12, .1, (louder(age, place - side) + louder(age, place + side)) * .5);

          float light = texture2D(field, vUv).r * 255. - DARK;
          light *= max(1. + (mix(.22, 1.45, heard) - 1.) * intensity, 0.);
          float edge = across * (1. - across) * 4.;
          light += 75. * heard * heard * intensity * edge * (1. - .5 * age);
          light = min(light + DARK, 250.);

          float pixel = 1000. / (vSize.y * dpr);
          // the photo is grainiest where it is neither dark nor bright
          float middle = (light - 140.) / 70.;
          float grainy = 33. * exp(-middle * middle) * min(pow(pixel, -.7), 1.);
          vec3 color = film(light + grainy * grain(q, pixel));
          gl_FragColor = vec4(mix(cover, color, within), 1.);
        }`}
    />
  );
};
