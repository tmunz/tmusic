import { edgesOf, getDominance, getSound, isSilent, Sound, standsOut, weigh } from '../../../sampleProvider/sounds';

export const WHITE = 0;
export const BLUE = 1;
export const RED = 2;
export const YELLOW = 3;
export const GREY = 4;
export const BLACK = 5;

/** How a painting looks. What the music does is the same in all of them. */
export interface Style {
  /** the color of the streets and the avenues */
  line: number;
  /** squares on the streets: for the sounds, and where an avenue crosses for the tones of its beat */
  squares: boolean;
  /**
   * All fits a grid: a street begins at an avenue (or at the left edge) and goes on to the next one (or to the right
   * edge), every avenue goes all the way up, and a sound fills a room between them instead of drawing a block of its
   * own.
   */
  grid: boolean;
}

/** Black lines with fields of color between them, as in the compositions with red, blue and yellow. */
export const COMPOSITION: Style = { line: BLACK, squares: false, grid: true };
/** Yellow streets with small squares and some blocks, as in Broadway Boogie Woogie. */
export const BROADWAY: Style = { line: YELLOW, squares: true, grid: false };

// The tones are heard in that many regions, the lower tones first. Each has a place for a street, from the left to
// the right, the lower the tones the further down.
export const STREETS = 12;
// The music writes at a line that goes from the left to the right, once over the canvas in the time that is asked
// for (see play), and on at the left: there it writes over what it wrote a round ago.
// The streets are those of the most dominant tones: no more than that many regions at a time, each no more than
// that much (0.01 a decibel) less dominant than the first of them. Without a grid a street is drawn as long as its
// tones are among them, and for that many seconds after.
const MOST_DOMINANT = 5;
const DOMINANT_RANGE = 0.06;
const PAVED_SECONDS = 0.3;
// What the levels have to rise by to be a sound (see getSound): those of a region, those of all tones above the
// lower ones together, and those of all tones, which is a beat.
const MIN_RISE = 0.02;
const MIN_RISE_ABOVE = 0.05;
const MIN_RISE_BEAT = 0.06;
// each of them is listened to on its own
const MIN_SECONDS_BETWEEN_SOUNDS = 0.12;
// sounds that follow each other faster than this are a fast sequence: their blocks are one within the other
const FAST_SECONDS = 0.3;
// A square for a sound on its street: grey for the lighter ones of its region, blue in between, red for the heaviest.
// Where an avenue crosses a street: red for the most dominant tones, blue for the next ones, grey for the others.
const SQUARES = [GREY, BLUE, RED];
const CROSSINGS = [RED, BLUE, GREY];
// Without a grid the avenue of a light beat does not go all the way up: it ends at the street of that region.
const LIGHT_BEAT_REGION = 8;
// The sides of a block, in cells of a canvas 45 cells high: the highest tones, the lowest ones above the lower tones.
// Most of what is heard of them is in a part of what there is (frequency bands from 0 to 12 kHz), from there to there.
const SMALL = 3;
const LARGE = 9;
const HEARD = [0.35, 0.8];
const BLOCKS = [RED, BLUE, GREY, YELLOW];
// A field is blue for the lighter ones of the latest sounds, red for those in between, yellow for the heaviest. It
// begins at the avenue behind the line, and catches up with the line at that pace, in widths of the canvas a second.
const FIELDS = [BLUE, RED, YELLOW];
const CATCHING_UP = 1.5;
// seconds an avenue and a block take to grow
const GROWING = 0.3;
// What the line comes to of what it wrote a round ago goes, a stretch at a time: the avenue at once, and what is
// between it and the next avenue collapses to the right, within that many seconds.
const COLLAPSING = 0.5;
// Silence empties the canvas, as no input does: that long after the samples have become silent the line goes over
// the canvas once more, in that time, and writes nothing.
const PAUSE_SECONDS = 0.5;
const WIPE_SECONDS = 0.6;
// how many moments of music are looked at in one go, when they came in faster than the pictures are drawn
const MAX_NEW_FRAMES = 12;

