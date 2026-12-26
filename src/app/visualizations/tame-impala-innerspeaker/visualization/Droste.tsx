import { useMemo, useRef } from 'react';
import { RootState } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { COPIES, DEPTH, FRAME, MIDDLE, PERIOD, SEAM, SPREAD, Tunnel, VANISHING } from './tunnel';

export interface DrosteProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

/** Depths from the circle to the end of the history at which the music's bend is kept. */
const BINS = 256;
/** How far a band's deviation from its usual level bends the picture, as a depth (a share of the distance to the
 * vanishing point) per unit of the spectrum. */
const BEND = 1.2;
/** The most it bends (as a depth), approached softly, so that the picture does not fold over at the loudest moments. */
const LIMIT = 0.12;
/** The depth over which a copy fades in from the picture around it. */
const BLEND = 0.35 * PERIOD;

export const Droste = ({ size, sampleProvider, intensity = 1 }: DrosteProps) => {
  const tunnel = useMemo(() => new Tunnel(sampleProvider.received), [sampleProvider]);
  const field = useRef(new Float32Array(0));
  const copies = useRef<number[]>([]);
  const [fieldTexture, updateFieldTexture] = useSampleProviderTexture(
    sampleProvider,
    sp => {
      const length = (sp?.frameSize ?? 0) * BINS;
      if (field.current.length !== length) field.current = new Float32Array(length);
      return field.current;
    },
    sp => sp?.frameSize ?? 0,
    () => BINS
  );
  const { current: imageUrls } = useRef({ image: require('./original.jpg') });

  const getUniforms = (rootState: RootState) => {
    const shown = tunnel.update(sampleProvider, performance.now());
    const bands = sampleProvider.frameSize;
    field.current = tunnel.field(sampleProvider.sampleSize, bands, shown, BINS, field.current);
    updateFieldTexture();
    return {
      field: { value: fieldTexture },
      fieldSize: { value: { x: bands, y: BINS } },
      copies: { value: tunnel.copies(shown, copies.current) },
      nested: { value: tunnel.nestedShown(shown) },
      bend: { value: BEND * intensity },
      pixels: { value: Math.min(rootState.size.width, rootState.size.height) * rootState.viewport.dpr },
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="fill"
      mipmaps
      width={size}
      height={size}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;

        uniform sampler2D image;
        uniform sampler2D field;
        uniform vec2 fieldSize;
        uniform float copies[${COPIES}];
        uniform float nested;
        uniform float bend;
        uniform float pixels;

        // The photograph repeats into its vanishing point V. Each copy is seen through a circle that V lies in, the
        // larger the copy the larger its circle, and lies on the copies larger than itself; the photograph around them
        // stays where it is. A point's depth is minus the log of its distance from V, measured so that the circle of a
        // copy as large as the photograph is at depth 0. A copy's circle is at its depth in copies, and it is drawn at
        // exp(-depth).
        const vec2 V = vec2(${VANISHING.x}, ${VANISHING.y});
        const vec2 CENTRE = vec2(${SEAM.x}, ${SEAM.y}) - V;
        const float RADIUS = ${SEAM.radius};
        const vec2 FROM = vec2(${FRAME.left}, ${FRAME.top});
        const vec2 TO = vec2(${FRAME.right}, ${FRAME.bottom});
        const vec2 MIDDLE = vec2(${MIDDLE.x}, ${MIDDLE.y});
        const vec2 TOWARDS = vec2(${MIDDLE.towards.x}, ${MIDDLE.towards.y});
        const float DEPTH = ${DEPTH};
        const float SPREAD = ${SPREAD};
        const float BLEND = ${BLEND};
        const float LIMIT = ${LIMIT};
        const float PI = 3.14159265;

        float depthOf(vec2 u) {
          // how many times as far from V the circle is, in the direction of the point
          float along = dot(u, CENTRE);
          float square = max(dot(u, u), 1e-12);
          return log((along + sqrt(along * along + square * (RADIUS * RADIUS - dot(CENTRE, CENTRE)))) / square);
        }

        // how far the music bends the picture at a depth, by the direction from V (0 straight down: the bass, 1 straight
        // up: the highs, the same on both sides); nothing has come in yet outside the circle, and it ends at V
        float bendAt(float across, float depth) {
          float fade = smoothstep(-3. * SPREAD, 0., depth) * (1. - smoothstep(DEPTH - 3. * SPREAD, DEPTH, depth));
          if (fade <= 0.) return 0.;
          vec2 at = vec2(across * (fieldSize.x - 1.), clamp(depth / DEPTH, 0., 1.) * (fieldSize.y - 1.));
          ivec2 i = ivec2(floor(at));
          ivec2 last = ivec2(fieldSize) - 1;
          vec2 f = fract(at);
          float a = texelFetch(field, min(i, last), 0).r;
          float b = texelFetch(field, min(i + ivec2(1, 0), last), 0).r;
          float c = texelFetch(field, min(i + ivec2(0, 1), last), 0).r;
          float d = texelFetch(field, min(i + ivec2(1, 1), last), 0).r;
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) * fade;
        }

        // the photograph at a point p of the frame, drawn at a scale: mirrored left to right and cut to the cover's
        // frame; where the bend reaches over its edge it goes on as in a mirror
        vec3 photo(vec2 p, float scale) {
          vec2 size = TO - FROM;
          vec2 at = FROM + p * size;
          at = 1. - abs(1. - abs(at));
          vec2 texel = scale * size / pixels;
          return textureGrad(image, vec2(1. - at.x, 1. - at.y), vec2(texel.x, 0.), vec2(0., texel.y)).rgb;
        }

        // the cover's base at a distance u from V, as the copy at a depth shows it: the photograph with its middle a
        // little smaller
        vec3 base(vec2 u, float depth) {
          float scale = exp(depth);
          vec2 p = V + u * scale;
          float middle = 1. - smoothstep(${MIDDLE.radius - 0.03}, ${MIDDLE.radius + 0.01}, distance(p, MIDDLE));
          vec3 color = middle < 1. ? photo(p, scale) : vec3(0.);
          if (middle <= 0.) return color;
          return mix(color, photo(TOWARDS + (p - TOWARDS) / ${MIDDLE.scale}, scale / ${MIDDLE.scale}), middle);
        }

        void main() {
          vec2 u = vec2(vUv.x, 1. - vUv.y) - V;
          float depth = depthOf(u);
          float bent = nested * LIMIT * tanh(bend * bendAt(atan(abs(u.x), u.y) / PI, depth) / LIMIT);

          // the smallest copy whose circle this point falls in, and the one around it (0 for the photograph itself);
          // the music bends what the copies show, their edges stay round
          float inner = 0.;
          float around = 0.;
          for (int i = 0; i < ${COPIES}; i++) {
            if (copies[i] <= 0.) continue;
            if (copies[i] > depth) break;
            around = inner;
            inner = copies[i];
          }

          vec3 color = base(u, inner - bent);
          float into = depth - inner;
          if (inner > 0. && into < BLEND) color = mix(base(u, around - bent), color, smoothstep(0., BLEND, into));
          // in silence the copies fade out into the photograph
          if (nested < 1.) color = mix(base(u, -bent), color, nested);

          gl_FragColor = vec4(color, 1.);
        }
      `}
    />
  );
};
