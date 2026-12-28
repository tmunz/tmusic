import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { HEARD } from '../../../sampleProvider/hits';
import { CARRIAGE, IN_SIGHT, Kind, Ride } from './ride';

const BANDS = 512;
const EDGE = -0.23;
const band = (frequency: number) => Math.round((frequency / HEARD.to) * BANDS);

const levels = ({ kick = false, tones = [] as number[], quiet = 0.3 }) => {
  const sample = new Float32Array(BANDS).fill(quiet);
  if (kick) sample.fill(0.75, band(40), band(260));
  tones.forEach(frequency => (sample[band(frequency)] = 0.65));
  return sample;
};

/** Plays samples to a ride, 60 a second, and returns what they built. */
const play = (length: number, at: (i: number) => Float32Array, { size = 180, ride = new Ride(EDGE) } = {}) => {
  const provider = new SampleProvider(size, 60, new Float32Array(BANDS));
  const before = new Set(ride.things);
  const start = ride.travelled;
  for (let i = 0; i < length; i++) {
    provider.push(at(i), undefined, performance.now() - 1000);
    ride.update(provider, EDGE);
  }
  return { ride, provider, way: ride.travelled - start, built: ride.things.filter(thing => !before.has(thing)) };
};

const beat = (i: number) => i % 30 >= 10 && i % 30 < 15;

