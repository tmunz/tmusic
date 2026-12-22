import { FlightState } from './flight';

export const PAPER = '#e9e5cd';

/** Match the contained, 80%-of-the-view framing used by Crises. */
export const getArtworkSize = (width: number, height: number, aspect: number) => {
  const fittedWidth = Math.max(0, Math.min(width * 0.8, height * 0.8 * aspect));
  return { width: fittedWidth, height: fittedWidth / aspect };
};

const drawExhaust = (context: CanvasRenderingContext2D, flight: FlightState, length: number) => {
  const frequencies = flight.samples[0]?.length ?? 0;
  if (flight.opacity === 0 || frequencies === 0 || length <= 0) return;

  const ink = context.createLinearGradient(0, 0, length, 0);
  ink.addColorStop(0, `rgba(66,69,62,${0.1 * flight.opacity})`);
  ink.addColorStop(0.35, `rgba(89,86,67,${0.16 * flight.opacity})`);
  ink.addColorStop(1, 'rgba(89,86,67,0)');
  context.strokeStyle = ink;
  context.lineWidth = 0.55;
  context.lineJoin = 'round';

  // As in Unknown Pleasures: one line per frequency, with sample history running along it.
  // Newest values leave the nozzle; older values travel out toward the fading edge.
  const points = Math.max(2, flight.samples.length);
  for (let frequency = 0; frequency < frequencies; frequency++) {
    const side = frequencies === 1 ? 0 : frequency / (frequencies - 1) - 0.5;
    context.beginPath();
    for (let step = 0; step < points; step++) {
      const distance = step / (points - 1);
      const raw = flight.samples[Math.min(step, flight.samples.length - 1)]?.[frequency] ?? 0;
      const value = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
      const emergence = Math.min(1, distance / 0.12);
      const envelope = emergence * emergence * (3 - 2 * emergence);
      const baseline = side * (28 + distance * 95);
      const y = baseline - value * 36 * flight.intensity * envelope;
      if (step === 0) context.moveTo(0, y);
      else context.lineTo(distance * length, y);
    }
    context.stroke();
  }
};

export const drawJetExhaust = (
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  flight: FlightState,
  otherEngine?: FlightState
) => {
  context.clearRect(0, 0, width, height);
  if (width <= 0 || height <= 0) return;
  context.save();
  context.beginPath();
  context.rect(0, 0, width, height);
  context.clip();

  const scale = height / 1000;
  if (otherEngine) {
    context.save();
    // The second outlet is the smaller, visible nacelle beside the main rear outlet.
    context.translate(0.46 * width, 0.575 * height);
    context.scale(scale, scale);
    drawExhaust(context, otherEngine, (0.54 * width) / scale);
    context.restore();
  }
  context.translate(0.78 * width, 0.59 * height);
  context.scale(scale, scale);
  drawExhaust(context, flight, (0.22 * width) / scale);
  context.restore();
};
