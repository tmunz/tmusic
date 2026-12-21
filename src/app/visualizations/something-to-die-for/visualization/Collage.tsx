import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Path,
  Quaternion,
  Shape,
  ShapeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { SampleProvider } from '../../../sampleProvider/SampleProvider';
import { getLevels, getMoving, REACH } from './motion';
import { BLACK, COLORS, GROUND, PIECES, SIZE } from './pieces';
import { getDrops } from './spray';

// the fields take that share of the canvas at most: the rest is room for them to move
const SIZE_RATIO = 0.8;
const MOST_DROPS = 2000;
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
  [SIZE, SIZE, 0, 0]
);

interface SceneProps {
  sampleProvider: SampleProvider;
  intensity: number;
}

const CollageScene = ({ sampleProvider, intensity }: SceneProps) => {
  const { size } = useThree();
  const pieces = useRef<Group>(null);
  const drops = useRef<InstancedMesh>(null);
  const scale = SIZE_RATIO * Math.min(size.width / (BOX[2] - BOX[0]), size.height / (BOX[3] - BOX[1]));

  const moving = useMemo(() => getMoving(PIECES), []);
  const geometries = useMemo(
    () =>
      PIECES.map(piece => {
        const shape = new Shape(pointsOf(piece.outline));
        shape.holes = (piece.holes ?? []).map(hole => new Path(pointsOf(hole)));
        return new ShapeGeometry(shape);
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

  useFrame(() => {
    const frames = sampleProvider.samples;
    const levels = getLevels(frames);
    pieces.current?.children.forEach((mesh, i) => {
      const { region, direction } = moving[i];
      const far = levels[region] * intensity * REACH * SIZE;
      mesh.position.set(direction[0] * far, direction[1] * far, 0);
    });

    const sprayed = drops.current;
    if (sprayed) {
      const flying = getDrops(frames, intensity).slice(0, MOST_DROPS);
      flying.forEach(({ x, y, long, wide, turn }, i) => {
        matrix.turn.setFromAxisAngle(Z, turn);
        matrix.of.compose(matrix.at.set(x, y, 0), matrix.turn, matrix.size.set(long, wide, 1));
        sprayed.setMatrixAt(i, matrix.of);
      });
      sprayed.count = flying.length;
      sprayed.instanceMatrix.needsUpdate = true;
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
        args={[undefined, undefined, MOST_DROPS]}
        material={materials[BLACK]}
        renderOrder={PIECES.length}
        frustumCulled={false}
      >
        <circleGeometry args={[0.5, 12]} />
      </instancedMesh>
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