describe('Ride', () => {
  it('should stand in a landscape before the music begins', () => {
    const ride = new Ride(EDGE);
    const provider = new SampleProvider(180, 60, new Float32Array(BANDS));
    const { travelled } = ride;

    ride.update(provider, EDGE);

    expect(ride.travelled).toBe(travelled);
    [Kind.TOWER, Kind.MAST, Kind.POST, Kind.CARRIAGE, Kind.WORKS, Kind.CHIMNEY].forEach(kind =>
      expect(ride.things.some(thing => thing.kind === kind)).toBe(true)
    );
  });

  it('should fill a wider window at rest', () => {
    const ride = new Ride(EDGE);
    ride.update(new SampleProvider(180, 60, new Float32Array(BANDS)), 0);

    const nearest = Math.max(...ride.things.filter(({ kind }) => kind === Kind.CHIMNEY).map(({ x }) => x));
    expect(ride.travelled - nearest).toBeLessThan(20);
  });

  it('should pass what is in sight within a sample size', () => {
    expect(play(180, () => levels({})).way).toBeCloseTo(IN_SIGHT, 0);
    expect(play(60, () => levels({}), { size: 60 }).way).toBeCloseTo(IN_SIGHT, 0);
  });

  it('should put a tower of the same kind at the edge of the window on every beat', () => {
    const { built } = play(300, i => levels({ kick: beat(i) }));
    const towers = built.filter(({ kind }) => kind === Kind.TOWER);

    expect(towers).toHaveLength(10);
    expect(new Set(towers.map(({ model }) => model)).size).toBe(1);
    towers.slice(1).forEach(({ x }, i) => expect(x - towers[i].x).toBeCloseTo((30 * IN_SIGHT) / 180, 1));
  });

  it('should let everything come in from outside the window', () => {
    const provider = new SampleProvider(180, 60, new Float32Array(BANDS));
    const ride = new Ride(EDGE);
    let before = new Set(ride.things);
    let [added, inside, uncovered] = [0, 0, 0];
    for (let i = 0; i < 900; i++) {
      const tones = [i % 200 < 150 ? [150, 450] : [], i % 40 < 15 ? [700, 2000] : []].flat();
      provider.push(levels({ kick: i < 600 && beat(i), tones }), undefined, performance.now() - (i % 17));
      ride.update(provider, EDGE);
      const beyond = ({ x, distance }: { x: number; distance: number }) => x - ride.travelled - EDGE * distance;
      const fresh = ride.things.filter(thing => !before.has(thing));
      added += fresh.length;
      inside += fresh.filter(thing => beyond(thing) < 0).length;
      // while a low tone sounds, the train goes on beyond the edge
      const train = ride.things.filter(({ kind }) => kind === Kind.CARRIAGE);
      if (i < 600 && i % 200 > 30 && i % 200 < 150)
        uncovered += Math.max(...train.map(beyond)) + CARRIAGE.end < 0 ? 1 : 0;
      before = new Set(ride.things);
    }

    expect(added).toBeGreaterThan(100);
    expect(inside).toBe(0);
    expect(uncovered).toBe(0);
  });

  it('should let a carriage pass that is as long as a low tone sounds', () => {
    const carriages = (length: number) => {
      const { built } = play(260, i => levels({ tones: i > 60 && i < 60 + length ? [150] : [] }));
      const parts = built.filter(({ kind }) => kind === Kind.CARRIAGE);
      return { parts: parts.map(({ model }) => model), metres: parts[parts.length - 1].x + CARRIAGE.end - parts[0].x };
    };
    const last = CARRIAGE.windows + 1;
    const [short, long] = [carriages(20), carriages(60)];

    [short, long].forEach(({ parts }) => {
      expect(parts[0]).toBe(0);
      expect(parts.indexOf(last)).toBe(parts.length - 1);
    });
    expect(long.metres - short.metres).toBeGreaterThan((40 * IN_SIGHT) / 180 - CARRIAGE.window * 1.5);
    expect(long.metres - short.metres).toBeLessThan((40 * IN_SIGHT) / 180 + CARRIAGE.window * 1.5);
  });

  it('should couple another carriage on when a low tone goes on over the beats', () => {
    const { built } = play(400, i => levels({ kick: beat(i), tones: [450] }));
    const low = play(400, i => levels({ kick: beat(i), tones: i > 60 ? [150] : [] })).built;

    expect(built.filter(({ kind }) => kind === Kind.WORKS).length).toBeGreaterThan(8);
    const ends = low.filter(({ kind, model }) => kind === Kind.CARRIAGE && model === CARRIAGE.windows + 1);
    const fronts = low.filter(({ kind, model }) => kind === Kind.CARRIAGE && model === 0);
    expect(fronts.length).toBeGreaterThan(3);
    ends.slice(0, -1).forEach(({ x }, i) => expect(fronts[i + 1].x - x).toBeCloseTo(CARRIAGE.end, 5));
  });

  it('should build higher chimneys for higher tones', () => {
    const chimney = (frequency: number) =>
      play(40, () => levels({ tones: [frequency] })).built.find(({ kind }) => kind === Kind.CHIMNEY);

    expect(chimney(3000)?.size).toBeGreaterThan(chimney(1500)?.size ?? Infinity);
    expect(chimney(1500)?.size).toBe(chimney(1500)?.size);
  });

  it('should build nothing in silence', () => {
    expect(play(400, () => levels({ quiet: 0 })).built).toEqual([]);
    expect(play(400, () => levels({ quiet: 0 })).ride.rivers).toEqual([]);
  });

  it('should cross a river while tones sound without a bass drum', () => {
    const { ride, built } = play(600, i => levels({ kick: i > 400 && beat(i), tones: i % 60 < 30 ? [200, 2000] : [] }));

    expect(ride.rivers).toHaveLength(1);
    const [{ from, to }] = ride.rivers;
    expect(to).toBeGreaterThan(from);
    expect(to).toBeLessThan(ride.travelled);
    expect(built.some(({ kind }) => kind === Kind.PIER)).toBe(true);
    expect(built.some(({ kind }) => kind === Kind.GATE)).toBe(true);
  });

  it('should stop with the music and go on from there', () => {
    const { ride, provider } = play(100, i => levels({ kick: beat(i) }));
    const { travelled, things } = ride;

    provider.push(undefined);
    ride.update(provider, EDGE);
    expect(ride.travelled).toBeCloseTo(travelled, 5);
    expect(ride.things).toEqual(things);

    provider.push(levels({}));
    ride.update(provider, EDGE);
    expect(ride.travelled - travelled).toBeLessThan(1);
  });

  it('should forget what is out of sight', () => {
    const { ride } = play(6000, i => levels({ kick: beat(i), tones: i % 40 < 20 ? [200, 700, 2000, 2600] : [] }));

    expect(ride.things.length).toBeLessThan(900);
  });
});
