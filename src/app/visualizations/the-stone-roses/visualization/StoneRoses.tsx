import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Painting } from './Painting';

export interface StoneRosesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const StoneRoses = ({ sampleProvider, canvas, intensity = 1 }: StoneRosesProps) => {
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}
    >
      <Painting
        width={canvas.width}
        height={canvas.height}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
