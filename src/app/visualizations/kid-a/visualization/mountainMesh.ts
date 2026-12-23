import { MountainMaterial } from './mountainMaterial';

type Vertex = readonly [number, number];
const atlases = new WeakMap<MountainMaterial, HTMLCanvasElement>();

/** Prepare the original snow once at (nearly) its full resolution; every face can then use one coherent painted patch. */
const mountainAtlas = (material: MountainMaterial): HTMLCanvasElement => {
  const existing = atlases.get(material);
  if (existing) return existing;
  const atlas = document.createElement('canvas');
  // Four tiles stay within 8192 px, the largest texture some GPUs accept for an accelerated canvas.
  const size = Math.min(2048, material.image.width);
  atlas.width = size * 4;
  const top = Math.ceil(Math.max(...material.ridge)) + 8;
  const rows = material.image.height - top;
  atlas.height = rows;
  const context = atlas.getContext('2d');
  if (context) {
    // Sample one intact area below every summit, preserving the original diagonal crags and brush grain.
    context.drawImage(material.image, 0, top, material.image.width, rows, 0, 0, size, rows);
    context.save();
    context.translate(size * 2, 0);
    context.scale(-1, 1);
    context.drawImage(atlas, 0, 0, size, rows, 0, 0, size, rows);
    context.restore();
    context.drawImage(atlas, 0, 0, size * 2, rows, size * 2, 0, size * 2, rows);
  }
  atlases.set(material, atlas);
  return atlas;
};

/** Keep pronounced summits and valleys, using long angular faces instead of tiny waveform teeth. */
export const mountainMesh = (profile: number[], base: number[]): number[] => {
  if (profile.length < 3) return profile.map((_, index) => index);
  const kept = new Set([0, profile.length - 1]);
  // A fixed, small screen-space error avoids unrelated peaks changing the whole skyline's simplification.
  const tolerance = 0.004;
  const simplify = (left: number, right: number) => {
    let error = tolerance,
      split = -1;
    for (let index = left + 1; index < right; index++) {
      const mix = (index - left) / (right - left);
      const heightError = Math.abs(profile[index] - profile[left] * (1 - mix) - profile[right] * mix);
      const baseError = Math.abs(base[index] - base[left] * (1 - mix) - base[right] * mix);
      const distance = Math.max(heightError, baseError);
      if (distance > error) {
        error = distance;
        split = index;
      }
    }
    if (split < 0) return;
    kept.add(split);
    simplify(left, split);
    simplify(split, right);
  };
  simplify(0, profile.length - 1);
  return [...kept].sort((a, b) => a - b);
};

/** Affine texture mapping keeps brush strokes continuous across each triangular snow face. */
const triangle = (
  context: CanvasRenderingContext2D,
  atlas: HTMLCanvasElement,
  source: Vertex[],
  target: Vertex[]
): void => {
  const [[sx, sy], [sx1, sy1], [sx2, sy2]] = source;
  const [[tx, ty], [tx1, ty1], [tx2, ty2]] = target;
  const ux = sx1 - sx,
    uy = sy1 - sy,
    vx = sx2 - sx,
    vy = sy2 - sy;
  const determinant = ux * vy - uy * vx;
  if (Math.abs(determinant) < 0.00001) return;
  const a = ((tx1 - tx) * vy - (tx2 - tx) * uy) / determinant;
  const b = ((ty1 - ty) * vy - (ty2 - ty) * uy) / determinant;
  const c = ((tx2 - tx) * ux - (tx1 - tx) * vx) / determinant;
  const d = ((ty2 - ty) * ux - (ty1 - ty) * vx) / determinant;
  context.save();
  context.beginPath();
  // A small overlap prevents pale seams between adjacent antialiased faces.
  const cx = (tx + tx1 + tx2) / 3,
    cy = (ty + ty1 + ty2) / 3;
  target.forEach(([x, y], index) => {
    const length = Math.max(0.001, Math.hypot(x - cx, y - cy));
    const px = x + ((x - cx) / length) * 0.7,
      py = y + ((y - cy) / length) * 0.7;
    if (index) context.lineTo(px, py);
    else context.moveTo(px, py);
  });
  context.closePath();
  context.clip();
  context.transform(a, b, c, d, tx - a * sx - c * sy, ty - b * sx - d * sy);
  context.drawImage(atlas, 0, 0);
  context.restore();
};

/** A shoulder row bends the painted strata into ridges instead of stretching them into vertical curtains. */
export const mountainSurface = (
  profile: number[],
  base: number[],
  mesh: number[],
  size: number,
  vanishingX = 0.5,
  height = size
): Vertex[][] =>
  [0, 0.38, 1].map((depth, row) =>
    mesh.map((index, at) => {
      const left = mesh[Math.max(0, at - 1)],
        right = mesh[Math.min(mesh.length - 1, at + 1)];
      const x = (index / (profile.length - 1)) * size;
      const top = (base[index] - profile[index]) * height;
      const before = (base[left] - profile[left]) * height,
        after = (base[right] - profile[right]) * height;
      const span = (Math.min(index - left, right - index) / (profile.length - 1)) * size;
      const bend = row === 1 ? Math.tanh((before + after - top * 2) / Math.max(1, span)) * span * 0.22 : 0;
      // The lower slopes spread past the viewport along rays from the same vanishing point as the skyline.
      // Moving samples therefore carry widening painted faces toward the viewer instead of vertical strips.
      const projectedX = vanishingX * size + (x - vanishingX * size) * (1 + depth * 0.6);
      return [projectedX + bend, top + profile[index] * height * depth] as Vertex;
    })
  );

