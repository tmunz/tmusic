import { random } from '../../../utils/Random';
import { edgesOf, isSilent } from '../../../sampleProvider/sounds';

export type Color = [number, number, number];

// The paint of John Squire's 'Bye Bye Badman', measured on the cover where it lies flat. The green under it all is the
// colour of the visualization.
export const GROUND: Color = [39, 104, 72];
export const BLACK: Color = [36, 47, 51];
export const SOFT_BLACK: Color = [55, 66, 66];
export const GREEN: Color = [80, 118, 88];
export const OLIVE: Color = [118, 131, 90];
export const GREY: Color = [161, 173, 170];
export const LIGHT_GREY: Color = [198, 202, 193];
export const CREAM: Color = [251, 247, 226];
export const WHITE: Color = [253, 252, 244];

export interface Point {
  x: number;
  y: number;
}

/** A drop of paint: where it lands, how big it is, and when (0 to 1 of the throw). */
export interface Drop extends Point {
  rx: number;
  ry: number;
  angle: number;
  at: number;
}

/** A strand of paint, evenly in time, and how wide it is along the way. */
export type Strand = (Point & { width: number })[];

/** Paint that hits the canvas all at once: which shape it takes, how big, how drawn out, which way, and when. */
export interface Splat extends Point {
  shape: number;
  size: number;
  stretch: number;
  angle: number;
  at: number;
}

/**
 * Paint on its way to the canvas: what a line grows by during a sample, the drops that fly off it, or a splat with what
 * shoots out of it. Places and sizes are in sides of the canvas.
 */
export interface Flick {
  color: Color;
  /** where it comes from, which carries all of it on a canvas that is not a square */
  hand: Point;
  /** the sample it sets in at, and how many samples it takes to land */
  born: number;
  duration: number;
  strands: Strand[];
  drops: Drop[];
  splats: Splat[];
  /** how much of it is on the canvas already (0 to 1) */
  drawn: number;
}

/** What is heard of a voice in a sample. All of it is absolute: it does not depend on what came before. */
export interface Sound {
  /** how loud it is: 0 where it is too quiet to paint, 1 for loud music */
  loudness: number;
  /** how hard it sets in: 0 while it goes on or fades, 1 for a beat of loud music */
  attack: number;
  /** how high its loudest tones are: 0 to 1, of where they are in music */
  height: number;
  /** how much what sets in is spread over its tones: from near 0 (a tone) to 1 (noise in all of them) */
  noise: number;
}

/** A line that is being poured, for as long as its voice is heard. */
export interface Line {
  /** the voice it follows */
  voice: number;
  color: Color;
  /** whether that is one of the rare colours, which it keeps whatever is heard */
  rare: boolean;
  hand: Point;
  born: number;
  at: Point;
  /** how wide it is right now, and how long it has become */
  width: number;
  way: number;
  /** where its strands have got to */
  tips: Strand;
  heading: number;
  /** how far it turns by itself with each sample */
  bend: number;
  /** how hard it is being thrown: as hard as its voice set in, and then less and less */
  thrown: number;
  /** how high its voice was at the sample before */
  height: number;
}

/** What is still on its way to the canvas, and what the painter keeps in mind of the samples. */
export interface Painter {
  /** samples heard so far */
  received: number;
  /** the latest sample that was not silent */
  heard: number;
  /** the line each hand pours, if it does */
  lines: (Line | undefined)[];
  /** the sample each voice struck at last, and the sample all of them did together */
  struck: number[];
  hit: number;
  /** the sample of the last beat, and how many there were */
  beat: number;
  beats: number;
  /** the rare colour the next line gets, and how many there were */
  rare?: Color;
  rares: number;
  flicks: Flick[];
}

// samples a second
export const RATE = 60;
// how many samples are listened to in one go, when they came in faster than the pictures are drawn
const MAX_NEW_SAMPLES = 12;
// how many samples a rise is measured over
const SPAN = 2;

