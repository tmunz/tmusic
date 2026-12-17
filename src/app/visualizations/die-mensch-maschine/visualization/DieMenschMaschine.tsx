import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { DieMenschMaschineScene } from './DieMenschMaschineScene';

export interface DieMenschMaschineProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const DieMenschMaschine = ({ sampleProvider, canvas, intensity }: DieMenschMaschineProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <DieMenschMaschineScene
        width={canvas.width}
        height={canvas.height}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
