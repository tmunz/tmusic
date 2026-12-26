import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Backlot } from './Backlot';

// the photo with a tenth of the screen left white around it
const SIZE_RATIO = 0.9;

export interface WishYouWereHereProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const WishYouWereHere = ({ sampleProvider, canvas, intensity = 1 }: WishYouWereHereProps) => {
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}
    >
      <Backlot
        width={canvas.width * SIZE_RATIO}
        height={canvas.height * SIZE_RATIO}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
