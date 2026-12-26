import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Kaleidoscope } from './Kaleidoscope';

export interface GeogaddiProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Geogaddi = ({ sampleProvider, canvas, intensity = 1 }: GeogaddiProps) => (
  <Kaleidoscope width={canvas.width} height={canvas.height} sampleProvider={sampleProvider} intensity={intensity} />
);
