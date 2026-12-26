import { random } from '../../../utils/Random';
import { edgesOf, getSound, standsOut, weigh } from '../../en-tu-calle/visualization/hearing';
import { ROOM } from './photo';

export type Point = [number, number, number];

/** An arm of three stiff parts: where its joints are, and the axis that the one in the elbow turns about. */
export interface Arm {
  elbow: Point;
  wrist: Point;
  hinge: Point;
}

export interface Foot {
  out: number;
  up: number;
}

/** How a dummy stands at a moment, in metres and radians. Everything but the root is measured from the root: the spot
 * on the floor under its legs, z pointing to where it faces and x to its left. Pairs are left and right. */
export interface Pose {
  root: { x: number; z: number; yaw: number };
  /** the middle of the cut through the waist, on the legs and on the torso: the same once they have joined */
  hips: { at: Point; yaw: number; pitch: number; roll: number };
  torso: { at: Point; yaw: number; pitch: number; roll: number };
  /** how far the head has turned on its neck, to its left: about the seam there, as nothing else turns it */
  neck: number;
  arms: [Arm, Arm];
  ankles: [Point, Point];
  /** how far the feet are turned out, more than they are when standing, and how far their toes are up */
  feet: [Foot, Foot];
  /** how flat the hands lie on something: 1 on it, 0 hanging on from the arms */
  flat: number;
  /** how much of the vest's hem lies on the table */
  onTable: number;
  /** how close the vest keeps to the torso: in the air, to come down over the hips and not on them */
  close: number;
}

/** the cut through the waists of a dummy that stands */
export const WAIST = 1.045;
/** The table of the artwork, along the wall behind it: how high it is, and where its ends and
 * its edges are. */
export const TABLE = { height: 0.72, left: -0.95, right: 1.02, back: -0.44, front: 0.08 };
/** the ankles on the floor */
export const ANKLE = { x: 0.1, y: 0.11 };
/** the left shoulder, from the cut through the waist, and the way to the elbow and on to the wrist as the arm was made;
 * the right one is its mirror image */
export const SHOULDER = { x: 0.1704, y: 0.3545, z: -0.0338 };
const UPPER_ARM: Point = [0.1323, -0.2151, 0.0015];
const FOREARM: Point = [0.0923, -0.2262, 0.0667];
/** how far a hand gets from the shoulder */
export const ARM = 0.5;
/** An arm is stuck on a pin in the shoulder and turns about it: hanging, to the front, up. */
const PIN: Point = [Math.sqrt(1 - 0.132 ** 2), 0.132, 0];
/** the hips, from the cut through the waist, and how far an ankle gets from them */
export const HIP = { x: 0.0971, y: -0.1372, z: -0.019 };
export const LEG = 0.8;

// samples a second
const RATE = 60;
// The music is heard in that many voices, the lows first (see edgesOf).
const VOICES = 4;
const MIN_RISE = 0.02;
const MIN_SECONDS_BETWEEN = 0.16;
// how many samples are listened to in one go, when they came in faster than the pictures are drawn
const MAX_NEW_SAMPLES = 12;
// Everything stops where it is once the volume, the mean level of all bands, has been below QUIET for HUSH seconds. Music
// is around 0.25 and hardly ever below 0.17.
const QUIET = 0.1;
const HUSH = 0.5;
// after that many steps they go on with another move
const STEPS_PER_MOVE = 8;
// Without a beat in the lows, any other sound makes them step, but only that many seconds after the last step.
const STEP_WITHOUT_BASS = 0.6;
// The arms have a voice of their own; when that has been still for that many seconds, they go with the steps.
const ARMS_ALONE = 0.45;

// The way from the table to the dance, in seconds: unfolding the arms, two pushes, off the table and onto the legs,
// which slide back with their chair, standing up, walking.
const PUSHES_AT = 0.6;
const PUSH = 0.75;
const PUSHES = 2;
const REACH = 0.3;
const HOP_AT = PUSHES_AT + PUSHES * PUSH;
const JOINED_AT = HOP_AT + 0.6;
const STAND_AT = JOINED_AT + 0.55;
const WALK_AT = STAND_AT + 1;
export const INTRO = WALK_AT + 2.2;

