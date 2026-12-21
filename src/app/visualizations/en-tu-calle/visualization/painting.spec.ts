import {
  BLACK,
  BLUE,
  Painting,
  BROADWAY,
  COMPOSITION,
  createPainting,
  GREY,
  play,
  RED,
  STREETS,
  Style,
  WHITE,
  YELLOW,
} from './painting';

const COLUMNS = 80;
const ROWS = 45;
const MOMENT = 1 / 60;

// A moment of music with 128 frequency bands, the lower tones are the first two of them: the level of the lower tones
// and of the tones above, and levels of single bands. The regions of the tones above begin at the bands 2, 3, 4, 6,
// 9, 13, 19, 28, 41, 60 and 88.
type Levels = [number, number, Record<number, number>?];
const frame = ([lows, highs, levels = {}]: Levels) =>
  Float32Array.from({ length: 128 }, (_, band) => levels[band] ?? (band < 2 ? lows : highs));
const SILENCE: Levels = [0, 0];
// the lower tones are the most dominant ones, and the only ones that are
const BASS: Levels = [0.5, 0.2];
// and with them a tone of the region that begins at band 13
const TONE: Levels = [0.5, 0.2, { 14: 0.45 }];

/** Music as the sample provider has it: a frame per moment, the latest first. */
class Music {
  painting: Painting;
  frames: Float32Array[] = Array.from({ length: 60 }, () => frame(SILENCE));
  time = 0;

  constructor(style: Style = BROADWAY) {
    this.painting = createPainting(3, style);
  }

  /** seconds the line takes once over the canvas */
  across = 8;

  goOn(moments: number = 1, levels: Levels = BASS, active: boolean = true, columns: number = COLUMNS) {
    for (let i = 0; i < moments; i++) {
      this.frames = [frame(levels), ...this.frames.slice(0, 59)];
      this.time += MOMENT;
      play(this.painting, this.frames, active, this.time, columns, ROWS, this.across);
    }
    return this;
  }

  /** a sound sets in, and is gone again half a second later */
  sound(levels: Levels) {
    return this.goOn(3, levels).goOn(27);
  }

  /** the color of the street of a region at a column */
  street(region: number, column: number) {
    return this.painting.ground[this.painting.streets[region] * COLUMNS + column];
  }

  /** what is painted in a cell (see Painting.cells) */
  cell(column: number, row: number) {
    const i = (row * COLUMNS + column) * 4;
    return [...this.painting.cells.slice(i, i + 4)];
  }

  get column() {
    return Math.floor(this.painting.head);
  }

  get avenue() {
    return this.painting.avenues[this.painting.avenues.length - 1];
  }
}

const regions = Array.from({ length: STREETS }, (_, region) => region);
const isEmpty = (painting: Painting) =>
  painting.cells.length === COLUMNS * ROWS * 4 && painting.cells.every(value => value === 0);