/** A street from the bottom upwards, drawn by a beat. */
interface Avenue {
  column: number;
  /** the color of each of its cells, from the top of the canvas down: none (0) above its end */
  colors: Uint8Array;
  born: number;
  /** the column it is in, counted on from round to round (see Painting.written) */
  written: number;
}

/** A rectangle of a color, drawn by a sound of the tones above the lower ones. */
interface Block {
  left: number;
  top: number;
  width: number;
  height: number;
  color: number;
  born: number;
  /** its first column, counted on from round to round */
  written: number;
  /** a field in a grid: whether it still goes on with the line */
  open?: boolean;
}

/** A stretch of what was written a round ago that collapses. */
interface Collapse {
  /** from that column to that one, counted on from round to round: the next avenue, or the right edge */
  from: number;
  to: number;
  born: number;
  /** how far it has collapsed: 0 to 1 */
  done: number;
}

export interface Painting {
  style: Style;
  columns: number;
  rows: number;
  /** seconds the line takes once over the canvas */
  across: number;
  /**
   * What is to be painted, four numbers for each cell, row by row from the top: the color of the streets (0 for
   * none), the color of what is drawn over them (0 for nothing), whether the line is taking that away (255) or
   * drawing it (128), and in the column of the line the color of the streets a round ago.
   */
  cells: Uint8Array;
  /** where the line is, in cells from the left */
  head: number;
  /** without music the canvas is empty: the line goes over it once more, and then nothing is left */
  resting: boolean;
  empty: boolean;
  /** the streets and the squares on them, cell by cell; and what the column of the line had a round ago */
  ground: Uint8Array;
  before: Uint8Array;
  /** the row of the street of each region */
  streets: number[];
  avenues: Avenue[];
  blocks: Block[];
  seed: number;
  /** the latest moment that is listened to already */
  frame?: ArrayLike<number>;
  time: number;
  paintedTime: number;
  /** when the line was at the left for the first time, or would have been at the pace it has */
  startTime: number;
  heardTime: number;
  /** the columns the line has come to, counted on from round to round; and how many when the music went silent */
  written: number;
  restWritten: number;
  /** what collapses ahead of the line, and up to which column nothing of a round ago is left (counted on as well) */
  collapse?: Collapse;
  edge: number;
  /**
   * In a grid: the column behind the latest avenue (or the one at the left edge), counted on from round to round,
   * and the regions that have a street from there on.
   */
  stretch: number;
  lines: boolean[];
  /** the regions with the most dominant tones, the first of them first, and when each region was among them last */
  dominant: number[];
  onTimes: number[];
  /** of the latest sound of each region, of all tones above the lower ones together, and of all tones */
  soundTimes: number[];
  soundWeights: number[];
  weights: number[][];
}

const ABOVE = STREETS;
const BEAT = STREETS + 1;

export const createPainting = (seed: number = 1, style: Style = COMPOSITION): Painting => ({
  style,
  columns: 0,
  rows: 0,
  across: 0,
  cells: new Uint8Array(0),
  head: 0,
  resting: true,
  empty: true,
  ground: new Uint8Array(0),
  before: new Uint8Array(0),
  streets: [],
  avenues: [],
  blocks: [],
  seed,
  time: 0,
  paintedTime: 0,
  startTime: 0,
  heardTime: -Infinity,
  written: -1,
  restWritten: 0,
  edge: 0,
  stretch: 0,
  lines: [],
  dominant: [],
  onTimes: [],
  soundTimes: [],
  soundWeights: [],
  weights: [],
});

const random = (painting: Painting): number => {
  painting.seed = (painting.seed * 1664525 + 1013904223) >>> 0;
  return painting.seed / 4294967296;
};