/** What the dance moves, each by a spring of its own. */
const JOINTS = {
  hipX: 0,
  drop: 0,
  hipYaw: 0,
  hipRoll: 0,
  lean: 0,
  torsoYaw: 0,
  torsoRoll: 0,
  // the arms: turned about the pin in the shoulder (hanging at 0, to the front, up at pi), lifted off the body, the
  // elbow bent, and the arm turned inwards about itself
  leftSwing: 0.1,
  leftLift: 0,
  leftBend: 0.4,
  leftTurn: 0.1,
  rightSwing: 0.1,
  rightLift: 0,
  rightBend: 0.4,
  rightTurn: 0.1,
  // the feet, from where they stand at rest
  leftFootX: 0,
  leftFootZ: 0,
  rightFootX: 0,
  rightFootZ: 0,
};
type Joint = keyof typeof JOINTS;
type Joints = Record<Joint, number>;
const NAMES = Object.keys(JOINTS) as Joint[];

// How fast a joint gets to where a sound sends it (radians a second), and how little it swings over (1 not at all):
// they are stiff, start at once and stop dead. The arms turn at an even pace, as if by a motor, however far they have to
// go: `most` radians a second.
const spring = (joint: Joint): { speed: number; damping: number; most?: number } => {
  if (/Foot/.test(joint)) return { speed: 19, damping: 0.9 };
  if (/^(left|right)/.test(joint)) return { speed: 20, damping: 0.88, most: 12 };
  return { speed: 17, damping: 0.8 };
};
const SPRINGS = NAMES.map(spring);
const SWINGS = [NAMES.indexOf('leftSwing'), NAMES.indexOf('rightSwing')];
const AROUND = 2 * Math.PI;

/** Steps of the legs, the hips and the torso; side is 1 to the left and -1 to the right. */
const STEPS: ((side: number) => Partial<Joints>)[] = [
  // from side to side, the other foot drawn along
  s => ({
    hipX: 0.13 * s,
    drop: 0.05,
    hipRoll: -0.1 * s,
    torsoRoll: 0.12 * s,
    leftFootX: s > 0 ? 0.14 : 0.06,
    rightFootX: s > 0 ? -0.06 : -0.14,
  }),
  // the twist
  s => ({
    drop: 0.11,
    hipYaw: 0.55 * s,
    torsoYaw: -0.4 * s,
    leftFootX: 0.04,
    rightFootX: -0.04,
    leftFootZ: -0.06 * s,
    rightFootZ: 0.06 * s,
  }),
  // turning at the waist as a machine does
  s => ({ drop: 0.02, torsoYaw: 0.8 * s, leftFootX: 0.05, rightFootX: -0.05 }),
  // a lunge to one side
  s => ({
    hipX: 0.2 * s,
    drop: 0.13,
    hipYaw: 0.25 * s,
    torsoRoll: -0.24 * s,
    leftFootX: s > 0 ? 0.3 : 0.05,
    rightFootX: s > 0 ? -0.05 : -0.3,
  }),
  // forward and back, a foot at a time
  s => ({
    drop: 0.06,
    lean: 0.16 * s,
    hipYaw: 0.2 * s,
    leftFootZ: s > 0 ? 0.2 : -0.02,
    rightFootZ: s > 0 ? -0.02 : 0.2,
  }),
];

interface ArmMove {
  swing: number;
  lift: number;
  bend: number;
  turn: number;
}
const QUARTER = Math.PI / 2;

/** What the arms do, mirrored for the other side. */
const ARMS: { near: ArmMove; far: ArmMove; wheel?: boolean }[] = [
  // swinging, bent
  { near: { swing: 1, lift: 0.05, bend: 1.45, turn: 0.2 }, far: { swing: -0.45, lift: 0.26, bend: 1.1, turn: 0.1 } },
  // straight out from the pin, one forearm up and one down
  { near: { swing: QUARTER, lift: 0.95, bend: 1.55, turn: 0 }, far: { swing: -1.3, lift: 0.95, bend: 1.55, turn: 0 } },
  // reaching for the ceiling, the other hand on the hip
  { near: { swing: 2.95, lift: 0.1, bend: 0.12, turn: 0 }, far: { swing: -0.6, lift: 0.6, bend: 1.6, turn: 0.45 } },
  // both to one side
  { near: { swing: 0.5, lift: 0.95, bend: 0.12, turn: 0 }, far: { swing: 1.25, lift: -0.2, bend: 1.25, turn: 0.9 } },
  // both up, waving
  { near: { swing: 2.8, lift: 0.35, bend: 0.35, turn: 0 }, far: { swing: 2.7, lift: -0.1, bend: 0.8, turn: 0.4 } },
  // straight ahead like a sleepwalker, one higher than the other
  { near: { swing: 1.85, lift: -0.3, bend: 0.1, turn: 0 }, far: { swing: 1.2, lift: -0.3, bend: 0.1, turn: 0 } },
  // around like the sails of a windmill, a quarter at a time
  {
    near: { swing: 0, lift: 0.1, bend: 0.1, turn: 0 },
    far: { swing: Math.PI, lift: 0.1, bend: 0.1, turn: 0 },
    wheel: true,
  },
];

