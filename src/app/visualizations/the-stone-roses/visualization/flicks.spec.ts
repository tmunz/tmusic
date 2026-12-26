import {
  beginLine,
  BLACK,
  BLUE,
  createPainter,
  CREAM,
  Flick,
  GROUND,
  hear,
  landed,
  listen,
  OLIVE,
  pour,
  RED,
  Sound,
  SPLATS,
  throwSplat,
  WHITE,
} from './flicks';

const BANDS = 128;
// a moment of music: a level per band, with the bass (the lowest two bands) and the highs (from band 32) on their own
const frame = (bass: number, highs = 0, rest = 0) =>
  Float32Array.from({ length: BANDS }, (_, band) => (band < 2 ? bass : band >= 32 ? highs : rest));
const repeat = (count: number, f: Float32Array) => Array.from({ length: count }, () => f);
const silence = frame(0);

/** Feeds the frames to a painter one by one, as they come in, the oldest first; returns what it throws at each. */
const play = (frames: Float32Array[]) => {
  const painter = createPainter();
  const history: Float32Array[] = [];
  const thrown = frames.map(f => {
    history.unshift(f);
    return listen(painter, history.slice(0, 64), history.length);
  });
  return { painter, thrown };
};
/** How much paint that is, about. */
const amount = (flicks: Flick[]) =>
  flicks.reduce((sum, { strands, drops, splats }) => {
    const lengths = strands.flatMap(strand =>
      strand.slice(1).map((to, i) => Math.hypot(to.x - strand[i].x, to.y - strand[i].y) * to.width)
    );
    const spots = [...drops.map(({ rx, ry }) => Math.PI * rx * ry), ...splats.map(({ size }) => 0.2 * size * size)];
    return [...lengths, ...spots].reduce((a, b) => a + b, sum);
  }, 0);
const widest = (flicks: Flick[]) =>
  Math.max(...flicks.flatMap(({ strands }) => strands.flatMap(strand => strand.map(({ width }) => width))));
/** The flicks that are what a beat throws, not part of a line. */
const splatsOf = (flicks: Flick[]) => flicks.filter(({ splats }) => splats.some(({ shape }) => shape < SPLATS));

describe('listen', () => {
  it('paints nothing in silence, in hiss, and when the music is very quiet', () => {
    const hiss = Array.from({ length: 200 }, (_, i) =>
      Float32Array.from({ length: BANDS }, (_, band) => 0.12 + 0.04 * Math.sin(7.3 * i + 3.1 * band))
    );
    const quiet = Array.from({ length: 200 }, (_, i) => (i % 30 < 6 ? frame(0.4, 0.14, 0.25) : frame(0.3, 0.08, 0.2)));

    [repeat(200, silence), hiss, quiet].forEach(frames => expect(play(frames).thrown.flat()).toEqual([]));
  });

  it('stops as soon as the music does, however quietly it ended', () => {
    [0.75, 0.6, 0.5].forEach(level => {
      const { painter, thrown } = play([...repeat(90, frame(level)), ...repeat(60, silence)]);

      expect(thrown.slice(0, 90).flat().length).toBeGreaterThan(0);
      expect(thrown.slice(90).flat()).toEqual([]);
      expect(painter.lines).toEqual([undefined, undefined]);
    });
  });

  it('paints the more, the louder it is', () => {
    const [soft, medium, loud] = [0.52, 0.62, 0.74].map(level => amount(play(repeat(120, frame(level))).thrown.flat()));

    expect(medium).toBeGreaterThan(2 * soft);
    expect(loud).toBeGreaterThan(1.5 * medium);
  });

  it('paints far more on a beat than between beats', () => {
    const beats = Array.from({ length: 300 }, (_, i) => frame(i % 30 < 6 ? 0.74 : 0.6));
    const { thrown } = play(beats);
    const at = (from: number, to: number) =>
      amount(thrown.filter((_, i) => i > 60 && i % 30 >= from && i % 30 < to).flat());

    expect(at(0, 6)).toBeGreaterThan(2 * at(22, 28));
  });

  it('throws a splat of white at every beat, and only then', () => {
    const beats = Array.from({ length: 300 }, (_, i) => frame(i % 30 < 6 ? 0.74 : 0.6));
    const thrown = play([...repeat(30, frame(0.6)), ...beats]).thrown.map(splatsOf);

    // within three samples of the beat
    expect(thrown.flatMap((splats, i) => splats.map(() => Math.floor((i % 30) / 3)))).toEqual(new Array(10).fill(0));
    expect(thrown.flat().every(({ color }) => color === WHITE)).toBe(true);
  });

  it('throws no splats while the music only goes on, however loud', () => {
    expect(
      splatsOf(
        play(repeat(300, frame(0.8, 0.5, 0.7)))
          .thrown.slice(5)
          .flat()
      )
    ).toEqual([]);
  });

  it('pours no more than two lines at a time, whatever is going on', () => {
    // hits all over the spectrum, in every rhythm
    const busy = Array.from({ length: 900 }, (_, i) =>
      Float32Array.from({ length: BANDS }, (_, band) => (i % (7 + (band % 11)) < 3 ? 0.75 : 0.4))
    );
    // a line grows from sample to sample, all the rest takes longer to land
    const lines = play(busy).thrown.map(flicks => flicks.filter(({ duration }) => duration === 1).length);

    expect(Math.max(...lines)).toBe(2);
  });

  it('hears each sample once, however often it is asked', () => {
    const painter = createPainter();
    const history = [...repeat(4, frame(0.75)), ...repeat(60, silence)];

    expect(listen(painter, history, 100).length).toBeGreaterThan(0);
    expect(listen(painter, history, 100)).toEqual([]);
  });

  it('pours the colours of the tricolour in turn when everything hits at once', () => {
    const hits = repeat(7, silence).flatMap(() => [...repeat(8, frame(0.75, 0.45, 0.65)), ...repeat(320, silence)]);
    const thrown = play(hits).thrown.flat();
    const colors = [RED, CREAM, BLUE].map(color => thrown.findIndex(flick => flick.color === color));

    expect(colors.every(index => index >= 0)).toBe(true);
    expect(colors).toEqual([...colors].sort((a, b) => a - b));
  });
});

