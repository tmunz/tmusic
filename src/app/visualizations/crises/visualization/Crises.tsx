import { MoonLightScene } from './MoonLightScene';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';

const SIZE_RATIO = 0.8;

export interface CrisesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
}

export const Crises = ({ sampleProvider, canvas }: CrisesProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <MoonLightScene
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
      />
    </div>
  );
};
