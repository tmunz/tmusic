import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Wolf } from './Wolf';

const SIZE_RATIO = 0.8;

export interface MoaninInTheMoonlightProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const MoaninInTheMoonlight = ({ sampleProvider, canvas, intensity = 1 }: MoaninInTheMoonlightProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Wolf
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
