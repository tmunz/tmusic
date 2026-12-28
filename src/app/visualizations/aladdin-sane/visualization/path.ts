type Side = [x: number, y: number][];

/** The way of the music along the bolt, in thousandths of the cover: from the hairline down over the eye to the corner
 * on the cheekbone, back up over the nose to the tip, and down again to the cheek. Every part by its two sides, low tones
 * run along the first, high ones along the second. */
const PARTS: [low: Side, high: Side][] = [
  [
    [
      [446, 238],
      [432, 248],
      [417, 265],
      [402, 287],
      [385, 310],
      [378, 328],
      [366, 352],
    ],
    [
      [573, 222],
      [558, 248],
      [536, 270],
      [507, 297],
      [483, 325],
      [466, 348],
      [454, 366],
      [432, 376],
    ],
  ],
  [
    [
      [366, 352],
      [353, 385],
      [346, 400],
      [342, 418],
      [347, 436],
    ],
    [
      [432, 376],
      [396, 388],
      [372, 408],
      [347, 436],
    ],
  ],
  [
    [
      [347, 436],
      [370, 425],
      [384, 417],
      [407, 404],
      [425, 405],
      [445, 399],
      [463, 383],
      [480, 364],
      [500, 345],
      [547, 316],
    ],
    [
      [347, 436],
      [372, 408],
      [396, 388],
      [421, 391],
      [443, 384],
      [454, 374],
      [466, 359],
      [480, 351],
      [500, 338],
      [520, 328],
      [547, 316],
    ],
  ],
  [
    [
      [547, 316],
      [500, 345],
      [480, 364],
      [463, 383],
      [445, 399],
      [425, 405],
      [403, 406],
      [393, 427],
      [383, 447],
      [376, 467],
      [375, 500],
      [380, 542],
    ],
    [
      [547, 316],
      [521, 336],
      [501, 351],
      [488, 362],
      [478, 376],
      [466, 392],
      [456, 412],
      [448, 429],
      [438, 447],
      [423, 462],
      [406, 480],
      [395, 502],
      [389, 522],
      [382, 542],
    ],
  ],
];

const lengths = (side: Side) => side.slice(1).map(([x, y], i) => Math.hypot(x - side[i][0], y - side[i][1]));
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

/** The point at a share of the length of a side. */
const pointAt = (side: Side, share: number): [x: number, y: number] => {
  const all = lengths(side);
  let left = Math.min(1, share) * sum(all);
  const i = all.findIndex((length, n) => (left <= length || n === all.length - 1 ? true : ((left -= length), false)));
  const [[x0, y0], [x1, y1]] = [side[i], side[i + 1]];
  const t = Math.min(1, left / all[i]);
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
};

const WIDE = PARTS.map(part => sum(part.map(side => sum(lengths(side)))) / 2);
export const LENGTH = sum(WIDE);
/** Where on the way (0 to 1) every part begins, and the end of the last. */
export const STARTS = [0, ...WIDE.map((_, i) => sum(WIDE.slice(0, i + 1)) / LENGTH)];
export const STEPS = 512;

const sidesAt = (way: number) => {
  const part = Math.max(0, STARTS.findIndex(start => start > way) - 1);
  const share = way >= 1 ? 1 : (way - STARTS[part]) / (STARTS[part + 1] - STARTS[part]);
  return PARTS[way >= 1 ? PARTS.length - 1 : part].flatMap(side => pointAt(side, share));
};

/** Both sides (x, y, x, y) at `STEPS` places of the way. */
export const createSides = (): Float32Array =>
  Float32Array.from(Array.from({ length: STEPS }, (_, i) => sidesAt(i / (STEPS - 1))).flat());

/** The part of the cover with the bolt. */
export const AREA = { x: 340, y: 200, width: 260, height: 340 };

/** For every thousandth of the area how far on the way it is, how far from the low to the high side, and in which part,
 * counted from 1; 0 where the way does not lead. */
export const createWays = (): Float32Array => {
  const { x: left, y: top, width, height } = AREA;
  const ways = new Float32Array(width * height * 4);
  const add = (x: number, y: number, way: number, across: number, part: number) => {
    if (x < left || y < top || x >= left + width || y >= top + height) return;
    const at = (Math.floor(y - top) * width + Math.floor(x - left)) * 4;
    const [, , found, count] = ways.subarray(at, at + 4);
    const inside = across >= 0 && across <= 1;
    if (found && !inside) return;
    const share = found === part ? 1 / (count + 1) : 1;
    ways[at] += (way - ways[at]) * share;
    ways[at + 1] += (across - ways[at + 1]) * share;
    ways[at + 2] = part;
    ways[at + 3] = found === part ? count + 1 : 1;
  };
  // the paint is a little wider than its sides here and there
  [
    [0, 1],
    [-0.06, 0],
    [1, 1.06],
  ].forEach(([from, to]) =>
    PARTS.forEach((_, part) => {
      const steps = Math.ceil(WIDE[part] * 2.5);
      for (let i = 0; i < steps; i++) {
        const way = STARTS[part] + ((STARTS[part + 1] - STARTS[part]) * (i + 0.5)) / steps;
        const [x0, y0, x1, y1] = sidesAt(way);
        const places = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * (to - from) * 2.5) + 1;
        for (let j = 0; j <= places; j++) {
          const across = from + ((to - from) * j) / places;
          add(x0 + (x1 - x0) * across, y0 + (y1 - y0) * across, way, across, part + 1);
        }
      }
    })
  );
  return ways;
};
