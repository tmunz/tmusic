import { useRef } from 'react';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';

export interface DieMenschMaschineSceneProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

export const DieMenschMaschineScene = ({
  width,
  height,
  sampleProvider,
  intensity = 1,
}: DieMenschMaschineSceneProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const { current: imageUrls } = useRef({
    image: require('../die-mensch-maschine.png'),
  });

  const getUniforms = () => {
    updateSampleTexture();
    return {
      sampleData: { value: sampleTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      intensity: { value: sampleProvider.active ? intensity : 0 },
    };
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

        uniform sampler2D image;
        uniform sampler2D sampleData;
        uniform vec2 sampleDataSize;
        uniform float intensity;
        varying vec2 vUv;
        varying vec2 vSize;

        const float SIZE = 1200.;
        const float TAN = .60129;
        const float COS = .85700;
        const float SIN = .51531;

        const float FIRST = 26.;
        const float PITCH = 26.;
        const float THICK = 13.4;
        const float MAX_LINES = 32.;

        vec3 cover(vec2 px) {
          return texture2D(image, vec2(px.x, SIZE - px.y) / SIZE).rgb;
        }

        vec3 beyond(vec2 px, float v) {
          const float EDGE = 2.5;
          vec2 along = vec2(COS, -SIN);
          float from = max((EDGE - px.x) / COS, (px.y - (SIZE - EDGE)) / SIN);
          float to = min((SIZE - EDGE - px.x) / COS, (px.y - EDGE) / SIN);
          if (from > to) {
            // this diagonal passes the cover by: beyond its black corner, or beyond its red one
            return cover(v < 0. ? vec2(EDGE) : vec2(SIZE - EDGE));
          }
          return cover(px + (abs(from) < abs(to) ? from : to) * along);
        }

        float stripe(float at, float from, float to, float soft) {
          return smoothstep(from - soft, from + soft, at) * (1. - smoothstep(to - soft, to + soft, at));
        }

        float level(float line, float lines) {
          float loudest = 0.;
          for (int i = 0; i < 3; i++) {
            float band = (line + (float(i) + .5) / 3.) / lines;
            float x = (floor(band * sampleDataSize.x) + .5) / sampleDataSize.x;
            loudest = max(loudest, texture2D(sampleData, vec2(x, .5 / sampleDataSize.y)).r);
          }
          return loudest;
        }

        void main() {
          float unit = min(vSize.x, vSize.y);
          vec2 extent = vSize / unit;
          vec2 px = vec2((vUv.x - .5) * extent.x + .5, .5 - (vUv.y - .5) * extent.y) * SIZE;
          float soft = .5 * SIZE / unit;
          float v = (px.y + TAN * px.x - 901.4) * COS;
          float u = px.x * COS - px.y * SIN;

          bool onCover = px.x >= 0. && px.x <= SIZE && px.y >= 0. && px.y <= SIZE;
          vec3 color = onCover ? cover(px) : beyond(px, v);

          float lines = min(sampleDataSize.x, MAX_LINES);
          float line = floor((v - FIRST) / PITCH);
          if (line >= 0. && line < lines) {
            float across = FIRST + line * PITCH + .5 * THICK + 772.5;
            vec2 low = (.5 - .5 * extent) * SIZE;
            vec2 high = (.5 + .5 * extent) * SIZE;
            float from = max((low.x - across * SIN) / COS, (across * COS - high.y) / SIN);
            float to = min((high.x - across * SIN) / COS, (across * COS - low.y) / SIN);
            float start = to - (to - from) * clamp(level(line, lines) * intensity, 0., 1.);
            float drawn = stripe(v - FIRST - line * PITCH, 0., THICK, soft) * smoothstep(start - soft, start + soft, u);
            color = mix(color, vec3(0.), drawn);
          }

          gl_FragColor = vec4(color, 1.);
        }
      `}
    />
  );
};
