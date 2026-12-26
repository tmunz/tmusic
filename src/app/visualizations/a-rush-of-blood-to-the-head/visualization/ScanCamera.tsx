import { PerspectiveCamera } from '@react-three/drei';
import { useThree } from '@react-three/fiber';
import { MathUtils, Vector3Tuple } from 'three';
import { ABOVE, DISTANCE } from './scan';

const SIZE_RATIO = 0.8;
const POSITION: Vector3Tuple = [0, Math.sin(ABOVE) * DISTANCE, Math.cos(ABOVE) * DISTANCE];

/** Looks at the figure like the camera of the cover. */
export const ScanCamera = () => {
  const { width, height } = useThree(({ size }) => size);
  const seen = (1000 * height) / Math.min(width, height) / SIZE_RATIO;
  return (
    <PerspectiveCamera
      makeDefault
      position={POSITION}
      fov={2 * MathUtils.radToDeg(Math.atan(seen / 2 / DISTANCE))}
      near={100}
      far={2 * DISTANCE}
    />
  );
};