/** An empty canvas of that many cells, for a line at that pace. */
const clear = (painting: Painting, columns: number, rows: number, across: number = painting.across) => {
  Object.assign(painting, {
    columns,
    rows,
    across,
    cells: new Uint8Array(columns * rows * 4),
    ground: new Uint8Array(columns * rows),
    before: new Uint8Array(rows),
    avenues: [],
    blocks: [],
    resting: true,
    empty: true,
  });
};

/** A new painting: an empty canvas with the streets at other places than in the one before, written from the left. */
const begin = (painting: Painting, time: number) => {
  clear(painting, painting.columns, painting.rows);
  const voices = Array.from({ length: STREETS + 2 }, () => 0);
  // between the streets it is not as far everywhere; the first one is near the bottom, the last one near the top
  const gaps = voices.slice(1).map((_, i) => (i === 0 || i === STREETS ? 0.5 : 1) * (1 + random(painting)));
  const total = gaps.reduce((sum, gap) => sum + gap, 0);
  let below = 0;
  const streets = gaps.slice(0, STREETS).map(gap => {
    below += gap;
    return Math.round((1 - below / total) * (painting.rows - 1));
  });
  Object.assign(painting, {
    head: 0,
    resting: false,
    empty: false,
    streets,
    startTime: time,
    written: -1,
    collapse: undefined,
    edge: 0,
    stretch: 0,
    lines: voices.map(() => false),
    dominant: [],
    onTimes: voices.map(() => -Infinity),
    soundTimes: voices.map(() => -Infinity),
    soundWeights: voices.map(() => 0),
    weights: voices.map((): number[] => []),
  });
};

/** Which tones are the most dominant ones at a moment. */
const hear = (painting: Painting, frame: ArrayLike<number>, edges: number[]) => {
  const dominance = painting.streets.map((_, region) => getDominance(frame, edges[region], edges[region + 1]));
  const first = Math.max(...dominance);
  painting.dominant = dominance
    .map((_, region) => region)
    .filter(region => dominance[region] > 0 && dominance[region] >= first - DOMINANT_RANGE)
    .sort((a, b) => dominance[b] - dominance[a])
    .slice(0, MOST_DOMINANT);
  painting.dominant.forEach(region => {
    painting.onTimes[region] = painting.time;
  });
};

/** Whether the street of a region is drawn where the line is. */
const isPaved = (painting: Painting, region: number) =>
  !painting.resting &&
  (painting.style.grid ? painting.lines[region] : painting.time - painting.onTimes[region] < PAVED_SECONDS);

/**
 * In a grid, from that column on (counted on from round to round): the fields end before it, and from there on the
 * streets are those of the tones that are the most dominant ones right now.
 */
const beginStretch = (painting: Painting, from: number) => {
  painting.blocks.forEach(block => {
    if (block.open) {
      block.width = Math.max(0, painting.written - block.written);
      block.open = false;
    }
  });
  painting.blocks = painting.blocks.filter(block => block.width > 0);
  painting.stretch = from;
  painting.lines = painting.streets.map((_, region) => painting.dominant.includes(region));
};

/**
 * The line comes to the next column, and the streets go on. If it comes to an avenue of a round ago, or is at the
 * left edge again, what is from there to the next avenue collapses.
 */
const enter = (painting: Painting) => {
  const { style, columns, rows, ground, before, streets } = painting;
  const written = ++painting.written;
  const column = written % columns;
  const avenue = painting.avenues.find(old => old.written + columns === written);
  if (avenue || column === 0) {
    painting.avenues = painting.avenues.filter(old => old !== avenue);
    const ahead = painting.avenues.map(old => old.written + columns).filter(at => at > written);
    const to = Math.min(written - column + columns, ...ahead);
    painting.collapse = { from: written, to, born: painting.time, done: 0 };
  }
  for (let row = 0; row < rows; row++) {
    before[row] = ground[row * columns + column];
    ground[row * columns + column] = WHITE;
  }
  if (style.grid && column === 0) {
    beginStretch(painting, written);
  }
  streets.forEach((row, region) => {
    if (isPaved(painting, region)) {
      ground[row * columns + column] = style.line;
    }
  });
};

