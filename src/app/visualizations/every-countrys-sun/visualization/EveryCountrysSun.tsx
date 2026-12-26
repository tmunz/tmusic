import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Stream } from './Stream';

const SIZE_RATIO = 0.8;

export interface EveryCountrysSunProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  threshold?: number;
  contrast?: number;
  thresholdRise?: number;
}

export const EveryCountrysSun = ({
  sampleProvider,
  canvas,
  intensity = 1,
  threshold,
  contrast,
  thresholdRise,
}: EveryCountrysSunProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Stream
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
        threshold={threshold}
        contrast={contrast}
        thresholdRise={thresholdRise}
      />
    </div>
  );
};
