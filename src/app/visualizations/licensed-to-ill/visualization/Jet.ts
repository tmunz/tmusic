import { FlightState } from './flight';

export const PAPER = '#e9e5cd';

/** Match the contained, 80%-of-the-view framing used by Crises. */
export const getArtworkSize = (width: number, height: number, aspect: number) => {
  const fittedWidth = Math.max(0, Math.min(width * 0.8, height * 0.8 * aspect));
  return { width: fittedWidth, height: fittedWidth / aspect };
};

/** Soot of the burning wreck, so the exhaust reads as part of the painting. */
const SOOT = [52, 48, 41];
/** Half a plume's height at the nozzle and at its far end, in thousandths of the sleeve height. */
const NOZZLE = 19;
const SPREAD = 45;
/** Nozzles as fractions of the panel: the engine in the middle and the tail cone. */
const MIDDLE = { x: 0.455, y: 0.573 };
const REAR = { x: 0.78, y: 0.59 };
/**
 * Both plumes are alike: twice as long as the middle engine's way to the sleeve's edge, so they
 * fade out beyond it; the rear one shows less of itself.
 */
const REACH = 2 * (1 - MIDDLE.x);

interface Exhaust {
  canvas: HTMLCanvasElement;
  pixels: ImageData;
  /** Density per frequency (row, highest first) and sample (column, newest first). */
  density: Float32Array;
  key: unknown[];
}

/** One painted plume per jet, shared by the front and the folded canvas. */
const exhausts = new Map<string, Exhaust>();

const density = (
  flight: FlightState,
  frame: ArrayLike<number> | undefined,
  frequency: number,
  contrast: number
): number => {
  const raw = frame?.[frequency] ?? 0;
  const value = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
  // Contrast stretches the levels around their middle: above 1 quiet bands vanish and peaks darken.
  const level = Math.min(1, Math.max(0, (Math.min(1, value * flight.intensity) - 0.5) * contrast + 0.5));
  // Steeper than the value itself, as in Minor Earth Major Sky: quiet bands stay faint, peaks dark.
  return level ** 1.5 * flight.opacity;
};

/**
 * The data field as in Minor Earth Major Sky, as a plume: newest sample at the nozzle, history
 * running out to the right; low frequencies at the bottom, high ones at the top. Starting at the
 * nozzle's height it widens steadily and fades out toward its far end. Only the first `width` of
 * its `length` columns are painted: the rest lies beyond the sleeve.
 */
const paintExhaust = (
  jet: string,
  flight: FlightState,
  frequencies: number,
  contrast: number,
  width: number,
  length: number,
  height: number,
  nozzle: number
): HTMLCanvasElement | undefined => {
  const samples = flight.samples.length;
  const key = [flight.samples[0], flight.opacity, flight.intensity, contrast, width, length, height];
  let exhaust = exhausts.get(jet);
  if (exhaust && exhaust.key.every((value, index) => value === key[index])) return exhaust.canvas;
  if (!exhaust || exhaust.canvas.width !== width || exhaust.canvas.height !== height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    exhaust = { canvas, pixels: context.createImageData(width, height), density: new Float32Array(), key };
    exhausts.set(jet, exhaust);
  }
  if (exhaust.density.length !== samples * frequencies) exhaust.density = new Float32Array(samples * frequencies);
  const field = exhaust.density;
  for (let step = 0; step < samples; step++) {
    for (let frequency = 0; frequency < frequencies; frequency++) {
      field[(frequencies - 1 - frequency) * samples + step] = density(
        flight,
        flight.samples[step],
        frequency,
        contrast
      );
    }
  }

  const { data } = exhaust.pixels;
  const middle = height / 2;
  for (let x = 0; x < width; x++) {
    const distance = (x + 0.5) / length;
    const half = nozzle + (middle - nozzle) * distance;
    const fade = 1 - distance;
    const column = Math.min(samples - 1, distance * samples - 0.5);
    const c0 = Math.max(0, Math.floor(column));
    const c1 = Math.min(samples - 1, c0 + 1);
    const cx = Math.max(0, column - c0);
    for (let y = 0; y < height; y++) {
      const index = (y * width + x) * 4;
      const offset = y + 0.5 - middle;
      const cover = Math.min(1, Math.max(0, half - Math.abs(offset) + 0.5));
      if (cover === 0) {
        data[index + 3] = 0;
        continue;
      }
      const row = Math.min(frequencies - 1, Math.max(0, ((offset / half + 1) / 2) * frequencies - 0.5));
      const r0 = Math.floor(row);
      const r1 = Math.min(frequencies - 1, r0 + 1);
      const ry = row - r0;
      const a = field[r0 * samples + c0] + (field[r0 * samples + c1] - field[r0 * samples + c0]) * cx;
      const b = field[r1 * samples + c0] + (field[r1 * samples + c1] - field[r1 * samples + c0]) * cx;
      data[index] = SOOT[0];
      data[index + 1] = SOOT[1];
      data[index + 2] = SOOT[2];
      data[index + 3] = Math.round(255 * fade * cover * (a + (b - a) * ry));
    }
  }
  exhaust.canvas.getContext('2d')?.putImageData(exhaust.pixels, 0, 0);
  exhaust.key = key;
  return exhaust.canvas;
};