/** A dummy: which side of the table it is on (-1 or 1), which voice its arms follow, and where its joints are. */
export interface Dancer {
  side: number;
  voice: number;
  step: { move: number; side: number; size: number; count: number };
  arms: { move: number; side: number; size: number; count: number };
  values: number[];
  speeds: number[];
}

export interface Dance {
  received: number;
  /** the latest sample that was not too quiet to move to */
  heard: number;
  soundSamples: number[];
  soundWeights: number[];
  weights: number[][];
  /** the samples of the latest step and of each dancer's latest move of the arms */
  stepped: number;
  waved: number[];
  /** how far the levels of the voices are above what they have been lately */
  swells: number[];
  /** how far on the way from the table to the dance, in seconds */
  progress: number;
  dancers: Dancer[];
}

const SIZES = [0.75, 1, 1.25];

const createDancer = (side: number, voice: number, move: number): Dancer => ({
  side,
  voice,
  step: { move, side: -side, size: 1, count: 0 },
  arms: { move, side: -side, size: 1, count: 0 },
  values: NAMES.map(name => JOINTS[name]),
  speeds: NAMES.map(() => 0),
});

/** Two dummies in halves at the table; what has been received before is not heard as new. */
export const createDance = (received = 0): Dance => ({
  received,
  heard: -Infinity,
  soundSamples: new Array(VOICES).fill(-Infinity),
  soundWeights: new Array(VOICES).fill(0),
  weights: Array.from({ length: VOICES }, () => []),
  stepped: -Infinity,
  waved: [-Infinity, -Infinity],
  swells: new Array(VOICES).fill(0),
  progress: 0,
  dancers: [createDancer(-1, 2, 0), createDancer(1, 3, 1)],
});

const another = (move: number, moves: number, seed: number) =>
  (move + 1 + Math.floor(random(seed) * (moves - 1))) % moves;

const mean = (frame: ArrayLike<number>, from: number, to: number) => {
  let sum = 0;
  for (let band = from; band < to; band++) sum += frame[band];
  return to > from ? sum / (to - from) : 0;
};

