import { clampLevel } from './terrain';
import { MountainMaterial } from './mountainMaterial';
import { mountainMesh, paintMountainFaces } from './mountainMesh';

export interface GeneratedMountain {
  image: HTMLCanvasElement;
}

/** A frequency ridge, like a filled pulsar line: low tones form broad slopes and high tones form narrow spires. */
export const createMountainProfile = (frame: ArrayLike<number>, before?: ArrayLike<number>): number[] => {
  const spectrum = Array.from(frame, (value, band) => Math.max(0, clampLevel(value) - clampLevel(before?.[band] ?? 0)));
  const peak = Math.max(0, ...spectrum);
  if (peak === 0) return new Array(65).fill(0);
  const ridge = Array.from({ length: 65 }, (_, point) => {
    const x = point / 64;
    if (point === 0 || point === 64) return 0;
    let height = 0;
    for (let band = 0; band < spectrum.length; band++) {
      const pitch = Math.log1p(band) / Math.log(Math.max(2, spectrum.length));
      const center = 0.23 + pitch * 0.54;
      const radius = 0.27 - pitch * 0.14;
      const slope = Math.max(0, 1 - Math.abs(x - center) / radius);
      height += ((spectrum[band] / peak) * slope ** (1.05 + pitch * 0.45)) ** 2;
    }
    return (0.1 + Math.sqrt(height)) * Math.sin(Math.PI * x) ** 0.6;
  });
  const highest = Math.max(...ridge, 0.001);
  return ridge.map(height => height / highest);
};

const painted = new WeakMap<MountainMaterial, GeneratedMountain & { key: string }>();
const untextured: { last?: GeneratedMountain & { key: string } } = {};

/** Paint connected, faceted snow slopes at the target's pixel size; the material coordinates remain attached to the samples. */
export const paintMountain = (
  profile: number[],
  material: MountainMaterial | null,
  texture?: number[],
  ground?: number[],
  vanishingX = 0.5,
  width = 768,
  height = width
): GeneratedMountain => {
  const key =
    vanishingX +
    '|' +
    width +
    'x' +
    height +
    '|' +
    [profile, texture ?? [], ground ?? []]
      .map(values => values.map(value => Math.round(value * 1000)).join(','))
      .join('|');
  const last = material ? painted.get(material) : untextured.last;
  if (last?.key === key) return last;
  // One canvas per material is repainted every frame instead of allocating a screen-sized one each time.
  const image = last?.image ?? document.createElement('canvas');
  if (image.width !== width) image.width = width;
  if (image.height !== height) image.height = height;
  const context = image.getContext('2d');
  if (context) {
    const heights = ground ? profile : profile.map(value => value * 0.96);
    const base = ground ?? profile.map(() => 1);
    const coordinates = texture ?? profile.map((_, index) => index / (profile.length - 1));
    const mesh = mountainMesh(heights, base);
    context.fillStyle = '#e8e9df';
    context.fillRect(0, 0, image.width, image.height);
    if (material) {
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      paintMountainFaces(context, heights, base, coordinates, material, image.width, vanishingX, image.height);
    }
    // The full ridge and its sloping foot share one mask, preserving a continuous painted body.
    context.globalCompositeOperation = 'destination-in';
    context.beginPath();
    mesh.forEach((index, at) => {
      const x = (index / (profile.length - 1)) * image.width;
      const y = (base[index] - heights[index]) * image.height;
      if (at) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    [...mesh].reverse().forEach(index => {
      context.lineTo((index / (profile.length - 1)) * image.width, base[index] * image.height);
    });
    context.closePath();
    context.fillStyle = '#fff';
    context.fill();
    context.globalCompositeOperation = 'source-over';
  }
  const result = { image, key };
  if (material) painted.set(material, result);
  else untextured.last = result;
  return result;
};