/** What collapses goes on collapsing: fast at first. Nothing of a round ago is left before the line. */
const goOnCollapsing = (painting: Painting) => {
  const { collapse, columns, rows, ground, written, time } = painting;
  let edge = written;
  if (collapse) {
    collapse.done = 1 - (1 - Math.min(1, (time - collapse.born) / COLLAPSING)) ** 3;
    edge = Math.max(written, Math.floor(collapse.from + collapse.done * (collapse.to - collapse.from)));
  }
  for (let at = Math.max(painting.edge, written + 1); at < edge; at++) {
    for (let row = 0; row < rows; row++) {
      ground[row * columns + (at % columns)] = WHITE;
    }
  }
  painting.edge = edge;
  painting.blocks = painting.blocks.filter(block => edge - block.written - columns < block.width);
};

/** Tells whether a sound of a voice is to be drawn, and if so how heavy it is among the latest and whether it is fast. */
const take = (painting: Painting, voice: number, sound: Sound | undefined) => {
  const seconds = painting.time - painting.soundTimes[voice];
  const late = seconds < MIN_SECONDS_BETWEEN_SOUNDS;
  if (!sound || late || !standsOut(sound.weight, painting.soundWeights[voice], seconds)) {
    return undefined;
  }
  painting.soundTimes[voice] = painting.time;
  painting.soundWeights[voice] = sound.weight;
  return { weight: weigh(sound.weight, painting.weights[voice]), fast: seconds < FAST_SECONDS };
};

/**
 * A beat: an avenue from the bottom upwards where the line is. With squares it tells the tones of that moment where
 * it crosses their streets. In a grid the streets and the fields end at it, and others begin behind it.
 */
const drawAvenue = (painting: Painting, weight: number) => {
  const { style, columns, rows, streets, dominant, written } = painting;
  if (painting.avenues.some(avenue => written - avenue.written <= 1)) {
    return;
  }
  const top = weight === 0 && !style.grid ? streets[LIGHT_BEAT_REGION] : 0;
  const colors = new Uint8Array(rows);
  colors.fill(style.line, top);
  dominant.forEach((region, place) => {
    if (style.squares && streets[region] >= top) {
      colors[streets[region]] = CROSSINGS[Math.min(place, CROSSINGS.length - 1)];
    }
  });
  painting.avenues.push({ column: written % columns, colors, born: painting.time, written });
  if (style.grid) {
    beginStretch(painting, written + 1);
  }
};

/**
 * In a grid a sound fills the room between two streets, the one that is nearest to how high the sound is: from the
 * avenue behind the line up to the next one.
 */
const drawField = (painting: Painting, pitch: number | undefined, weight: number) => {
  const { columns, streets, blocks, stretch } = painting;
  const high = pitch === undefined ? random(painting) : (pitch - HEARD[0]) / (HEARD[1] - HEARD[0]);
  const row = streets[1] + (streets[STREETS - 1] - streets[1]) * Math.min(Math.max(high, 0), 1);
  // the streets that are drawn where the line is, from the top down
  const paved = streets.filter((_, region) => isPaved(painting, region)).reverse();
  const away = (i: number) => Math.abs((paved[i] + paved[i + 1]) / 2 - row);
  const nearest = paved.slice(1).reduce((best, _, i) => (away(i) < away(best) ? i : best), 0);
  const top = paved[nearest] + 1;
  const bottom = paved[nearest + 1] ?? top;
  const taken = blocks.some(block => block.open && block.top < bottom && top < block.top + block.height);
  if (bottom - top < 2 || taken) {
    return;
  }
  const field = { left: stretch % columns, top, width: 0, height: bottom - top };
  blocks.push({ ...field, color: FIELDS[weight], born: painting.time, written: stretch, open: true });
};

