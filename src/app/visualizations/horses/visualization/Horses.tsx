import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Wall } from './Wall';

export interface HorsesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  direction?: number;
  intensity?: number;
}

export const Horses = ({ sampleProvider, canvas, direction = 0, intensity = 1 }: HorsesProps) => {
  const sizeRatio = 0.8;
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Wall
        width={canvas.width * sizeRatio}
        height={canvas.height * sizeRatio}
        sampleProvider={sampleProvider}
        direction={direction}
        intensity={intensity}
      />
    </div>
  );
};
