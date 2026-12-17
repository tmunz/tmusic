export const COVER_EFFECTS = ['pulse', 'zoom', 'ripple', 'mosaic', 'spectrum', 'halftone', 'light'] as const;
export type CoverEffect = (typeof COVER_EFFECTS)[number];

const HEAD = `
  precision mediump float;

  uniform sampler2D image;
  varying vec2 vUv;
  varying vec2 vSize;
  // a row per moment (the latest first), a column per frequency band (the lowest first, all equally wide)
  uniform sampler2D sampleData;
  uniform vec2 sampleDataSize;
  // the level of the lows, a row per moment (the latest first)
  uniform sampler2D lowsData;
  uniform float lowsCount;
  // read from the samples already, see MusicLevels; all 0 while there is no sound
  uniform float beat;
  uniform float loudness;
  uniform float lowsUsual;
  uniform float intensity;

  float _row(float band, float row) {
    float x = clamp(band, 0., 1.) * (sampleDataSize.x - 1.);
    float left = floor(x);
    float right = min(left + 1., sampleDataSize.x - 1.);
    float y = (row + .5) / sampleDataSize.y;
    float low = texture2D(sampleData, vec2((left + .5) / sampleDataSize.x, y)).r;
    float high = texture2D(sampleData, vec2((right + .5) / sampleDataSize.x, y)).r;
    return mix(low, high, x - left);
  }

  // band: 0 (lowest) to 1 (highest); moment: 0 (now) to 1 (the oldest that is known)
  float level(float band, float moment) {
    float y = clamp(moment, 0., 1.) * (sampleDataSize.y - 1.);
    float before = floor(y);
    float after = min(before + 1., sampleDataSize.y - 1.);
    return mix(_row(band, before), _row(band, after), y - before);
  }

  // moment: 0 (now) to 1 (the oldest that is known)
  float lows(float moment) {
    float y = clamp(moment, 0., 1.) * (lowsCount - 1.);
    float before = floor(y);
    float after = min(before + 1., lowsCount - 1.);
    float earlier = texture2D(lowsData, vec2(.5, (before + .5) / lowsCount)).r;
    float later = texture2D(lowsData, vec2(.5, (after + .5) / lowsCount)).r;
    return mix(earlier, later, y - before);
  }

  // transparent beyond its edges
  vec4 cover(vec2 uv) {
    if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return vec4(0.);
    return texture2D(image, uv);
  }
`;

const TAIL = `
  void main() {
    gl_FragColor = effect(vUv);
  }
`;

const shader = (effect: string): string => `${HEAD}${effect}${TAIL}`;

export const COVER_SHADERS: Record<CoverEffect, string> = {
  // small while it is quiet, to its full size and brighter with the beat
  pulse: shader(`
    vec4 effect(vec2 uv) {
      float push = max(beat, loudness * .4);
      float scale = 1. - .14 * intensity * (1. - push);
      vec4 color = cover((uv - .5) / scale + .5);
      color.rgb *= 1. + .3 * intensity * beat;
      return color;
    }
  `),

  // rings from the middle to the edge: the further out, the longer ago the lows that push it
  ripple: shader(`
    vec4 effect(vec2 uv) {
      vec2 fromCenter = (uv - .5) * vec2(vSize.x / max(vSize.y, 1.), 1.);
      float reach = length(fromCenter) * 1.4;
      float wave = clamp((lows(reach) - lowsUsual) * 8., -1., 1.);
      vec2 outwards = normalize(uv - .5 + vec2(.00001));
      vec4 color = cover(uv - outwards * wave * .035 * intensity);
      color.rgb *= 1. + .35 * intensity * max(wave, 0.) * (1. - reach * .5);
      return color;
    }
  `),

  // an equalizer: a bar per frequency band shows the cover as it is, the rest stays in the dark
  spectrum: shader(`
    vec4 effect(vec2 uv) {
      vec4 color = cover(uv);
      float bars = min(sampleDataSize.x, 32.);
      float bar = floor(uv.x * bars);
      float height = level((bar + .5) / bars, 0.);
      float gap = step(.1, fract(uv.x * bars));
      float inBar = gap * step(uv.y, height);
      float grey = dot(color.rgb, vec3(.299, .587, .114));
      vec3 dark = mix(color.rgb, vec3(grey) * .3, min(intensity, 1.));
      vec3 lit = color.rgb * (1. + .25 * intensity);
      color.rgb = mix(dark, lit, inBar);
      return color;
    }
  `),

  // the louder, the coarser the tiles, most of all on the beat
  mosaic: shader(`
    vec4 effect(vec2 uv) {
      float coarse = max(loudness * .5, beat);
      float tile = mix(1., 56., pow(coarse, 1.3) * intensity);
      if (tile < 1.5) return cover(uv);
      vec2 tiles = max(vSize / tile, vec2(1.));
      return cover((floor(uv * tiles) + .5) / tiles);
    }
  `),

  // the beat pulls the cover towards the viewer: blurred from the middle outwards
  zoom: shader(`
    vec4 effect(vec2 uv) {
      float pull = (beat * .16 + loudness * .03) * intensity;
      vec4 sum = vec4(0.);
      for (int i = 0; i < 24; i++) {
        sum += cover((uv - .5) * (1. - pull * float(i) / 23.) + .5);
      }
      vec4 color = sum / 24.;
      color.rgb *= 1. + .2 * intensity * beat;
      return color;
    }
  `),

  // the cover in dots, each column of them as big as its frequency band is loud
  halftone: shader(`
    vec4 effect(vec2 uv) {
      float amount = min(intensity, 1.);
      if (amount <= 0.) return cover(uv);
      vec2 cells = max(vSize / (max(vSize.x, vSize.y) / 40.), vec2(1.));
      vec2 center = (floor(uv * cells) + .5) / cells;
      // .75 covers the whole cell
      float radius = mix(.75, .14 + .5 * level(center.x, 0.) + .12 * beat, amount);
      float inside = 1. - smoothstep(radius - .07, radius, length(fract(uv * cells) - .5));
      vec4 color = cover(mix(uv, center, amount));
      color.a *= inside;
      return color;
    }
  `),

  // dark while it is quiet: a light on the middle that widens with the loudness and flares up with the beat
  light: shader(`
    vec4 effect(vec2 uv) {
      vec4 color = cover(uv);
      vec2 fromCenter = (uv - .5) * vec2(vSize.x / max(vSize.y, 1.), 1.);
      float reach = length(fromCenter) * 1.4;
      float width = .35 + .8 * loudness + .5 * beat;
      float lit = 1. - smoothstep(width * .3, width, reach);
      float brightness = .2 + lit * (1. + .5 * beat);
      color.rgb *= mix(1., brightness, min(intensity, 1.));
      return color;
    }
  `),
};
