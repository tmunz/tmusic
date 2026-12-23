import { MountainMaterial } from './mountainMaterial';

/** Widest copy of the painting: large enough for the brush grain, within every GPU's texture limit twice. */
const TILE = 2048;
/** Ranges stacked in one repeat of the texture, each shifted sideways so the repeat does not show. */
const RANGES = 4;
/** One history window spans this part of the texture's width (half a painting). */
export const WINDOW_SPAN = 0.25;
/** History frames per window: the visualization's 256-frame waveform history. */
const WINDOW_FRAMES = 256;

/**
 * The texture the ridge is painted with: the painted mountain range, stacked front over back so each range
 * hides the foot of the one behind it. Repeats meet along the painting's own ridgelines instead of a straight
 * seam, and the stack continues seamlessly upwards and, with the painting's mirror image beside it, sideways.
 */
export const paintingStrip = (material: MountainMaterial): HTMLCanvasElement => {
  const { image, ridge } = material;
  const scale = Math.min(1, TILE / Math.max(1, image.width));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  // The next range rises at most from the deepest valley of the one behind it, covering its foot.
  const deepest = Math.min(image.height - 1, Math.max(0, ...ridge) + 8) * scale;
  const step = Math.max(16, Math.round(height - deepest));
  const period = width * 2;
  // Half the distance the painting moves in one frame, to either side.
  const reach = Math.round((period * WINDOW_SPAN) / WINDOW_FRAMES / 2);
  const padded = document.createElement('canvas');
  padded.width = period + reach * 2;
  padded.height = step * RANGES;
  const strip = document.createElement('canvas');
  strip.width = period;
  strip.height = padded.height;
  const source = padded.getContext('2d');
  const target = strip.getContext('2d');
  if (!source || !target) return strip;
  // Back to front, every range that reaches into one repeat; range k + RANGES is range k one repeat lower.
  for (let range = 0; (range + 1) * step - height < padded.height; range++) {
    const top = (range + 1) * step - height;
    const shift = ((range % RANGES) * 0.37 * period) % period;
    for (const copy of [-period, 0, period]) {
      const x = reach + shift + copy;
      source.drawImage(image, x, top, width, height);
      source.save();
      source.translate(x + period, 0);
      source.scale(-1, 1);
      source.drawImage(image, 0, top, width, height);
      source.restore();
    }
  }
  // Averaged along the direction the slopes travel, over the distance they move in one 60 Hz frame. Thin dark
  // strokes that jumped several pixels per frame strobed; smeared by their own motion they glide, and a still
  // frame keeps their shape.
  for (let offset = -reach, count = 1; offset <= reach; offset++, count++) {
    target.globalAlpha = 1 / count;
    target.drawImage(padded, reach + offset, 0, period, padded.height, 0, 0, period, padded.height);
  }
  target.globalAlpha = 1;
  return strip;
};
