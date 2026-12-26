import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Sea } from './Sea';

/** The photo within its white frame takes 80% of the page. */
const SIZE_RATIO = 0.96;

export interface NoLineOnTheHorizonProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const NoLineOnTheHorizon = ({ sampleProvider, canvas, intensity = 1 }: NoLineOnTheHorizonProps) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
    <Sea
      size={Math.min(canvas.width, canvas.height) * SIZE_RATIO}
      sampleProvider={sampleProvider}
      intensity={intensity}
    />
  </div>
);
