import { useMemo, useRef } from 'react';
import { DataTexture, FloatType, RedFormat, RGBAFormat } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { Levels } from './levels';
import { AREA, createSides, createWays, LENGTH, STARTS, STEPS } from './path';

export interface PortraitProps {
  size: number;
  sampleProvider: SampleProvider;
  intensity: number;
}

/** Seconds in which the cover's own glitter makes room for the music's, and comes back. */
const CHANGE = 0.6;

const createTexture = (data: Float32Array, width: number, height: number) => {
  const texture = new DataTexture(data, width, height, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
};

const createLevels = (bands: number, size: number) => {
  const levels = new Levels(bands, size);
  return { levels, texture: new DataTexture(levels.data, bands, size, RedFormat, FloatType) };
};

export const Portrait = ({ size, sampleProvider, intensity }: PortraitProps) => {
  const { current: imageUrls } = useRef({
    image: require('./portrait.jpg') as string,
    paint: require('./paint.jpg') as string,
    mask: require('./mask.png') as string,
    drop: require('./drop.png') as string,
  });
  const [sides, ways] = useMemo(
    () => [createTexture(createSides(), STEPS, 1), createTexture(createWays(), AREA.width, AREA.height)],
    []
  );
  const state = useRef({ heard: sampleProvider.received, shown: 0, at: 0, ...createLevels(1, 1) });

  const listen = () => {
    const { current } = state;
    const { received, frameSize, sampleSize, active } = sampleProvider;
    if (current.levels.bands !== frameSize || current.levels.size !== sampleSize) {
      current.texture.dispose();
      Object.assign(current, createLevels(frameSize, sampleSize));
      current.heard = Math.max(0, received - sampleSize);
    }
    if (active) {
      const missed = Math.min(received - current.heard, sampleSize);
      for (let i = missed - 1; i >= 0; i--) current.levels.hear(sampleProvider.get(i));
      if (missed > 0) current.texture.needsUpdate = true;
    }
    current.heard = received;
    const now = performance.now() / 1000;
    const passed = Math.min(0.1, now - current.at) / CHANGE;
    current.at = now;
    current.shown = Math.min(1, Math.max(0, current.shown + (active ? passed : -passed)));
    return current;
  };

  const getUniforms = () => {
    const { texture, levels, shown } = listen();
    return {
      levels: { value: texture },
      history: { value: [levels.bands, levels.size] },
      sides: { value: sides },
      ways: { value: ways },
      position: { value: sampleProvider.position() },
      newest: { value: sampleProvider.received - 1 },
      shown: { value: shown },
      intensity: { value: intensity },
    };
  };

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="contain"
      mipmaps
      width={size}
      height={size}
      getUniforms={getUniforms}
      fragmentShader={`
        precision highp float;
        varying vec2 vUv;
        varying vec2 vSize;

        uniform sampler2D image;
        // the bolt without its glitter, and where it is red (r) and blue (g)
        uniform sampler2D paint;
        uniform sampler2D mask;
        // the distance to the outline of the drop (r) and the way through it, from its thin end to the bead (g)
        uniform sampler2D drop;
        uniform sampler2D levels;
        // the way along the bolt: its two sides at every step, and for every place of the bolt where on the way it is
        uniform sampler2D sides;
        uniform sampler2D ways;
        uniform vec2 history;
        uniform float position;
        uniform float newest;
        uniform float shown;
        uniform float intensity;

        // parts of the cover, in thousandths, y down
        const vec4 BOLT = vec4(${AREA.x}., ${AREA.y}., ${AREA.width}., ${AREA.height}.);
        const vec4 DROP = vec4(530., 680., 180., 140.);
        const float LENGTH = ${LENGTH.toFixed(1)};
        const float STARTS[5] = float[5](${STARTS.map(start => start.toFixed(5)).join(', ')});
        // grains side by side in every part of the way
        const float ACROSS[4] = float[4](62., 30., 11., 30.);
        // length of a row of grains
        const float ROW = 1.6;

        vec3 random(vec2 at) {
          vec3 p = fract(vec3(at.xyx) * vec3(.1031, .1030, .0973));
          p += dot(p, p.yxz + 33.33);
          return fract((p.xxy + p.yzz) * p.zyx);
        }

        float level(float row, float band) {
          return texelFetch(levels, ivec2(clamp(vec2(band, row), vec2(0.), history - 1.)), 0).r;
        }

        // between the bands and the samples
        float levelAt(float row, float place) {
          // the bands are equally wide, so the low ones get more room
          float band = clamp(pow(place, 1.7) * history.x - .5, 0., history.x - 1.001);
          float upper = floor(row);
          vec2 f = vec2(fract(band), row - upper);
          band = floor(band);
          return mix(mix(level(upper, band), level(upper, band + 1.), f.x),
            mix(level(upper + 1., band), level(upper + 1., band + 1.), f.x), f.y);
        }

        vec4 sidesAt(float way) {
          float at = clamp(way, 0., .9999) * ${STEPS - 1}.;
          int i = int(at);
          return mix(texelFetch(sides, ivec2(i, 0), 0), texelFetch(sides, ivec2(i + 1, 0), 0), fract(at));
        }

        // the glitter that comes down the bolt: a grain belongs to a sample and a pitch, and is there when that was loud
        vec3 glitter(vec2 q, vec2 place, int part, float pixel) {
          float perSample = LENGTH / history.y;
          float across = ACROSS[part];
          float cell = floor(place.y * across);
          float row = floor((position - place.x * history.y) * perSample / ROW);
          vec3 found = vec3(0.);
          for (int j = -2; j <= 2; j++) {
            for (int i = -3; i <= 3; i++) {
              vec2 grain = vec2(cell + float(i), row + float(j));
              if (grain.x < 0. || grain.x >= across) continue;
              vec3 chance = random(vec2(mod(grain.y, 4093.), grain.x + 71. * float(part) + 17.));
              float born = (grain.y + 1.4 * chance.y - .2) * ROW / perSample;
              float way = (position - born) / history.y;
              if (way < STARTS[part] || way > STARTS[part + 1]) continue;
              vec4 between = sidesAt(way);
              float away = distance(q, mix(between.xy, between.zw, (grain.x + 1.6 * chance.z - .3) / across));
              if (away > 1.4 + pixel) continue;
              float loud = levelAt(newest - born, clamp((grain.x + .5) / across, 0., 1.)) * intensity;
              // where the way gets narrow there is room for fewer grains
              float room = clamp(distance(between.xy, between.zw) / across / 1.5, .4, 1.);
              float there = smoothstep(chance.x - .06, chance.x + .06, loud * .95 * room - .03);
              float size = (.42 + .6 * chance.y * chance.y + .3 * loud) * there;
              float covers = clamp((size - away) / pixel + .5, 0., 1.) * min(1., size / pixel * 1.5);
              if (covers > found.x) found = vec3(covers, loud, fract(chance.z * 7.3));
            }
          }
          return found;
        }

        vec3 bolt(vec3 cover, vec2 q, float pixel) {
          vec2 at = (q - BOLT.xy) / BOLT.zw;
          if (at != clamp(at, 0., 1.)) return cover;
          vec2 painted = texture2D(mask, vec2(at.x, 1. - at.y)).rg;
          if (painted.r + painted.g < .01) return cover;
          vec3 color = mix(cover, texture2D(paint, vec2(at.x, 1. - at.y)).rgb, smoothstep(0., .5, painted.r));
          vec3 way = texelFetch(ways, ivec2(q - BOLT.xy), 0).rgb;
          if (way.z < .5) return color;
          float loud = levelAt(newest - position + way.x * history.y, clamp(way.y, 0., 1.)) * intensity;
          color = mix(color, color * vec3(1.22, 1.3, 1.2) + vec3(.03, .05, .02), min(1., loud) * painted.r);
          color *= 1. + .35 * loud * painted.g;
          vec3 grain = glitter(q, way.xy, int(way.z + .5) - 1, pixel);
          float light = min(1., .55 * grain.z + .6 * grain.y);
          vec3 metal = mix(mix(vec3(.9, .62, .4), vec3(1., .95, .82), light), mix(vec3(.5, .7, .9), vec3(.92, .97, 1.), light), painted.g);
          return mix(color, metal, grain.x * min(1., painted.r + painted.g));
        }

        vec4 dropAt(vec2 q) {
          vec2 at = (q - DROP.xy) / DROP.zw;
          vec2 found = texture2D(drop, vec2(at.x, 1. - at.y)).rg;
          return vec4((found.r * 255. - 127.5) / 3., found.g, 0., 0.);
        }

        // how far the liquid swells at a place on its way: the bass, passed on towards the bead
        float swelling(float way) {
          // the drop is shorter than the bolt
          float through = history.y / 2.;
          float row = newest - position + clamp(way, 0., 1.) * (through - 4.);
          float sum = 0.;
          for (int i = -4; i <= 4; i++) {
            float at = row + float(i) * through / 36.;
            sum += levelAt(max(0., at), 0.) * clamp(at + 1., 0., 1.) * (5. - abs(float(i)));
          }
          return sum / 25. * intensity * (.55 + .45 * way);
        }

        void main() {
          vec2 q = vec2(vUv.x, 1. - vUv.y) * 1000.;
          vec4 cover = texture2D(image, vUv);
          gl_FragColor = vec4(cover.rgb, 1.);
          if (shown <= 0.) return;
          vec2 inDrop = (q - DROP.xy) / DROP.zw;
          if (inDrop == clamp(inDrop, 0., 1.)) {
            vec2 here = dropAt(q).xy;
            float swells = min(1.2, swelling(here.y)) * shown * 9.;
            vec2 outwards = vec2(dropAt(q + vec2(1.5, 0.)).x - dropAt(q - vec2(1.5, 0.)).x,
              dropAt(q + vec2(0., 1.5)).x - dropAt(q - vec2(0., 1.5)).x);
            outwards /= max(.6, length(outwards));
            // the picture is stretched from the middle of the drop, and what surrounds it moves together
            float share = here.x < 0. ? clamp(1. + here.x / 10., 0., 1.) : exp(-here.x * here.x / 260.);
            vec2 from = q - outwards * swells * share;
            vec3 color = texture2D(image, vec2(from.x, 1000. - from.y) / 1000.).rgb;
            float inside = smoothstep(.6, -.6, here.x - swells * share);
            float slope = swelling(here.y + .08) - swelling(here.y - .08);
            color *= 1. + inside * shown * clamp(slope, -.5, .5) * .3;
            vec2 border = smoothstep(vec2(0.), vec2(.06), inDrop) * smoothstep(vec2(0.), vec2(.06), 1. - inDrop);
            gl_FragColor.rgb = mix(cover.rgb, color, border.x * border.y);
            return;
          }
          gl_FragColor.rgb = mix(cover.rgb, bolt(cover.rgb, q, 1000. / vSize.y), shown);
        }`}
    />
  );
};
