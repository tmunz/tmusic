import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { advanceMotion, createMotion, getMoving } from './motion';
import { BLACK, COLORS, GROUND, PIECES } from './pieces';
import { advanceShot, createShot, getHole, HOLE } from './shot';
import { createSpray, DROP_COUNT, getDrops } from './spray';

// the fields take that share of the canvas at most: the rest is room for them to move
const SIZE_RATIO = 0.8;
const Z = new Vector3(0, 0, 1);

const pointsOf = (corners: number[]) =>
  Array.from({ length: corners.length / 2 }, (_, i) => new Vector2(corners[2 * i], corners[2 * i + 1]));

// the box around all fields: its left, top, right and bottom
const BOX = PIECES.reduce(
  (box, piece) =>
    pointsOf(piece.outline).reduce(
      ([left, top, right, bottom], { x, y }) => [
        Math.min(left, x),
        Math.min(top, y),
        Math.max(right, x),
        Math.max(bottom, y),
      ],
      box
    ),
  [HOLE.x - HOLE.radius, HOLE.y - HOLE.radius, HOLE.x + HOLE.radius, HOLE.y + HOLE.radius]
);

interface SceneProps {
  sampleProvider: SampleProvider;
  intensity: number;
}

const CollageScene = ({ sampleProvider, intensity }: SceneProps) => {
  const { size } = useThree();
  const pieces = useRef<Group>(null);
  const drops = useRef<InstancedMesh>(null);
  const hole = useRef<Mesh>(null);
  const scale = SIZE_RATIO * Math.min(size.width / (BOX[2] - BOX[0]), size.height / (BOX[3] - BOX[1]));

  const moving = useMemo(() => getMoving(PIECES), []);
  const motion = useMemo(() => createMotion(moving), [moving]);
  const spray = useMemo(() => createSpray(), []);
  const shot = useMemo(() => createShot(), []);
  const geometries = useMemo(
    () =>
      PIECES.map(piece => {
        return new ShapeGeometry(new Shape(pointsOf(piece.outline)));
      }),
    []
  );
  const materials = useMemo(
    () => COLORS.map(color => new MeshBasicMaterial({ color, side: DoubleSide, depthTest: false, toneMapped: false })),
    []
  );
  const matrix = useMemo(
    () => ({ of: new Matrix4(), turn: new Quaternion(), at: new Vector3(), size: new Vector3() }),
    []
  );

  useEffect(
    () => () => {
      geometries.forEach(geometry => geometry.dispose());
      materials.forEach(material => material.dispose());
    },
    [geometries, materials]
  );

  useFrame((_, delta) => {
    const frames = sampleProvider.samples;
    advanceShot(shot, frames, sampleProvider.active, delta);
    advanceMotion(motion, moving, frames, sampleProvider.active, delta, intensity);
    pieces.current?.children.forEach((mesh, i) => {
      mesh.position.set(motion[i].x, motion[i].y, 0);
    });

    const sprayed = drops.current;
    if (sprayed) {
      const flying = getDrops(spray, shot.progress, intensity);
      flying.forEach(({ x, y, long, wide, turn }, i) => {
        matrix.turn.setFromAxisAngle(Z, turn);
        matrix.of.compose(matrix.at.set(x, y, 0), matrix.turn, matrix.size.set(long, wide, 1));
        sprayed.setMatrixAt(i, matrix.of);
      });
      sprayed.count = flying.length;
      sprayed.instanceMatrix.needsUpdate = true;
    }

    if (hole.current) {
      const { x, y, scale } = getHole(shot.progress);
      hole.current.visible = shot.progress > 0;
      hole.current.position.set(x, y, 0);
      hole.current.scale.setScalar(scale);
    }
  });

  return (
    // the corners of the pieces are measured from the left and from the top of the cover
    <group scale={[scale, -scale, 1]} position={[(-scale * (BOX[0] + BOX[2])) / 2, (scale * (BOX[1] + BOX[3])) / 2, 0]}>
      <group ref={pieces}>
        {PIECES.map((piece, i) => (
          <mesh key={i} geometry={geometries[i]} material={materials[piece.color]} renderOrder={i} />
        ))}
      </group>
      <instancedMesh
        ref={drops}
        args={[undefined, undefined, DROP_COUNT]}
        count={0}
        material={materials[BLACK]}
        renderOrder={PIECES.length}
        frustumCulled={false}
      >
        <circleGeometry args={[0.5, 12]} />
      </instancedMesh>
      <mesh ref={hole} material={materials[BLACK]} renderOrder={PIECES.length + 1} visible={false}>
        <circleGeometry args={[HOLE.radius, 96]} />
      </mesh>
    </group>
  );
};

export interface CollageProps extends SceneProps {
  width: number;
  height: number;
}

export const Collage = ({ width, height, ...scene }: CollageProps) => (
  <div style={{ width, height }}>
    <Canvas orthographic flat dpr={[1, 2]} gl={{ antialias: true, depth: false, stencil: false }}>
      <color attach="background" args={[GROUND]} />
      <CollageScene {...scene} />
    </Canvas>
  </div>
);
