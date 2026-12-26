import { useRef } from 'react';
import { RootState } from '@react-three/fiber';
import { Vector3 } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { COUNTED, createRipples } from './ripples';

export interface PoolProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
  perspectiveEffect?: number;
}

/** Seconds the music's colours take to fade into the plain water after the input stops. */
const CALM = 0.6;
/**
 * Lines on the way from the front to where the waves end. The whole history spans that way, whatever the sample size:
 * a line leaves the front every sampleSize / LINES samples and keeps its waveform while it glides away, so the sample
 * size sets how fast the lines travel.
 */
const LINES = 64;
/**
 * Seconds of music before each sample whose level (RMS) scales that sample's waveform: the colours follow the music's
 * dynamics, while quiet and loud tracks spread alike over the cover's colours.
 */
const LEVEL_SECONDS = 2;
const RIPPLES = 14;

/** For each history row (newest first) the music's level over that sample and the ones before it within LEVEL_SECONDS,
 * where rows without any sound do not count, and the level of that sample alone. */
const levelsOf = (sampleProvider?: SampleProvider) => {
  const rows = sampleProvider?.sampleSize ?? 0;
  const frames = sampleProvider?.samples ?? [];
  const window = Math.max(1, Math.round(LEVEL_SECONDS * (sampleProvider?.rps ?? 0) * rows));
  const energy = new Float64Array(rows);
  for (let r = 0; r < Math.min(rows, frames.length); r++) {
    const frame = frames[r];
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    energy[r] = sum / Math.max(frame.length, 1);
  }
  const levels = new Float32Array(rows * 2);
  let sum = 0;
  let count = 0;
  for (let r = rows - 1; r >= 0; r--) {
    if (energy[r] > 0) {
      sum += energy[r];
      count++;
    }
    const left = r + window;
    if (left < rows && energy[left] > 0) {
      sum -= energy[left];
      count--;
    }
    levels[2 * r] = count > 0 ? Math.sqrt(Math.max(sum, 0) / count) : 0;
    levels[2 * r + 1] = Math.sqrt(energy[r]);
  }
  return levels;
};