/**
 * Hears the samples that have come in since the last time (`received` of them so far): the beat in the lows makes the
 * dummies step, the mids and the highs move the arms of one of them each.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const listen = (dance: Dance, frames: ArrayLike<ArrayLike<number>>, received: number) => {
  const fresh = Math.min(received - dance.received, MAX_NEW_SAMPLES, Math.max(frames.length - 1, 0));
  dance.received = received;
  if (fresh <= 0) return;
  const edges = edgesOf(frames[0].length, VOICES);

  for (let ago = fresh - 1; ago >= 0; ago--) {
    const sample = received - 1 - ago;
    if (mean(frames[ago], 0, frames[ago].length) >= QUIET) dance.heard = sample;
    const sizes: (number | undefined)[] = dance.soundSamples.map((before, voice) => {
      const sound = getSound(frames, ago, edges[voice], edges[voice + 1], MIN_RISE);
      const seconds = (sample - before) / RATE;
      if (!sound || seconds < MIN_SECONDS_BETWEEN || !standsOut(sound.weight, dance.soundWeights[voice], seconds)) {
        return undefined;
      }
      dance.soundSamples[voice] = sample;
      dance.soundWeights[voice] = sound.weight;
      return SIZES[weigh(sound.weight, dance.weights[voice])];
    });
    if (dance.progress < INTRO) continue;

    const loudest = sizes.find(size => size !== undefined);
    const steps = sizes[0] !== undefined || (sample - dance.stepped) / RATE > STEP_WITHOUT_BASS ? loudest : undefined;
    if (steps !== undefined) dance.stepped = sample;
    dance.dancers.forEach((dancer, i) => {
      const { step, arms } = dancer;
      if (steps !== undefined) {
        step.side = -step.side;
        step.size = steps;
        if (++step.count % STEPS_PER_MOVE === 0) step.move = another(step.move, STEPS.length, sample + i * 7919);
      }
      const own = sizes[dancer.voice];
      const waves = own ?? ((sample - dance.waved[i]) / RATE > ARMS_ALONE ? steps : undefined);
      if (waves !== undefined) {
        dance.waved[i] = sample;
        arms.side = -arms.side;
        arms.size = waves;
        if (++arms.count % STEPS_PER_MOVE === 0) arms.move = another(arms.move, ARMS.length, sample + i * 104729);
      }
    });
  }

  dance.swells = dance.swells.map((_, voice) => {
    let usual = 0;
    for (let i = 0; i < frames.length; i++) usual += mean(frames[i], edges[voice], edges[voice + 1]);
    return mean(frames[0], edges[voice], edges[voice + 1]) - usual / frames.length;
  });
};

/** Where a dancer's joints are to go, for the latest sounds it has heard. */
const targetsOf = (dancer: Dancer, swells: number[], intensity: number): Joints => {
  const { step, arms } = dancer;
  const targets: Joints = { ...JOINTS };
  const steps = STEPS[step.move](step.side);
  (Object.keys(steps) as Joint[]).forEach(name => (targets[name] += (steps[name] ?? 0) * step.size * intensity));
  // the louder the lows, the deeper in the knees; the louder its own voice, the higher the hands
  targets.drop = Math.min(0.22, Math.max(0, targets.drop + 0.5 * swells[0] * intensity));

  const { near, far, wheel } = ARMS[arms.move];
  const [left, right] = arms.side > 0 || wheel ? [near, far] : [far, near];
  const reach = Math.min(1.1, (0.85 + 0.15 * arms.size) * Math.min(1, intensity));
  const raised = 0.8 * swells[dancer.voice] * intensity;
  const towards = (rest: number, to: number) => rest + (to - rest) * reach;
  targets.leftLift = towards(JOINTS.leftLift, left.lift);
  targets.leftBend = towards(JOINTS.leftBend, left.bend);
  targets.leftTurn = towards(JOINTS.leftTurn, left.turn);
  targets.rightLift = towards(JOINTS.rightLift, right.lift);
  targets.rightBend = towards(JOINTS.rightBend, right.bend);
  targets.rightTurn = towards(JOINTS.rightTurn, right.turn);
  const around = wheel ? (arms.count % STEPS_PER_MOVE) * QUARTER : 0;
  targets.leftSwing = wheel ? left.swing + around : towards(JOINTS.leftSwing, left.swing) + raised;
  targets.rightSwing = wheel ? right.swing + around : towards(JOINTS.rightSwing, right.swing) + raised;
  return targets;
};

/** Goes on by that many seconds: to the dance while there is something to hear, and nowhere while it is too quiet. When
 * the source has been stopped (not `active`), back to the table. */
