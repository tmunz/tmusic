import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Ride } from './ride';

/** The passenger's eyes above the rails (metres). */
const EYES = 2.9;
/** How far below the middle of the window the horizon lies, in halves of its height. */
const HORIZON = 0.02;
const DEGREE = Math.PI / 180;
/** The window looks back along the track: its right edge at least this far behind, its left edge at most. */
const RIGHT = 13 * DEGREE;
const LEFT = 81 * DEGREE;

/** The angles of the window: its height, how far it is turned back, and where its right edge is. */
export const windowOf = (aspect: number) => {
  const narrow = Math.min(Math.max((1.3 - aspect) / 0.85, 0), 1);
  const height = (40 + 22 * narrow) * DEGREE;
  const half = Math.atan(Math.tan(height / 2) * aspect);
  const turned = Math.min(half + RIGHT, LEFT - half);
  return { height, turned, edge: Math.tan(half - turned) };
};

export interface TrainWindowProps {
  ride: Ride;
  sampleProvider: SampleProvider;
  sensitivity: number;
}

/** The view from the train, which goes with the samples. */
export const TrainWindow = ({ ride, sampleProvider, sensitivity }: TrainWindowProps) => {
  const { width, height } = useThree(state => state.size);
  const camera = useThree(state => state.camera) as PerspectiveCamera;
  const { edge, height: angle, turned } = useMemo(() => windowOf(width / height), [width, height]);

  useEffect(() => {
    Object.assign(camera, { manual: true, near: 0.6, far: 12000, aspect: width / height, fov: angle / DEGREE });
    camera.position.set(0, EYES, 0);
    camera.rotation.set(0, turned, 0);
    camera.updateMatrixWorld();
    camera.updateProjectionMatrix();
    // shifted like a view camera instead of tilted, so that chimneys stay upright
    camera.projectionMatrix.elements[9] = HORIZON;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }, [camera, width, height, angle, turned]);

  useFrame(() => ride.update(sampleProvider, edge, sensitivity), -1);

  return null;
};
