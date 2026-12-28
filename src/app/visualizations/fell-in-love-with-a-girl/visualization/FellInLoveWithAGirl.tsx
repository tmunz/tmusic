import { Canvas } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Stage } from './Stage';

const SIZE_RATIO = 0.94;
/** The frame of the video: 4:3 with round corners, darker towards its edges. */
const ASPECT = 4 / 3;

export interface FellInLoveWithAGirlProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  sensitivity?: number;
  oldCamera?: number;
  pointerSensitivity?: number;
}

export const FellInLoveWithAGirl = ({
  sampleProvider,
  canvas,
  sensitivity = 1,
  oldCamera = 1,
  pointerSensitivity = 0.5,
}: FellInLoveWithAGirlProps) => {
  const width = Math.min(canvas.width, canvas.height * ASPECT) * SIZE_RATIO;
  const frame = { width, height: width / ASPECT, borderRadius: width * 0.025, overflow: 'hidden' } as const;
  return (
    <div
      style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%', background: '#000' }}
    >
      <div style={{ ...frame, position: 'relative' }}>
        <Canvas flat shadows="percentage" dpr={[1, 2]}>
          <Stage
            sampleProvider={sampleProvider}
            sensitivity={sensitivity}
            pointerSensitivity={pointerSensitivity}
            oldCamera={oldCamera}
          />
        </Canvas>
        <div
          style={{
            ...frame,
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            boxShadow: `inset 0 ${width * 0.04}px ${width * 0.12}px rgba(0, 0, 0, 0.5)`,
          }}
        />
      </div>
    </div>
  );
};