/**
 * The music is heard in that many voices, the lows first: with 0 to 12 kHz in 128 bands the bass and the bass drum (up
 * to about 190 Hz), the low mids, the mids, and the highs (3 to 12 kHz).
 *
 * The levels (0 to 1, 0.01 a decibel) are absolute, taken from the spectra of a number of songs: at `quiet`, some 20 dB
 * below what is usual in music, a voice stops painting; at `loud` it paints its thickest. `low` and `high` are where
 * its loudest tones are (0 to 1 of its bands), which its paint goes by, from the first colour to the last.
 *
 * The paint of each has its own way. Its width is in sides of the canvas. It runs in some strands close to each other,
 * or, without any, is dabbed on in patches. It wanders by so much from where it is heading; and in a length of a side of
 * the canvas it pools and branches about that often.
 */
const VOICES: {
  quiet: number;
  loud: number;
  low: number;
  high: number;
  colors: [Color, Color, Color];
  width: number;
  strands: number;
  wanders: number;
  pools: number;
  branches: number;
}[] = [
  {
    ...{ quiet: 0.42, loud: 0.74, low: 0.31, high: 0.5, colors: [BLACK, BLACK, SOFT_BLACK] },
    ...{ width: 0.0085, strands: 3, wanders: 0.03, pools: 5, branches: 6 },
  },
  {
    ...{ quiet: 0.36, loud: 0.68, low: 0.18, high: 0.42, colors: [GROUND, GREEN, OLIVE] },
    ...{ width: 0.06, strands: 0, wanders: 0.1, pools: 0, branches: 0 },
  },
  {
    ...{ quiet: 0.26, loud: 0.54, low: 0.26, high: 0.5, colors: [GREY, GREY, LIGHT_GREY] },
    ...{ width: 0.0055, strands: 4, wanders: 0.05, pools: 4, branches: 5 },
  },
  {
    ...{ quiet: 0.17, loud: 0.41, low: 0.15, high: 0.42, colors: [CREAM, WHITE, WHITE] },
    ...{ width: 0.0026, strands: 2, wanders: 0.04, pools: 8, branches: 8 },
  },
];
// The painter has two hands with a line each, and no more: one for the lower voices and one for the higher ones.
const HANDS = [
  [0, 1],
  [2, 3],
];
// The levels of a voice rise by more than the first when it sets in, and by about both with a beat of loud music.
const RISES = 0.02;
const RISE = 0.09;

// how loud a voice has to be to begin a line; it goes on until the voice is too quiet to paint
const BEGINS = 0.15;
// A new line begins with an attack that hard, or once the hand's other voice comes out by that much more. Before that
// a line runs for that many samples.
const STRIKES = 0.45;
const COMES_OUT = 0.2;
const MIN_LINE = 18;

// How fast an attack throws a line, in sides of the canvas a sample, and how fast a loud voice pours it on; how many
// samples a throw takes.
const THROWN = 0.034;
const POURED = 0.026;
const SLOWS = 6;
// how fast a line has to be to bend as much as it does at most
const RUNS = 0.03;
// how much more paint flows for a loud voice than for a softer one (1 for in proportion to how loud it is)
const CONTRAST = 2.4;
// how far a line turns with each sample at the highest or lowest tones, and when they go from the lowest to the highest
const BEND = 0.04;
const TURN = 1.8;
// the points of a line are no farther apart than that
const STEP = 0.0035;
// how hard a line has to be thrown for drops to fly off it, and how big those get, about
const FLIES = 0.3;
const MAX_DROP = 0.006;
// A hard attack whips a running line round by up to that much (radians), as a pour flicked by the wrist; and how many
// beads a loud line leaves beside it in a length of a side of the canvas.
const KINK = 1.1;
const BEADS = 40;

// how far apart the patches of the low mids are
const DAB = 0.045;

// A beat is when the lowest voice, or the others together, strike that hard, and not sooner after the last one than that
// many samples. It throws a splat that big, in sides of the canvas: the softest, and how much bigger the hardest is.
const BEAT = 0.5;
const MIN_BEAT = 14;
const SPLAT = 0.09;
const HARD = 0.12;
/** how many shapes there are of splats, and after them of the patches of the low mids: see the image with the shapes */
export const SPLATS = 12;
export const PATCHES = 4;

// When that many voices strike together, the next line is in one of the rare colours, in turn.
const TOGETHER = 3;
const MIN_SECONDS_BETWEEN_RARES = 5;
const RARES = [CREAM];

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Chance that is the same for the same seed. */
export const createDice = (seed: number) => {
  const next = () => random(seed++);
  return {
    next,
    between: (from: number, to: number) => from + (to - from) * next(),
    gauss: () => Math.sqrt(-2 * Math.log(Math.max(next(), 1e-6))) * Math.cos(2 * Math.PI * next()),
  };
};
type Dice = ReturnType<typeof createDice>;

