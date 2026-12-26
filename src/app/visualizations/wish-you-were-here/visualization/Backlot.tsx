import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { useSampleProviderTexture } from '../../../sampleProvider/useSampleProviderTexture';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';

export interface BacklotProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

/** Seconds the music's flames take to die down after the input stops. */
const CALM = 0.8;
/** Seconds of music it takes to burn the photo's edge, and of silence to heal it again. */
const BURN_SECONDS = 4;
const HEAL_SECONDS = 6;
/** Loudness (mean band value) below which the music counts as silence. */
const SILENCE = 0.05;
/** Flicker cycles per history: in each cycle the fire's texture streams up along streamlines of its own. The sample
 * size sets how fast, as it does for the flames' rise. */
const CYCLES = 4;
/** Samples over which the flames' history is smoothed (a Gaussian's deviation): they grow and lick without jittering
 * from one sample to the next. */
const STEADY = 2;
/** Newest samples whose loudness sets the light the flames throw, and over how many each fades in and out. */
const BLAZE_SAMPLES = 20;
const BLAZE_FADE = 6;
/** Newest samples whose loudness is the wind that blows the flames to the right: the louder, the stronger. */
const WIND_SAMPLES = 30;
/** Samples over which each sample fades into the wind as it arrives, and out of it as it ages: the lean never jumps. */
const WIND_FADE = 6;
/** Loudness of the calmest wind (normal music runs from about .25 to .45), the flames' lean in it (px to the right
 * per px up, about 6 degrees), and how much each unit of loudness above it adds (.4 about 40 degrees). */
const WIND_CALM = 0.2;
const LEAN_CALM = 0.1;
const LEAN_LOUD = 4;

const loudnessOfFrame = (frame?: Float32Array) => {
  if (!frame || frame.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < frame.length; i++) sum += frame[i];
  return sum / frame.length;
};

/** The mean loudness of the newest `samples`, each weighted by how far it has faded in or out (over `fade` samples);
 * `shown` is how far the shown time has moved on from the newest sample (0 to 1, from the sample position), so it
 * changes smoothly. */
const fadedLoudness = (frames: Float32Array[], shown: number, samples: number, fade: number) => {
  let sum = 0;
  let weights = 0;
  for (let k = 0; k < Math.min(samples, frames.length); k++) {
    const age = k + shown;
    const weight = Math.max(0, Math.min(age / fade, 1, (samples - age) / fade));
    sum += weight * loudnessOfFrame(frames[k]);
    weights += weight;
  }
  return weights > 0 ? sum / weights : 0;
};

const STEADY_KERNEL = (() => {
  const radius = Math.ceil(STEADY * 2.5);
  const kernel = Array.from({ length: 2 * radius + 1 }, (_, k) => Math.exp(-((k - radius) ** 2) / (2 * STEADY ** 2)));
  const total = kernel.reduce((sum, weight) => sum + weight, 0);
  return kernel.map(weight => weight / total);
})();

/** The history (rows newest first, bands across) smoothed over its rows; its newest sample fades in and its oldest out
 * by `shown`, so nothing jumps when a sample arrives. */
const steadyHistory = (frames: Float32Array[], rows: number, bands: number, shown: number) => {
  const steady = new Float32Array(rows * bands);
  const n = Math.min(rows, frames.length);
  const radius = (STEADY_KERNEL.length - 1) / 2;
  const at = (row: number, band: number) => {
    const r = Math.min(Math.max(row, 0), n - 1);
    const value = frames[r][band] ?? 0;
    if (n > 1 && r === 0) return (frames[1][band] ?? 0) + (value - (frames[1][band] ?? 0)) * shown;
    if (n > 1 && r === n - 1) return value + ((frames[r - 1][band] ?? 0) - value) * shown;
    return value;
  };
  for (let row = 0; row < n; row++) {
    for (let band = 0; band < bands; band++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) sum += STEADY_KERNEL[k + radius] * at(row + k, band);
      steady[row * bands + band] = sum;
    }
  }
  return steady;
};

