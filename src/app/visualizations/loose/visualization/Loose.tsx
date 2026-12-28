import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';

const SIZE_RATIO = 0.8;
/** The lines the cover has on its disc; one for each frequency band, as many as there are bands. */
export const LINES = 39;
const MAX_LINES = 128;
/** The colour of the lit lines. */
const BAR = [1, 0.16, 0.2];

export interface LooseProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Loose = ({ sampleProvider, canvas, intensity = 1 }: LooseProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const { current: imageUrls } = useRef({
    image: require('./base.jpg'),
    // how much of the disc shows where she does not cover it (red), and for each row where the disc ends at her
    // (green + blue / 255, as a part of the width)
    lines: require('./lines.png'),
  });

  const getUniforms = () => {
    updateSampleTexture();
    return {
      sampleData: { value: sampleTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      intensity: { value: intensity },
      playing: { value: sampleProvider.active ? 1 : 0 },
    };
  };

  const size = Math.min(canvas.width, canvas.height) * SIZE_RATIO;
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <ShaderImage
        imageUrls={imageUrls}
        objectFit="contain"
        width={size}
        height={size}
        getUniforms={getUniforms}
        fragmentShader={`
          precision highp float;
          varying vec2 vUv;

          uniform sampler2D image;
          uniform sampler2D lines;
          uniform sampler2D sampleData;
          uniform vec2 sampleDataSize;
          uniform float intensity;
          uniform float playing;

          // the disc on the 1200 px cover, and where its lines start
          const float SIZE = 1200.;
          const vec2 CENTER = vec2(442.1, 774.8);
          const float RADIUS = 502.1;
          const float TOP = 272.;
          const float MAX_LINES = ${MAX_LINES}.;

          // the loudest of the bands that fall on a line
          float level(float line, float count) {
            float loudest = 0.;
            for (int i = 0; i < 4; i++) {
              float band = (line + (float(i) + .5) / 4.) / count;
              float x = (floor(band * sampleDataSize.x) + .5) / sampleDataSize.x;
              loudest = max(loudest, texture2D(sampleData, vec2(x, .5 / sampleDataSize.y)).r);
            }
            return loudest;
          }

          void main() {
            vec3 bare = texture2D(image, vUv).rgb;
            float count = min(sampleDataSize.x, MAX_LINES);
            vec2 px = vec2(vUv.x, 1. - vUv.y) * SIZE;
            float pitch = (SIZE - TOP) / count;
            float line = floor((px.y - TOP) / pitch);
            if (playing < .5 || line < 0. || line >= count) {
              gl_FragColor = vec4(bare, 1.);
              return;
            }
            float middle = TOP + (line + .5) * pitch;
            float width = .25 * pitch;
            float drawn = clamp(width + .5 - abs(px.y - middle), 0., 1.);
            // from the edge of the disc to her, in the line's middle row
            float left = max(CENTER.x - sqrt(max(RADIUS * RADIUS - (middle - CENTER.y) * (middle - CENTER.y), 0.)), 0.);
            vec4 row = texture2D(lines, vec2(.5, 1. - (floor(middle) + .5) / SIZE));
            float right = (row.g + row.b / 255.) * SIZE;
            float along = (px.x - left) / max(right - left, 1.);
            // the bass at the bottom; a line lights up from her towards the edge of the disc, as far as its band is loud
            float start = 1. - clamp(level(count - 1. - line, count) * intensity, 0., 1.);
            float soft = fwidth(along) + .002;
            float lit = smoothstep(start - soft, start + soft, along);
            gl_FragColor = vec4(mix(bare, vec3(${BAR.join(', ')}), lit * drawn * texture2D(lines, vUv).r), 1.);
          }
        `}
      />
    </div>
  );
};