export const advance = (dance: Dance, seconds: number, active: boolean, intensity = 1) => {
  // nobody stops in the air
  const flying = dance.progress > HOP_AT && dance.progress < JOINED_AT;
  if (active && !flying && (dance.received - 1 - dance.heard) / RATE > HUSH) return;
  const still = dance.dancers.every(({ speeds }) => speeds.every(speed => Math.abs(speed) < 0.05));
  if (active) {
    dance.progress = Math.min(INTRO, dance.progress + seconds);
  } else if (dance.progress < INTRO || still) {
    dance.progress = Math.max(0, dance.progress - seconds);
  }
  const dancing = active && dance.progress >= INTRO;
  // in small steps, which keeps the springs stable when a picture takes long
  const parts = Math.max(1, Math.ceil(seconds * 120));
  const dt = seconds / parts;
  dance.dancers.forEach(dancer => {
    const targets = dancing ? targetsOf(dancer, dance.swells, intensity) : JOINTS;
    for (let part = 0; part < parts; part++) {
      NAMES.forEach((name, i) => {
        const { speed, damping, most = Infinity } = SPRINGS[i];
        const pull = speed * speed * (targets[name] - dancer.values[i]) - 2 * damping * speed * dancer.speeds[i];
        dancer.speeds[i] = Math.max(-most, Math.min(most, dancer.speeds[i] + pull * dt));
        dancer.values[i] += dancer.speeds[i] * dt;
      });
    }
    // An arm that has gone all the way around is where it was: it does not turn back.
    if (!dancing || !ARMS[dancer.arms.move].wheel) {
      SWINGS.forEach(i => (dancer.values[i] -= AROUND * Math.floor((dancer.values[i] + 0.55 * Math.PI) / AROUND)));
    }
  });
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** from 0 to 1 between two moments, starting and ending gently */
const ease = (from: number, to: number, at: number) => {
  const t = clamp((at - from) / (to - from));
  return t * t * (3 - 2 * t);
};
/** up and down again between two moments */
const arc = (from: number, to: number, at: number) => Math.sin(Math.PI * clamp((at - from) / (to - from)));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Turns as three.js does with the order YXZ: first the roll, then the pitch, then the yaw. */
export const turn = ([x, y, z]: Point, yaw: number, pitch: number, roll: number): Point => {
  const x1 = x * Math.cos(roll) - y * Math.sin(roll);
  const y1 = x * Math.sin(roll) + y * Math.cos(roll);
  const y2 = y1 * Math.cos(pitch) - z * Math.sin(pitch);
  const z2 = y1 * Math.sin(pitch) + z * Math.cos(pitch);
  return [x1 * Math.cos(yaw) + z2 * Math.sin(yaw), y2, -x1 * Math.sin(yaw) + z2 * Math.cos(yaw)];
};

const between = (a: Point, b: Point, t: number): Point => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const add = (a: Point, b: Point, t = 1): Point => [a[0] + t * b[0], a[1] + t * b[1], a[2] + t * b[2]];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Point): Point => add([0, 0, 0], a, 1 / (Math.hypot(...a) || 1));
/** turned about an axis of length 1 */
const about = (a: Point, axis: Point, angle: number): Point =>
  add(
    add(add([0, 0, 0], a, Math.cos(angle)), cross(axis, a), Math.sin(angle)),
    axis,
    dot(axis, a) * (1 - Math.cos(angle))
  );

const LENGTHS = [Math.hypot(...UPPER_ARM), Math.hypot(...FOREARM)];
const HINGE = unit(cross(UPPER_ARM, FOREARM));

/** An arm with its joints turned, from the torso. */
const armOf = ({ swing, lift, bend, turn: inwards }: ArmMove, out: number): Arm => {
  const turned = (a: Point) => about(about(a, [0, 0, 1], lift), PIN, -swing);
  const upper = turned(unit(UPPER_ARM));
  const hinge = about(turned(HINGE), upper, inwards);
  const elbow = add([SHOULDER.x, SHOULDER.y, SHOULDER.z], upper, LENGTHS[0]);
  const wrist = add(elbow, about(upper, hinge, bend), LENGTHS[1]);
  const mirrored = ([x, y, z]: Point): Point => [out * x, y, z];
  return { elbow: mirrored(elbow), wrist: mirrored(wrist), hinge: [hinge[0], out * hinge[1], out * hinge[2]] };
};

/** An arm whose hand is at a place, or as near as it gets, and whose elbow points to a side. */
const armTo = (shoulder: Point, hand: Point, side: Point): Arm => {
  const [first, second] = LENGTHS;
  const distance = Math.min(ARM, Math.hypot(...add(hand, shoulder, -1)));
  const way = unit(add(hand, shoulder, -1));
  const along = (first * first - second * second + distance * distance) / (2 * distance);
  const across = unit(add(side, way, -dot(side, way)));
  return {
    elbow: add(add(shoulder, way, along), across, Math.sqrt(Math.max(0, first * first - along * along))),
    wrist: add(shoulder, way, distance),
    hinge: cross(across, way),
  };
};

/** On the way from one to the other, as long as they are. */
const armBetween = (shoulder: Point, a: Arm, b: Arm, t: number): Arm => {
  const direction = (from: Point, to: Point) => unit(add(to, from, -1));
  const [upper, lower] = [
    unit(between(direction(shoulder, a.elbow), direction(shoulder, b.elbow), t)),
    unit(between(direction(a.elbow, a.wrist), direction(b.elbow, b.wrist), t)),
  ];
  const elbow = add(shoulder, upper, LENGTHS[0]);
  return { elbow, wrist: add(elbow, lower, LENGTHS[1]), hinge: unit(between(a.hinge, b.hinge, t)) };
};

