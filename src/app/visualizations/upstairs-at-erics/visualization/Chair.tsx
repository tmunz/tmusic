import { forwardRef, useEffect, useMemo } from 'react';
import {
  CanvasTexture,
  CurvePath,
  Group,
  LineCurve3,
  QuadraticBezierCurve3,
  RepeatWrapping,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
} from 'three';
import { Point } from './dance';

/** The artwork's chairs, of chromed steel rod with a dark ribbed cover, measured from both of them in its photo, and like
 * the poses of the dummies: from under the knees of the one who sits on it, x to its left and z to where it faces. */
const BACK = -0.58;
const HALF = 0.212;
const SEAT = { back: 0.42, front: 0.43, depth: 0.4 };
const TUBE = 0.0052;
/** how wide the tube is bent around a corner */
const BEND = 0.022;
/** from one rib of the cover to the next */
const RIB = 0.008;

const at = (side: number, y: number, z: number): Point => [side * HALF, y, BACK + z];
/** down to the front foot, along the floor to the one at the back, and up to the top of the backrest */
const frame = (side: number) => [
  at(side, 0.612, 0.004),
  at(side, 0.008, 0.425),
  at(side, 0.008, 0),
  at(side, 0.612, 0),
  at(side, 0.765, -0.045),
];
/** From the middle of the rod on the floor across to the seat's front corner on the other side: the two pass each other,
 * and none of them is like anything on its own side. */
const strut = (side: number) => [at(side, 0.008, 0.23), at(-side, SEAT.front - TUBE, SEAT.depth + 0.8 * side * TUBE)];
const TUBES: { corners: Point[]; closed?: boolean }[] = [
  { corners: [...frame(1), ...frame(-1).reverse()] },
  { corners: strut(1) },
  { corners: strut(-1) },
  {
    corners: [at(1, SEAT.back, 0), at(1, SEAT.front, SEAT.depth), at(-1, SEAT.front, SEAT.depth), at(-1, SEAT.back, 0)],
    closed: true,
  },
];

/** A tube from corner to corner, bent around them. */
const bent = (corners: Point[], closed = false) => {
  const points = corners.map(corner => new Vector3(...corner));
  const path = new CurvePath<Vector3>();
  const count = points.length;
  const near = (corner: Vector3, other: Vector3) =>
    corner.clone().add(
      other
        .clone()
        .sub(corner)
        .setLength(Math.min(BEND, corner.distanceTo(other) / 3))
    );
  let from = closed ? near(points[0], points[1]) : points[0];
  for (let i = 1; i < (closed ? count + 1 : count - 1); i++) {
    const corner = points[i % count];
    const start = near(corner, points[i - 1]);
    const end = near(corner, points[(i + 1) % count]);
    path.add(new LineCurve3(from, start));
    path.add(new QuadraticBezierCurve3(start, corner, end));
    from = end;
  }
  if (!closed) path.add(new LineCurve3(from, points[count - 1]));
  return new TubeGeometry(path as never, Math.ceil(path.getLength() / 0.007), TUBE, 8, closed);
};

/** A stretch of the cover, its ribs from side to side. */
const Cover = ({ width, height }: { width: number; height: number }) => {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    if (context) {
      const rib = context.createLinearGradient(0, 0, 0, 32);
      rib.addColorStop(0, '#0d0e14');
      rib.addColorStop(0.3, '#3d4058');
      rib.addColorStop(0.5, '#54587a');
      rib.addColorStop(0.8, '#262838');
      rib.addColorStop(1, '#0d0e14');
      context.fillStyle = rib;
      context.fillRect(0, 0, 4, 32);
    }
    const ribs = new CanvasTexture(canvas);
    ribs.colorSpace = SRGBColorSpace;
    ribs.wrapS = ribs.wrapT = RepeatWrapping;
    ribs.repeat.set(1, Math.round(height / RIB));
    ribs.anisotropy = 8;
    return ribs;
  }, [height]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <>
      <boxGeometry args={[width, height, 0.004]} />
      <meshStandardMaterial roughness={0.7} map={texture} />
    </>
  );
};

export const Chair = forwardRef<Group>((_, ref) => {
  const tubes = useMemo(() => TUBES.map(({ corners, closed }) => bent(corners, closed)), []);
  useEffect(() => () => tubes.forEach(tube => tube.dispose()), [tubes]);
  return (
    <group ref={ref}>
      {tubes.map((tube, i) => (
        <mesh key={i} geometry={tube} castShadow receiveShadow>
          <meshStandardMaterial color="#e6e8f0" metalness={1} roughness={0.2} />
        </mesh>
      ))}
      <mesh position={[0, 0.69, BACK - 0.0225]} rotation={[-0.286, 0, 0]} castShadow receiveShadow>
        <Cover width={2 * HALF - 0.008} height={0.142} />
      </mesh>
      <mesh
        position={[0, (SEAT.back + SEAT.front) / 2, BACK + SEAT.depth / 2]}
        rotation={[-Math.PI / 2 - (SEAT.front - SEAT.back) / SEAT.depth, 0, 0]}
        castShadow
        receiveShadow
      >
        <Cover width={2 * HALF - 0.008} height={SEAT.depth - 0.008} />
      </mesh>
    </group>
  );
});
Chair.displayName = 'Chair';
