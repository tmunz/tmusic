import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Backlot } from './Backlot';

export interface WishYouWereHereProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const WishYouWereHere = ({ sampleProvider, canvas, intensity = 1 }: WishYouWereHereProps) => {
  // the photo with a tenth of the screen left white around it
  const sizeRatio = 0.9;
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', background: '#fff' }}
    >
      <Backlot
        width={canvas.width * sizeRatio}
        height={canvas.height * sizeRatio}
        sampleProvider={sampleProvider}
        intensity={intensity}
      />
    </div>
  );
};
