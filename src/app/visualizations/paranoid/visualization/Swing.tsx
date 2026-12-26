import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { exposures } from './trail';

export interface SwingProps {
  size: number;
  /** Whether there is room beside the cover, or above it. */
  room: { beside: boolean; above: boolean };
  sampleProvider: SampleProvider;
  intensity?: number;
  afterglow?: number;
}

/** Seconds in which the music's trail takes the place of the photographed one, and gives it back after the music. */
const START = 0.6;
const END = 1.2;

export const Swing = ({ size, room, sampleProvider, intensity, afterglow }: SwingProps) => {
  const [litTexture, updateLitTexture] = useSampleProviderTexture(sampleProvider, sp =>
    exposures(sp?.samples ?? [], { intensity, afterglow })
  );
  const { current: imageUrls } = useRef({
    image: require('./cover.jpg'),
    night: require('./night.jpg'),
    front: require('./front.jpg'),
  });
  const music = useRef(0);
  const lag = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    if (sampleProvider.active) {
      updateLitTexture();
      lag.current = Math.min(Math.max(sampleProvider.received - sampleProvider.position(now), 0), 1);
      music.current = Math.min(music.current + delta / START, 1);
    } else {
      // the last trail stays in the air while it fades
      music.current = Math.max(music.current - delta / END, 0);
    }
    return {
      lit: { value: litTexture },
      history: { value: { x: litTexture.image.width, y: litTexture.image.height } },
      lag: { value: lag.current },
      music: { value: music.current },
      room: { value: { x: room.beside ? 1 : 0, y: room.above ? 1 : 0 } },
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

        uniform sampler2D image;
        // the cover without the trail of the sword, and what stands in front of it
        uniform sampler2D night;
        uniform sampler2D front;
        // how brightly the music lit the blade: newest row first, from the hilt to the tip
        uniform sampler2D lit;
        uniform vec2 history;
        uniform float lag;
        uniform float music;
        uniform vec2 room;

        // the swing turns around this point, in thousandths of the cover, y down
        const vec2 PIVOT = vec2(612., 725.);
        // where the swing begins, in exposures of the cover (0 is the blade in the hand, 1 and 2 the ones before it)
        const float START = 8.3;

        // the blade at a time of the swing, measured on the cover's three exposures and carried on behind the man: the
        // angle (degrees from straight up) and the distance from the pivot, at the hilt and at the tip
        vec4 blade(float s) {
          float on = max(s - 2., 0.);
          float ease = 1. - exp(-on);
          return s < 2.
            ? vec4(53. - 36. * s + 4.9 * s * s, 340. - 19.5 * s + 1.5 * s * s, 14.4 - 20.1 * s + 2.3 * s * s, 467. + 17. * s + s * s)
            : vec4(.6 - 16.4 * on, 307. - 13.5 * ease, -16.6 - 16.4 * on + 5.5 * ease, 505. + 40. * (1. - exp(-on * .525)));
        }

        // how far the blade at a time of the swing is off a point (angle, distance), and where along the blade it lies
        vec2 off(vec2 point, float s) {
          vec4 b = blade(s);
          float along = (point.y - b.y) / (b.w - b.y);
          return vec2(mix(b.x, b.z, clamp(along, -.3, 1.3)) - point.x, along);
        }

        float litAt(float row, float band) {
          return texture2D(lit, (vec2(clamp(band, 0., history.x - 1.), clamp(row, 0., history.y - 1.)) + .5) / history).r;
        }

        float between(float row, float band) {
          float b = floor(band);
          return mix(litAt(row, b), litAt(row, b + 1.), band - b);
        }

        // cubic B-spline along the history
        float light(float row, float band) {
          float i = floor(row);
          float t = row - i;
          float u = 1. - t;
          return (u * u * u * between(i - 1., band) + (3. * t * t * t - 6. * t * t + 4.) * between(i, band)
            + (3. * u * u * u - 6. * u * u + 4.) * between(i + 1., band) + t * t * t * between(i + 2., band)) / 6.;
        }

        // the colours of the photographed trail, from its haze to the blade
        vec3 glow(float x) {
          vec3 c = mix(vec3(0.), vec3(.176, .157, .216), min(x / .25, 1.));
          c = mix(c, vec3(.267, .271, .439), clamp((x - .25) / .25, 0., 1.));
          c = mix(c, vec3(.298, .412, .663), clamp((x - .5) / .2, 0., 1.));
          c = mix(c, vec3(.322, .588, .839), clamp((x - .7) / .15, 0., 1.));
          return mix(c, vec3(.439, .902, .992), clamp((x - .85) / .15, 0., 1.));
        }

        float trail(vec2 q) {
          vec2 d = vec2(q.x - PIVOT.x, PIVOT.y - q.y);
          vec2 point = vec2(degrees(atan(d.x, d.y)), length(d));
          if (point.y < 280. || point.y > 560. || point.x > 60. || point.x < -130.) return 0.;
          float s = clamp((30. - point.x) / 18., -1., 9.);
          for (int i = 0; i < 6; i++) {
            float miss = off(point, s).x;
            s = clamp(s - miss * .02 / (off(point, s + .02).x - miss), -1., 9.5);
          }
          float along = off(point, s).y;
          float seen = smoothstep(-.01, .04, along) * (1. - smoothstep(.86, 1.02, along));
          seen *= smoothstep(-.12, .02, s) * (1. - smoothstep(6.6, START, s)) * (1. - .35 * clamp(s / 8., 0., 1.));
          if (seen <= 0.) return 0.;
          return seen * light(clamp(s / START, 0., 1.) * (history.y - 2.) + lag, clamp(along, 0., 1.) * (history.x - 1.));
        }

        float grain(vec2 at) {
          return fract(sin(dot(floor(at), vec2(12.9898, 78.233))) * 43758.5453) - .5;
        }

        void main() {
          vec3 color = texture2D(image, vUv).rgb;
          if (music > 0.) {
            vec2 q = vec2(vUv.x, 1. - vUv.y) * 1000.;
            float x = trail(q) * (1. - texture2D(front, vUv).r);
            vec3 trailed = 1. - (1. - texture2D(night, vUv).rgb) * (1. - glow(x) * (1. + .16 * grain(q)));
            color = mix(color, trailed, smoothstep(0., 1., music));
          }
          // the night goes on where there is room around the cover
          float edge = mix(1., smoothstep(0., .08, min(vUv.x, 1. - vUv.x)), room.x) * mix(1., smoothstep(0., .08, 1. - vUv.y), room.y);
          gl_FragColor = vec4(mix(vec3(7., 6., 7.) / 255., color, edge), 1.);
        }`}
    />
  );
};
