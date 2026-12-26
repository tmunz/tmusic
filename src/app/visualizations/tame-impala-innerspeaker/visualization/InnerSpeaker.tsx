import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Droste } from './Droste';

const SIZE_RATIO = 0.8;

export interface InnerSpeakerProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const InnerSpeaker = ({ sampleProvider, canvas, intensity = 1 }: InnerSpeakerProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Droste
        size={Math.min(canvas.width * SIZE_RATIO, canvas.height * SIZE_RATIO)}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
