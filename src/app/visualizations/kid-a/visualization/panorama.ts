export const PANORAMA = { width: 2172, height: 724, image: require('./kid-a-panorama.png') };

/** Original flame feet placed on the corresponding summits in the extended artwork. */
export const PANORAMA_FIRES = [
  { x: 782, y: 153, sourceX: 111, sourceY: 181 },
  { x: 918, y: 220, sourceX: 214, sourceY: 222 },
];

/** One unbroken panorama through 3:1; mirror only the additional area outside that frame. */
export const panoramaFragments = (width: number, height: number) => {
  const span = (height * PANORAMA.width) / PANORAMA.height;
  const extra = Math.max(0, Math.ceil((width - span) / (span * 2)));
  return Array.from({ length: extra * 2 + 1 }, (_, index) => {
    const offset = index - extra;
    const mirror = Math.abs(offset) % 2 === 1;
    return {
      x: (width - span) / 2 + offset * span + (mirror ? span : 0),
      scaleX: (height / PANORAMA.height) * (mirror ? -1 : 1),
      scaleY: height / PANORAMA.height,
    };
  });
};

/** The panorama's deepest gap, where the cover's red light shows strongest (panorama coordinates). */
export const PANORAMA_GLOW = { x: 1040, y: 292, radiusX: 190, radiusY: 52 };

/**
 * The dark conifer line behind the far range on the right half of the cover, in panorama coordinates: it
 * starts right of the glow, rises gradually and runs on to the panorama's edge. Deterministic, so the
 * silhouette is the same on every load.
 */
export const treelinePath = (from = 1060, to = PANORAMA.width, base = 335): string => {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const point = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  const path = [`M${point(from, base)}`];
  for (let x = from; x < to;) {
    const width = Math.min(7 + random() * 9, to - x);
    const ramp = Math.min(1, (x - from) / 160);
    // A slow swell of the forest's height, single trees standing out of it.
    const forest = 182 + 14 * Math.sin(x / 97) + 9 * Math.sin(x / 41 + 1.3) - random() * 22;
    const top = base - (base - forest) * ramp;
    const shoulder = Math.min(base, top + width * (1.1 + random() * 0.6));
    path.push(`L${point(x, shoulder)}`, `L${point(x + width / 2, top)}`);
    x += width;
    path.push(`L${point(x, shoulder)}`);
  }
  path.push(`L${point(to, base)}Z`);
  return path.join('');
};
