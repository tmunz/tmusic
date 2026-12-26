import { Rose } from './Rose';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';

const SIZE_RATIO = 0.8;

export interface ViolatorProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
}

export const Violator = ({ sampleProvider, canvas }: ViolatorProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Rose width={canvas.width * SIZE_RATIO} height={canvas.height * SIZE_RATIO} sampleProvider={sampleProvider} />
    </div>
  );
};
