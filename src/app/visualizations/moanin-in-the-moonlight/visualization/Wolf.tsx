import { useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import {
  BASS,
  BASS_RANGE,
  bandMean,
  CHEST,
  faded,
  HIGHS,
  HIGHS_RANGE,
  lift,
  NECK,
  pose,
  SKULL,
  swing,
  TAIL,
  TAIL_SWING,
  TAIL_TIP,
  within,
} from './howl';

export interface WolfProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

/** Seconds the wolf takes to lower its head and settle after the input stops. */
const CALM = 1.5;
/** Newest samples whose bass fills the chest and whose highs ruffle the fur; over how many each fades in and out. */
const BREATH_SAMPLES = 10;
const BREATH_FADE = 4;
const FUR_SAMPLES = 8;
const FUR_FADE = 3;
/** Samples it takes the wind in the fur to move one noise cell on: the samples are the clock. */
const FUR_FLOW = 40;
/** As far as the tail can go up (radians). */
const TAIL_MAX = 0.9;

export const Wolf = ({ sampleProvider, width, height, intensity = 1 }: WolfProps) => {
  const { current: imageUrls } = useRef({
    image: require('./cover.jpg'),
    body: require('./body.jpg'),
    plate: require('./plate.jpg'),
    wolf: require('./wolf.png'),
  });
  const music = useRef(0);
  const moves = useRef({ lift: 0, breath: 0, tail: 0, fur: 0 });
  const lastFrame = useRef<number | undefined>(undefined);

  const getUniforms = () => {
    const now = performance.now();
    const delta = lastFrame.current === undefined ? 0 : Math.min((now - lastFrame.current) / 1000, 0.1);
    lastFrame.current = now;
    const position = sampleProvider.position(now);
    // how far the shown time has moved on from the newest sample (0 to 1)
    const shown = Math.min(Math.max(position - sampleProvider.received + 1, 0), 1);
    const frames = sampleProvider.samples;
    if (sampleProvider.active) {
      music.current = 1;
      moves.current = {
        lift: lift(frames, shown, intensity),
        breath: within(
          faded(frames, shown, BREATH_SAMPLES, BREATH_FADE, f => bandMean(f, BASS)),
          BASS_RANGE
        ),
        tail: swing(frames, shown),
        fur: within(
          faded(frames, shown, FUR_SAMPLES, FUR_FADE, f => bandMean(f, HIGHS)),
          HIGHS_RANGE
        ),
      };
    } else {
      // the wolf lowers its head and settles from where the music left it
      music.current *= Math.exp(-delta / CALM);
    }
    const { lift: lifted, breath, tail, fur } = moves.current;
    const { head, neck } = pose(lifted * music.current);
    return {
      head: { value: head },
      neck: { value: neck },
      breath: { value: breath * music.current * intensity },
      tail: { value: Math.min(TAIL_SWING * tail * intensity, TAIL_MAX) * music.current },
      fur: { value: fur * music.current * intensity },
      flow: { value: Math.max(position, 0) / FUR_FLOW },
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

        // the cover, the cover with the neck drawn on under the head, the cover without the wolf, and the masks of the
        // wolf's body (r) and head (g)
        uniform sampler2D image;
        uniform sampler2D body;
        uniform sampler2D plate;
        uniform sampler2D wolf;
        // the angles of head and neck (radians, positive bows them forward), how full the chest is, the angle of the
        // tail (radians), how ruffled the fur is (0 to about 1), and how far the wind in the fur has moved on
        uniform float head;
        uniform float neck;
        uniform float breath;
        uniform float tail;
        uniform float fur;
        uniform float flow;

        // on the cover (px of 1000, y down)
        const vec2 NECK = vec2(${NECK.x}., ${NECK.y}.);
        const vec2 SKULL = vec2(${SKULL.x}., ${SKULL.y}.);
        const vec3 CHEST = vec3(${CHEST.x}., ${CHEST.y}., ${CHEST.r}.);
        const vec2 TAIL = vec2(${TAIL.x}., ${TAIL.y}.);
        const vec2 TAIL_TIP = vec2(${TAIL_TIP.x}., ${TAIL_TIP.y}.);
        const vec2 BODY = vec2(1., 0.);
        const vec2 HEAD = vec2(0., 1.);
        // how far the chest swells (share of its radius) and the fur stands out (px)
        const float SWELL = .035;
        const float BRISTLE = 3.5;
        // the front legs (centre and radii, px): their straight lines stay still
        const vec4 LEGS = vec4(300., 665., 38., 78.);

        vec2 rotate(vec2 v, float a) {
          float c = cos(a);
          float s = sin(a);
          return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
        }

        // how much a point belongs to a limb that bends from its root towards its tip: nothing at the root, all of
        // it from about two thirds of the way on
        float along(vec2 p, vec2 root, vec2 tip, float from, float to) {
          vec2 d = tip - root;
          return smoothstep(from, to, dot(p - root, d) / dot(d, d));
        }

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
        }

        // where a point of the moving body comes from on the cover; each move is undone in turn, the bends by a few
        // steps because how much a point bends depends on where it came from
        vec2 bodySource(vec2 p) {
          // the neck bends up to the skull
          vec2 q = p;
          for (int i = 0; i < 4; i++) q = NECK + rotate(p - NECK, -neck * along(q, NECK, SKULL, .05, 1.));
          // the chest fills with the bass
          vec2 c = q - CHEST.xy;
          float r = length(c) / CHEST.z;
          q = CHEST.xy + c / (1. + SWELL * breath * (1. - smoothstep(.3, 1., r)));
          // the tail swings up with the beat
          vec2 t = q;
          for (int i = 0; i < 4; i++) t = TAIL + rotate(q - TAIL, -tail * along(t, TAIL, TAIL_TIP, 0., 1.));
          return t;
        }

        // the head turns in one piece on the end of the neck
        vec2 headSource(vec2 p) {
          return SKULL + rotate(p - NECK - rotate(SKULL - NECK, neck), -(head + neck));
        }

        float maskAt(vec2 p, vec2 part) {
          return dot(texture2D(wolf, vec2(p.x, 1000. - p.y) / 1000.).rg, part);
        }

        // the wind in the fur: the hair tips along the wolf's outline sway in a slowly drifting field that moves
        // with the wolf, the more the higher the music; deep inside the fur and on the legs nothing moves
        vec2 ruffle(vec2 from, vec2 part) {
          float inner = 0.;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * .7854;
            inner += maskAt(from + 10. * vec2(cos(a), sin(a)), part);
          }
          float tips = clamp((1. - inner / 8.) * 2.5, 0., 1.);
          float legs = 1. - smoothstep(.7, 1., length((from - LEGS.xy) / LEGS.zw));
          vec2 cell = from / 18. + vec2(flow, flow * .37);
          return from - BRISTLE * fur * tips * (1. - legs) * (vec2(noise(cell), noise(cell + 17.3)) - .5) * 2.;
        }

        vec3 drawPart(vec3 below, sampler2D picture, vec2 from, vec2 part) {
          vec2 p = ruffle(from, part);
          return mix(below, texture2D(picture, vec2(p.x, 1000. - p.y) / 1000.).rgb, maskAt(p, part));
        }

        void main() {
          vec2 p = vec2(vUv.x, 1. - vUv.y) * 1000.;
          vec3 color = texture2D(plate, vUv).rgb;
          color = drawPart(color, body, bodySource(p), BODY);
          color = drawPart(color, image, headSource(p), HEAD);
          gl_FragColor = vec4(color, 1.);
        }
      `}
    />
  );
};
