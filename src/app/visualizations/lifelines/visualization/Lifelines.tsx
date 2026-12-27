import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Funnels } from './Funnels';

const SIZE_RATIO = 0.8;

export interface LifelinesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  brightness?: number;
}

export const Lifelines = ({ sampleProvider, canvas, intensity = 1, brightness = 0 }: LifelinesProps) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
    <Funnels
      size={Math.min(canvas.width, canvas.height) * SIZE_RATIO}
      sampleProvider={sampleProvider}
      intensity={intensity}
      brightness={brightness}
    />
  </div>
);