describe('hear', () => {
  const bass = (now: number, before: number) => hear([frame(now), frame(now), frame(before)], 0, 0, 0, 2);

  it('takes the loudness as it is, not by what came before', () => {
    expect(bass(0.6, 0.6).loudness).toBe(bass(0.6, 0).loudness);
    expect(bass(0.74, 0.74).loudness).toBeCloseTo(1);
    expect(bass(0.42, 0.42).loudness).toBeCloseTo(0);
  });

  it('strikes only when the level rises', () => {
    expect(bass(0.7, 0.7).attack).toBe(0);
    expect(bass(0.6, 0.7).attack).toBe(0);
    expect(bass(0.7, 0.65).attack).toBeGreaterThan(0);
    expect(bass(0.7, 0.6).attack).toBeGreaterThan(bass(0.7, 0.65).attack);
  });
});

describe('a line', () => {
  const sound: Sound = { loudness: 0.8, attack: 0, height: 0.5, noise: 0.5 };
  const poured = (change: Partial<Sound>, voice = 0) => {
    const heard = { ...sound, ...change };
    const line = beginLine(voice, heard, 600);
    return Array.from({ length: 10 }, (_, i) => pour(line, i ? { ...heard, attack: 0 } : heard, 600 + i)).flat();
  };

  it('is the same for the same sound at the same moment', () => {
    expect(poured({})).toEqual(poured({}));
  });

  it('is thicker for a louder sound and for an attack', () => {
    expect(widest(poured({ loudness: 1 }))).toBeGreaterThan(widest(poured({ loudness: 0.5 })));
    expect(widest(poured({ attack: 1 }))).toBeGreaterThan(widest(poured({})));
  });

  it('has the colour of its voice and its tones', () => {
    expect(beginLine(0, { ...sound, height: 0 }, 600).color).toEqual(BLACK);
    const colors = [0, 1, 2, 3].map(voice => beginLine(voice, sound, 600).color.join());
    expect(new Set(colors).size).toBe(4);
  });

  it('is dabbed on by the low mids, each patch in the colour of the tones it goes with', () => {
    const line = beginLine(1, { ...sound, height: 0 }, 600);
    const dab = (height: number, from: number) =>
      Array.from({ length: 30 }, (_, i) => pour(line, { ...sound, height }, from + i))
        .flat()
        .filter(({ splats }) => splats.length > 0);
    const [low, high] = [dab(0, 600), dab(1, 630)];

    [low, high].forEach(flicks => expect(flicks.length).toBeGreaterThan(0));
    expect(low.every(({ color, strands }) => color.join() === GROUND.join() && strands.length === 0)).toBe(true);
    expect(high.every(({ color }) => color.join() === OLIVE.join())).toBe(true);
  });

  it('lets drops fly when it is thrown, not when it only runs on', () => {
    // those take longer to land than the line itself
    const drops = (flicks: Flick[]) =>
      flicks.filter(({ duration }) => duration > 1).flatMap(flick => flick.drops).length;

    expect(drops(poured({}))).toBe(0);
    expect(drops(poured({ attack: 1, noise: 1 }))).toBeGreaterThan(0);
  });

  it('lands as the samples go on, fast at first', () => {
    const flick = { ...poured({})[0], born: 600, duration: 8 };

    expect(landed(flick, 599)).toBe(0);
    expect(landed(flick, 604)).toBeGreaterThan(0.5);
    expect(landed(flick, 608)).toBe(1);
  });
});

describe('a splat', () => {
  it('is bigger for a harder beat', () => {
    const size = (force: number) => throwSplat(3, force, 0.5, 600).splats[0].size;

    expect(size(1.2)).toBeGreaterThan(1.5 * size(0.5));
  });

  it('hits all parts of the canvas in turn', () => {
    const places = Array.from({ length: 32 }, (_, i) => throwSplat(i, 1, 0.5, 600 + 30 * i).splats[0]);
    const parts = new Set(places.map(({ x, y }) => `${Math.floor(3 * x)},${Math.floor(3 * y)}`));

    expect(parts.size).toBe(9);
    expect(places.every(({ x, y }) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true);
  });
});
