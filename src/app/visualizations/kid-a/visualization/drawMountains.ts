import { Mountains, createRidgeData } from './mountains';
import { paintMountain } from './mountainGeometry';
import { MountainMaterial } from './mountainMaterial';
import { coverVanishingPoint } from './perspective';

const MAX_PIXELS = 2400000;

/** Paint the whole connected ridge at full opacity, with its vertical release anchored below the viewport. */
export const drawMountains = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  state: Mountains,
  texture: MountainMaterial | null,
  resolution = 1
): void => {
  context.clearRect(0, 0, width, height);
  if (!state.height || !state.peaks.length) return;
  const ridge = createRidgeData(state, width, height);
  // Paint at the screen's own pixel size, so the brush grain stays sharp; very large screens are capped.
  const scale = Math.min(Math.max(1, resolution), Math.sqrt(MAX_PIXELS / (width * height)));
  const painting = paintMountain(
    ridge.profile,
    texture,
    ridge.texture,
    ridge.base,
    coverVanishingPoint(width, height).x,
    Math.max(1, Math.round(width * scale)),
    Math.max(1, Math.round(height * scale))
  );
  context.save();
  context.globalAlpha = 1;
  context.drawImage(painting.image, 0, 0, width, height);
  context.restore();
};