/** One of the heavier sounds: a block, the larger the lower the sound is; in a fast sequence within the one before. */
const drawBlock = (painting: Painting, pitch: number | undefined, fast: boolean) => {
  const { columns, rows, streets, blocks, written } = painting;
  const before = blocks[blocks.length - 1];
  const colorsLeft = BLOCKS.filter(color => color !== before?.color);
  const color = colorsLeft[Math.floor(random(painting) * colorsLeft.length)];
  const born = painting.time;
  if (fast && before && written - before.written < before.width && before.width >= 3 && before.height >= 3) {
    const { left, top, width, height } = before;
    const inner = { left: left + 1, top: top + 1, width: width - 2, height: height - 2 };
    blocks.push({ ...inner, color, born, written: before.written + 1 });
    return;
  }
  // if the music does not tell how high: anywhere
  const high = pitch === undefined ? random(painting) : (pitch - HEARD[0]) / (HEARD[1] - HEARD[0]);
  const height01 = Math.min(Math.max(high, 0), 1);
  const side = ((LARGE - (LARGE - SMALL) * height01) * rows) / 45;
  const left = written % columns;
  const width = Math.min(Math.max(2, Math.round(side)), columns - left);
  const height = Math.min(Math.max(2, Math.round(0.75 * side)), rows);
  const middle = streets[1] + (streets[STREETS - 1] - streets[1]) * height01;
  const top = Math.min(Math.max(Math.round(middle - height / 2), 0), rows - height);
  blocks.push({ left, top, width, height, color, born, written });
};

/** What the music does at a moment (right now, or that many moments ago), where the line is. */
const listen = (painting: Painting, frames: ArrayLike<ArrayLike<number>>, ago: number, edges: number[]) => {
  const { style, columns, ground, streets, written } = painting;
  const bands = frames[0].length;
  streets.forEach((row, region) => {
    const taken = take(painting, region, getSound(frames, ago, edges[region], edges[region + 1], MIN_RISE));
    if (taken && style.squares && isPaved(painting, region)) {
      ground[row * columns + (written % columns)] = SQUARES[taken.weight];
    }
  });
  const beat = take(painting, BEAT, getSound(frames, ago, 0, bands, MIN_RISE_BEAT));
  if (beat) {
    drawAvenue(painting, beat.weight);
  }
  const above = getSound(frames, ago, edges[1], bands, MIN_RISE_ABOVE);
  const heavy = take(painting, ABOVE, above);
  if (heavy && style.grid) {
    drawField(painting, above?.pitch, heavy.weight);
  } else if (heavy && heavy.weight > 0) {
    drawBlock(painting, above?.pitch, heavy.fast);
  }
};

/** What is to be painted, cell by cell (see Painting.cells). */
const paint = (painting: Painting) => {
  const { columns, rows, cells, ground, before, time, written, edge } = painting;
  for (let i = 0; i < ground.length; i++) {
    cells[i * 4] = ground[i];
    cells[i * 4 + 1] = 0;
    cells[i * 4 + 2] = 0;
    cells[i * 4 + 3] = 0;
  }
  for (let row = 0; row < rows && written >= 0; row++) {
    cells[(row * columns + (written % columns)) * 4 + 3] = before[row];
  }
  // What was drawn a round ago is there as far as it has not collapsed: that many of its columns are gone, and if
  // the line is there the next one is going. A field that goes on with the line is coming in the column of the line.
  const put = (column: number, row: number, color: number, gone: number, offset: number, coming: boolean = false) => {
    if (offset >= gone) {
      const i = (row * columns + column) * 4;
      cells[i + 1] = color;
      cells[i + 2] = offset === gone ? 255 : coming ? 128 : 0;
    }
  };
  // out of the point they begin at: fast at first
  const grown = (born: number) => 1 - (1 - Math.min(1, (time - born) / GROWING)) ** 3;
  painting.avenues.forEach(avenue => {
    const from = rows - Math.ceil(grown(avenue.born) * rows);
    for (let row = from; row < rows; row++) {
      if (avenue.colors[row] !== 0) {
        put(avenue.column, row, avenue.colors[row], edge - avenue.written - columns, 0);
      }
    }
  });
  painting.blocks.forEach(block => {
    const wide = block.open === undefined ? Math.ceil(grown(block.born) * block.width) : block.width;
    const high = Math.ceil(grown(block.born) * block.height);
    const from = block.top + Math.floor((block.height - high) / 2);
    for (let row = from; row < from + high; row++) {
      for (let offset = 0; offset < wide; offset++) {
        const coming = block.open === true && block.written + offset === written;
        put(block.left + offset, row, block.color, edge - block.written - columns, offset, coming);
      }
    }
  });
};

