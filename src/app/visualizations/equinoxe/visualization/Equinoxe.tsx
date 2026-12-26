import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Audience } from './Audience';

const SIZE_RATIO = 0.8;

export interface EquinoxeProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const Equinoxe = ({ sampleProvider, canvas, intensity = 1 }: EquinoxeProps) => {
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}
    >
      <Audience
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
