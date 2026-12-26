/** From how far above and from how far away the figure is seen on the cover. All lengths are in thousandths of the cover,
 * y up. */
export const ABOVE = (17.1 * Math.PI) / 180;
export const DISTANCE = 1376;

/** The lower and the upper end of the figure, as they are seen. */
const BOTTOM = -312;
const TOP = 304;
/** The lower tones get more room than the higher ones. */
const LOWER = 1.7;

/** How far from the edge a point can still come loose. */
const LOOSE = 45;
/** How far around a spike the mesh is drawn out with it. */
const DRAWN = 11;
const DRAWN_SHARE = 0.26;
/** Rows of the scan for its right edge. */
const ROW = 6;

const chance = (seed: number) => Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453) % 1;

/** The place in the spectrum that a point hears: from the lowest tone (0) at the bottom to the highest one (1) at the
 * top. */
export const pitchOf = (y: number) => Math.min(Math.max((y - BOTTOM) / (TOP - BOTTOM), 0), 1) ** LOWER;

/** The points (x, y, z) of the model as they are seen on the cover: x and y of each. */
export const seen = (points: ArrayLike<number>) =>
  Float32Array.from({ length: (points.length / 3) * 2 }, (_, i) => {
    const at = 3 * (i >> 1);
    const [x, y, z] = [points[at], points[at + 1], points[at + 2]];
    const near = y * Math.sin(ABOVE) + z * Math.cos(ABOVE);
    return (i % 2 === 0 ? x : y * Math.cos(ABOVE) - z * Math.sin(ABOVE)) / (1 - near / DISTANCE);
  });

/** How far each point is from the right edge of the figure at its height. */
export const wayToEdge = (places: Float32Array) => {
  const edge = new Map<number, number>();
  const rowOf = (i: number) => Math.round(places[i + 1] / ROW);
  for (let i = 0; i < places.length; i += 2) {
    for (let row = rowOf(i) - 1; row <= rowOf(i) + 1; row++) {
      edge.set(row, Math.max(edge.get(row) ?? -Infinity, places[i]));
    }
  }
  return Float32Array.from({ length: places.length / 2 }, (_, i) => (edge.get(rowOf(2 * i)) ?? 0) - places[2 * i]);
};

/** For each point: `spike` is how far the music can throw it off to the right, by how much it rises on its way, and how
 * much of the edge's own movement it follows; `heard` is the place in the spectrum of the sound that throws it, and of the
 * one that moves the edge. The scanner reads single points wrong where the surface turns away on the right; the points
 * around one are drawn out a little. */
export const createSpikes = (points: ArrayLike<number>) => {
  const places = seen(points);
  const count = places.length / 2;
  const way = wayToEdge(places);
  const spike = new Float32Array(count * 3);
  const heard = new Float32Array(count * 2);
  const loose: { x: number; y: number; reach: number; slope: number }[] = [];
  for (let i = 0; i < count; i++) {
    if (way[i] > LOOSE || chance(i) > 0.5 * Math.exp(-way[i] / 13)) continue;
    const far = chance(i + 0.3);
    loose.push({
      x: places[2 * i],
      y: places[2 * i + 1],
      reach: 35 + 180 * far * far,
      slope: (0.6 - chance(i + 0.6)) * 0.07,
    });
  }

  for (let i = 0; i < count; i++) {
    const [x, y] = [places[2 * i], places[2 * i + 1]];
    let nearest = loose[0];
    let distance = Infinity;
    for (const root of loose) {
      const d = Math.hypot(root.x - x, (root.y - y) * 1.4);
      if (d < distance) [nearest, distance] = [root, d];
    }
    const drawn = way[i] > LOOSE + DRAWN ? 0 : DRAWN_SHARE * Math.max(1 - distance / DRAWN, 0) ** 1.5;
    const share = distance < 0.01 ? 1 : drawn;
    spike.set([nearest.reach * share, nearest.slope, Math.exp(-way[i] / 26)], i * 3);
    heard.set([pitchOf(nearest.y), pitchOf(y)], i * 2);
  }
  return { spike, heard };
};

/** The edges of the triangles, each one once. */
export const edgesOf = (triangles: ArrayLike<number>) => {
  const edges = new Map<number, [number, number]>();
  for (let i = 0; i < triangles.length; i += 3) {
    for (let side = 0; side < 3; side++) {
      const [a, b] = [triangles[i + side], triangles[i + ((side + 1) % 3)]].sort((p, q) => p - q);
      edges.set(a * 65536 + b, [a, b]);
    }
  }
  return [...edges.values()].flat();
};