/**
 * Lets the music paint, for the picture at a time (in seconds), on a canvas of that many cells. The line takes that
 * many seconds once over the canvas.
 *
 * Reads the samples: a frame per moment, the latest first, each with a level (0 to 1) per frequency band, the lowest
 * first.
 */
export const play = (
  painting: Painting,
  frames: ArrayLike<ArrayLike<number>>,
  active: boolean,
  time: number,
  columns: number,
  rows: number,
  across: number
): Painting => {
  const seconds = Math.min(0.1, time - painting.paintedTime);
  painting.time = time;
  painting.paintedTime = time;
  if (painting.columns !== columns || painting.rows !== rows || painting.across !== across) {
    clear(painting, columns, rows, across);
  }
  const fresh = frames[0] !== painting.frame;
  const known = painting.frame ? Array.prototype.indexOf.call(frames, painting.frame) : -1;
  painting.frame = frames[0];
  const silent = !active || isSilent(frames);
  if (!silent) {
    painting.heardTime = time;
    if (painting.resting) {
      begin(painting, time);
    }
  } else if (!painting.resting && (!active || time - painting.heardTime > PAUSE_SECONDS)) {
    // from here on the line goes fast: as if it had always done so
    painting.resting = true;
    painting.startTime = time - ((time - painting.startTime) / across) * WIPE_SECONDS;
    painting.restWritten = painting.written;
  }
  if (painting.empty) {
    return painting;
  }

  const edges = edgesOf(frames[0].length, STREETS);
  if (fresh && !painting.resting) {
    hear(painting, frames[0], edges);
  }
  const head = ((time - painting.startTime) / (painting.resting ? WIPE_SECONDS : across)) * columns;
  while (painting.written < Math.floor(head) && !painting.empty) {
    enter(painting);
    // once over the canvas, and on until the last block is gone
    const over = painting.written - painting.restWritten - columns;
    painting.empty = painting.resting && over >= 0 && (painting.blocks.length === 0 || over >= columns);
  }
  if (painting.empty) {
    clear(painting, columns, rows);
    return painting;
  }
  painting.head = head % columns;
  goOnCollapsing(painting);

  const latest = known < 0 ? MAX_NEW_FRAMES : Math.min(known, MAX_NEW_FRAMES);
  for (let ago = latest - 1; ago >= 0 && fresh && !painting.resting; ago--) {
    listen(painting, frames, ago, edges);
  }
  const { written } = painting;
  painting.streets.forEach((row, region) => {
    if (painting.ground[row * columns + (written % columns)] === WHITE && isPaved(painting, region)) {
      painting.ground[row * columns + (written % columns)] = painting.style.line;
    }
  });
  // the fields catch up with the line, and go on with it
  const step = Math.max(1, Math.round(CATCHING_UP * columns * seconds));
  painting.blocks.forEach(block => {
    if (block.open) {
      block.width = Math.max(0, Math.min(written - block.written + 1, block.width + step));
    }
  });
  paint(painting);
  return painting;
};