export const Backlot = ({ sampleProvider, width, height, intensity = 1 }: BacklotProps) => {
  // the history the flames grow from, smoothed (rows newest first, bands across), and its loudness per row
  const steady = useRef(new Float32Array(0));
  const steadyOf = (sp?: SampleProvider) => {
    const size = (sp?.sampleSize ?? 0) * (sp?.frameSize ?? 0);
    return steady.current.length === size ? steady.current : new Float32Array(size);
  };
  const steadyLoudnessOf = (sp?: SampleProvider) => {
    const rows = sp?.sampleSize ?? 0;
    const bands = sp?.frameSize ?? 0;
    const data = steadyOf(sp);
    const loudness = new Float32Array(rows);
    for (let row = 0; row < rows; row++) {
      let sum = 0;
      for (let band = 0; band < bands; band++) sum += data[row * bands + band];
      loudness[row] = bands > 0 ? sum / bands : 0;
    }
    return loudness;
  };
  const [sampleTexture, updateSampleTexture] = useSampleProviderTexture(sampleProvider, steadyOf);
  const [loudnessTexture, updateLoudnessTexture] = useSampleProviderTexture(sampleProvider, steadyLoudnessOf, () => 1);
  const { current: imageUrls } = useRef({
    image: require('./backlot.jpg'),
    flames: require('./flames.png'),
    burn: require('./burn.png'),
  });
  const music = useRef(0);
  const burnt = useRef(0);
  const blaze = useRef(0);
  const wind = useRef(0);
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    const position = sampleProvider.position(now);
    // how far the shown time has moved on from the newest sample (0 to 1)
    const shown = Math.min(Math.max(position - sampleProvider.received + 1, 0), 1);
    if (sampleProvider.active) {
      steady.current = steadyHistory(
        sampleProvider.samples,
        sampleProvider.sampleSize,
        sampleProvider.frameSize,
        shown
      );
      updateSampleTexture();
      updateLoudnessTexture();
      music.current = 1;
    } else {
      // the last flames stay where they are and die down
      music.current *= Math.exp(-delta / CALM);
    }
    // the music burns the photo's edge, silence heals it
    const loud = sampleProvider.active ? loudnessOfFrame(sampleProvider.samples[0]) : 0;
    burnt.current =
      loud > SILENCE
        ? Math.min(1, burnt.current + (delta / BURN_SECONDS) * Math.min(loud / 0.25, 1.5) * intensity)
        : Math.max(0, burnt.current - delta / HEAL_SECONDS);
    const flicker = Math.max(position, 0) / Math.max(sampleProvider.sampleSize / CYCLES, 1);
    // while the input stops, the last light and wind stay as the flames die down
    if (sampleProvider.active) {
      blaze.current = fadedLoudness(sampleProvider.samples, shown, BLAZE_SAMPLES, BLAZE_FADE);
      wind.current = fadedLoudness(sampleProvider.samples, shown, WIND_SAMPLES, WIND_FADE);
    }
    const lean = LEAN_CALM + LEAN_LOUD * intensity * Math.max(wind.current - WIND_CALM, 0);
    return {
      sampleData: { value: sampleTexture },
      loudness: { value: loudnessTexture },
      sampleDataSize: { value: { x: sampleTexture.image.width, y: sampleTexture.image.height } },
      // samples between the newest one and the one shown at a flame's base (0 to 1, the samples are the clock)
      lag: { value: sampleProvider.received - position },
      // where the two overlapping phases of the flicker are (0 to 1), and which cycle each is in
      phase: { value: [flicker % 1, (flicker + 0.5) % 1] },
      cycle: { value: [Math.floor(flicker) % 64, Math.floor(flicker + 0.5) % 64] },
      blaze: { value: blaze.current },
      lean: { value: lean },
      music: { value: music.current },
      burnt: { value: burnt.current },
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
        precision highp float;
        varying vec2 vUv;

        uniform sampler2D image;
        uniform sampler2D flames;
        uniform sampler2D burn;
        uniform sampler2D sampleData;
        uniform sampler2D loudness;
        uniform vec2 sampleDataSize;
        uniform float lag;
        uniform vec2 phase;
        uniform vec2 cycle;
        uniform float blaze;
        uniform float lean;
        uniform float music;
        uniform float burnt;
        uniform float intensity;

        // the photo (backlot.jpg, the cover's photo without its flames) in px, y down
        const vec2 PHOTO = vec2(538., 682.);
        // the cover's own flames (flames.png) in that photo: left, top, right and base (bottom) of each, in px
        const int FLAMES = 4;
        const float SILENCE = ${SILENCE};

        vec4 flameBox(int i) {
          if (i == 0) return vec4(268., 230., 320., 291.); // head
          if (i == 1) return vec4(308., 275., 386., 356.); // back
          if (i == 2) return vec4(313., 395., 340., 434.); // leg
          return vec4(330., 449., 359., 495.); // ankle
        }

        // the share of each flame's height (from its bottom) where it touches the man
        float flameBase(int i) {
          if (i == 0) return .4; // head: the hair
          if (i == 1) return .5; // back: along the back
          return .6; // leg, ankle
        }

        float raw(float band, float row) {
          vec2 texel = clamp(vec2(band, row), vec2(0.), sampleDataSize - 1.);
          return texture2D(sampleData, (texel + .5) / sampleDataSize).r;
        }

        // a band's value at a fractional band and history row, linear in both
        float value(float band, float row) {
          float b = floor(band), r = floor(row);
          float fb = band - b, fr = row - r;
          return mix(mix(raw(b, r), raw(b + 1., r), fb), mix(raw(b, r + 1.), raw(b + 1., r + 1.), fb), fr);
        }

        float loud(float row) {
          float r = clamp(row, 0., sampleDataSize.y - 1.);
          float r0 = floor(r);
          float a = texture2D(loudness, vec2(.5, (r0 + .5) / sampleDataSize.y)).r;
          float b = texture2D(loudness, vec2(.5, (min(r0 + 1., sampleDataSize.y - 1.) + .5) / sampleDataSize.y)).r;
          return mix(a, b, r - r0);
        }

        float hash(vec2 c) {
          return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
        }

        float fbm(vec2 p) {
          return .55 * noise(p) + .3 * noise(p * 2.) + .15 * noise(p * 4.);
        }

        // the fire's texture in one of the two phases of a flicker cycle (t from 0 to 1): the photographed flame's
        // tongues lift off along this cycle's own streamlines, the further the more vigorous the music, and burn out
        // while they rise (the next phase grows new ones where they were). Only the zone between the man and the
        // tongues draws out; the very bottom stays put, so the flame stays where it touches the man.
        vec4 stream(vec2 p, vec4 box, float from, float base, float vigour, float t, float cyc, float i) {
          float h = box.w - box.y;
          vec2 q = vec2(p.x / 9., from * 3.) + vec2(17.3, 9.1) * cyc + 5. * i;
          vec2 n = vec2(fbm(q), fbm(q + vec2(5.2, 1.3))) - .5;
          float lift = .55 * vigour * t * smoothstep(0., base + .25, from);
          vec2 src = vec2(p.x - n.x * 16. * lift, box.w - (from - lift * (1. + .6 * n.y)) * h);
          if (src.x < box.x - 4. || src.x > box.z + 4. || src.y < box.y - 4. || src.y > box.w + 1.) return vec4(0.);
          vec4 c = texture2D(flames, vec2(src.x, PHOTO.y - src.y) / PHOTO);
          // the photographed flame fades out softly towards the edges of its box instead of being cut off there
          c.a *= smoothstep(0., 4., src.x - box.x) * smoothstep(0., 4., box.z - src.x) * smoothstep(0., 4., src.y - box.y);
          float tip = max(from - base, 0.) / max(1. - base, .05);
          float burnout = .55 * tip + .6 * t * smoothstep(base, 1., from);
          // the tips thin out into translucent wisps instead of breaking off in pieces
          c.a *= smoothstep(-.1, .35, fbm(q * 2. + vec2(9.1, 2.7)) + .85 - burnout);
          return c;
        }

        // one of the cover's flames as the music lets it burn at a point (px): its height holds the history, the
        // newest sample at its base, older ones higher up. The loudness there stretches the photographed flame up
        // from where it touches the man (as in the cover at typical loudness, down to nothing in silence) and sets
        // how vigorously it streams; across it each column grows by its own band against the whole loudness, so
        // the tongues rise to different heights, and a strong band glows brighter. Two phases of the flicker,
        // half a cycle apart, take turns, so the fire streams on without ever stretching out.
        vec4 flame(vec2 p, int i) {
          vec4 box = flameBox(i);
          float h = box.w - box.y;
          if (p.x < box.x - 30. || p.x > box.z + 40. + 2.5 * lean * h) return vec4(0.);
          float up = (box.w - p.y) / h;
          if (up < -.1 || up > 2.5) return vec4(0.);
          float base = flameBase(i);
          float above = max(up - base, 0.);
          // the wind blows the flame to the right, the further the higher above where it touches the man; the
          // fire's own space is that sheared back, so its tongues also rise along the wind
          vec2 f = vec2(p.x - lean * h * above * smoothstep(0., .3, above), p.y);
          float row = lag - 1. + clamp(above / (2.5 - base), 0., 1.) * (sampleDataSize.y - 1.);
          float gain = .4 * intensity;
          float level = loud(row);
          float grow = 3. * gain * max(level - SILENCE, 0.);
          if (grow < .02) return vec4(0.);
          float band = clamp((f.x - box.x) / (box.z - box.x), 0., 1.) * (sampleDataSize.x - 1.);
          float v = value(band, row);
          float reach = grow * mix(1., clamp(v / max(level, .02), .3, 2.2), .75);
          float from = min(up, base) + above / reach;
          float vigour = .3 + 1.4 * gain * level;
          vec4 a = stream(f, box, from, base, vigour, phase.x, cycle.x, float(i));
          vec4 b = stream(f, box, from, base, vigour, phase.y, cycle.y, float(i));
          // each phase burns at full strength for the middle half of its life and fades in and out at its ends;
          // where both burn, their fire adds up
          float wa = clamp(2. - 2. * abs(2. * phase.x - 1.), 0., 1.);
          float wb = clamp(2. - 2. * abs(2. * phase.y - 1.), 0., 1.);
          float aa = a.a * wa, ab = b.a * wb;
          float alpha = 1. - (1. - aa) * (1. - ab);
          vec3 rgb = (a.rgb * aa + b.rgb * ab) / max(aa + ab, 1e-4);
          // where the fire is dense it burns hotter, towards yellowish white, as in the photo's flame cores
          rgb = mix(rgb * (.8 + .7 * gain * v), vec3(1., .84, .45), .3 * alpha * alpha * alpha * (1. - smoothstep(base * .6, base + .2, from)));
          return vec4(min(rgb, 1.), alpha * smoothstep(.02, .25, grow));
        }

        // the light a flame throws: warm, round its middle (blown along with it), as large and bright as it burns now
        float glow(vec2 p, int i) {
          vec4 box = flameBox(i);
          float h = box.w - box.y;
          float grow = 6. * intensity * max(blaze - SILENCE, 0.);
          vec2 centre = vec2(.5 * (box.x + box.z) + lean * .4 * grow * h, box.w - (flameBase(i) + .4 * grow) * h);
          vec2 d = (p - centre) / (h * (.8 + .6 * grow));
          return smoothstep(.02, .3, grow) * exp(-2. * dot(d, d));
        }

        void main() {
          vec3 color = texture2D(image, vUv).rgb;
          vec2 p = vec2(vUv.x, 1. - vUv.y) * PHOTO;

          // the burnt bulge of the photo's right edge (burn.png: r how much of it, g the order in which it burns):
          // healed in silence (white, the edge straight), burnt back by the music with a glowing front
          vec3 edge = texture2D(burn, vUv).rgb;
          float shown = 1. - smoothstep(burnt - .04, burnt, edge.g);
          color = mix(color, vec3(1.), edge.r * (1. - shown));
          float front = edge.r * (1. - smoothstep(0., .05, abs(edge.g - burnt))) * step(.01, burnt) * (1. - step(.99, burnt));
          color = mix(color, vec3(1., .5, .12), front * .85);

          // the man and what is near him in the light of his flames
          float light = 0.;
          for (int i = 0; i < FLAMES; i++) light += glow(p, i);
          color += (1. - color) * vec3(1., .55, .2) * min(light, 1.) * .22 * music;

          for (int i = 0; i < FLAMES; i++) {
            // fire is light: it covers what is behind it only partly and adds its own light on top
            vec4 c = flame(p, i);
            float a = c.a * music;
            color = mix(color, c.rgb, .88 * a);
            color += c.rgb * .15 * a * (1. - color);
          }
          gl_FragColor = vec4(color, 1.);
        }`}
    />
  );
};