/** where the viewer is in the room */
const VIEWER = {
  x: -ROOM.x * Math.cos(ROOM.turn) + ROOM.z * Math.sin(ROOM.turn),
  z: -ROOM.x * Math.sin(ROOM.turn) - ROOM.z * Math.cos(ROOM.turn),
};

/** How the artwork has them: where they sit in the room (its x along the table, its z towards the viewer), and where their
 * feet are, from there: wide apart and turned out, the left one's far foot below the chair, the right one's on its heel.
 * Everything else is measured from under their knees. */
const SEATS = {
  left: {
    x: -1.36,
    torso: -0.82,
    edge: -0.93,
    feet: [
      { x: 0.25, z: -0.08, out: 0.55, up: 0 },
      { x: -0.37, z: -0.02, out: 0.6, up: 0 },
    ],
  },
  right: {
    x: 0.975,
    torso: 0.79,
    edge: 0.9,
    feet: [
      { x: 0.1, z: 0.02, out: 0.7, up: 0 },
      { x: -0.35, z: 0.045, out: 0.85, up: 0.13 },
    ],
  },
};
const seatOf = (side: number) => (side < 0 ? SEATS.left : SEATS.right);
const ROW = -0.18;
/** how far a chair slides back when a torso lands on its legs */
const SLIDE = 0.28;
/** the waist of the legs as they lie on the chair, and as they sit up on it */
const LYING = { y: 0.535, z: -0.43, pitch: -1.3 };
const SITTING = { y: 0.652, z: -0.4 };
/** where they dance: in front of the table, a little towards each other and to the viewer, about where the lamp's light ends,
 * and not in a row with the lamp, or one would dance in the shadow of the other; and the corner they cut on the way, around the end of the table */
const FLOOR = {
  left: { x: -0.94, z: 0.6, corner: { x: -1.55, z: 0.5 } },
  right: { x: 0.42, z: 0.56, corner: { x: 1.3, z: 0.62 } },
};
const TO_VIEWER = -0.52;
/** how many of them each foot takes on the way there */
const STRIDES = 3;

/** Where a dummy's chair stands: how far it is from the middle of the table, where it is from the wall, and its turn. */
export const chairAt = (side: number, progress: number) => {
  // stopped by the floor, not by a brake: fast at first
  const t = clamp((progress - JOINED_AT) / 0.45);
  return { x: seatOf(side).x + side * SLIDE * (1 - (1 - t) ** 3), z: ROW, yaw: (-side * Math.PI) / 2 };
};

/** How far they are on their way (0 to 1) from the chairs to where they dance. */
export const wayAt = (progress: number) => clamp((progress - WALK_AT) / (INTRO - WALK_AT));

/** Where the legs are on that way. */
const rootAt = (side: number, way: number) => {
  const chair = chairAt(side, INTRO);
  const floor = side < 0 ? FLOOR.left : FLOOR.right;
  const { corner } = floor;
  return {
    x: mix(mix(chair.x, corner.x, way), mix(corner.x, floor.x, way), way),
    z: mix(mix(chair.z, corner.z, way), mix(corner.z, floor.z, way), way),
    yaw: mix(chair.yaw, TO_VIEWER - side * 0.3, way),
  };
};

/** A foot on that way: it stays where it stands, while the other one steps. */
const walk = (side: number, foot: number, way: number): Point => {
  // the left foot first; a foot stands where the body is in the middle of the time it stands there
  const now = way * 2 * STRIDES;
  const place = (stride: number): Point => {
    const at = stride < 0 ? 0 : stride === STRIDES - 1 ? 1 : (2 * stride + foot + 1.5) / (2 * STRIDES);
    const { x, z, yaw } = rootAt(side, at);
    const [dx, , dz] = turn([foot === 0 ? ANKLE.x : -ANKLE.x, 0, 0], yaw, 0, 0);
    return [x + dx, 0, z + dz];
  };
  const stride = Math.max(0, Math.min(STRIDES - 1, Math.floor((now - foot) / 2)));
  const starts = 2 * stride + foot;
  const from = place(stride - 1);
  const to = place(stride);
  const t = ease(starts, starts + 1, now);
  const root = rootAt(side, way);
  const [x, , z] = turn([mix(from[0], to[0], t) - root.x, 0, mix(from[2], to[2], t) - root.z], -root.yaw, 0, 0);
  return [x, ANKLE.y + 0.06 * arc(starts, starts + 1, now), z];
};

