import { Overlay } from './Overlay';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { BananaScene } from './BananaScene';

export interface VelvetUndergroundProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
}

export const VelvetUnderground = (props: VelvetUndergroundProps) => {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
        height: '100%',
      }}
    >
      <BananaScene sampleProvider={props.sampleProvider} />
      <Overlay />
    </div>
  );
};
