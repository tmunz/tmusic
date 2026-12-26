import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { TrainRide } from './TrainRide';

const SIZE_RATIO = 0.9;

export interface TransEuropeExpressProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
}

export const TransEuropeExpress = ({ sampleProvider, canvas }: TransEuropeExpressProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <TrainRide
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
      />
    </div>
  );
};
