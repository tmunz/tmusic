import { useEffect, useLayoutEffect, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { DirectionalLight, Group, PerspectiveCamera } from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { Chair } from './Chair';
import { advance, chairAt, createDance, Dance, listen, poseOf, wayAt } from './dance';
import { Dummy, DummyHandle } from './Dummy';
import { CAMERA, frame, ROOM } from './photo';
import { LampHandle, Photo, Reflections, Room } from './Room';
import { Who } from './skeleton';

const DANCERS: Who[] = ['a', 'b'];
/** The artwork's lamp shines from the side. When they come to the front, there is some light on their faces, too. */
const FRONT_LIGHT = 1.5;

/** Looks into the room as the artwork's camera does, whatever shape the picture has. */
const View = () => {
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera)) return;
    const { left, right, top, bottom } = frame(size.width, size.height);
    const { near, far } = CAMERA;
    camera.position.set(0, CAMERA.height, 0);
    camera.rotation.set(0, 0, 0);
    camera.projectionMatrix.makePerspective(left * near, right * near, top * near, bottom * near, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }, [camera, size]);
  return null;
};

const Dancers = ({ sampleProvider, intensity }: { sampleProvider: SampleProvider; intensity: number }) => {
  const dance = useRef<Dance>(null);
  const dummies = useRef<(DummyHandle | null)[]>([]);
  const chairs = useRef<(Group | null)[]>([]);
  const front = useRef<DirectionalLight>(null);
  const lamp = useRef<LampHandle>(null);

  // another provider counts its samples anew: the dance goes on, and hears them from here
  useEffect(() => {
    if (!dance.current) return;
    dance.current.received = sampleProvider.received;
    dance.current.heard = dance.current.stepped = -Infinity;
    dance.current.waved.fill(-Infinity);
    dance.current.soundSamples.fill(-Infinity);
  }, [sampleProvider]);

  useFrame((_, delta) => {
    const current = (dance.current ??= createDance(sampleProvider.received));
    if (sampleProvider.active) listen(current, sampleProvider.samples, sampleProvider.received);
    advance(current, Math.min(delta, 0.1), sampleProvider.active, intensity);
    const way = wayAt(current.progress);
    if (front.current) front.current.intensity = FRONT_LIGHT * way;
    lamp.current?.move(way);
    current.dancers.forEach((dancer, i) => {
      dummies.current[i]?.show(poseOf(dancer, current.progress), delta);
      const { x, z, yaw } = chairAt(dancer.side, current.progress);
      chairs.current[i]?.position.set(x, 0, z);
      chairs.current[i]?.rotation.set(0, yaw, 0);
    });
  });

  return (
    <>
      <Room ref={lamp} />
      {/* from the viewer's left, shining on the room's middle */}
      <directionalLight ref={front} position={[-6, 3.4, 5.5]} intensity={0} color="#ffe9d6" />
      {DANCERS.map((who, i) => (
        <group key={who}>
          <Dummy
            who={who}
            ref={dummy => {
              dummies.current[i] = dummy;
            }}
          />
          <Chair
            ref={chair => {
              chairs.current[i] = chair;
            }}
          />
        </group>
      ))}
    </>
  );
};

export interface DancingDummiesProps {
  sampleProvider: SampleProvider;
  canvas: { width: number; height: number };
  intensity?: number;
}

export const DancingDummies = ({ sampleProvider, canvas, intensity = 1 }: DancingDummiesProps) => (
  <div style={{ width: canvas.width, height: canvas.height }}>
    {/* flat: the photo's colours as they are, and as in the photo what is too bright is white */}
    <Canvas
      shadows="percentage"
      flat
      dpr={[1, 2]}
      // or the page behind shows through where strands of hair do not fill a pixel
      gl={{ alpha: false }}
      camera={{ manual: true, position: [0, CAMERA.height, 0], rotation: [0, 0, 0] }}
    >
      <color attach="background" args={['#0d0709']} />
      <View />
      <Photo />
      <Reflections />
      <group position={[ROOM.x, 0, ROOM.z]} rotation={[0, ROOM.turn, 0]}>
        <Dancers sampleProvider={sampleProvider} intensity={intensity} />
      </group>
    </Canvas>
  </div>
);
