import { Suspense } from 'react';
import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { ScanCamera } from './ScanCamera';
import { ScanMesh } from './ScanMesh';

export interface ARushOfBloodToTheHeadProps {
  sampleProvider: SampleProvider;
  intensity?: number;
}

export const ARushOfBloodToTheHead = ({ sampleProvider, intensity = 1 }: ARushOfBloodToTheHeadProps) => (
  <Canvas flat dpr={[1, 2]} gl={{ antialias: true, stencil: false }}>
    <ScanCamera />
    <Suspense>
      <ScanMesh sampleProvider={sampleProvider} intensity={intensity} />
    </Suspense>
    <OrbitControls enablePan={false} enableZoom={false} />
  </Canvas>
);
