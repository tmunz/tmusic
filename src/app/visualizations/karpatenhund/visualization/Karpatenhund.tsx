import { Cat } from './Cat';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';

const SIZE_RATIO = 0.8;

export interface KarpatenhundProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
}

export const Karpatenhund = ({ sampleProvider, canvas }: KarpatenhundProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Cat width={canvas.width * SIZE_RATIO} height={canvas.height * SIZE_RATIO} sampleProvider={sampleProvider} />
    </div>
  );
};