const shadeFace = (context: CanvasRenderingContext2D, points: Vertex[], shade: number): void => {
  const color = shade > 0 ? '22,43,65' : '253,251,235';
  const ys = points.map(point => point[1]);
  const wash = context.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys) + 1);
  wash.addColorStop(0, `rgba(${color},${Math.abs(shade)})`);
  wash.addColorStop(1, `rgba(${color},${Math.abs(shade) * 0.25})`);
  context.fillStyle = wash;
  context.beginPath();
  points.forEach(([x, y], at) => (at ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
  context.fill();
};

export const paintMountainFaces = (
  context: CanvasRenderingContext2D,
  profile: number[],
  base: number[],
  texture: number[],
  material: MountainMaterial,
  size: number,
  vanishingX = 0.5,
  height = size
): void => {
  const atlas = mountainAtlas(material);
  // One history window spans half the painting: mid-distance strokes then match the background range,
  // nearer ones grow with the perspective.
  const unit = atlas.width / 8;
  // Keep the material topology fixed as peaks pass. Reusing the simplified skyline here makes whole
  // painted patches jump whenever a summit changes which vertices survive simplification.
  const segments = Math.min(64, profile.length - 1);
  const mesh = Array.from({ length: segments + 1 }, (_, index) =>
    Math.round((index * (profile.length - 1)) / segments)
  );
  const surface = mountainSurface(profile, base, mesh, size, vanishingX, height);
  // Screen pixels per painted pixel along the skyline. Using the same scale downwards keeps the brush
  // strokes in the cover's proportions instead of stretching them into vertical smears.
  // Where the two mirrored halves meet, a segment carries far less material than its neighbours; it takes
  // its scale from them instead of stretching a few painted columns over the whole segment.
  const raw = mesh.slice(1).map((index, at) => {
    const width = Math.abs(surface[0][at + 1][0] - surface[0][at][0]);
    const painted = Math.abs(texture[index] - texture[mesh[at]]) * unit;
    return painted >= 0.5 ? width / painted : Infinity;
  });
  const across = raw.map((scale, at) => {
    const near = [raw[at - 1], raw[at + 1]].filter(value => value !== undefined && Number.isFinite(value));
    return Number.isFinite(scale) && !(near.length && scale > 2.5 * Math.min(...near)) ? scale : undefined;
  });
  const known = across.filter((scale): scale is number => scale !== undefined).sort((a, b) => a - b);
  const typical = known.length ? known[known.length >> 1] : height / material.image.height;
  const sourceRow = (column: number, row: number): number => {
    const sides = [across[column - 1], across[column]].filter((scale): scale is number => scale !== undefined);
    const scale = sides.length ? sides.reduce((sum, value) => sum + value, 0) / sides.length : typical;
    const depth = surface[surface.length - 1][column][1] - surface[0][column][1];
    // Only very tall, distant faces would run past the atlas; those are compressed to fit.
    return (surface[row][column][1] - surface[0][column][1]) / Math.max(scale, depth / (atlas.height - 1), 0.0001);
  };
  for (let index = 1; index < mesh.length; index++) {
    const left = mesh[index - 1],
      right = mesh[index];
    if (Math.max(profile[left], profile[right]) < 0.0001) continue;
    // The atlas repeats every two painting widths, i.e. every four texture units.
    const repeat = Math.floor(Math.min(texture[left], texture[right]) / 4) * 4;
    const u0 = (texture[left] - repeat) * unit;
    // The meeting point of the two halves would otherwise smear one painted column across the segment.
    const u1 =
      across[index - 1] === undefined
        ? u0 + Math.abs(surface[0][index][0] - surface[0][index - 1][0]) / typical
        : (texture[right] - repeat) * unit;
    const slope =
      (surface[0][index][1] - surface[0][index - 1][1]) / Math.max(1, surface[0][index][0] - surface[0][index - 1][0]);
    for (let row = 0; row < surface.length - 1; row++) {
      const top0 = surface[row][index - 1],
        top1 = surface[row][index];
      const foot0 = surface[row + 1][index - 1],
        foot1 = surface[row + 1][index];
      const a0: Vertex = [u0, sourceRow(index - 1, row)],
        a1: Vertex = [u1, sourceRow(index, row)],
        b0: Vertex = [u0, sourceRow(index - 1, row + 1)],
        b1: Vertex = [u1, sourceRow(index, row + 1)];
      const faces: { source: Vertex[]; target: Vertex[] }[] =
        row === 0
          ? [
              { source: [a0, a1, b0], target: [top0, top1, foot0] },
              { source: [a1, b1, b0], target: [top1, foot1, foot0] },
            ]
          : [
              { source: [a0, a1, b1], target: [top0, top1, foot1] },
              { source: [a0, b1, b0], target: [top0, foot1, foot0] },
            ];
      faces.forEach((face, at) => {
        triangle(context, atlas, face.source, face.target);
        const shade =
          Math.max(-0.09, Math.min(0.15, slope * 0.045 + (at === 0 ? -0.025 : 0.04))) * (row === 0 ? 1 : 0.65);
        shadeFace(context, face.target, shade);
      });
    }
  }
};