/** Where a canvas lies, in the coordinates of the front panel: the panel itself, or the page beside it. */
export interface ExhaustView {
  x: number;
  width: number;
  height: number;
}

/** How far right of the panel's left edge the plumes still show, for a panel this wide. */
export const getExhaustEnd = (panelWidth: number) => (REAR.x + REACH) * panelWidth;

/**
 * One jet's plume, from its nozzle to `end`. It is painted once to that end and shared by all
 * canvases, each drawing the part within its view.
 */
const drawExhaust = (
  context: CanvasRenderingContext2D,
  jet: string,
  flight: FlightState,
  panel: { width: number; height: number },
  end: number,
  contrast: number,
  { x, y }: { x: number; y: number }
) => {
  const frequencies = flight.samples[0]?.length ?? 0;
  const scale = panel.height / 1000;
  const length = (REACH * panel.width) / scale;
  const visible = Math.min(length, (end - x * panel.width) / scale);
  if (flight.opacity === 0 || frequencies === 0 || visible <= 0) return;
  context.save();
  context.translate(x * panel.width, y * panel.height);
  context.scale(scale, scale);
  // Paint at the canvas's own resolution, so the plume's edges stay sharp.
  const pixels = Math.hypot(context.getTransform().a, context.getTransform().b);
  const canvas = paintExhaust(
    jet,
    flight,
    frequencies,
    contrast,
    Math.max(1, Math.round(visible * pixels)),
    Math.max(1, length * pixels),
    Math.max(2, Math.round(2 * SPREAD * pixels)),
    NOZZLE * pixels
  );
  if (canvas) context.drawImage(canvas, 0, -SPREAD, visible, 2 * SPREAD);
  context.restore();
};

/**
 * The rear jet (the tail cone) always blows: the right channel in stereo, the only one in mono.
 * In stereo the engine in the middle of the panel joins in with the left channel.
 * `panel` is the front panel's size; `end`, the right end of all views, is the same for every canvas.
 */
export const drawJetExhaust = (
  context: CanvasRenderingContext2D,
  view: ExhaustView,
  panel: { width: number; height: number },
  end: number,
  contrast: number,
  left: FlightState,
  right?: FlightState
) => {
  context.clearRect(0, 0, view.width, view.height);
  if (view.width <= 0 || view.height <= 0 || panel.width <= 0 || panel.height <= 0) return;
  context.save();
  context.beginPath();
  context.rect(0, 0, view.width, view.height);
  context.clip();
  context.translate(-view.x, 0);
  if (right) drawExhaust(context, 'middle', left, panel, end, contrast, MIDDLE);
  drawExhaust(context, 'rear', right ?? left, panel, end, contrast, REAR);
  context.restore();
};