/** Chance that changes smoothly along the way: -1 to 1. */
const waver = (seed: number, way: number) => {
  const i = Math.floor(way);
  const f = way - i;
  const [a, b] = [random(seed + 131 * i), random(seed + 131 * (i + 1))];
  return 2 * (a + (b - a) * f * f * (3 - 2 * f)) - 1;
};

/** The point that lies that far along an angle and that far to its left. */
const offset = ({ x, y }: Point, angle: number, along: number, across = 0): Point => ({
  x: x + Math.cos(angle) * along - Math.sin(angle) * across,
  y: y + Math.sin(angle) * along + Math.cos(angle) * across,
});

/**
 * Where the painter's hand is after that many seconds of music, and where it is heading (an angle): it goes round the
 * canvas on its own path, so the paint covers all of it, as in a drip painting, and one throw follows on from the
 * one before.
 */
export const handAt = (seconds: number) => {
  const at = (s: number) => ({
    x: 0.5 + 0.44 * Math.sin(0.23 * s + 0.8 * Math.sin(0.061 * s)),
    y: 0.5 + 0.44 * Math.sin(0.19 * s + 1.7 + 0.7 * Math.sin(0.047 * s)),
  });
  const here = at(seconds);
  const next = at(seconds + 0.1);
  return { ...here, angle: Math.atan2(next.y - here.y, next.x - here.x) };
};

/**
 * What is heard of a voice at a moment (right now, or that many moments ago), among the bands from one to another.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const hear = (
  frames: ArrayLike<ArrayLike<number>>,
  ago: number,
  voice: number,
  from: number,
  to: number
): Sound => {
  const { quiet, loud, low, high } = VOICES[voice];
  const lowest = Math.log(from + 0.5);
  const highest = Math.log(to - 0.5);
  const sums = { weight: 0, level: 0, rise: 0, tones: 0, height: 0, rises: 0, squares: 0 };
  for (let band = from; band < to; band++) {
    // of equally wide bands an octave has the more, the higher it is: each octave counts the same
    const weight = 1 / (band + 1);
    const level = frames[ago][band];
    const rise = Math.max(0, level - frames[ago + SPAN][band]);
    sums.weight += weight;
    sums.level += weight * level;
    sums.rise += weight * rise;
    sums.rises += rise;
    sums.squares += rise * rise;
    // the loudest tones count by far the most
    const tone = weight * level ** 6;
    sums.tones += tone;
    sums.height += tone * (Math.log(band + 0.5) - lowest);
  }
  const loudness = clamp((sums.level / sums.weight - quiet) / (loud - quiet), 0, 1.2);
  const height = sums.tones > 0 && highest > lowest ? sums.height / sums.tones / (highest - lowest) : 0.5;
  return {
    loudness,
    // what sets in quietly strikes less
    attack: clamp((sums.rise / sums.weight - RISES) / RISE, 0, 1.4) * Math.min(1, 1.6 * loudness),
    height: clamp((height - low) / (high - low)),
    noise: sums.squares > 0 ? (sums.rises * sums.rises) / sums.squares / (to - from) : 0,
  };
};

/** The paint of a voice for tones that high: from its first colour over the second to the last. */
const colorAt = (voice: number, height: number): Color => {
  const { colors } = VOICES[voice];
  const i = height < 0.5 ? 0 : 1;
  const f = 2 * height - i;
  return colors[i].map((value, k) => Math.round(value + (colors[i + 1][k] - value) * f)) as Color;
};

/**
 * The line a voice begins, from where its hand is: in the colour of its tones, the higher they are the higher up on the
 * canvas and the more to the left of where the hand is heading.
 */
