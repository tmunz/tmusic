import { useRef } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { convertWaterData } from './WaterDataConverter';

export interface MoonLightSceneProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
}

export const MoonLightScene = ({ width, height, sampleProvider }: MoonLightSceneProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider, convertWaterData);

  const { current: imageUrls } = useRef({
    image: require('./moon_light_scene.png'),
  });

  const getUniforms = () => {
    updateSampleTexture();
    return {
      sampleData: { value: sampleTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      sampleDataAvg: { value: sampleProvider.getAvg()[0] },
      samplesActive: { value: sampleProvider.active ? 1 : 0 },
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

        uniform sampler2D image;
        varying vec2 vUv;
        varying vec2 vPosition;
        varying vec2 vSize;
        uniform sampler2D sampleData;
        uniform vec2 sampleDataSize;
        uniform int samplesActive;
        uniform float sampleDataAvg;

        const vec3 DEEP = vec3(.322, .549, .357);
        const vec3 BODY = vec3(.510, .769, .580);
        const vec3 LIGHT = vec3(.816, .910, .769);
        const vec3 SHADOW_DEEP = vec3(.208, .459, .318);
        const vec3 SHADOW_BODY = vec3(.380, .612, .463);
        const vec3 SHADOW_LIGHT = vec3(.502, .808, .612);
        const float TONE_CONTRAST = 1.5;
        const float TONE_MIDDLE = .52;

        vec3 _paint(float tone, vec3 deep, vec3 body, vec3 light) {
          return tone < .5 ? mix(deep, body, tone * 2.) : mix(body, light, tone * 2. - 1.);
        }

        float _value(vec2 uv) {
          vec2 sampleIndex = floor(uv * sampleDataSize);
          vec2 f = uv * sampleDataSize - sampleIndex;
          float topLeft = texture2D(sampleData, (sampleIndex + vec2(.5, .5)) / sampleDataSize).r;
          float topRight = texture2D(sampleData, (sampleIndex + vec2(1.5, .5)) / sampleDataSize).r;
          float bottomLeft = texture2D(sampleData, (sampleIndex + vec2(.5, 1.5)) / sampleDataSize).r;
          float bottomRight = texture2D(sampleData, (sampleIndex + vec2(1.5, 1.5)) / sampleDataSize).r;

          float topInterp = mix(topLeft, topRight, f.x);
          float bottomInterp = mix(bottomLeft, bottomRight, f.x);
          return mix(topInterp, bottomInterp, f.y);
        }

        void main( ) {
          vec2 uv = vUv;
          float horizon = .2;
          float foreground = .06;
          float h = horizon - foreground;
          vec2 perspectiveOffset = vec2(.02, .08);
          float wx = (.5 + perspectiveOffset.x) + (uv.x - .5 - perspectiveOffset.x) / (horizon + perspectiveOffset.y - uv.y) * perspectiveOffset.y;
          float wy = pow((uv.y - foreground) / h, 2.);
          vec2 perspectiveUv = vec2(wx, wy);
          float value = _value(perspectiveUv.yx);
          float tone = clamp(.5 + (value - TONE_MIDDLE) * TONE_CONTRAST, 0., 1.);
          vec4 waterColor = vec4(_paint(tone, DEEP, BODY, LIGHT), 1.);
          vec4 imageColor = texture(image, uv);
          vec2 shadowBoundary = vec2(.443, .565) + (value - .5) * .004;
          if (imageColor.a < .5 && shadowBoundary.s < perspectiveUv.x && perspectiveUv.x < shadowBoundary.t) {
            waterColor = vec4(_paint(tone, SHADOW_DEEP, SHADOW_BODY, SHADOW_LIGHT), 1.);
          }
          gl_FragColor = mix(waterColor, imageColor, imageColor.a);
        }
      `}
    />
  );
};
