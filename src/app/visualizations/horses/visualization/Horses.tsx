import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Wall } from './Wall';

const SIZE_RATIO = 0.8;

export interface HorsesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  direction?: number;
  intensity?: number;
}

export const Horses = ({ sampleProvider, canvas, direction = 0, intensity = 1 }: HorsesProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Wall
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        direction={direction}
        intensity={intensity}
      />
    </div>
  );
};