export const Pool = ({ sampleProvider, width, height, intensity = 1, perspectiveEffect = 0.08 }: PoolProps) => {
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider);
  const [levelTexture, updateLevelTexture] = useSampleProviderTexture(sampleProvider, levelsOf, () => 2);
  const { current: ripples } = useRef(createRipples(RIPPLES));
  const { current: courses } = useRef(ripples.map(({ across, along, length }) => new Vector3(across, along, length)));
  const { current: imageUrls } = useRef({
    image: require('../nevermind.jpg'),
    mask: require('./baby-mask.png'),
    depthMap: require('./depth-map.png'),
    tones: require('./tones.png'),
  });
  const music = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = (rootState: RootState) => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : (now - lastFrame.current) / 1000;
    lastFrame.current = now;
    if (sampleProvider.active) {
      updateSampleTexture();
      updateLevelTexture();
      music.current = 1;
    } else {
      // the last waveforms stay where they are and fade into the plain water
      music.current *= Math.exp(-Math.min(delta, 0.1) / CALM);
    }
    const position = sampleProvider.position(now);
    // samples from one line to the next
    const spacing = sampleTexture.image.height / LINES;
    return {
      sampleData: { value: sampleTexture },
      levels: { value: levelTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      // the samples' clock modulo a multiple of the line spacing, which keeps every line in place
      shown: { value: position % (spacing * COUNTED) },
      lag: { value: sampleProvider.received - position },
      spacing: { value: spacing },
      music: { value: music.current * intensity },
      courses: { value: courses },
      // the samples are the clock of the ripples, too
      phases: { value: ripples.map(({ phase, speed }) => (phase - (speed * position) / 60) % (2 * Math.PI)) },
      perspective: { value: [rootState.pointer.x ?? 0, rootState.pointer.y ?? 0] },
      perspectiveEffect: { value: [perspectiveEffect, perspectiveEffect] },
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
        varying vec2 vUv;
        varying vec2 vSize;

        uniform sampler2D image;
        uniform sampler2D mask;
        uniform sampler2D depthMap;
        uniform sampler2D tones;
        uniform sampler2D sampleData;
        uniform sampler2D levels;
        uniform vec2 sampleDataSize;
        uniform float shown;
        uniform float lag;
        uniform float spacing;
        uniform float music;
        uniform vec2 perspective;
        uniform vec2 perspectiveEffect;
        // per ripple: radians across the water and from line to line, and its length in lines
        uniform vec3 courses[${RIPPLES}];
        uniform float phases[${RIPPLES}];

        // The camera looks along the pool one depth (its own) below the surface. Distances are in that depth.
        // the surface's vanishing point, as a share of the cover from its top: its lines converge towards it
        const float VANISHING = 1.;
        // where the waves end, before the vanishing point (share of the cover from its top); further down the deep
        const float END = .75;
        // half the width of one waveform on the surface at the front, in camera depths; further out it is mirrored
        const float WIDTH = 8.;
        // the gain on the waveform scaled by the music's level: at the default intensity (.5) typical music spreads
        // evenly over the cover's brightness ranks
        const float GAIN = 2.;
        // the level below which quiet music is not raised any further
        const float FLOOR = .02;
        // the baby's highlights change with the waves' light: under a dark line a highlight takes the tone of the
        // skin around it, under a bright one it shines up towards white by up to SHINE
        const vec3 SHADE = vec3(.65, .82, .87);
        const float SHINE = .8;
        const float LINES = ${LINES}.;
        // how far the ripples bend the waveforms, across and from line to line, and how much light they throw themselves
        const vec2 BEND = vec2(.001, .02);
        const float GLINT = .57;
        // the ripples of a sample that is much louder than the music around it are at most so much stronger
        const float SWELL = 1.6;
        // the cover's palette (tones.png): columns are brightness ranks, rows shares of the way
        const vec2 TONES = vec2(65., 16.);
        // the waves' parallax: the surface is a plane, so its nearness (as in the depth map) changes evenly with the
        // height on the cover, by TILT per cover: nearer towards the front, further towards the vanishing point. It
        // passes just behind the top of the baby (HEAD: its height on the cover from the bottom, and the nearness of
        // its outline), so the water behind the baby always moves less than the baby and the waves swing around it
        const vec2 HEAD = vec2(.86, .75);
        const float TILT = 3.;

        vec2 coverUv(vec2 uv, vec2 canvasSize) {
          float aspect = canvasSize.x / canvasSize.y;
          vec2 scale = aspect > 1. ? vec2(1. / aspect, 1.) : vec2(1., aspect);
          return (uv - (1. - scale) * .5) / scale;
        }

        vec3 stop(vec3 color, float t, float from, float to, vec3 next) {
          return mix(color, next / 255., clamp((t - from) / (to - from), 0., 1.));
        }

        // the cover's water without its pattern, by the share of the cover from its top: its tones row by row,
        // smoothed, so that the surface's blue fades into the deep's
        vec3 plain(float fromTop) {
          vec3 color = vec3(22., 156., 187.) / 255.;
          color = stop(color, fromTop, 0., .2, vec3(6., 155., 188.));
          color = stop(color, fromTop, .2, .3, vec3(5., 144., 180.));
          color = stop(color, fromTop, .3, .4, vec3(2., 133., 177.));
          color = stop(color, fromTop, .4, .5, vec3(2., 121., 177.));
          color = stop(color, fromTop, .5, .56, vec3(1., 102., 172.));
          color = stop(color, fromTop, .56, .62, vec3(1., 95., 169.));
          return stop(color, fromTop, .62, 1., vec3(1., 92., 166.));
        }

        // the cover's water by brightness rank (0 darkest, .5 its median, 1 brightest) at a share of the waves' way,
        // which runs from the cover's top to where the cover's own pattern ends: dark lines, cyan, rare highlights
        vec3 tone(float rank, float way) {
          vec2 texel = vec2(rank, clamp(way, 0., 1.)) * (TONES - 1.) + .5;
          return texture2D(tones, vec2(texel.x / TONES.x, 1. - texel.y / TONES.y)).rgb;
        }

        float soft(float x) {
          float e = exp(-2. * abs(x));
          return sign(x) * (1. - e) / (1. + e);
        }

        vec4 bspline(float t) {
          float s = 1. - t;
          return vec4(s * s * s, 3. * t * t * t - 6. * t * t + 4., -3. * t * t * t + 3. * t * t + 3. * t + 1., t * t * t) / 6.;
        }

        float raw(float column, float row) {
          vec2 texel = clamp(vec2(column, row), vec2(0.), sampleDataSize - 1.);
          return texture2D(sampleData, (texel + .5) / sampleDataSize).r;
        }

        // the music's level around a sample, and the level of that sample alone
        vec2 levelsAt(float row) {
          float y = (clamp(row, 0., sampleDataSize.y - 1.) + .5) / sampleDataSize.y;
          return vec2(texture2D(levels, vec2(.25, y)).r, texture2D(levels, vec2(.75, y)).r);
        }

        float louder(float row) {
          vec2 level = levelsAt(row);
          return level.y / max(level.x, FLOOR);
        }

        // a sample's waveform around a column, scaled by the music's level at that sample
        float rowAt(float column, vec4 weights, float row) {
          float level = levelsAt(row).x;
          return (weights.x * raw(column - 1., row) + weights.y * raw(column, row) + weights.z * raw(column + 1., row) + weights.w * raw(column + 2., row)) / max(level, FLOOR);
        }

        // the waveform (-1 to 1) at a share across the frame and a fractional line (a sample number / spacing),
        // as a cubic B-spline over the lines; each line is the waveform of its own sample
        float waveform(float across, float line) {
          float column = clamp(across, 0., 1.) * (sampleDataSize.x - 1.);
          float ix = floor(column);
          vec4 wx = bspline(column - ix);
          float il = floor(line);
          vec4 wl = bspline(line - il);
          // history row of a sample: the newest one, number shown + lag - 1, is in row 0
          float newest = shown + lag - 1.;
          return wl.x * rowAt(ix, wx, newest - (il - 1.) * spacing) + wl.y * rowAt(ix, wx, newest - il * spacing)
            + wl.z * rowAt(ix, wx, newest - (il + 1.) * spacing) + wl.w * rowAt(ix, wx, newest - (il + 2.) * spacing);
        }

        // how strong the ripples of a line are: how loud its sample is, compared with the music around it
        float swell(float line) {
          float il = floor(line);
          vec4 wl = bspline(line - il);
          float row = shown + lag - 1. - il * spacing;
          float loud = wl.x * louder(row + spacing) + wl.y * louder(row) + wl.z * louder(row - spacing) + wl.w * louder(row - 2. * spacing);
          return SWELL * soft(loud / SWELL);
        }

        // the water's colour, and the light its waves let through (-1 a dark line's shadow to 1 a bright line)
        vec4 water(vec2 uv) {
          vec3 base = plain(1. - uv.y);
          // above the vanishing point the view meets the surface: the lift above it, x across
          float lift = max(uv.y - (1. - VANISHING), .001);
          float x = (uv.x - .5) / lift;
          float front = coverUv(vec2(.5, 1.), vSize).y - (1. - VANISHING);
          // each line leaves the front (the top of the view) and reaches the end as its sample leaves the history;
          // on the way its distance to the vanishing point shrinks by the same factor in each equal part: the share
          // of that way (0 to 1), and the samples since the line left the front
          float way = log(front / lift) / log(front / (VANISHING - END));
          float back = way * sampleDataSize.y;
          float line = (shown - back) / spacing;
          // further out a waveform is drawn wider (with the square root of the distance), so that the far lines stay
          // smooth bands instead of all pointing at the vanishing point
          float width = WIDTH * sqrt(max(front / lift, 1.));
          vec2 at = vec2(x * WIDTH / width, line);
          vec2 pixel = fwidth(at);
          if (music <= 0. || way >= 1.) return vec4(base, 0.);
          // ripples cross the lines and travel with them. The long ones bend the waveforms the most, as moving water does
          // with what is seen through it; the short ones only glint
          vec3 ripple = vec3(0.);
          for (int i = 0; i < ${RIPPLES}; i++) {
            vec3 course = courses[i];
            // finer than the pixels it cannot be seen
            float fine = dot(abs(course.xy), pixel) / 3.;
            float seen = max(1. - fine * fine, 0.);
            float phase = dot(course.xy, at) + phases[i];
            float crest = cos(phase);
            // with narrow crests and wide troughs
            ripple += vec3(course.xy * course.z * course.z * sin(phase), crest + .28 * (2. * crest * crest - 1.)) * seen * seen;
          }
          ripple *= swell(line);
          // at the front they bend only as far as there are lines
          vec2 bent = at + ripple.xy * BEND * smoothstep(0., 5. / LINES, way);
          float across = 1. - abs(1. - mod(bent.x / (2. * WIDTH) + .5, 2.));
          // where a pixel covers more than a line or a few of the waveform's values, they average out to silence
          float lines = pixel.y;
          float values = pixel.x / (2. * WIDTH) * sampleDataSize.x;
          float resolved = (1. - smoothstep(.2, 1.2, lines)) * (1. - smoothstep(.7, 2.5, values));
          // a line fades in while it leaves the front (where the newest samples still change it), and over the second
          // half of its way it fades out into the deep
          float strength = music * smoothstep(0., 2. / LINES, way);
          float fade = strength * (1. - smoothstep(.5, 1., way));
          // the waveform (silence at 0) as a brightness rank of the cover's water: silence is the median, the plain
          // water; music brings the cover's dark lines and, at its peaks, the white highlights
          float wave = GAIN * waveform(across, bent.y) * resolved + GLINT * ripple.z;
          float rank = .5 + .5 * soft(wave * fade);
          // the light keeps its strength down to the baby's feet, it fades only at the end of the way
          float light = soft(wave * strength) * (1. - smoothstep(.9, 1., way));
          return vec4(base + tone(rank, way) - tone(.5, way), light);
        }

        // the photo's nearness (1 near, 0 far) from the depth map; beside the cover a ramp that rises towards the top
        float nearness(vec2 uv) {
          float surface = clamp(.75 * (uv.y - (1. - END)) / END, 0., 1.);
          vec2 inside = clamp(uv, 0., 1.);
          return mix(texture2D(depthMap, inside).r, surface, smoothstep(0., .05, length(uv - inside)));
        }

        void main() {
          vec2 uv = coverUv(vUv, vSize);
          // parallax as in Abbey Road: every point moves by its depth, nothing is cut out
          vec2 parallax = perspective * perspectiveEffect * .1;
          vec2 seen = uv + (nearness(uv) - .5) * parallax;
          // the waves move with the surface's own depth: the near ones towards the baby's side, the far ones and the
          // vanishing point the other way
          vec4 surface = water(uv + (HEAD.y + TILT * (uv.y - HEAD.x) - .5) * parallax);
          float baby = seen.x < 0. || seen.x > 1. ? 0. : texture2D(mask, seen).r;
          // only the baby's highlights, the photo's yellowish white (bright, red at least blue; the bill's white is
          // cyan), change with the light of the waves moving over it; the rest stays as photographed
          vec3 figure = texture2D(image, seen).rgb;
          float highlight = smoothstep(.59, .82, dot(figure, vec3(.299, .587, .114))) * smoothstep(0., .08, figure.r - figure.b);
          figure *= mix(vec3(1.), SHADE, highlight * max(-surface.a, 0.));
          figure += (1. - figure) * highlight * SHINE * max(surface.a, 0.);
          gl_FragColor = vec4(mix(surface.rgb, figure, baby), 1.);
        }`}
    />
  );
};
