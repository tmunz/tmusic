import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Collage } from './Collage';

export interface SomethingToDieForProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const SomethingToDieFor = ({ sampleProvider, canvas, intensity = 1 }: SomethingToDieForProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Collage width={canvas.width} height={canvas.height} sampleProvider={sampleProvider} intensity={intensity} />
    </div>
  );
};
