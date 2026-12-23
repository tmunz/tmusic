import { useEffect, useRef } from 'react';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { advanceMountains, createMountains } from './mountains';
import { drawMountains } from './drawMountains';
import { MountainMaterial } from './mountainMaterial';

interface MountainFieldProps {
  sampleProvider: SampleProvider;
  width: number;
  height: number;
  reducedMotion: boolean;
  material: MountainMaterial | null;
}

export const MountainField = ({ sampleProvider, width, height, reducedMotion, material }: MountainFieldProps) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const mountains = useRef(createMountains());
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context || width <= 0 || height <= 0) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    element.width = Math.round(width * ratio);
    element.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    let previous: number | undefined;
    let animation = 0;
    const render = (now: number): void => {
      const delta = previous === undefined ? 1 / 60 : (now - previous) / 1000;
      previous = now;
      advanceMountains(
        mountains.current,
        sampleProvider.samplesLeft,
        sampleProvider.active,
        delta,
        sampleProvider.stereo ? sampleProvider.samplesRight : undefined,
        sampleProvider.rps * sampleProvider.sampleSize,
        reducedMotion
      );
      drawMountains(context, width, height, mountains.current, material, ratio);
      animation = requestAnimationFrame(render);
    };
    animation = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animation);
  }, [sampleProvider, width, height, reducedMotion, material]);

  return <canvas className="mountain-field" ref={canvas} aria-hidden="true" />;
};
