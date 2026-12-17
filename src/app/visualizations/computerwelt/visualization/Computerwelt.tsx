import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ComputerweltScene } from './ComputerweltScene';

export interface ComputerweltProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Computerwelt = ({ sampleProvider, canvas, intensity }: ComputerweltProps) => {
  const sizeRatio = 0.9;
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <ComputerweltScene
        width={canvas.width * sizeRatio}
        height={canvas.height * sizeRatio}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
