import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Beam } from './Beam';

const SIZE_RATIO = 0.8;

export interface QueenProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Queen = ({ sampleProvider, canvas, intensity = 1 }: QueenProps) => (
  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
    <Beam
      size={Math.min(canvas.width, canvas.height) * SIZE_RATIO}
      sampleProvider={sampleProvider}
      intensity={intensity}
    />
  </div>
);
