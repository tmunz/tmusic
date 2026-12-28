import { Canvas } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Collage } from './Collage';

export interface WeStartedNothingProps {
  sampleProvider: SampleProvider;
  intensity?: number;
  sensitivity?: number;
}

export const WeStartedNothing = ({ sampleProvider, intensity = 1, sensitivity = 1 }: WeStartedNothingProps) => (
  <Canvas flat orthographic dpr={[1, 2]} gl={{ antialias: false, depth: false }}>
    <Collage sampleProvider={sampleProvider} intensity={intensity} sensitivity={sensitivity} />
  </Canvas>
);
