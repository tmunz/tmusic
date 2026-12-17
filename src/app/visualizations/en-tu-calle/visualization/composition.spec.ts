import {
  advance,
  BLUE,
  Box,
  click,
  countTiles,
  createPainting,
  draw,
  LINE,
  Painting,
  RED,
  rest,
  WHITE,
  YELLOW,
} from './composition';

const WIDTH = 1600;
const HEIGHT = 900;
const ONSET = { part: 1 };

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const tilesOf = (painting: Painting): Box[] => draw(painting.root, WIDTH, HEIGHT, 8).filter(box => box.color !== LINE);
const linesOf = (painting: Painting): Box[] => draw(painting.root, WIDTH, HEIGHT, 8).filter(box => box.color === LINE);
const areaOf = (boxes: Box[]) => boxes.reduce((sum, box) => sum + (box.right - box.left) * (box.bottom - box.top), 0);
const settle = (painting: Painting) => advance(painting.root, 10);

// an empty canvas, as after silence, and what the music makes of it
const started = (random: () => number, clicks: number = 0): Painting => {
  const painting: Painting = { root: { color: WHITE }, resting: false, splits: 0 };
  for (let i = 0; i < clicks; i++) {
    click(painting, WIDTH, HEIGHT, ONSET, random);
    settle(painting);
  }
  return painting;
};