export const beginLine = (voice: number, { height }: Sound, sample: number, rare?: Color): Line => {
  const dice = createDice(sample * 7919 + voice * 104729);
  // the hands are at different places, half a round apart
  const { angle, ...hand } = handAt(sample / RATE + 14 * HANDS.findIndex(voices => voices.includes(voice)));
  const at = { x: hand.x + 0.12 * dice.gauss(), y: hand.y - 0.24 * (height - 0.5) + 0.08 * dice.gauss() };
  const heading = angle - 2 * (height - 0.5) + 0.5 * dice.gauss();
  return {
    voice,
    color: rare ?? colorAt(voice, height),
    rare: rare !== undefined,
    hand,
    born: sample,
    at,
    width: 0,
    way: 0,
    tips: [],
    heading,
    bend: 0.025 * dice.gauss(),
    thrown: 0,
    height,
  };
};

/** A thin strand that runs out from a point. */
const runOut = (start: Point, angle: number, length: number, width: number, dice: Dice): Strand => {
  const steps = clamp(Math.round(length / STEP), 2, 30);
  let heading = angle;
  let point = start;
  return Array.from({ length: steps + 1 }, (_, i) => {
    if (i > 0) {
      heading += 0.1 * dice.gauss();
      point = offset(point, heading, length / steps);
    }
    return { ...point, width: (0.0009 + width * (1 - i / steps) ** 2) * dice.between(0.7, 1.3) };
  });
};

/**
 * What a line grows by during a sample. Its voice opens and closes the can: the louder it is, the more paint flows, and
 * none when it is not heard. An attack throws the line, which makes it fast and thick for a moment and lets drops fly.
 * The line bends as the tones of its voice go up and down.
 */
export const pour = (
  line: Line,
  { loudness, attack, height, noise }: Sound,
  sample: number,
  intensity = 1
): Flick[] => {
  const dice = createDice(sample * 6151 + line.voice * 98867);
  const { hand, voice } = line;
  const whipped = line.way > 0 && attack > STRIKES && attack > 1.3 * line.thrown;
  if (whipped) line.heading += (dice.next() < 0.5 ? -1 : 1) * KINK * dice.between(0.45, 1);
  line.thrown = Math.max(attack, line.thrown * Math.exp(-1 / SLOWS));
  const flow = loudness ** CONTRAST;
  const speed = intensity * (POURED * flow + THROWN * line.thrown);

  // a line that is hardly moving does not curl up
  let turn =
    (line.bend + BEND * (2 * height - 1)) * Math.min(1, speed / RUNS) +
    TURN * (height - line.height) * Math.min(1, (sample - line.born) / SLOWS);
  line.height = height;
  // it does not leave the canvas for good
  const { x, y } = line.at;
  if (Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5)) > 0.53) {
    const back = Math.atan2(0.5 - y, 0.5 - x) - line.heading;
    turn = 0.16 * Math.atan2(Math.sin(back), Math.cos(back));
  }
  turn = clamp(turn, -0.35, 0.35);

  const { width: widest, strands: count, wanders, pools, branches } = VOICES[voice];
  const full = widest * Math.sqrt(intensity) * (0.12 + flow) * (0.5 + line.thrown);
  const before = line.width;
  line.width += (full - before) * 0.5;
  const steps = Math.max(1, Math.ceil(speed / STEP));
  const step = speed / steps;
  const seed = line.born * 31 + voice * 7;
  const strands: Strand[] = Array.from({ length: count }, (_, i) => (line.tips[i] ? [line.tips[i]] : []));
  const drops: Drop[] = [];
  const splats: Splat[] = [];
  for (let i = line.way > 0 ? 1 : 0; i <= steps; i++) {
    const at = i / (steps + 1);
    const last = line.way;
    if (i > 0) {
      line.way += step;
      line.heading += turn / steps + (wanders * waver(seed + 1, line.way / 0.015) * step) / STEP;
      line.at = offset(line.at, line.heading, step);
    }
    const even = before + (line.width - before) * (i / steps);
    strands.forEach((strand, k) => {
      // paint never runs evenly: each strand swells, thins out and breaks up, and they run together and apart
      const uneven = 0.75 + 0.5 * waver(seed + 10 + k, line.way / 0.03) + 0.45 * waver(seed + 20 + k, line.way / 0.006);
      const across = 0.65 * (k / (count - 1) - 0.5) + 0.45 * waver(seed + 30 + k, line.way / 0.02);
      strand.push({ ...offset(line.at, line.heading, 0, across * even), width: Math.max(0, 0.7 * even * uneven) });
    });
    if (count === 0 && Math.floor(line.way / DAB) > Math.floor(last / DAB)) {
      const shape = SPLATS + Math.floor(PATCHES * dice.next());
      const [size, stretch] = [even * dice.between(0.8, 2), dice.between(1, 1.8)];
      const place = offset(line.at, line.heading, 0, 0.7 * even * dice.gauss());
      splats.push({ ...place, shape, size, stretch, angle: line.heading + 0.6 * dice.gauss(), at });
    }
    if (dice.next() < pools * step || (line.way === 0 && pools > 0)) {
      const r = even * dice.between(0.5, 1.2);
      drops.push({ ...line.at, rx: r * dice.between(1, 1.6), ry: r, angle: line.heading, at });
    }
    if (count > 0 && dice.next() < BEADS * flow * step) {
      const r = even * dice.between(0.25, 0.7);
      const bead = offset(line.at, line.heading, 0, (dice.next() < 0.5 ? -1 : 1) * even * dice.between(1.2, 3.5));
      drops.push({ ...bead, rx: r * dice.between(1, 1.5), ry: r, angle: line.heading, at });
    }
    if (dice.next() < branches * step) {
      const way = line.heading + (dice.next() < 0.5 ? -1 : 1) * dice.between(0.2, 1);
      strands.push(runOut(line.at, way, 0.01 + 0.08 * dice.next() ** 2, 0.5 * even, dice));
    }
  }
  line.tips = strands.slice(0, count).map(strand => strand[strand.length - 1]);
  // each patch is in the colour of the tones it is dabbed on to
  const color = count > 0 || line.rare ? line.color : colorAt(voice, height);
  const flicks: Flick[] = [{ color, hand, born: sample, duration: 1, strands, drops, splats, drawn: 0 }];

  // The harder it is thrown and the noisier the sound, the more drops fly; the farther they fly, the smaller they are.
  const flying = line.thrown > FLIES ? Math.floor(dice.next() * line.thrown * (2 + 9 * noise)) : 0;
  if (flying > 0) {
    const flown = Array.from({ length: flying }, () => {
      const far = dice.next() ** 1.5;
      const way = line.heading + (0.3 + 0.4 * noise) * dice.gauss();
      const r = MAX_DROP * loudness * Math.min(1, line.thrown) * (0.1 + dice.next() ** 4) * (1 - 0.6 * far);
      return { ...offset(line.at, way, 8 * speed * far), rx: r * dice.between(1, 1.8), ry: r, angle: way, at: far };
    });
    flicks.push({ color, hand, born: sample, duration: 8, strands: [], drops: flown, splats: [], drawn: 0 });
  }
  return flicks;
};