describe('painting', () => {
  it('leaves the canvas empty without music, and without input', () => {
    expect(isEmpty(new Music().goOn(120, SILENCE).painting)).toBe(true);
    expect(isEmpty(new Music().goOn(120, BASS, false).painting)).toBe(true);
    expect(new Music().goOn(120, SILENCE).painting.resting).toBe(true);
  });

  it('begins at the left when the music sets in, with a place for a street for every region', () => {
    const music = new Music().goOn(1);

    expect(music.painting.resting).toBe(false);
    expect(music.painting.head).toBe(0);
    expect(music.painting.streets).toHaveLength(STREETS);
    // the lower tones at the bottom, the highest at the top
    music.painting.streets.slice(1).forEach((row, i) => expect(row).toBeLessThan(music.painting.streets[i]));
  });

  it('writes from the left to the right, once over the canvas in the time that is asked for', () => {
    const music = new Music().goOn(1).goOn(60 * 2);
    expect(music.painting.head).toBeCloseTo(20, 1);

    music.goOn(60 * 7);
    expect(music.painting.head).toBeCloseTo(10, 1);

    const fast = new Music();
    fast.across = 2;
    expect(fast.goOn(1).goOn(60).painting.head).toBeCloseTo(40, 1);
  });

  it('begins anew when the line is to go at another pace', () => {
    const music = new Music().goOn(120).sound([0.9, 0.6]);
    expect(music.painting.avenues.length).toBeGreaterThan(0);

    music.across = 4;
    music.goOn(1);
    expect(music.painting.head).toBe(0);
    expect(music.painting.avenues).toHaveLength(0);
  });

  it('draws a street where the most dominant tones are, for as long as they are', () => {
    const music = new Music().goOn(60).goOn(60, TONE).goOn(60);

    // the lower tones all the time, the tone in the second second and a little longer
    for (let column = 1; column < 29; column++) {
      expect(music.street(0, column)).not.toBe(WHITE);
    }
    for (let column = 11; column < 20; column++) {
      expect(music.street(6, column)).not.toBe(WHITE);
    }
    [2, 8, 25, 28].forEach(column => expect(music.street(6, column)).toBe(WHITE));
    regions.forEach(region => {
      // no other street, and ahead of the line there is nothing yet
      expect(music.street(region, 15) === WHITE).toBe(region !== 0 && region !== 6);
      expect(music.street(region, 40)).toBe(WHITE);
    });
  });

  it('draws no more than five streets at a time, of tones that are nearly as dominant as the first of them', () => {
    // higher tones are quieter in music: with the same level they are the more dominant ones
    const music = new Music().goOn(60, [0.5, 0.3]);
    const paved = regions.filter(region => music.street(region, 5) !== WHITE);

    expect(paved).toEqual([0, 8, 9, 10, 11]);
    expect(music.painting.dominant).toEqual([0, 11, 10, 9, 8]);
  });

  it('puts a square on a street where a sound sets in', () => {
    const music = new Music().goOn(60).goOn(30, TONE);
    const column = music.column;
    music.goOn(3, [0.5, 0.2, { 14: 0.45, 15: 0.6 }]);
    expect([GREY, BLUE, RED]).toContain(music.street(6, column));
    expect(music.street(0, column)).toBe(YELLOW);

    // none where there is no street: the sound is not among the most dominant ones
    const next = music.goOn(30, TONE).column;
    music.goOn(3, [0.5, 0.2, { 14: 0.45, 30: 0.35 }]);
    expect(music.street(7, next)).toBe(WHITE);
  });

  it('draws an avenue at a beat, all the way up but for a light one', () => {
    const music = new Music().goOn(120);
    const beat = (levels: Levels) => {
      const column = music.column;
      music.sound(levels).goOn(30);
      expect(music.avenue.column).toBe(column);
      expect(music.avenue.colors[ROWS - 1]).toBe(YELLOW);
      // it has grown by now: its cells are painted over the streets
      expect(music.cell(column, ROWS - 1)[1]).toBe(YELLOW);
      return music.avenue.colors.findIndex(color => color !== 0);
    };

    expect(beat([0.7, 0.2])).toBe(music.painting.streets[8]);
    expect(beat([0.9, 0.6])).toBe(0);
    // and one where the music set in
    expect(music.painting.avenues.map(avenue => avenue.column)).toEqual([0, 19, 29]);
  });

  it('tells the tones of the beat where an avenue crosses their streets: red for the most dominant ones', () => {
    const music = new Music().goOn(120).goOn(30, TONE);
    music.goOn(3, [0.9, 0.6, { 14: 0.85 }]);
    const { colors } = music.avenue;

    expect(music.painting.dominant).toEqual([6, 0]);
    expect(colors[music.painting.streets[6]]).toBe(RED);
    expect(colors[music.painting.streets[0]]).toBe(BLUE);
    expect(colors[music.painting.streets[1]]).toBe(YELLOW);
  });

  it('lets an avenue grow from the bottom: fast at first', () => {
    const music = new Music().goOn(120);
    const column = music.column;
    music.goOn(3, [0.9, 0.6]);
    const painted = () => Array.from({ length: ROWS }, (_, row) => music.cell(column, row)[1]).filter(Boolean).length;
    const early = painted();
    music.goOn(30);

    expect(early).toBeGreaterThan(ROWS / 5);
    expect(early).toBeLessThan(ROWS);
    expect(painted()).toBe(ROWS);
  });

  it('draws a block for a heavy sound of the tones above, and in a fast sequence one within the other', () => {
    const music = new Music().goOn(120);
    const blocksBefore = music.painting.blocks.length;
    const column = music.column;
    music.goOn(3, [0.5, 0.5]).goOn(12);

    const [block] = music.painting.blocks.slice(blocksBefore);
    expect(block.left).toBe(column);
    expect(block.width).toBeGreaterThanOrEqual(3);
    expect(block.height).toBeGreaterThanOrEqual(3);
    expect(music.cell(block.left, block.top + 1)[1]).toBe(block.color);

    // a quarter of a second after the first one
    music.goOn(3, [0.5, 0.5]).goOn(12);
    const inner = music.painting.blocks[music.painting.blocks.length - 1];
    expect(inner).toMatchObject({ left: block.left + 1, top: block.top + 1, width: block.width - 2 });
    expect(inner.color).not.toBe(block.color);

    // and a slow one beside it
    music.goOn(60).goOn(3, [0.5, 0.5]).goOn(12);
    const next = music.painting.blocks[music.painting.blocks.length - 1];
    expect(next.left).toBeGreaterThan(block.left + block.width);
  });

  it('lets what it wrote a round ago collapse when the line comes to it: the avenue goes, the stretch behind it collapses to the right', () => {
    const music = new Music().goOn(120);
    const first = music.column;
    music.sound([0.9, 0.6]).goOn(60);
    const second = music.column;
    music.sound([0.9, 0.6]);
    const [block] = music.painting.blocks.filter(old => old.left === first);
    expect(music.painting.avenues.map(avenue => avenue.column).slice(-2)).toEqual([first, second]);

    // a round later, just before the line is at the first avenue: all of it is there as it was
    while (music.column !== first - 1) {
      music.goOn(1);
    }
    expect(music.cell(first, 0)[1]).toBe(YELLOW);
    expect(music.cell(first + 2, block.top + 1)[1]).toBe(block.color);
    expect(music.street(0, first + 5)).not.toBe(WHITE);
    expect(music.cell(second, ROWS - 1)[1]).toBe(YELLOW);

    // the line is there: the stretch up to the second avenue collapses, fast at first
    while (music.column !== first) {
      music.goOn(1);
    }
    expect(music.painting.collapse).toMatchObject({ from: COLUMNS + first, to: COLUMNS + second });
    music.goOn(5);
    const edge = music.painting.edge - COLUMNS;
    expect(music.column).toBe(first);
    expect(edge).toBeGreaterThan(first + 2);
    expect(edge).toBeLessThan(second);
    // the avenue is gone, and of the stretch what is right of where it has collapsed to is left
    expect(music.cell(first, 0)[1]).toBe(0);
    expect(music.cell(first, ROWS - 1)[1]).toBe(0);
    expect(music.cell(first + 2, block.top + 1)[1]).toBe(0);
    expect(music.street(0, edge - 1)).toBe(WHITE);
    expect(music.street(0, second - 1)).not.toBe(WHITE);

    // in the end nothing of them is left: the second avenue stands until the line comes to it
    music.goOn(30);
    expect(music.painting.edge).toBe(COLUMNS + second);
    expect(music.painting.collapse?.done).toBe(1);
    expect(music.painting.blocks).not.toContain(block);
    expect(music.cell(first, 0)[1]).toBe(0);
    expect(music.street(0, second - 1)).toBe(WHITE);
    expect(music.cell(second, ROWS - 1)[1]).toBe(YELLOW);
    expect(music.street(0, second + 3)).not.toBe(WHITE);
  });

  it('goes over the canvas once more when the music is silent, and begins a new painting after', () => {
    const music = new Music().goOn(120).sound([0.9, 0.6]);
    const streets = music.painting.streets;

    // a second later the samples are silent
    music.goOn(60, SILENCE);
    expect(music.painting.resting).toBe(false);
    music.goOn(40, SILENCE);
    expect(music.painting.resting).toBe(true);
    expect(isEmpty(music.painting)).toBe(false);
    music.goOn(60, SILENCE);
    expect(isEmpty(music.painting)).toBe(true);

    music.goOn(1);
    expect(music.painting.resting).toBe(false);
    expect(music.painting.head).toBe(0);
    expect(music.painting.streets).not.toEqual(streets);
  });

  it('begins anew on a canvas of another size', () => {
    const music = new Music().goOn(120).sound([0.9, 0.6]);
    music.goOn(1, BASS, true, 120);

    expect(music.painting.columns).toBe(120);
    expect(music.painting.cells).toHaveLength(120 * ROWS * 4);
    expect(music.painting.avenues).toHaveLength(0);
    expect(music.painting.head).toBe(0);
  });
});
describe('painting, as a composition', () => {
  // a sound of the region that begins at band 28, among the tones above the lower ones: too little to be a beat
  const above = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [28 + i, 0.35]));
  // a beat with the lower tones and that tone as the most dominant ones
  const BEAT: Levels = [0.9, 0.2, { 14: 0.85 }];
  const HELD: Levels = [0.5, 0.2, { 14: 0.45 }];

  it('draws black lines without squares, and every avenue all the way up', () => {
    const music = new Music(COMPOSITION).goOn(60).goOn(30, TONE);
    const column = music.column;
    music.goOn(3, [0.7, 0.2, { 14: 0.65, 15: 0.7 }]).goOn(30, TONE);

    expect(music.street(0, 5)).toBe(BLACK);
    expect(music.street(6, column + 2)).toBe(BLACK);
    expect(music.avenue.column).toBe(column);
    expect([...music.avenue.colors].every(color => color === BLACK)).toBe(true);
  });

  it('begins a line at an avenue only, with the tones that are the most dominant ones there', () => {
    // the lower tones from the beginning, which is a beat; the tone comes in between two beats
    const music = new Music(COMPOSITION).goOn(60).goOn(60, TONE);
    for (let column = 1; column < 19; column++) {
      expect(music.street(0, column)).toBe(BLACK);
      expect(music.street(6, column)).toBe(WHITE);
    }

    const beat = music.column;
    music.goOn(3, BEAT).goOn(57, HELD);
    expect(music.avenue.column).toBe(beat);
    for (let column = beat + 1; column < beat + 9; column++) {
      expect(music.street(0, column)).toBe(BLACK);
      expect(music.street(6, column)).toBe(BLACK);
    }
  });

  it('goes on with a line up to the next avenue, and ends it there', () => {
    const music = new Music(COMPOSITION).goOn(60).goOn(30, TONE);
    const first = music.column;
    // the tone ends right after the beat
    music.goOn(3, BEAT).goOn(57);
    const second = music.column;
    music.goOn(3, [0.9, 0.2]).goOn(57);

    expect(music.painting.avenues.map(avenue => avenue.column).slice(-2)).toEqual([first, second]);
    for (let column = first + 1; column < second; column++) {
      expect(music.street(6, column)).toBe(BLACK);
    }
    for (let column = second + 1; column < second + 9; column++) {
      expect(music.street(6, column)).toBe(WHITE);
      expect(music.street(0, column)).toBe(BLACK);
    }
  });

  it('fills the room between two lines with a field, from the avenue behind the line up to the next one', () => {
    const music = new Music(COMPOSITION).goOn(60).goOn(30, TONE);
    const first = music.column;
    const streets = music.painting.streets;
    music.goOn(3, BEAT).goOn(27, HELD);
    expect(music.painting.blocks).toHaveLength(0);

    // half a second after the beat
    music.goOn(3, [0.5, 0.2, { 14: 0.45, ...above }]);
    const [field] = music.painting.blocks.slice(-1);
    expect(field).toMatchObject({ left: first + 1, open: true });
    expect(field.top).toBe(streets[6] + 1);
    expect(field.top + field.height).toBe(streets[0]);
    expect([BLUE, RED, YELLOW]).toContain(field.color);

    // it catches up with the line, and goes on with it: in the column of the line it is only there as far as the line is
    music.goOn(12, HELD);
    expect(field.width).toBe(music.column - first);
    expect(music.cell(music.column, field.top + 1).slice(1, 3)).toEqual([field.color, 128]);
    expect(music.cell(first + 1, field.top + 1).slice(1, 3)).toEqual([field.color, 0]);

    // no other one in the room while it goes on
    music.goOn(3, [0.5, 0.2, { 14: 0.45, ...above }]).goOn(12, HELD);
    expect(music.painting.blocks.filter(block => block.open)).toEqual([field]);

    // the next beat: the field ends at its avenue
    const second = music.column;
    music.goOn(3, BEAT).goOn(30, HELD);
    expect(music.avenue.column).toBe(second);
    expect(field).toMatchObject({ width: second - first - 1, open: false });
    expect(music.cell(second - 1, field.top + 1)[1]).toBe(field.color);
    expect(music.cell(second, field.top + 1)[1]).toBe(BLACK);
    expect(music.cell(second + 1, field.top + 1)[1]).toBe(0);
  });

  it('draws no field without two lines to draw it between', () => {
    const music = new Music(COMPOSITION).goOn(60);
    music.goOn(3, [0.5, 0.2, above]).goOn(10);

    expect(music.painting.blocks).toHaveLength(0);
  });

  it('begins anew with the lines at the left edge when the line is there again', () => {
    // the tone from the fourth second on, and no beat
    const music = new Music(COMPOSITION).goOn(60 * 4).goOn(60 * 5, TONE);

    expect(music.column).toBeLessThan(12);
    expect(music.street(6, 70)).toBe(WHITE);
    for (let column = 0; column < music.column; column++) {
      expect(music.street(6, column)).toBe(BLACK);
      expect(music.street(0, column)).toBe(BLACK);
    }
  });
});