describe('composition', () => {
  it('starts with the cover: eleven tiles that fill the canvas, six of them with a color', () => {
    const painting = createPainting();

    expect(tilesOf(painting)).toHaveLength(11);
    expect(tilesOf(painting).filter(box => box.color !== WHITE)).toHaveLength(6);
    expect(linesOf(painting)).toHaveLength(9);
    expect(areaOf(tilesOf(painting))).toBeCloseTo(WIDTH * HEIGHT, 3);
  });

  it('goes on with the cover when the music sets in: the canvas is not cleared', () => {
    const painting = createPainting();
    const cover = tilesOf(painting);
    const outermost = painting.root.split;

    click(painting, WIDTH, HEIGHT, ONSET, seeded(1));
    expect(painting.resting).toBe(false);
    expect(painting.root.split).toBe(outermost);
    expect(outermost?.closing).toBe(false);

    settle(painting);
    const tiles = tilesOf(painting);
    const kept = cover.filter(box => tiles.some(other => JSON.stringify(other) === JSON.stringify(box)));
    expect(kept.length).toBeGreaterThan(cover.length / 2);
    expect(kept.length).toBeLessThan(cover.length);
    expect(areaOf(tiles)).toBeCloseTo(WIDTH * HEIGHT, 3);
  });

  it('splits an empty canvas with the first onset', () => {
    const painting = started(seeded(1));
    expect(tilesOf(painting)).toEqual([{ left: 0, top: 0, right: WIDTH, bottom: HEIGHT, color: WHITE }]);

    click(painting, WIDTH, HEIGHT, ONSET, seeded(1));
    expect(linesOf(painting).every(line => areaOf([line]) === 0)).toBe(true);

    settle(painting);
    const tiles = tilesOf(painting);
    expect([2, 4]).toContain(tiles.length);
    expect(tiles.filter(box => box.color !== WHITE)).toHaveLength(1);
    expect(areaOf(tiles)).toBeCloseTo(WIDTH * HEIGHT, 3);
  });

  it('lets the lines grow out of the point they cross at', () => {
    const painting = started(seeded(3));
    click(painting, WIDTH, HEIGHT, ONSET, seeded(3));
    advance(painting.root, 0.1);
    const growing = linesOf(painting).map(line => Math.max(line.right - line.left, line.bottom - line.top));
    settle(painting);
    const grown = linesOf(painting).map(line => Math.max(line.right - line.left, line.bottom - line.top));

    growing.forEach((length, i) => {
      expect(length).toBeGreaterThan(0);
      expect(length).toBeLessThan(grown[i]);
    });
  });

  it('keeps the painting from getting too full, and its tiles from getting too small', () => {
    const random = seeded(7);
    const painting = started(random);
    const counts: number[] = [];
    for (let i = 0; i < 300; i++) {
      click(painting, WIDTH, HEIGHT, ONSET, random);
      settle(painting);
      const tiles = tilesOf(painting);

      counts.push(tiles.length);
      expect(areaOf(tiles)).toBeCloseTo(WIDTH * HEIGHT, 3);
      tiles.forEach(box => {
        expect(box.right - box.left).toBeGreaterThan(80);
        expect(box.bottom - box.top).toBeGreaterThan(80);
      });
    }

    expect(Math.max(...counts)).toBeLessThanOrEqual(16);
    expect(Math.min(...counts.slice(10))).toBeGreaterThanOrEqual(9);
  });

  it('gives onsets in the lows blue, those in the mids red and those in the highs yellow', () => {
    const colorOf = (part: number) => {
      const painting = started(seeded(2));
      click(painting, WIDTH, HEIGHT, { part }, seeded(2));
      settle(painting);
      return tilesOf(painting)
        .map(box => box.color)
        .filter(color => color !== WHITE);
    };

    expect(colorOf(0)).toEqual([BLUE]);
    expect(colorOf(1)).toEqual([RED]);
    expect(colorOf(2)).toEqual([YELLOW]);
  });

  it('splits the tile at the place it is told, with the lines through that place', () => {
    const painting = started(seeded(4));
    // a cross or a single line, whatever the dice say: the lines that are drawn run through the place
    for (let i = 0; i < 20; i++) {
      const fresh = started(seeded(i));
      click(fresh, WIDTH, HEIGHT, { ...ONSET, x: 0.25, y: 0.75 }, seeded(i));
      settle(fresh);
      linesOf(fresh).forEach(line => {
        const vertical = line.bottom - line.top > line.right - line.left;
        expect(vertical ? (line.left + line.right) / 2 : (line.top + line.bottom) / 2).toBeCloseTo(
          vertical ? 0.25 * WIDTH : 0.75 * HEIGHT,
          3
        );
      });
    }

    // again at the same place: the tile there is split, not one somewhere else
    click(painting, WIDTH, HEIGHT, { ...ONSET, x: 0.25, y: 0.75 }, seeded(4));
    settle(painting);
    const before = tilesOf(painting);
    click(painting, WIDTH, HEIGHT, { ...ONSET, x: 0.9, y: 0.1 }, seeded(4));
    settle(painting);
    const changed = before.filter(
      box => !tilesOf(painting).some(other => JSON.stringify(other) === JSON.stringify(box))
    );
    expect(changed).toHaveLength(1);
    expect(changed[0].right).toBe(WIDTH);
    expect(changed[0].top).toBe(0);
  });

  it('keeps lines away from the edges of a tile, and takes the nearest tile if the one at the place is too small', () => {
    const painting = started(seeded(6));
    for (let i = 0; i < 40; i++) {
      click(painting, WIDTH, HEIGHT, { ...ONSET, x: 0.01, y: 0.99 }, seeded(i));
      settle(painting);
    }

    tilesOf(painting).forEach(box => {
      expect(box.right - box.left).toBeGreaterThan(80);
      expect(box.bottom - box.top).toBeGreaterThan(80);
    });
    expect(tilesOf(painting).length).toBeGreaterThan(4);
  });

  it('never takes back the outermost lines while the music plays', () => {
    const random = seeded(5);
    const painting = started(random, 1);
    const outermost = painting.root.split;

    for (let i = 0; i < 300; i++) {
      click(painting, WIDTH, HEIGHT, { part: i % 3, x: random(), y: random() }, random);
      settle(painting);
      expect(painting.root.split).toBe(outermost);
      expect(countTiles(painting.root)).toBeGreaterThan(1);
    }
  });

  it('goes back to the cover without music', () => {
    const painting = started(seeded(9), 10);

    rest(painting);
    settle(painting);
    expect(tilesOf(painting)).toHaveLength(1);

    rest(painting);
    advance(painting.root, 0.1);
    expect(linesOf(painting).filter(line => areaOf([line]) > 0)).toHaveLength(1);

    for (let i = 0; i < 10; i++) {
      rest(painting);
      settle(painting);
    }
    expect(tilesOf(painting)).toEqual(tilesOf(createPainting()));
  });
});
