import { useCallback, useEffect, useMemo, useRef } from 'react';
import { RootState } from '@react-three/fiber';
import { CanvasTexture } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ShaderImage } from '../../../ui/shader-image/ShaderImage';
import { createShapes, drawFlick } from './draw';
import { createPainter, landed, listen, Painter, RATE } from './flicks';

// the shorter side of the canvas the paint lands on, in px: a side of the flicks
const SIDE = 1200;
// Silence lets the paint go: that many seconds after the music has become silent it fades, within about that many
// seconds, and there is only the ground again: the colour of the visualization, which the paint lies on.
const PAUSE = 0.5;
const FADE = 1.2;
// The paint goes to the edges of the picture; the painting that stands in without music takes that much of it.
const STAND_IN = 0.9;

/** The canvas with the paint on it, and how much of that is still there: 1 while the music paints, 0 for none. */
const createEasel = () => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const texture = new CanvasTexture(canvas);
  // else the edges of the paint would take on the black of where there is none
  texture.premultiplyAlpha = true;
  return { canvas, context: canvas.getContext('2d'), texture, shapes: createShapes(), left: 0 };
};
type Easel = ReturnType<typeof createEasel>;

/** Gives the canvas the shape of the picture; what is on it stays. */
const fit = ({ canvas, context, texture }: Easel, { width, height }: { width: number; height: number }) => {
  const scale = SIDE / Math.max(1, Math.min(width, height));
  const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
  if (!context || w < 1 || h < 1 || (w === canvas.width && h === canvas.height)) return;
  const before = document.createElement('canvas');
  before.width = canvas.width;
  before.height = canvas.height;
  before.getContext('2d')?.drawImage(canvas, 0, 0);
  canvas.width = w;
  canvas.height = h;
  context.drawImage(before, 0, 0, w, h);
  texture.dispose();
  texture.needsUpdate = true;
};

/** Goes on painting: what has landed by a position of the samples' clock, and the fading in silence. */
const paint = (easel: Easel, painter: Painter, position: number, silent: boolean, delta: number) => {
  const { canvas, context, texture, shapes } = easel;
  if (!context) return;
  painter.flicks = painter.flicks.filter(flick => {
    const to = landed(flick, position);
    if (to > flick.drawn) {
      if (easel.left < 1) {
        // new paint on what is fading: that stays as faded as it is
        context.globalCompositeOperation = 'destination-out';
        context.fillStyle = `rgba(0,0,0,${1 - easel.left})`;
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.globalCompositeOperation = 'source-over';
        easel.left = 1;
      }
      // the hand goes round a square: on a longer canvas its throws are spread, not stretched
      context.save();
      context.translate(flick.hand.x * (canvas.width - SIDE), flick.hand.y * (canvas.height - SIDE));
      drawFlick(context, flick, flick.drawn, to, SIDE, shapes);
      context.restore();
      flick.drawn = to;
      texture.needsUpdate = true;
    }
    return to < 1;
  });
  if (easel.left > 0 && silent) {
    easel.left *= Math.exp(-delta / FADE);
    if (easel.left < 0.01) easel.left = 0;
  }
};

export interface PaintingProps {
  width: number;
  height: number;
  sampleProvider: SampleProvider;
  intensity?: number;
}

export const Painting = ({ width, height, sampleProvider, intensity = 1 }: PaintingProps) => {
  // Without music a painting by Jackson Pollock, whose manner the cover follows, stands in for the one the music would
  // paint: Full Fathom Five (1947).
  const { current: imageUrls } = useRef({ image: require('./assets/full-fathom-five.jpg') });
  const easel = useMemo(createEasel, []);
  useEffect(() => () => easel.texture.dispose(), [easel]);
  const painter = useMemo(() => {
    // what came before is not heard as new
    const { received } = sampleProvider;
    return { ...createPainter(), received, heard: received - 1 };
  }, [sampleProvider]);
  const previous = useRef<number>(undefined);
  const intensityRef = useRef(intensity);
  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  const getUniforms = useCallback(
    ({ size }: RootState) => {
      const now = performance.now();
      const delta = Math.min((now - (previous.current ?? now)) / 1000, 0.1);
      previous.current = now;
      const { active, received, samples } = sampleProvider;
      fit(easel, size);
      if (active) listen(painter, samples, received, intensityRef.current);
      // when the input is off the paint stays, for when the music comes back
      const silent = active && (received - 1 - painter.heard) / RATE > PAUSE;
      paint(easel, painter, sampleProvider.position(now), silent, delta);
      return {
        paint: { value: easel.texture },
        left: { value: easel.left },
        playing: { value: active ? 1 : 0 },
        ratio: { value: size.width / size.height },
      };
    },
    [sampleProvider, easel, painter]
  );

  return (
    <ShaderImage
      imageUrls={imageUrls}
      objectFit="fill"
      width={width}
      height={height}
      getUniforms={getUniforms}
      fragmentShader={`
        precision mediump float;
        varying vec2 vUv;

        uniform sampler2D image;
        uniform sampler2D paint;
        uniform float left;
        uniform float playing;
        uniform float ratio;

        // all of the painting, in the middle of the picture
        vec4 original() {
          vec2 size = vec2(textureSize(image, 0));
          float fit = ratio * size.y / size.x;
          vec2 uv = (vUv - .5) * vec2(max(fit, 1.), max(1. / fit, 1.)) / ${STAND_IN.toFixed(2)} + .5;
          vec2 inside = step(0., uv) * step(uv, vec2(1.));
          return texture2D(image, uv) * inside.x * inside.y;
        }

        vec4 painted() {
          vec4 color = texture2D(paint, vUv);
          return vec4(color.rgb / max(color.a, .001), color.a * left);
        }

        void main() {
          gl_FragColor = playing > .5 ? painted() : original();
        }`}
    />
  );
};
