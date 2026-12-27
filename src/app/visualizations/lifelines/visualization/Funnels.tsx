import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { LOUDNESS_GLSL, useLoudness } from '../../../sampleProvider/useLoudness';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';

export interface FunnelsProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity: number;
  brightness: number;
}

export const Funnels = ({ size, sampleProvider, intensity, brightness }: FunnelsProps) => {
  const readLoudness = useLoudness(sampleProvider);
  const { current: imageUrls } = useRef({
    image: require('./photo.jpg'),
    funnels: require('./funnels.png'),
  });

  const getUniforms = () => ({
    ...readLoudness(),
    intensity: { value: intensity },
    brightness: { value: brightness },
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

        // the photo of the cover, without the lettering
        uniform sampler2D image;
        // where the funnels are: white on them, black elsewhere
        uniform sampler2D funnels;
        uniform float intensity;
        // the colour the music shades the funnels towards: black (0) to white (1)
        uniform float brightness;
        ${LOUDNESS_GLSL}

        // how far a funnel goes towards the colour at the loudest, at an intensity of 1
        const float SHADE = .5;
        // where the newest sample starts and where the oldest one is, in the photo's pixels from the top
        const float FOOT = 1000.;
        const float TOP = 380.;

        // the funnels, measured on the photo in its pixels, h up from its bottom: all the same shell, half as wide as
        // A + B / (T - h), around an axis that leans with the perspective; the building is mirrored around X0
        const float X0 = 499.1;
        const float T = 746.5;
        const float A = -115.79;
        const float B = 86155.3;
        // the axis' distance from X0 at the bottom, how far it leans out per pixel up, and the shell's scale
        const vec3 MIDDLE = vec3(74.59, .1065, 1.001);
        const vec3 SIDE = vec3(229.39, .2928, .9721);
        const vec3 OUTER = vec3(424.74, .2445, .7832);

        // how far a circle around a funnel bows down at its sides, as the rim does, per half-width
        const float ARCH = .3;

        // where across a funnel a point is, from -1 at its left side to 1 at its right one, and the funnel's half-width
        vec2 across(vec2 p, vec3 funnel, float side) {
          float h = min(1000. - p.y, T - 50.);
          float axis = X0 + side * (funnel.x + funnel.y * h);
          float width = funnel.z * (A + B / (T - h));
          return vec2((p.x - axis) / width, width);
        }

        // the place in the spectrum and the age at a point: each funnel a sixth of the spectrum, from the left one to
        // the right one, across it as an angle around the round shell; the age from the bottom up, along the circles
        // around the funnels, which bow down at their sides; the front funnels hide the ones behind
        vec2 placeAndAge(vec2 p) {
          float side = p.x < X0 ? -1. : 1.;
          vec2 u = across(p, MIDDLE, side);
          float rank = 0.;
          if (abs(u.x) > 1.) {
            vec2 v = across(p, SIDE, side);
            if (abs(v.x) <= 1. || abs(v.x) < abs(u.x)) { u = v; rank = 1.; }
            vec2 w = across(p, OUTER, side);
            if (abs(u.x) > 1. && (abs(w.x) <= 1. || abs(w.x) < abs(u.x))) { u = w; rank = 2.; }
          }
          float x = clamp(u.x, -1., 1.);
          float index = side < 0. ? 2. - rank : 3. + rank;
          float place = (index + asin(x) / 3.14159 + .5) / 6.;
          float height = 1000. - p.y + ARCH * u.y * (1. - sqrt(1. - x * x));
          return vec2(place, (height - (1000. - FOOT)) / (FOOT - TOP));
        }

        // the level of a place in normal music, as typicalLevel in loudness.ts
        float typical(float place) {
          return .25 + .365 * exp(-place / .33);
        }

        void main() {
          vec4 photo = texture2D(image, vUv);
          float funnel = texture2D(funnels, vUv).r;
          if (samplesActive == 0 || funnel == 0.) {
            gl_FragColor = photo;
            return;
          }
          vec2 at = placeAndAge(vec2(vUv.x, 1. - vUv.y) * 1000.);
          float level = clamp(louder(at.y, at.x) + typical(at.x), 0., 1.);
          float shade = clamp(level * SHADE * intensity, 0., 1.);
          gl_FragColor = vec4(mix(photo.rgb, vec3(brightness), shade * funnel), photo.a);
        }
      `}
    />
  );
};