/**
 * The white paint a beat throws at the canvas: a splat, threads that shoot out of it, and drops. The harder the beat
 * (0 to 1.4), the bigger it all is. One beat after the other hits a different part of the canvas, so there is soon some
 * everywhere; the higher the beat sounds (0 to 1), the higher up.
 */
export const throwSplat = (beat: number, force: number, height: number, sample: number, intensity = 1): Flick => {
  const dice = createDice(sample * 4421 + 17);
  // steps of these sizes spread points evenly over a square
  const place = {
    x: (0.5 + 0.7548777 * beat) % 1,
    y: 0.88 * ((0.5 + 0.5698403 * beat) % 1) + 0.12 * (1 - height),
  };
  const size = (SPLAT + HARD * force ** 1.5) * Math.sqrt(intensity) * dice.between(0.75, 1.3);
  const angle = 2 * Math.PI * dice.next();
  const strands = Array.from({ length: 1 + Math.round(2 * force * dice.next()) }, (_, i) =>
    runOut(place, angle + 0.4 * i * dice.gauss(), size * dice.between(0.6, 1.5), 0.03 * size, dice)
  );
  const drops = Array.from({ length: Math.round(8 + 22 * force) }, () => {
    const far = dice.next();
    const way = angle + 1.2 * dice.gauss();
    const r = 0.0007 + 0.0035 * force * dice.next() ** 5;
    return {
      ...offset(place, way, size * (0.15 + far)),
      rx: r * dice.between(1, 1.8),
      ry: r,
      angle: way,
      at: 0.95 * far,
    };
  });
  const splat = {
    ...place,
    shape: Math.floor(SPLATS * dice.next()),
    size,
    stretch: dice.between(1, 1.5),
    angle,
    at: 0,
  };
  return { color: WHITE, hand: place, born: sample, duration: 8, strands, drops, splats: [splat], drawn: 0 };
};

