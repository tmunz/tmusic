import { Figure, figureOf, HEARD, modesOf, Plate, swingAt, toneOf } from './chladni';

const BANDS = 400;
const ROWS = 60;
/** a pinch of sand is enough to see where it goes */
const GRAINS = 2000;

const frameOf = (value: (band: number) => number) => Float32Array.from({ length: BANDS }, (_, band) => value(band));
/** the band whose tone is nearest */
const bandOf = (tone: number) => Math.round(((tone - HEARD.from) / (HEARD.to - HEARD.from)) * BANDS - 0.5);
const steady = frameOf(() => 0.3);
const silent = frameOf(() => 0);
const note = (tone: number) => frameOf(band => (band === bandOf(tone) ? 0.9 : 0.3));

const shake = (plate: Plate, count: number) => {
  for (let i = 0; i < count; i++) plate.shake(7);
};
const feed = (plate: Plate, frame: Float32Array, count: number) => {
  for (let i = 0; i < count; i++) plate.take(frame, ROWS);
};

/** The share of the grains that lie where a figure's plate (nearly) stands still. */
const onLines = ({ grains }: Plate, figure: Figure) => {
  let count = 0;
  for (let g = 0; g < grains.length; g += 2) if (swingAt(figure, grains[g], grains[g + 1]) < 0.25) count++;
  return (2 * count) / grains.length;
};

describe('chladni', () => {
  it('finds the modes of a square plate with free edges', () => {
    const modes = modesOf().map(mode => mode.lambda);
    // the whole plate moving, then the ones that are the same from all sides. Leissa (1969) gives 24.43 for the
    // first, for metal that is a little less stiff to the side
    expect(modes[0]).toBeCloseTo(0, 2);
    expect(modes[1]).toBeCloseTo(24.4, 0);
    expect(modes[2]).toBeCloseTo(62.8, 0);
    expect([...modes].sort((a, b) => a - b)).toEqual(modes);
  });

  it('draws the figure of the video at 932 Hz: a ring around the middle, arcs, and the corners cut off', () => {
    const figure = figureOf(932);
    const lines = (at: (t: number) => number) => {
      const found: number[] = [];
      for (let t = 0.02; t < 0.99; t += 0.01) {
        if (at(t) < 0.12 && at(t) <= at(t - 0.01) && at(t) < at(t + 0.01)) found.push(t);
      }
      return found;
    };
    const diagonal = lines(t => swingAt(figure, t, t));
    const straight = lines(t => swingAt(figure, t, 0));
    expect(diagonal).toHaveLength(3);
    expect(straight).toHaveLength(1);
    expect(straight[0]).toBeCloseTo(0.15, 1);
    // the same from all sides
    expect(swingAt(figure, 0.3, -0.7)).toBeCloseTo(swingAt(figure, -0.7, 0.3), 3);
  });

  it('gathers the sand along the lines where the plate stands still', () => {
    const plate = new Plate(GRAINS);
    const figure = figureOf(1565);
    const before = onLines(plate, figure);
    plate.figure = figure;
    shake(plate, 150);
    expect(onLines(plate, figure)).toBeGreaterThan(Math.max(0.6, 1.5 * before));
    expect(plate.grains.every(value => value >= -1 && value <= 1)).toBe(true);
  });

  it('lets the sand lie in silence', () => {
    const plate = new Plate(GRAINS);
    const before = Float32Array.from(plate.grains);
    feed(plate, silent, 100);
    expect(plate.grains).toEqual(before);
  });

  it('shakes the plate with the tone that is struck, for as long as the sample size at least', () => {
    const plate = new Plate(GRAINS);
    feed(plate, steady, 60);
    expect(plate.band).toBe(-1);
    feed(plate, note(1200), 5);
    expect(plate.band).toBe(bandOf(1200));
    expect(plate.figure.tone).toBe(toneOf(bandOf(1200), BANDS));
    feed(plate, note(2500), ROWS - 10);
    expect(plate.band).toBe(bandOf(1200));
    feed(plate, steady, 20);
    feed(plate, note(700), 5);
    expect(plate.band).toBe(bandOf(700));
  });

  it('hears each sample once and nothing that came before it, and lets the sand land when the input stops', () => {
    const plate = new Plate(GRAINS);
    const source = { active: true, samples: [steady], received: 500, sampleSize: ROWS };
    plate.update(source);
    expect(plate.moved).toBe(0);
    source.samples = [note(1200), steady];
    source.received += 2;
    plate.update(source);
    plate.update(source);
    expect(plate.moved).toBe(2);
    expect(plate.before).not.toEqual(plate.grains);
    source.active = false;
    plate.update(source);
    plate.update(source);
    expect(plate.moved).toBe(3);
    expect(plate.before).toEqual(plate.grains);
  });
});
