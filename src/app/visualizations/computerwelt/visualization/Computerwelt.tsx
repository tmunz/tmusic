import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ComputerweltScene } from './ComputerweltScene';

const SIZE_RATIO = 0.9;

export interface ComputerweltProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Computerwelt = ({ sampleProvider, canvas, intensity }: ComputerweltProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <ComputerweltScene
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
