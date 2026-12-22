import { MountainMaterial } from './mountainMaterial';

type Vertex = readonly [number, number];
const atlases = new WeakMap<MountainMaterial, HTMLCanvasElement>();

/** Prepare the original snow once; every face can then use one coherent painted patch. */
const mountainAtlas = (material: MountainMaterial): HTMLCanvasElement => {
  const existing = atlases.get(material);
  if (existing) return existing;
  const atlas = document.createElement('canvas');
  const size = material.image.width;
  atlas.width = size * 4;
  const top = Math.ceil(Math.max(...material.ridge)) + 8;
  atlas.height = material.image.height - top;
  const context = atlas.getContext('2d');
  if (context) {
    // Sample one intact area below every summit, preserving the original diagonal crags and brush grain.
    context.drawImage(material.image, 0, top, size, atlas.height, 0, 0, size, atlas.height);
    context.save();
    context.translate(size * 2, 0);
    context.scale(-1, 1);
    context.drawImage(atlas, 0, 0, size, atlas.height, 0, 0, size, atlas.height);
    context.restore();
    context.drawImage(atlas, 0, 0, size * 2, atlas.height, size * 2, 0, size * 2, atlas.height);
  }
  atlases.set(material, atlas);
  return atlas;
};

/** Keep pronounced summits and valleys, using long angular faces instead of tiny waveform teeth. */
export const mountainMesh = (profile: number[], base: number[]): number[] => {
  if (profile.length < 3) return profile.map((_, index) => index);
  const kept = new Set([0, profile.length - 1]);
  const tolerance = Math.max(...profile, 0.001) * 0.045;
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

export const paintMountainFaces = (
  context: CanvasRenderingContext2D,
  profile: number[],
  base: number[],
  texture: number[],
  material: MountainMaterial,
  size: number,
  mesh: number[]
): void => {
  const atlas = mountainAtlas(material);
  for (let index = 1; index < mesh.length; index++) {
    const left = mesh[index - 1],
      right = mesh[index];
    if (Math.max(profile[left], profile[right]) < 0.0001) continue;
    const x0 = (left / (profile.length - 1)) * size,
      x1 = (right / (profile.length - 1)) * size;
    const top0: Vertex = [x0, (base[left] - profile[left]) * size];
    const top1: Vertex = [x1, (base[right] - profile[right]) * size];
    const foot0: Vertex = [x0, base[left] * size],
      foot1: Vertex = [x1, base[right] * size];
    const repeat = Math.floor(Math.min(texture[left], texture[right]) / 2) * 2;
    const u0 = (texture[left] - repeat) * material.image.width;
    const u1 = (texture[right] - repeat) * material.image.width;
    triangle(
      context,
      atlas,
      [
        [u0, 0],
        [u1, 0],
        [u0, atlas.height],
      ],
      [top0, top1, foot0]
    );
    triangle(
      context,
      atlas,
      [
        [u1, 0],
        [u1, atlas.height],
        [u0, atlas.height],
      ],
      [top1, foot1, foot0]
    );
    // Restrained directional shading separates icy lit slopes from blue-grey rock faces.
    const slope = (top1[1] - top0[1]) / Math.max(1, x1 - x0);
    const shade = Math.min(0.16, Math.abs(slope) * 0.08);
    const color = slope > 0 ? '22,43,65' : '253,251,235';
    const wash = context.createLinearGradient(0, Math.min(top0[1], top1[1]), 0, Math.max(foot0[1], foot1[1]));
    wash.addColorStop(0, `rgba(${color},${shade})`);
    wash.addColorStop(1, `rgba(${color},${shade * 0.2})`);
    context.fillStyle = wash;
    context.beginPath();
    [top0, top1, foot1, foot0].forEach(([x, y], at) => (at ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.closePath();
    context.fill();
  }
};
