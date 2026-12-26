import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ChladniPlate } from './ChladniPlate';

const SIZE_RATIO = 0.8;

export interface CymaticsProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Cymatics = ({ sampleProvider, canvas, intensity = 1 }: CymaticsProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <ChladniPlate
        size={Math.min(canvas.width, canvas.height) * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
