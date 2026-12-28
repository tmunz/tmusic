import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Pool } from './Pool';

export interface NevermindProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
  pointerSensitivity?: number;
}

export const Nevermind = ({ sampleProvider, canvas, intensity = 1, pointerSensitivity = 0.5 }: NevermindProps) => {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
      <Pool
        width={canvas.width}
        height={canvas.height}
        sampleProvider={sampleProvider}
        intensity={intensity}
        perspectiveEffect={pointerSensitivity * 0.16}
      />
    </div>
  );
};
