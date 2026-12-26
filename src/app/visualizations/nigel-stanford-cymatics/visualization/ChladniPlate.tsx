import { useCallback, useEffect, useMemo } from 'react';
import { RootState } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { Plate } from './chladni';
import { SandCamera } from './SandCamera';

export interface ChladniPlateProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity: number;
}

export const ChladniPlate = ({ size, sampleProvider, intensity }: ChladniPlateProps) => {
  const plate = useMemo(() => new Plate(), []);
  const camera = useMemo(() => new SandCamera(plate), [plate]);
  useEffect(() => () => camera.dispose(), [camera]);
  useEffect(() => {
    plate.intensity = intensity;
  }, [plate, intensity]);

  const getUniforms = useCallback(
    ({ gl, size, viewport }: RootState) => {
      plate.update(sampleProvider);
      const side = Math.max(1, Math.round(size.width * viewport.dpr));
      return {
        sand: { value: camera.photograph(gl, side) },
        pixel: { value: 1 / side },
      };
    },
    [plate, camera, sampleProvider]
  );

  return (
    <ShaderImage
      width={size}
      height={size}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;

        uniform sampler2D sand;
        uniform float pixel;

        const vec3 METAL = vec3(.2, .2, .2);
        const vec3 SAND = vec3(.96, .965, .95);
        const vec3 LIGHT = normalize(vec3(.45, .55, .8));

        float _sand(vec2 uv) {
          return texture2D(sand, uv).r;
        }

        float _random(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
        }

        void main() {
          vec2 uv = vUv;
          vec2 p = uv * 2. - 1.;

          // the plate: dull dark metal that shines where it mirrors the soft box
          float shine = exp(-dot(p - vec2(.25, .35), p - vec2(.25, .35)) * .7);
          vec3 color = METAL * (.72 + .5 * shine);
          color *= .985 + .03 * _random(floor(uv / pixel));
          float rim = min(min(uv.x, uv.y), min(1. - uv.x, 1. - uv.y));
          color += .1 * (1. - smoothstep(.0008, .003, rim));

          // the sand and its shadow
          float next = max(pixel, .0011);
          float height = _sand(uv);
          float shadow = _sand(uv + LIGHT.xy * next * 2.5);
          color *= 1. - .5 * smoothstep(0., .5, shadow);
          vec2 slope = vec2(
            _sand(uv + vec2(next, 0.)) - _sand(uv - vec2(next, 0.)),
            _sand(uv + vec2(0., next)) - _sand(uv - vec2(0., next))
          );
          float lit = dot(normalize(vec3(-slope * 1.4, 1.)), LIGHT) / LIGHT.z;
          color = mix(color, SAND * clamp(.3 + .5 * lit + .2 * height, .3, 1.03), smoothstep(.02, .34, height));

          gl_FragColor = vec4(color, 1.);
        }
      `}
    />
  );
};
