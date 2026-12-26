import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Swing } from './Swing';

const SIZE_RATIO = 0.8;

export interface ParanoidProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  afterglow?: number;
}

export const Paranoid = ({ sampleProvider, canvas, intensity, afterglow }: ParanoidProps) => {
  return <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
    <Swing
      size={Math.min(canvas.width, canvas.height) * SIZE_RATIO}
      room={{ beside: canvas.width > canvas.height, above: canvas.height > canvas.width }}
      sampleProvider={sampleProvider}
      intensity={intensity}
      afterglow={afterglow}
    />
  </div>;
};
