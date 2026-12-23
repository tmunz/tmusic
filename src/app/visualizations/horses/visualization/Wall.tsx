import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { interpolation } from '../../../utils/ShaderUtils';

export interface WallProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  direction?: number;
  intensity?: number;
}

export const Wall = ({ sampleProvider, width, height, direction = 0, intensity = 1 }: WallProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);

  const { current: imageUrls } = useRef({
    image: require('./portrait.jpg'),
    mask: require('./figure-mask.jpg'),
  });

  const getUniforms = () => {
    updateSampleTexture();
    return {
      sampleData: { value: sampleTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      direction: { value: direction },
      intensity: { value: intensity },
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
        precision mediump float;
        varying vec2 vUv;

        uniform sampler2D image;
        uniform sampler2D mask;
        uniform sampler2D sampleData;
        uniform vec2 sampleDataSize;
        uniform float direction;
        uniform float intensity;

        ${interpolation}

        vec2 directionUv(vec2 uv, float dir) {
          if (dir < 0.5) return uv;
          if (dir < 1.5) return vec2(1. - uv.y, 1. - uv.x);
          if (dir < 2.5) return vec2(uv.x, 1. - uv.y);
          if (dir < 3.5) return vec2(1. - uv.y, uv.x);
          return uv;
        }

        void main() {
          vec3 color = texture2D(image, vUv).rgb;
          float figure = texture2D(mask, vUv).r;

          vec2 dataUv = directionUv(vec2(vUv.x, 1. - vUv.y), direction);
          float sampleValue = interpolation(sampleData, dataUv, sampleDataSize).r;
          vec3 wall = color * (1. - .7 * clamp(sampleValue * intensity, 0., 1.));

          gl_FragColor = vec4(mix(wall, color, figure), 1.);
        }`}
    />
  );
};