/** How a dancer stands, that many seconds on the way from the table to the dance. */
export const poseOf = (dancer: Dancer, progress: number): Pose => {
  const { side } = dancer;
  const joint = Object.fromEntries(NAMES.map((name, i) => [name, dancer.values[i]])) as Joints;
  const speed = Object.fromEntries(NAMES.map((name, i) => [name, dancer.speeds[i]])) as Joints;
  const way = wayAt(progress);
  const seat = seatOf(side);
  const ahead = (x: number) => side * (seat.x - x);

  // The arms push the torso back over the table, reach back to its edge, and push again.
  let torsoZ = ahead(seat.torso);
  let handZ = torsoZ + 0.33;
  let handLift = 0;
  let effort = 0;
  for (let push = 0; push < PUSHES; push++) {
    const start = PUSHES_AT + push * PUSH;
    const next = mix(ahead(seat.torso), ahead(seat.edge), (push + 1) / PUSHES);
    if (push > 0) {
      handZ = mix(handZ, torsoZ + 0.3, ease(start, start + REACH, progress));
      handLift += 0.05 * arc(start, start + REACH, progress);
    }
    torsoZ = mix(torsoZ, next, ease(start + REACH, start + PUSH, progress));
    effort += arc(start + REACH, start + PUSH, progress);
  }

  // The legs sit up meanwhile, and the last push throws the torso off the table and onto them.
  const upright = ease(PUSHES_AT + 0.4, HOP_AT, progress);
  const hop = clamp((progress - HOP_AT) / (JOINED_AT - HOP_AT));
  const give = 0.05 * arc(JOINED_AT - 0.03, JOINED_AT + 0.35, progress);
  const forward = ease(STAND_AT, STAND_AT + 0.65, progress);
  const up = ease(STAND_AT + 0.2, STAND_AT + 0.95, progress);
  const step = way > 0 && way < 1 ? 0.02 * Math.abs(Math.sin(2 * STRIDES * Math.PI * way)) : 0;
  const sit = mix(mix(LYING.y, SITTING.y, upright), WAIST - 0.01, up);
  const drawn = ease(JOINED_AT, STAND_AT + 0.05, progress);
  const ankle = (foot: number): Point => {
    const [x, y, z] = walk(side, foot, way);
    const rest = seat.feet[foot];
    const [dx, dz, vx, vz] =
      foot === 0
        ? [joint.leftFootX, joint.leftFootZ, speed.leftFootX, speed.leftFootZ]
        : [joint.rightFootX, joint.rightFootZ, speed.rightFootX, speed.rightFootZ];
    // the faster a foot goes, the higher: it stands on the floor when it is there
    return [
      mix(rest.x, x, drawn) + dx,
      y + 0.03 * arc(JOINED_AT, STAND_AT + 0.05, progress) + Math.min(0.09, 0.07 * Math.hypot(vx, vz)),
      mix(rest.z, z, drawn) + dz,
    ];
  };
  const ankles: Pose['ankles'] = [ankle(0), ankle(1)];

  // leaning over the feet to get up from the chair
  const bow = 0.62 * arc(STAND_AT - 0.15, STAND_AT + 0.95, progress);
  const hips = { yaw: joint.hipYaw, pitch: mix(LYING.pitch, 0, upright) + 0.4 * bow, roll: joint.hipRoll };
  const hipAt: Point = [joint.hipX, sit - joint.drop - give - step, mix(mix(LYING.z, SITTING.z, upright), 0, forward)];
  // as low as the legs need it to stand on the floor with both feet
  ankles.forEach(([x, y, z], foot) => {
    const [dx, dy, dz] = turn([foot === 0 ? HIP.x : -HIP.x, HIP.y, HIP.z], hips.yaw, hips.pitch, hips.roll);
    const across = Math.hypot(x - hipAt[0] - dx, z - hipAt[2] - dz);
    hipAt[1] = Math.min(hipAt[1], y - dy + Math.sqrt(Math.max(0, LEG * LEG - across * across)));
  });
  const joined = progress >= JOINED_AT;
  const looksUp = ease(0.1, PUSHES_AT, progress);
  const torso = {
    at: joined
      ? hipAt
      : ([
          0,
          mix(TABLE.height + 0.005, SITTING.y, hop) + 0.19 * Math.sin(Math.PI * hop),
          mix(torsoZ, SITTING.z, hop),
        ] as Point),
    yaw: joint.hipYaw * 0.4 + joint.torsoYaw,
    pitch:
      joint.lean +
      bow +
      mix(mix(0.3, 0.14, looksUp), 0, ease(HOP_AT, JOINED_AT + 0.3, progress)) +
      0.12 * effort -
      0.22 * arc(HOP_AT, JOINED_AT + 0.2, progress),
    roll: joint.torsoRoll,
  };

  // The hands, one thing after the other: folded, on the table, in the air, on the knees, and free to dance.
  const onTable = ease(0.05, PUSHES_AT, progress);
  const off = ease(HOP_AT, HOP_AT + 0.4, progress);
  const onKnees = ease(JOINED_AT + 0.02, JOINED_AT + 0.4, progress);
  const free = ease(STAND_AT + 0.3, STAND_AT + 0.95, progress);
  const fromTorso = (point: Point) => turn(point, torso.yaw, torso.pitch, torso.roll);
  const arm = (left: boolean): Arm => {
    const out = left ? 1 : -1;
    const from = (point: Point) => add(torso.at, fromTorso(point));
    const shoulder = from([out * SHOULDER.x, SHOULDER.y, SHOULDER.z]);
    // the arm that is nearer to the viewer lies on the other one
    const above = left === side > 0;
    const folded: Point = [out * (above ? -0.05 : 0.03), TABLE.height + (above ? 0.15 : 0.1), torso.at[2] + 0.27];
    const planted: Point = [out * 0.17, TABLE.height + 0.05 + handLift, handZ];
    let at = between(folded, planted, onTable);
    at[1] += 0.05 * Math.sin(Math.PI * onTable);
    at = between(at, from([out * 0.44, 0.3, 0.24]), off);
    at = between(at, [out * 0.15 + hipAt[0], 0.625 - give, hipAt[2] + 0.3], onKnees);
    // the elbows go out, back and down, but to the front when the arms are folded
    const elbow = between([out * 0.85, -0.3, 0.75], [out, -0.5, -0.8], onTable);
    const reaching = armTo(shoulder, at, fromTorso(elbow));
    if (free <= 0) return reaching;
    const own = armOf(
      left
        ? { swing: joint.leftSwing, lift: joint.leftLift, bend: joint.leftBend, turn: joint.leftTurn }
        : { swing: joint.rightSwing, lift: joint.rightLift, bend: joint.rightBend, turn: joint.rightTurn },
      out
    );
    const dancing = { elbow: from(own.elbow), wrist: from(own.wrist), hinge: fromTorso(own.hinge) };
    return free < 1 ? armBetween(shoulder, reaching, dancing, free) : dancing;
  };

  // The first thing that moves are the heads: they turn to the viewer, and stay on them whatever the rest does.
  const stare = ease(0.05, 0.5, progress);
  const root = progress < WALK_AT ? chairAt(side, progress) : rootAt(side, way);
  const viewer = Math.atan2(VIEWER.x - root.x, VIEWER.z - root.z) - root.yaw;
  const to: Point = [Math.sin(viewer), 0, Math.cos(viewer)];
  const seen = Math.atan2(dot(to, fromTorso([1, 0, 0])), dot(to, fromTorso([0, 0, 1])));

  return {
    root,
    hips: { at: hipAt, ...hips },
    torso,
    neck: stare * seen,
    arms: [arm(true), arm(false)],
    ankles,
    feet: seat.feet.map(({ out, up }) => ({ out: out * (1 - drawn), up: up * (1 - drawn) })) as Pose['feet'],
    flat: mix(mix(0.25, 1, onTable), mix(0, 1, onKnees), off) * (1 - free),
    onTable: 1 - ease(HOP_AT, HOP_AT + 0.2, progress),
    close: ease(HOP_AT + 0.1, HOP_AT + 0.4, progress) * (1 - ease(JOINED_AT + 0.05, JOINED_AT + 0.4, progress)),
  };
};
