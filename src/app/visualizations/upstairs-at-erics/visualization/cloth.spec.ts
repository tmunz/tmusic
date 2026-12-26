import { advanceCloth, Box, Cloth, createCloth, Garment, Limb, Surroundings } from './cloth';

const ALONE: Surroundings = { boxes: [], joined: true, gathered: 0, close: 0 };
const PICTURE = 1 / 60;
const AROUND = 24;
const ROWS = 12;

/** Bones that are all moved by the same way from where the model has them. */
const movedBy = (...ways: [number, number, number][]) =>
  Float32Array.from(ways.flatMap(([x, y, z]) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z]));

/** A skirt of cloth about the y axis, from y = 1 down to 0.5, that hangs from its uppermost row. */
const skirt = (more: Partial<Garment> = {}): Garment => {
  const rest: number[] = [];
  const triangles: number[] = [];
  const free: number[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let i = 0; i < AROUND; i++) {
      const angle = (2 * Math.PI * i) / AROUND;
      rest.push(0.15 * Math.cos(angle), 1 - (0.5 * row) / (ROWS - 1), 0.15 * Math.sin(angle));
      free.push(row === 0 ? 0 : 0.6, 1);
      if (row === 0) continue;
      const [a, b] = [i, (i + 1) % AROUND].map(k => (row - 1) * AROUND + k);
      triangles.push(a, b, a + AROUND, b, b + AROUND, a + AROUND);
    }
  }
  const count = rest.length / 3;
  return {
    rest: Float32Array.from(rest),
    triangles,
    free,
    bones: Array(4 * count).fill(0),
    weights: Array.from({ length: 4 * count }, (_, i) => (i % 4 === 0 ? 1 : 0)),
    limbs: [],
    trunks: [],
    stiffness: 0.1,
    ...more,
  };
};

const pointsOf = ({ at }: Cloth) =>
  Array.from({ length: at.length / 3 }, (_, i) => [at[3 * i], at[3 * i + 1], at[3 * i + 2]]);
const lowest = (cloth: Cloth) => Math.min(...pointsOf(cloth).map(([, y]) => y));
/** how long its threads are, compared with what they should be: the longest one */
const stretched = ({ at, pairs, lengths, garment }: Cloth) => {
  const edges = garment.triangles.length;
  let most = 0;
  for (let i = 0; i < Math.min(edges, lengths.length); i++) {
    const [a, b] = [3 * pairs[2 * i], 3 * pairs[2 * i + 1]];
    if (lengths[i] < 0.02) continue;
    most = Math.max(most, Math.hypot(at[a] - at[b], at[a + 1] - at[b + 1], at[a + 2] - at[b + 2]) / lengths[i]);
  }
  return most;
};
const run = (
  cloth: Cloth,
  seconds: number,
  around = ALONE,
  way = (_: number): [number, number, number] => [0, 0, 0]
) => {
  let moved = false;
  for (let t = 0; t < seconds; t += PICTURE) moved = advanceCloth(cloth, movedBy(way(t)), PICTURE, around);
  return moved;
};
/** a rod along z, that a second bone carries */
const rod = (more: Partial<Limb> = {}): Limb => ({
  ends: [
    { bone: 1, at: [0, 0.65, -0.4], radius: 0.05 },
    { bone: 1, at: [0, 0.65, 0.4], radius: 0.05 },
  ],
  ...more,
});

