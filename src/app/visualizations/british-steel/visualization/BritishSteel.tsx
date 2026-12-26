import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Blade } from './Blade';

export interface BritishSteelProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  contrast?: number;
  smoothness?: number;
}

export const BritishSteel = ({ sampleProvider, canvas, intensity, contrast, smoothness }: BritishSteelProps) => {
  const size = Math.min(canvas.width, canvas.height);
  return (
    // at the bottom, where the arm comes into the picture
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', height: '100%' }}>
      <Blade
        width={size}
        height={size}
        sampleProvider={sampleProvider}
        intensity={intensity}
        contrast={contrast}
        smoothness={smoothness}
      />
    </div>
  );
};
