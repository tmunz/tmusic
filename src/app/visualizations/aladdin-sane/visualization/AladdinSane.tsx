import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Portrait } from './Portrait';

export interface AladdinSaneProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const AladdinSane = ({ sampleProvider, canvas: { width, height }, intensity = 1 }: AladdinSaneProps) => {
  // the cover cuts the hair off at its top, which shows when there is room above
  const maskImage = height > width ? 'linear-gradient(transparent, #000 1%)' : undefined;
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'end', height: '100%', background: '#fff' }}>
      <div style={{ display: 'flex', maskImage }}>
        <Portrait size={Math.min(width, height)} sampleProvider={sampleProvider} intensity={intensity} />
      </div>
    </div>
  );
};
