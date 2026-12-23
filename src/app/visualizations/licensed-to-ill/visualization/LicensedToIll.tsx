import { CSSProperties, useEffect, useRef, useState } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { advanceFlight, createFlight } from './flight';
import { drawJetExhaust, ExhaustView, getArtworkSize, getExhaustEnd } from './Jet';
import './LicensedToIll.css';

const ARTWORK = { sleeve: require('./licensed-to-ill-sleeve.jpg') };

interface LicensedToIllProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  contrast?: number;
}

export const LicensedToIll = ({ sampleProvider, canvas, intensity = 1, contrast = 1 }: LicensedToIllProps) => {
  const frontExhaust = useRef<HTMLCanvasElement>(null);
  const foldedExhaust = useRef<HTMLCanvasElement>(null);
  const flight = useRef({ left: createFlight(), right: createFlight() });
  const pointer = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const [fullSleeve, setFullSleeve] = useState(false);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const panelAspect = image?.naturalHeight ? image.naturalWidth / 2 / image.naturalHeight : 1;
  const { width, height } = getArtworkSize(canvas.width, canvas.height, panelAspect * (fullSleeve ? 2 : 1));
  const panelWidth = width / (fullSleeve ? 2 : 1);
  // The front canvas runs on over the page right of the sleeve, until the plumes fade or the view ends.
  const beyondWidth = Math.max(0, Math.min((canvas.width - width) / 2, getExhaustEnd(panelWidth) - panelWidth));

  useEffect(() => {
    const loaded = new Image();
    loaded.onload = () => setImage(loaded);
    loaded.src = ARTWORK.sleeve;
    return () => {
      loaded.onload = null;
    };
  }, []);

  useEffect(() => {
    if (panelWidth <= 0 || height <= 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const panel = { width: panelWidth, height };
    const views: [HTMLCanvasElement | null, ExhaustView][] = [
      [frontExhaust.current, { x: 0, width: panelWidth + beyondWidth, height }],
      [foldedExhaust.current, { x: 0, width: panelWidth, height }],
    ];
    const end = panelWidth + beyondWidth;
    const contexts = views.flatMap(([element, view]) => {
      const context = element?.getContext('2d');
      if (!element || !context) return [];
      element.width = Math.round(view.width * ratio);
      element.height = Math.round(view.height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      return [{ context, view }];
    });
    let previous: number | undefined;
    let animation = 0;
    let resting = false;
    const render = (now: number) => {
      const delta = previous === undefined ? 0 : (now - previous) / 1000;
      previous = now;
      const current = flight.current;
      advanceFlight(current.left, sampleProvider.samplesLeft, sampleProvider.active, delta, intensity);
      advanceFlight(
        current.right,
        sampleProvider.samplesRight,
        sampleProvider.active && sampleProvider.stereo,
        delta,
        intensity
      );
      const right = sampleProvider.stereo ? current.right : undefined;
      const idle = current.left.opacity === 0 && (!right || right.opacity === 0);
      if (!idle || !resting) {
        contexts.forEach(({ context, view }) =>
          drawJetExhaust(context, view, panel, end, contrast, current.left, right)
        );
      }
      resting = idle;
      animation = requestAnimationFrame(render);
    };
    animation = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animation);
  }, [sampleProvider, panelWidth, height, beyondWidth, intensity, contrast]);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <button
        type="button"
        className="licensed-sleeve"
        data-open={fullSleeve}
        aria-label="Show full Licensed to Ill artwork"
        aria-pressed={fullSleeve}
        title={fullSleeve ? 'Click to close the sleeve' : 'Click to unfold the sleeve'}
        onPointerDown={event => {
          pointer.current = { x: event.clientX, y: event.clientY, moved: false };
        }}
        onPointerMove={event => {
          if (
            pointer.current &&
            Math.hypot(event.clientX - pointer.current.x, event.clientY - pointer.current.y) > 10
          ) {
            pointer.current.moved = true;
          }
        }}
        onPointerCancel={() => {
          if (pointer.current) pointer.current.moved = true;
        }}
        onClick={event => {
          const dragged = pointer.current?.moved;
          pointer.current = null;
          if (event.detail === 0 || !dragged) setFullSleeve(current => !current);
        }}
        style={
          {
            width,
            height,
            '--sleeve-artwork': `url("${ARTWORK.sleeve}")`,
            '--sleeve-panel-width': `${panelWidth}px`,
            '--sleeve-beyond-width': `${beyondWidth}px`,
            '--sleeve-perspective': `${Math.max(1400, panelWidth * 8)}px`,
          } as CSSProperties
        }
      >
        <span className="licensed-sleeve-front" aria-hidden="true">
          <canvas ref={frontExhaust} className="licensed-sleeve-exhaust" />
        </span>
        <span className="licensed-sleeve-leaf" aria-hidden="true">
          <span className="licensed-sleeve-face licensed-sleeve-crash" />
          <span className="licensed-sleeve-face licensed-sleeve-reverse">
            <canvas ref={foldedExhaust} />
          </span>
        </span>
      </button>
    </div>
  );
};
