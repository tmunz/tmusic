import { Flick, Splat, Strand } from './flicks';

// The shapes paint takes when it hits the canvas all at once, in rows of four, each a square of that many pixels: torn
// blots with arms and the lace that thin paint draws together into, mostly along x, the way they were thrown; and in
// the last row patches that are dabbed on, with the ground showing through.
const SHAPE_SIDE = 384;
const COLUMNS = 4;

/** The shapes, and a palette to give them their colour on. */
export const createShapes = () => {
  const image = new Image();
  image.src = require('./assets/splats.png');
  const palette = document.createElement('canvas');
  palette.width = palette.height = SHAPE_SIDE;
  return { image, palette: palette.getContext('2d') };
};
export type Shapes = ReturnType<typeof createShapes>;

/** Draws a shape in the fill colour of the canvas. */
const drawSplat = (
  context: CanvasRenderingContext2D,
  { x, y, shape, size, stretch, angle }: Splat,
  side: number,
  { image, palette }: Shapes
) => {
  if (!palette || !image.naturalWidth) return;
  const [left, top] = [(shape % COLUMNS) * SHAPE_SIDE, Math.floor(shape / COLUMNS) * SHAPE_SIDE];
  palette.globalCompositeOperation = 'copy';
  palette.drawImage(image, left, top, SHAPE_SIDE, SHAPE_SIDE, 0, 0, SHAPE_SIDE, SHAPE_SIDE);
  palette.globalCompositeOperation = 'source-in';
  palette.fillStyle = context.fillStyle;
  palette.fillRect(0, 0, SHAPE_SIDE, SHAPE_SIDE);
  const [long, short] = [size * stretch * side, size * side];
  context.save();
  context.translate(x * side, y * side);
  context.rotate(angle);
  context.drawImage(palette.canvas, -long / 2, -short / 2, long, short);
  context.restore();
};

const drawStrand = (context: CanvasRenderingContext2D, strand: Strand, from: number, to: number, side: number) => {
  const last = strand.length - 1;
  const point = (step: number) => {
    const i = Math.min(Math.floor(step), last - 1);
    const f = step - i;
    const [a, b] = [strand[i], strand[i + 1]];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, width: a.width + (b.width - a.width) * f };
  };
  for (let step = from * last; step < to * last;) {
    const next = Math.min(to * last, Math.floor(step + 1e-6) + 1);
    const [a, b] = [point(step), point(next)];
    const width = ((a.width + b.width) / 2) * side;
    // where the paint runs dry there is a gap
    if (width > 0.3) {
      context.lineWidth = Math.max(width, 0.9);
      context.beginPath();
      context.moveTo(a.x * side, a.y * side);
      context.lineTo(b.x * side, b.y * side);
      context.stroke();
    }
    step = next;
  }
};

/** Puts on the canvas what lands of a flick from one moment of it to another (0 to 1); side is in px. */
export const drawFlick = (
  context: CanvasRenderingContext2D,
  { color, strands, drops, splats }: Flick,
  from: number,
  to: number,
  side: number,
  shapes: Shapes
) => {
  context.fillStyle = context.strokeStyle = `rgb(${color.join(',')})`;
  context.lineCap = 'round';
  const lands = ({ at }: { at: number }) => at >= from && at < to;
  splats.filter(lands).forEach(splat => drawSplat(context, splat, side, shapes));
  strands.forEach(strand => drawStrand(context, strand, from, to, side));
  drops.filter(lands).forEach(({ x, y, rx, ry, angle }) => {
    context.beginPath();
    context.ellipse(x * side, y * side, Math.max(rx * side, 0.5), Math.max(ry * side, 0.5), angle, 0, 2 * Math.PI);
    context.fill();
  });
};
