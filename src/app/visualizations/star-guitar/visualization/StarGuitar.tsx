import { useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Cuttings } from './Cuttings';
import { Landscape } from './Landscape';
import { Ride } from './ride';
import { TrainWindow } from './TrainWindow';

export interface StarGuitarProps {
  sampleProvider: SampleProvider;
  sensitivity?: number;
}

export const StarGuitar = ({ sampleProvider, sensitivity = 1 }: StarGuitarProps) => {
  const ride = useMemo(() => new Ride(), []);
  return (
    <Canvas flat dpr={[1, 1.5]} gl={{ antialias: false, depth: false, stencil: false }}>
      <TrainWindow ride={ride} sampleProvider={sampleProvider} sensitivity={sensitivity} />
      <Landscape ride={ride} />
      <Cuttings ride={ride} />
    </Canvas>
  );
};