describe('cloth', () => {
  it('hangs without getting longer', () => {
    const cloth = createCloth(skirt());
    run(cloth, 1);

    expect(cloth.at.every(Number.isFinite)).toBe(true);
    expect(lowest(cloth)).toBeGreaterThan(0.46);
    expect(lowest(cloth)).toBeLessThan(0.53);
  });

  it('follows the body late, swings on, and comes to rest', () => {
    const cloth = createCloth(skirt());
    run(cloth, 0.5);
    const middle = () => {
      const hem = pointsOf(cloth).slice(-AROUND);
      return hem.reduce((sum, [x]) => sum + x, 0) / hem.length;
    };
    run(cloth, 0.2, ALONE, t => [2 * t, 0, 0]);
    expect(middle()).toBeLessThan(0.33);
    expect(stretched(cloth)).toBeLessThan(1.35);

    let furthest = 0;
    for (let t = 0; t < 0.5; t += PICTURE) {
      advanceCloth(cloth, movedBy([0.4, 0, 0]), PICTURE, ALONE);
      furthest = Math.max(furthest, middle());
    }
    expect(furthest).toBeGreaterThan(0.42);

    run(cloth, 4, ALONE, () => [0.4, 0, 0]);
    expect(middle()).toBeCloseTo(0.4, 1);
  });

  it('swings the less, the heavier it is', () => {
    const swung = (weight: number) => {
      const cloth = createCloth(skirt({ weight }));
      run(cloth, 0.5);
      let most = 0;
      for (let t = 0; t < 1; t += PICTURE) {
        advanceCloth(cloth, movedBy([Math.min(0.4, 2 * t), 0, 0]), PICTURE, ALONE);
        pointsOf(cloth).forEach(([x], i) => {
          most = Math.max(most, Math.abs(x - cloth.carried[3 * i]));
        });
      }
      expect(lowest(cloth)).toBeLessThan(0.53);
      return most;
    };
    expect(swung(90)).toBeLessThan(0.3 * swung(0));
  });

  it('is not computed any more when nothing moves, until something does', () => {
    const cloth = createCloth(skirt());
    expect(run(cloth, 12)).toBe(false);
    const before = cloth.at.slice();
    expect(run(cloth, 0.1)).toBe(false);
    expect(cloth.at).toEqual(before);

    expect(advanceCloth(cloth, movedBy([0.01, 0, 0]), PICTURE, ALONE)).toBe(true);
    expect(cloth.at).not.toEqual(before);
  });

  it('gets out of the way of a limb that moves into it', () => {
    const cloth = createCloth(skirt({ limbs: [rod({ outside: true })] }));
    const depths: number[] = [];
    for (let t = 0; t < 1; t += PICTURE) {
      const x = 0.5 - 0.3 * Math.min(1, 2 * t);
      advanceCloth(cloth, movedBy([0, 0, 0], [x, 0, 0]), PICTURE, ALONE);
      depths.push(
        ...pointsOf(cloth)
          .filter(([, , z]) => Math.abs(z) < 0.4)
          .map(([px, py]) => 0.05 - Math.hypot(px - x, py - 0.65))
      );
    }
    expect(Math.max(...depths)).toBeLessThan(0.002);
    expect(Math.min(...pointsOf(cloth).map(([x]) => x))).toBeLessThan(-0.1);
  });

  it('minds the other half of the body only once it is joined, but in front already before', () => {
    const inTheWay = (joined: boolean, x: number, z: number) => {
      const ends: Limb['ends'] = [
        { bone: 0, at: [x, 0.6, z], radius: 0.06 },
        { bone: 0, at: [x, 0.7, z], radius: 0.06 },
      ];
      const cloth = createCloth(skirt({ limbs: [{ ends, joined: true }] }));
      run(cloth, 0.3, { ...ALONE, joined });
      return pointsOf(cloth).some(([px, y, pz]) => y > 0.6 && y < 0.7 && Math.hypot(px - x, pz - z) < 0.055);
    };
    const { rest, triangles } = skirt();
    // the front is where the cloth faces towards z, whichever way around its triangles are
    const [a, b, c] = Array.from(triangles);
    const [u, v] = [b, c].map(k => [0, 1, 2].map(i => rest[3 * k + i] - rest[3 * a + i]));
    const out = Math.sign((u[1] * v[2] - u[2] * v[1]) * rest[3 * a]);

    expect(inTheWay(false, 0, -0.15 * out)).toBe(true);
    expect(inTheWay(true, 0, -0.15 * out)).toBe(false);
    expect(inTheWay(false, 0, 0.15 * out)).toBe(false);
  });

  it('lies on a table instead of hanging through it', () => {
    const table: Box = [
      [-1, 1],
      [0.4, 0.7],
      [-1, 1],
    ];
    const cloth = createCloth(skirt());
    run(cloth, 1, { ...ALONE, boxes: [table] });

    expect(lowest(cloth)).toBeGreaterThan(0.7);
    expect(stretched(cloth)).toBeLessThan(1.35);
  });

  it('is gathered up to the lengths it has then, and let down again', () => {
    const { rest } = skirt();
    const cloth = createCloth(skirt({ gathered: rest.map((value, i) => (i % 3 === 1 ? 1 - (1 - value) / 2 : value)) }));
    run(cloth, 0.5, { ...ALONE, gathered: 1 });
    expect(lowest(cloth)).toBeGreaterThan(0.7);

    run(cloth, 1.5);
    expect(lowest(cloth)).toBeLessThan(0.55);
  });

  it('stays near to where the body carries it when it is kept close', () => {
    const furthest = (close: number) => {
      const cloth = createCloth(skirt());
      run(cloth, 0.3, { ...ALONE, close });
      run(cloth, 0.2, { ...ALONE, close }, t => [3 * t, 0, 0]);
      const back = pointsOf(cloth).filter((_, i) => cloth.restNormals[3 * i + 2] < 0);
      const carried = pointsOf({ ...cloth, at: cloth.carried }).filter((_, i) => cloth.restNormals[3 * i + 2] < 0);
      return Math.max(...back.map((p, i) => Math.hypot(...p.map((value, k) => value - carried[i][k]))));
    };
    expect(furthest(1)).toBeLessThan(0.021);
    expect(furthest(0)).toBeGreaterThan(0.05);
  });

  it('starts anew where the body is after a jump, and copes with slow pictures', () => {
    const cloth = createCloth(skirt());
    run(cloth, 0.3);
    advanceCloth(cloth, movedBy([5, 0, 0]), PICTURE, ALONE);
    expect(Math.min(...pointsOf(cloth).map(([x]) => x))).toBeGreaterThan(4.7);

    for (let i = 0; i < 40; i++) {
      advanceCloth(cloth, movedBy([5 + 0.15 * Math.sin(i), 0.1 * Math.cos(1.7 * i), 0]), 0.3, ALONE);
    }
    expect(cloth.at.every(Number.isFinite)).toBe(true);
    expect(stretched(cloth)).toBeLessThan(2);
  });
});