export const createPainter = (): Painter => ({
  received: 0,
  heard: 0,
  lines: HANDS.map(() => undefined),
  struck: VOICES.map(() => -Infinity),
  hit: -Infinity,
  beat: -Infinity,
  beats: 0,
  rares: 0,
  flicks: [],
});

/** The line a hand goes on with at a sample: the one it has, a new one, or none if its voices are not heard. */
const choose = (painter: Painter, hand: number, sounds: Sound[], sample: number): Line | undefined => {
  const [voice, other] = [...HANDS[hand]].sort(
    (a, b) => sounds[b].loudness + sounds[b].attack - sounds[a].loudness - sounds[a].attack
  );
  const line = painter.lines[hand];
  if (line && sounds[line.voice].loudness > 0) {
    const [first, second] = [sounds[voice], sounds[other]];
    const comesOut =
      voice !== line.voice && first.loudness + first.attack > second.loudness + second.attack + COMES_OUT;
    if (sample - line.born < MIN_LINE || !(comesOut || sounds[voice].attack > STRIKES)) return line;
  } else if (sounds[voice].loudness < BEGINS) {
    return undefined;
  }
  const { rare } = painter;
  painter.rare = undefined;
  return beginLine(voice, sounds[voice], sample, rare);
};

/** Notes which voices strike at a sample; if enough of them do together, the next line gets a rare colour. */
const strike = (painter: Painter, sounds: Sound[], sample: number) => {
  sounds.forEach(({ attack }, voice) => {
    if (attack > STRIKES) painter.struck[voice] = sample;
  });
  const together = painter.struck.filter(struck => sample - struck <= SPAN).length >= TOGETHER;
  if (together && sample - painter.hit > MIN_SECONDS_BETWEEN_RARES * RATE) {
    painter.hit = sample;
    painter.rare = RARES[painter.rares++ % RARES.length];
  }
};

/** The splat a beat throws at a sample, if there is one. */
const beat = (painter: Painter, sounds: Sound[], sample: number, intensity: number): Flick[] => {
  const [low, ...others] = sounds.map(({ attack }) => attack);
  const high = others.reduce((sum, attack) => sum + attack, 0) / others.length;
  const force = Math.max(low, high);
  if (force < BEAT || sample - painter.beat < MIN_BEAT) return [];
  painter.beat = sample;
  return [throwSplat(painter.beats++, force, high / (low + high), sample, intensity)];
};

/**
 * Listens to the samples that have come in since the last time (`received` of them so far) and pours the lines on by
 * what is heard in each, two at the most at a time, and throws a splat at every beat, scaled by the intensity. Returns
 * what is new on its way to the canvas, which is also added to the painter's.
 */
export const listen = (
  painter: Painter,
  frames: ArrayLike<ArrayLike<number>>,
  received: number,
  intensity = 1
): Flick[] => {
  const fresh = Math.min(received - painter.received, MAX_NEW_SAMPLES, frames.length - SPAN);
  painter.received = received;
  if (fresh <= 0) return [];
  if (!isSilent(frames)) painter.heard = received - 1;
  const edges = edgesOf(frames[0].length, VOICES.length);
  const thrown: Flick[] = [];
  for (let ago = fresh - 1; ago >= 0; ago--) {
    const sample = received - 1 - ago;
    const sounds = VOICES.map((_, voice) => hear(frames, ago, voice, edges[voice], edges[voice + 1]));
    strike(painter, sounds, sample);
    HANDS.forEach((_, hand) => {
      const line = choose(painter, hand, sounds, sample);
      painter.lines[hand] = line;
      if (line) thrown.push(...pour(line, sounds[line.voice], sample, intensity));
    });
    thrown.push(...beat(painter, sounds, sample, intensity));
  }
  painter.flicks.push(...thrown);
  return thrown;
};

/** How far a flick has landed at a position of the samples' clock (0 to 1): fast at first, as thrown. */
export const landed = (flick: Flick, position: number): number => {
  const t = clamp((position - flick.born) / flick.duration);
  return 1 - (1 - t) * (1 - t);
};
