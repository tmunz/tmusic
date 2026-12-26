import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { RadioActivityScene } from './RadioActivityScene';

const SIZE_RATIO = 0.9;

export interface RadioActivityProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  centerDataRatio?: number;
  radiationDataRatio?: number;
}

export const RadioActivity = ({ sampleProvider, canvas, centerDataRatio, radiationDataRatio }: RadioActivityProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <RadioActivityScene
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        centerDataRatio={centerDataRatio}
        radiationDataRatio={radiationDataRatio}
      />
    </div>
  );
};
